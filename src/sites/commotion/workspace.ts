// Commotion's logic, kept out of the components so it can be tested on its own: which pages the
// workspace has, how entries group into fields, and the same checks the reducer runs on typed
// and edited values (fileTyped / editFact in src/game/jobs/work.ts), so the UI never offers a
// save the host would ignore.

import {
  MAX_ENTRIES_PER_MARK,
  MAX_TYPED_LENGTH,
  availableTemplates,
  getJobDef,
  type DossierEntry,
  type JobView,
  type PersonaEntry,
  type WorkView,
} from '../../game/jobs'
import type { CreepCheckView } from '../../game/creepcheck'
import { accessForRole, type GameView } from '../../game/state'
import {
  FIELDS,
  canSeePage,
  getFact,
  getPage,
  getPerson,
  type FieldKey,
  type Page,
  type PersonId,
} from '../../world'
import { pageRoute, type Route } from '../links'

// ---- Pages in the workspace ----

export const MARK_ICON = '🐟'
export const PERSONA_ICON = '🎭'

/** Marks with a dossier or a job, in the order they arrived. */
export function markIds(work: WorkView): PersonId[] {
  const ids = new Set<PersonId>(Object.keys(work.dossiers))
  for (const job of Object.values(work.jobs)) if (job.markId) ids.add(job.markId)
  return [...ids]
}

/** Personas with a sheet or a job. */
export function personaIds(work: WorkView): PersonId[] {
  const ids = new Set<PersonId>(Object.keys(work.personaSheets))
  for (const job of Object.values(work.jobs)) if (job.personaId) ids.add(job.personaId)
  return [...ids]
}

/**
 * Personas worth listing in the sidebar: social personas (they have profiles to keep straight),
 * and email aliases only once a reply has put something on their sheet. Every quick scam has
 * its own alias, so listing them all would bury Mila. The rest still have pages.
 */
export function listedPersonaIds(work: WorkView): PersonId[] {
  return personaIds(work).filter((id) => {
    const person = getPerson(id)
    const social = !!person && Object.values(person.handles).some(Boolean)
    return social || (work.personaSheets[id] ?? []).length > 0
  })
}

/**
 * Marks split into ones still in play and closed ones (every job over, as far as the threads
 * have shown), each in arrival order. With a lead pipeline there are soon a dozen marks.
 */
export function markGroups(work: WorkView): { active: PersonId[]; closed: PersonId[] } {
  const active: PersonId[] = []
  const closed: PersonId[] = []
  for (const id of markIds(work)) {
    const jobs = Object.values(work.jobs).filter((j) => j.markId === id)
    const open = jobs.length === 0 || jobs.some((j) => visibleOutcome(j) === null)
    ;(open ? active : closed).push(id)
  }
  return { active, closed }
}

// ---- Field layout ----

export interface FieldSection {
  title: string
  fields: FieldKey[]
}

/** How a mark's dossier is laid out: the groups in src/world/fields.ts, in the same order. */
export const MARK_SECTIONS: readonly FieldSection[] = [
  { title: 'Who they are', fields: ['age', 'city', 'address', 'email'] },
  {
    title: 'Work and money',
    fields: [
      'business',
      'supplier',
      'employer',
      'jobTitle',
      'salary',
      'bank',
      'property',
      'debt',
      'stock',
      'cryptoHistory',
    ],
  },
  {
    title: 'People',
    fields: ['relativesCount', 'sister', 'sisterAttitude', 'mother', 'relationship', 'relatives'],
  },
  { title: 'Life', fields: ['petName', 'dogName', 'interests', 'dislikes', 'vehicle'] },
]

/** Fields only personas use (details players invent in replies). */
export const PERSONA_ONLY_FIELDS: readonly FieldKey[] = [
  'trail',
  'camera',
  'getaway',
  'livesWith',
  'agentName',
]

const MARK_FIELDS = new Set(MARK_SECTIONS.flatMap((s) => s.fields))

/** Field keys in fields.ts order. */
const FIELD_ORDER = Object.keys(FIELDS) as FieldKey[]

/**
 * The dossier's sections, showing only fields something has been filed into (live or deleted),
 * so an empty dossier doesn't list what there is to find. Entries typed into fields a mark's
 * page doesn't normally use (the reducer accepts any field) go under "Other".
 */
export function dossierSections(entries: readonly DossierEntry[]): FieldSection[] {
  const used = new Set(entries.map((e) => e.field))
  const extra = FIELD_ORDER.filter((f) => !MARK_FIELDS.has(f) && used.has(f))
  const sections = extra.length
    ? [...MARK_SECTIONS, { title: 'Other', fields: extra }]
    : MARK_SECTIONS
  return sections
    .map((s) => ({ title: s.title, fields: s.fields.filter((f) => used.has(f)) }))
    .filter((s) => s.fields.length > 0)
}

/** Mark fields not on the page yet, for the "+ Add property" picker (fields.ts order). */
export function addableFields(entries: readonly DossierEntry[]): FieldKey[] {
  const used = new Set(entries.map((e) => e.field))
  return MARK_SECTIONS.flatMap((s) => s.fields).filter((f) => !used.has(f))
}

export interface FieldGroup<T> {
  field: FieldKey
  label: string
  multi: boolean
  /** Live entries, oldest first. */
  live: T[]
  /** Deleted entries (tombstones), oldest first. */
  deleted: T[]
}

export function groupDossier(entries: readonly DossierEntry[], field: FieldKey) {
  const mine = entries.filter((e) => e.field === field)
  const group: FieldGroup<DossierEntry> = {
    field,
    label: FIELDS[field].label,
    multi: FIELDS[field].multi,
    live: mine.filter((e) => !e.deletedBy),
    deleted: mine.filter((e) => !!e.deletedBy),
  }
  return group
}

/** True if a single-value field holds more than one different value. */
export function hasConflict(group: FieldGroup<DossierEntry>): boolean {
  if (group.multi) return false
  return new Set(group.live.map((e) => e.value.toLowerCase())).size > 1
}

/** A persona sheet grouped by field, in fields.ts order; only fields with something in them. */
export function groupPersona(sheet: readonly PersonaEntry[]): FieldGroup<PersonaEntry>[] {
  return FIELD_ORDER.filter((f) => sheet.some((e) => e.field === f)).map((field) => ({
    field,
    label: FIELDS[field].label,
    multi: FIELDS[field].multi,
    live: sheet.filter((e) => e.field === field),
    deleted: [],
  }))
}

/**
 * Persona fields the replies on offer right now ask about, that nobody has said yet. Only
 * counted while it's the players' move (his message has landed), and only from templates
 * available at the current prompt, so the sheet never hints at stages the thread hasn't shown.
 */
export function unsaidPersonaFields(work: WorkView, personaId: PersonId): FieldKey[] {
  const said = new Set((work.personaSheets[personaId] ?? []).map((e) => e.field))
  const asked = new Set<FieldKey>()
  for (const job of Object.values(work.jobs)) {
    if (job.personaId !== personaId || job.status !== 'active' || job.turn !== 'persona') continue
    if (job.markTyping) continue
    const def = getJobDef(job.defId)
    if (!def) continue
    for (const t of availableTemplates(def, job.stage, job.promptId)) {
      for (const b of t.blanks) if (b.kind === 'persona') asked.add(b.field)
    }
  }
  return FIELD_ORDER.filter((f) => asked.has(f) && !said.has(f))
}

// ---- Outcomes, as the thread has shown them ----

/**
 * How a job has ended, as far as players can tell: nothing until the mark's final message has
 * landed (InstaBrag waits the same way), since the outcome is decided the moment a reply is
 * scored.
 */
export function visibleOutcome(
  job: JobView
): 'blocked' | 'ghosted' | 'cold' | 'finished' | 'locked' | null {
  if (job.markTyping) return null
  if (job.outcome?.kind === 'ghosted' && job.outcome.cold) return 'cold'
  if (job.outcome) return job.outcome.kind
  return job.status === 'active' ? null : 'ghosted'
}

/** The status tag Commotion shows for a job, from what the thread has shown. */
export function jobStatusLabel(job: JobView): { label: string; tone: 'green' | 'red' | 'gray' } {
  switch (visibleOutcome(job)) {
    case 'blocked':
      return { label: 'Blocked', tone: 'red' }
    case 'locked':
      return { label: 'Account locked', tone: 'red' }
    case 'ghosted':
      return { label: 'Ghosted', tone: 'red' }
    case 'cold':
      return { label: 'Went cold', tone: 'gray' }
    case 'finished':
      return { label: 'Done', tone: 'gray' }
    default:
      return { label: 'Active', tone: 'green' }
  }
}

// ---- Validation (mirrors the reducer) ----

/** What the reducer does to typed text before saving it. */
export function cleanTyped(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

export function isFull(entries: readonly DossierEntry[]): boolean {
  // Deleted entries count towards the cap too (addEntry in jobs/work.ts).
  return entries.length >= MAX_ENTRIES_PER_MARK
}

/** Why a typed value can't be added, or null if the host will accept it. */
export function addProblem(entries: readonly DossierEntry[], raw: string): string | null {
  if (isFull(entries)) return `This page is full (${MAX_ENTRIES_PER_MARK} entries).`
  if (!raw.trim()) return 'Type something first.'
  if (raw.length > MAX_TYPED_LENGTH) return `Too long (${MAX_TYPED_LENGTH} characters max).`
  return null
}

/**
 * Why an edit can't be saved, or null if the host will accept it. An empty value would delete
 * the entry, which has its own button, so the edit box doesn't allow it.
 */
export function editProblem(entry: DossierEntry, raw: string): string | null {
  if (entry.deletedBy) return 'This entry was deleted.'
  if (raw.length > MAX_TYPED_LENGTH) return `Too long (${MAX_TYPED_LENGTH} characters max).`
  const text = cleanTyped(raw)
  if (!text) return 'Empty. Use Delete to remove it.'
  if (text === entry.value) return 'Nothing changed.'
  return null
}

// ---- Where a clicked fact came from ----

export interface SourceLink {
  site: Page['site']
  route: Route
}

const SITE_NAMES: Record<Page['site'], string> = {
  workedup: 'WorkedUP',
  instabrag: 'InstaBrag',
  fakebook: 'Fakebook',
  threddit: 'Threddit',
  creepcheck: 'CreepCheck',
  snoogle: 'Snoogle',
}

export function siteName(site: Page['site']): string {
  return SITE_NAMES[site]
}

/**
 * Pages showing a clicked (or starting) entry's fact that this player can open right now, one per
 * site, most direct first (Snoogle results last). Nothing private leaks and no link is dead: the
 * role's tiers, plus friends-only posts only when the player's InstaBrag or Fakebook view shows them.
 */
export function sourceLinks(
  factId: string | undefined,
  view: Pick<GameView, 'myRole' | 'instabrag'> &
    Partial<Pick<GameView, 'fakebook'>> & { creepcheck?: Pick<CreepCheckView, 'records'> }
): SourceLink[] {
  const fact = factId ? getFact(factId) : undefined
  if (!fact) return []
  const tiers = accessForRole(view.myRole).filter((a) => a !== 'friends')
  const friendsPosts = new Set(
    [...view.instabrag.posts, ...(view.fakebook?.posts ?? [])].map((p) => p.id)
  )
  // Paid rows a free player peeked: their report links too, if the fact is on a revealed row.
  const paidRows = view.creepcheck?.records ?? {}
  const peekedPaid = (p: Page) =>
    p.kind === 'creepcheck' &&
    p.access === 'paid' &&
    !!paidRows[p.personId]?.rows.some((r) =>
      r.value.some((part) => typeof part !== 'string' && part.fact === fact.id)
    )
  const pages = fact.pages
    .map((id) => getPage(id))
    .filter(
      (p): p is Page =>
        !!p &&
        (canSeePage(p, tiers) ||
          (p.access === 'friends' && friendsPosts.has(p.id)) ||
          peekedPaid(p))
    )
    .sort((a, b) => Number(a.site === 'snoogle') - Number(b.site === 'snoogle'))
  const out: SourceLink[] = []
  for (const page of pages) {
    if (out.some((l) => l.site === page.site)) continue
    const route = pageRoute(page)
    if (route) out.push({ site: page.site, route })
  }
  return out.slice(0, 3)
}

/** How an entry got its current value, for its byline. */
export function entryHow(entry: DossierEntry): 'clicked' | 'typed' | 'edited' {
  if (entry.editedBy) return 'edited'
  return entry.source
}

// The reply composer's logic, kept out of the components so it can be tested on its own.
// Works on the engine's composer helpers (replyOptions / previewReply in src/game/jobs/work.ts):
// the UI keeps raw text for every blank, turns it into engine Fills, and explains what's missing.

import {
  fillVars,
  formatAmount,
  personaEntryMatches,
  type BlankChoices,
  type DossierEntry,
  type Fills,
  type JobView,
  type Message,
  type PersonaEntry,
  type ReplyOption,
  type ReplyTemplate,
  type ThreadClaim,
  type Tone,
} from '../../game/jobs'
import { FIELDS, fieldLabel } from '../../world'

/** What the player has typed or picked per blank id: entry id, value, option id or amount. */
export type Draft = Record<string, string>

/** Persona values longer than this are refused by the engine (resolveFills). */
export const MAX_PERSONA_VALUE = 80

/**
 * While drafting, the claim is refreshed this often (game time). Claims lapse after
 * CLAIM_TTL_MS (45s), so this leaves room for a missed refresh or two without spamming the host.
 */
export const CLAIM_REFRESH_MS = 15_000

/** "$12,000", "12000", "12k" → 12000. Null if it isn't an amount. */
export function parseAmount(raw: string): number | null {
  const s = raw
    .trim()
    .toLowerCase()
    .replace(/[$,\s]/g, '')
  const m = /^(\d+(?:\.\d+)?)(k)?$/.exec(s)
  if (!m) return null
  const n = Number(m[1]) * (m[2] ? 1000 : 1)
  return Number.isFinite(n) ? n : null
}

function cleanValue(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

/** Human list: "A, B or C". */
function orList(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`
}

/** Why a blank can't be used as it is, or null if it's filled with something allowed. */
export function blankProblem(choice: BlankChoices, raw: string | undefined): string | null {
  const value = raw ?? ''
  switch (choice.blank.kind) {
    case 'mark': {
      const { entries } = choice as Extract<BlankChoices, { blank: { kind: 'mark' } }>
      if (!entries.length) {
        const fields = orList(choice.blank.fields.map((f) => fieldLabel(f)))
        return `No dossier entries for ${fields} yet. Find something on Snoogle or their profiles.`
      }
      return entries.some((e) => e.id === value) ? null : `Pick ${choice.blank.label.toLowerCase()}`
    }
    case 'persona': {
      const v = cleanValue(value)
      if (!v) return `Fill in ${choice.blank.label.toLowerCase()}`
      if (v.length > MAX_PERSONA_VALUE) return `Too long (${MAX_PERSONA_VALUE} characters max)`
      return null
    }
    case 'choice': {
      const { options } = choice as Extract<BlankChoices, { blank: { kind: 'choice' } }>
      const id = raw === undefined ? choice.blank.defaultOption : raw
      return options.some((o) => o.id === id) ? null : `Pick ${choice.blank.label.toLowerCase()}`
    }
    case 'amount': {
      const { min, max } = choice as Extract<BlankChoices, { blank: { kind: 'amount' } }>
      const n = parseAmount(value)
      if (n === null) return `Enter ${choice.blank.label.toLowerCase()}`
      if (!Number.isInteger(n)) return 'Whole dollars only'
      if (n < min || n > max) return `Between ${formatAmount(min)} and ${formatAmount(max)}`
      return null
    }
  }
}

/** Every blank's problem, in template order (only the ones with problems). */
export function draftProblems(option: ReplyOption, draft: Draft): string[] {
  return option.blanks
    .map((c) => blankProblem(c, draft[c.blank.id]))
    .filter((p): p is string => p !== null)
}

/** The engine's fills for a draft (call only once draftProblems is empty). */
export function toFills(option: ReplyOption, draft: Draft): Fills {
  const fills: Fills = {}
  for (const { blank } of option.blanks) {
    const raw = draft[blank.id] ?? ''
    if (blank.kind === 'amount') fills[blank.id] = parseAmount(raw) ?? NaN
    else if (blank.kind === 'persona') fills[blank.id] = cleanValue(raw)
    else if (blank.kind === 'choice' && draft[blank.id] === undefined && blank.defaultOption) {
      fills[blank.id] = blank.defaultOption
    } else fills[blank.id] = raw
  }
  return fills
}

/** A persona field's current value(s) on the sheet, latest last. */
export function sheetValues(choice: BlankChoices): string[] {
  if (choice.blank.kind !== 'persona') return []
  const { current } = choice as Extract<BlankChoices, { blank: { kind: 'persona' } }>
  return current.map((e: PersonaEntry) => e.value)
}

/**
 * True if a persona value doesn't match what the sheet already says for a one-value field.
 * Not blocked (saying the wrong thing is a mistake players are allowed to make), just shown.
 */
export function differsFromSheet(choice: BlankChoices, raw: string | undefined): boolean {
  if (choice.blank.kind !== 'persona' || FIELDS[choice.blank.field].multi) return false
  const v = cleanValue(raw ?? '')
  const { current } = choice as Extract<BlankChoices, { blank: { kind: 'persona' } }>
  // Same matching as the engine's consistency check, so the warning never disagrees with it.
  return !!v && current.length > 0 && !current.some((e) => personaEntryMatches(e, v))
}

/**
 * Starting values for a template's blanks: persona blanks take the sheet's latest value (the
 * consistent choice), and a dossier blank with exactly one usable entry takes that entry.
 * Story, method and amount are real decisions, so they start empty.
 */
export function defaultDraft(option: ReplyOption): Draft {
  const draft: Draft = {}
  for (const choice of option.blanks) {
    if (choice.blank.kind === 'persona') {
      const values = sheetValues(choice)
      if (values.length) draft[choice.blank.id] = values[values.length - 1]!
    } else if (choice.blank.kind === 'choice' && choice.blank.defaultOption) {
      draft[choice.blank.id] = choice.blank.defaultOption
    } else if (choice.blank.kind === 'mark') {
      const { entries } = choice as Extract<BlankChoices, { blank: { kind: 'mark' } }>
      if (entries.length === 1) draft[choice.blank.id] = entries[0]!.id
    }
  }
  return draft
}

/** A template with its blanks shown as [labels], for picking a reply before filling it in. */
export function templateSkeleton(template: ReplyTemplate, tone: Tone): string {
  const vars = Object.fromEntries(template.blanks.map((b) => [b.id, `[${b.label}]`]))
  return fillVars(template.text[tone], vars)
}

/** What a filled blank reads as in the message, or null if it isn't filled validly. */
function blankText(choice: BlankChoices, raw: string | undefined): string | null {
  if (blankProblem(choice, raw) !== null) return null
  const value = raw ?? ''
  switch (choice.blank.kind) {
    case 'mark':
      return (
        (choice as Extract<BlankChoices, { blank: { kind: 'mark' } }>).entries.find(
          (e: DossierEntry) => e.id === value
        )?.value ?? null
      )
    case 'persona':
      return cleanValue(value)
    case 'choice': {
      const c = choice as Extract<BlankChoices, { blank: { kind: 'choice' } }>
      return c.options.find((o) => o.id === (raw ?? c.blank.defaultOption))?.text ?? null
    }
    case 'amount':
      return formatAmount(parseAmount(value)!)
  }
}

/**
 * The message as drafted so far: filled blanks show their text, the rest stay [labels]. Once
 * every blank is filled this is the exact text (the composer still shows the engine's
 * previewReply then, so what you see is what sends).
 */
export function partialPreview(option: ReplyOption, tone: Tone, draft: Draft): string {
  const vars: Record<string, string> = {}
  for (const choice of option.blanks) {
    vars[choice.blank.id] = blankText(choice, draft[choice.blank.id]) ?? `[${choice.blank.label}]`
  }
  return fillVars(option.template.text[tone], vars)
}

/** The tone this player used last in the thread, so they don't have to pick it every time. */
export function defaultTone(messages: readonly Message[], selfId: string | null): Tone {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!
    if (m.from === 'persona' && m.sentBy === selfId && m.tone) return m.tone
  }
  return 'sweet'
}

/** Someone else is drafting in this thread (their claim hasn't lapsed). */
export function partnerClaim(job: JobView, selfId: string | null): ThreadClaim | null {
  return job.claim && job.claim.playerId !== selfId ? job.claim : null
}

/**
 * Should the drafting player (re)claim the thread now? Yes if nobody holds it, or if they hold
 * it and it's due a refresh. Never while the partner holds it (that takes an explicit take-over).
 */
export function claimRefreshDue(job: JobView, selfId: string | null, now: number): boolean {
  if (!selfId || job.status !== 'active') return false
  if (!job.claim) return true
  return job.claim.playerId === selfId && now - job.claim.at >= CLAIM_REFRESH_MS
}

export interface SendState {
  ok: boolean
  /** Why Send is off, in words for the player. */
  reason: string | null
}

/** Whether Send works right now, and if not, why. */
export function sendState(args: {
  job: JobView
  selfId: string | null
  burned: boolean
  markName: string
  partnerName: string
  option: ReplyOption | undefined
  draft: Draft
}): SendState {
  const { job, selfId, burned, markName, partnerName, option, draft } = args
  const no = (reason: string): SendState => ({ ok: false, reason })
  if (job.status !== 'active') return no('This conversation is over.')
  if (burned) return no('This persona has been reported and locked.')
  if (job.turn !== 'persona') return no(`Wait for ${markName} to reply.`)
  if (partnerClaim(job, selfId)) return no(`${partnerName} is typing. Take over to send.`)
  if (!option) return no('Pick a reply first.')
  const problems = draftProblems(option, draft)
  if (problems.length) return no(problems[0]!)
  return { ok: true, reason: null }
}

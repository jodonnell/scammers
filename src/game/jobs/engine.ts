// The job engine: pure functions over job data (JobDef) and running state (JobState).
// Generic: nothing here knows about Derek. Scoring follows design.md "Responding to customers":
// on topic, correct facts, persona consistency, tone preferences.

import { FIELDS, factsAbout, getFact, type Fact } from '../../world'
import { factNames, matchesFact, sameValue } from './match'
import type {
  BlankDef,
  ChoiceOption,
  DossierEntry,
  Effects,
  Fills,
  JobDef,
  JobState,
  Mood,
  MoodLines,
  Payment,
  PersonaClaim,
  PersonaEntry,
  PromptDef,
  ReplyTemplate,
  StageDef,
  Tone,
} from './types'

export const METER_MAX = 100

export function clampMeter(n: number): number {
  return Math.max(0, Math.min(METER_MAX, Math.round(n)))
}

export function newJobState(def: JobDef, id: string, now: number): JobState {
  const stage = def.stages[0]!
  return {
    id,
    defId: def.id,
    status: 'active',
    startedAt: now,
    stage: stage.id,
    stageReplies: 0,
    promptId: promptForReplies(stage, 0).id,
    turn: 'persona',
    trust: def.tuning.startTrust,
    suspicion: def.tuning.startSuspicion,
    // A lead that is the mark's own message starts his patience straight away.
    waitingSince: def.startsWaiting ? now : null,
    nudges: 0,
    thread: { messages: [], pending: [], claim: null },
    payments: [],
    timeWaster: false,
    outcome: null,
  }
}

/** A persona's starting sheet: their world facts. */
export function startingPersonaSheet(personaId: string, now: number): PersonaEntry[] {
  return factsAbout(personaId).map((fact) => ({
    id: `start:${fact.id}`,
    persona: personaId,
    field: fact.field,
    value: fact.display,
    source: 'start',
    factId: fact.id,
    at: now,
  }))
}

// ---- Stages and prompts ----

export function getStage(def: JobDef, stageId: string): StageDef | undefined {
  return def.stages.find((s) => s.id === stageId)
}

/** The prompt the mark is on after this many replies in a stage. */
export function promptForReplies(stage: StageDef, replies: number): PromptDef {
  if (replies < stage.prompts.length) return stage.prompts[replies]!
  const filler = stage.filler.length ? stage.filler : stage.prompts
  return filler[(replies - stage.prompts.length) % filler.length]!
}

export function getPrompt(def: JobDef, stageId: string, promptId: string): PromptDef | undefined {
  const stage = getStage(def, stageId)
  return [...(stage?.prompts ?? []), ...(stage?.filler ?? [])].find((p) => p.id === promptId)
}

export function moodOf(def: JobDef, trust: number, suspicion: number): Mood {
  const t = def.tuning
  if (suspicion >= t.wary.suspicionAtLeast) return 'wary'
  if (trust >= t.warm.trustAtLeast && suspicion < t.warm.suspicionBelow) return 'warm'
  return 'neutral'
}

/** Deterministic pick so the same game plays the same way (and tests can rely on it). */
export function pickLine(lines: MoodLines, mood: Mood, seed: number): string {
  const options = lines[mood].length ? lines[mood] : lines.neutral
  return options[Math.abs(seed) % options.length] ?? ''
}

export function fillVars(line: string, vars: Record<string, string> = {}): string {
  return line.replace(/\{(\w+)\}/g, (m, key: string) => vars[key] ?? m)
}

// ---- Reply templates and blanks ----

/** Templates the players can send right now for this stage and prompt. */
export function availableTemplates(def: JobDef, stageId: string, promptId: string) {
  return def.templates.filter(
    (t) => (!t.stages || t.stages.includes(stageId)) && (!t.prompts || t.prompts.includes(promptId))
  )
}

export function getTemplate(def: JobDef, templateId: string): ReplyTemplate | undefined {
  return def.templates.find((t) => t.id === templateId)
}

/** What can go into one blank, for the composer. */
export type BlankChoices =
  | { blank: Extract<BlankDef, { kind: 'mark' }>; entries: DossierEntry[] }
  | { blank: Extract<BlankDef, { kind: 'persona' }>; current: PersonaEntry[] }
  | { blank: Extract<BlankDef, { kind: 'choice' }>; options: ChoiceOption[] }
  | { blank: Extract<BlankDef, { kind: 'amount' }>; min: number; max: number }

export function blankChoices(
  blank: BlankDef,
  dossier: readonly DossierEntry[],
  sheet: readonly PersonaEntry[]
): BlankChoices {
  switch (blank.kind) {
    case 'mark':
      return {
        blank,
        entries: dossier.filter((e) => !e.deletedBy && blank.fields.includes(e.field)),
      }
    case 'persona':
      return { blank, current: sheet.filter((e) => e.field === blank.field) }
    case 'choice':
      return { blank, options: blank.options }
    case 'amount':
      return { blank, min: blank.min, max: blank.max }
  }
}

export function formatAmount(n: number): string {
  return `$${n.toLocaleString('en-US')}`
}

type Resolved =
  | { blank: BlankDef & { kind: 'mark' }; entry: DossierEntry; text: string }
  | { blank: BlankDef & { kind: 'persona' }; value: string; text: string }
  | { blank: BlankDef & { kind: 'choice' }; option: ChoiceOption; text: string }
  | { blank: BlankDef & { kind: 'amount' }; amount: number; text: string }

const MAX_VALUE_LENGTH = 80

/**
 * A dossier value as it reads mid-sentence. Clicked facts are filed with their display text
 * ("Mechanical keyboards"); when the fact itself is a common noun ("mechanical keyboards"), the
 * message uses lower case so Mila doesn't say "I saw Mechanical keyboards on your page".
 * Typed and edited entries go in exactly as typed.
 */
export function inlineEntryValue(entry: DossierEntry): string {
  const fact = entry.source === 'clicked' && entry.factId ? getFact(entry.factId) : undefined
  if (!fact || entry.value !== fact.display || typeof fact.value !== 'string') return entry.value
  const lower = /^\p{Ll}/u.test(fact.value) && /^\p{Lu}\p{Ll}/u.test(entry.value)
  return lower ? entry.value[0]!.toLowerCase() + entry.value.slice(1) : entry.value
}

/** Checks every blank is filled with something allowed. Null if not. */
export function resolveFills(
  template: ReplyTemplate,
  fills: unknown,
  dossier: readonly DossierEntry[]
): Resolved[] | null {
  if (!fills || typeof fills !== 'object') return template.blanks.length ? null : []
  const f = fills as Fills
  const out: Resolved[] = []
  for (const blank of template.blanks) {
    const raw = f[blank.id]
    switch (blank.kind) {
      case 'mark': {
        const entry = dossier.find((e) => e.id === raw)
        if (!entry || entry.deletedBy || !blank.fields.includes(entry.field)) return null
        out.push({ blank, entry, text: inlineEntryValue(entry) })
        break
      }
      case 'persona': {
        if (typeof raw !== 'string') return null
        const value = raw.trim().replace(/\s+/g, ' ')
        if (!value || value.length > MAX_VALUE_LENGTH) return null
        out.push({ blank, value, text: value })
        break
      }
      case 'choice': {
        // A blank with a default (an optional extra) can be left out.
        const id = raw === undefined ? blank.defaultOption : raw
        const option = blank.options.find((o) => o.id === id)
        if (!option) return null
        out.push({ blank, option, text: option.text })
        break
      }
      case 'amount': {
        if (typeof raw !== 'number' || !Number.isInteger(raw)) return null
        if (raw < blank.min || raw > blank.max) return null
        out.push({ blank, amount: raw, text: formatAmount(raw) })
        break
      }
    }
  }
  return out
}

/** The message text a reply would send. Null if a blank is missing or invalid. */
export function renderReply(
  template: ReplyTemplate,
  tone: Tone,
  fills: unknown,
  dossier: readonly DossierEntry[]
): string | null {
  const resolved = resolveFills(template, fills, dossier)
  if (!resolved) return null
  const vars = Object.fromEntries(resolved.map((r) => [r.blank.id, r.text]))
  return fillVars(template.text[tone], vars)
}

// ---- Facts ----

/** The world fact a dossier entry really is, or null if it's wrong. */
export function resolveEntry(entry: DossierEntry, markId: string): Fact | null {
  if (entry.source === 'clicked' && entry.factId) {
    const fact = getFact(entry.factId)
    return fact && fact.subject === markId ? fact : null
  }
  return (
    factsAbout(markId).find((f) => f.field === entry.field && matchesFact(entry.value, f)) ?? null
  )
}

function personaEntryNames(entry: PersonaEntry): string[] {
  const fact = entry.factId ? getFact(entry.factId) : undefined
  return fact ? factNames(fact) : [entry.value]
}

/** Does a persona-sheet entry say this value? Forgiving, and knows a start fact's aliases. */
export function personaEntryMatches(entry: PersonaEntry, value: string): boolean {
  return personaEntryNames(entry).some((n) => sameValue(n, value))
}

// ---- Scoring ----

export interface Flag {
  key: string
  /** Higher wins when picking his reaction. */
  priority: number
  vars?: Record<string, string>
}

export interface ReplyScore {
  trust: number
  suspicion: number
  flags: Flag[]
  /** New persona facts to add to the sheet. */
  adds: PersonaClaim[]
  /** He won't pay on this reply. */
  refuse: boolean
  /** Ask replies. */
  amount?: number
  /** How the amount compares with what's left of his limit. */
  limitBand?: 'ok' | 'over' | 'wayOver'
  method?: string
  story?: string
  /** A side request (to the sender's own account) on top of the ask. */
  side?: number
}

const PRIORITY = {
  refuse: 95,
  contradiction: 90,
  wrongFact: 80,
  effect: 70,
  dislike: 60,
  notYet: 50,
  offTopic: 40,
  like: 30,
  good: 20,
  ok: 10,
}

/** The persona must not say one thing now and another later (single-value fields). */
function checkClaim(
  claim: PersonaClaim,
  sheet: readonly PersonaEntry[],
  adds: PersonaClaim[]
): { contradiction?: { old: string; new: string }; add: boolean } {
  const existing = [
    ...sheet.filter((e) => e.field === claim.field),
    ...adds.filter((a) => a.field === claim.field).map((a) => ({ value: a.value }) as PersonaEntry),
  ]
  const same = existing.some((e) => personaEntryMatches(e, claim.value))
  if (same) return { add: false }
  if (!FIELDS[claim.field].multi && existing.length) {
    return { contradiction: { old: existing[0]!.value, new: claim.value }, add: false }
  }
  return { add: true }
}

export function scoreReply(
  def: JobDef,
  job: JobState,
  template: ReplyTemplate,
  tone: Tone,
  resolved: Resolved[],
  sheet: readonly PersonaEntry[]
): ReplyScore {
  const t = def.tuning
  const stage = getStage(def, job.stage)!
  const prompt = getPrompt(def, job.stage, job.promptId)!
  const score: ReplyScore = { trust: 0, suspicion: 0, flags: [], adds: [], refuse: false }
  let mistakes = 0
  const effect = (e: Effects | undefined) => {
    if (!e) return
    score.trust += e.trust ?? 0
    score.suspicion += e.suspicion ?? 0
    if ((e.suspicion ?? 0) > 0) mistakes++
    if (e.refuse) score.refuse = true
    if (e.reaction) {
      score.flags.push({ key: e.reaction, priority: e.refuse ? PRIORITY.refuse : PRIORITY.effect })
    }
  }

  // On topic?
  if (prompt.onTopic.includes(template.type)) {
    score.trust += t.onTopicTrust
  } else {
    score.suspicion += t.offTopicSuspicion
    mistakes++
    score.flags.push({ key: 'offTopic', priority: PRIORITY.offTopic })
  }

  // Tone.
  score.trust += stage.tonePrefs?.[tone] ?? def.tonePrefs[tone]
  effect(template.effects)

  const claims: PersonaClaim[] = []
  const conflicts: { claim: PersonaClaim; label: string }[] = []
  let liked = false
  // A side request rides on the ask: it counts towards how much she's asking for in total.
  for (const r of resolved) {
    if (r.blank.kind !== 'choice') continue
    const side = (r as Extract<Resolved, { blank: { kind: 'choice' } }>).option.side
    if (side) score.side = (score.side ?? 0) + side
  }

  for (const r of resolved) {
    switch (r.blank.kind) {
      case 'mark': {
        const { entry } = r as Extract<Resolved, { blank: { kind: 'mark' } }>
        const fact = resolveEntry(entry, def.markId)
        if (!fact) {
          score.suspicion += t.wrongFactSuspicion
          mistakes++
          score.flags.push({
            key: 'wrongFact',
            priority: PRIORITY.wrongFact,
            vars: { value: entry.value },
          })
        } else if (def.dislikes.includes(fact.id)) {
          score.suspicion += t.dislikeSuspicion
          mistakes++
          score.flags.push({ key: 'dislike', priority: PRIORITY.dislike })
        } else if (def.likes.includes(fact.id) && !liked) {
          liked = true
          score.trust += t.likeTrust
          score.flags.push({ key: 'like', priority: PRIORITY.like })
        }
        break
      }
      case 'persona': {
        const { value } = r as Extract<Resolved, { blank: { kind: 'persona' } }>
        claims.push({ field: r.blank.field, value })
        break
      }
      case 'choice': {
        const { option } = r as Extract<Resolved, { blank: { kind: 'choice' } }>
        claims.push(...(option.states ?? []))
        for (const c of option.conflicts ?? []) conflicts.push({ claim: c, label: option.label })
        effect(option.effects)
        if (r.blank.id === 'method') score.method = option.id
        if (r.blank.id === 'story') score.story = option.id
        break
      }
      case 'amount': {
        const { amount } = r as Extract<Resolved, { blank: { kind: 'amount' } }>
        score.amount = amount
        const m = def.money
        const left = remainingLimit(def, job)
        const asks = mainPayments(job).length
        if (asks) {
          // Asking again: he's a bit more tired of it every time.
          score.trust -= m.repeatAsk.trust * asks
          score.suspicion += m.repeatAsk.suspicion * asks
          mistakes++
        }
        const total = amount + (score.side ?? 0)
        if (total > left * m.ghostRatio) {
          score.limitBand = 'wayOver'
          mistakes++
        } else if (total > left) {
          score.limitBand = 'over'
          effect({ ...m.tooMuch, refuse: true })
        } else {
          score.limitBand = 'ok'
          const share = Math.max(0, total - m.comfortable) / Math.max(1, m.limit - m.comfortable)
          score.suspicion += Math.round(share * m.limitSuspicion)
          if (share > 0.5) mistakes++
        }
        break
      }
    }
  }

  // Persona consistency.
  for (const claim of claims) {
    const result = checkClaim(claim, sheet, score.adds)
    if (result.contradiction) {
      score.suspicion += t.contradictionSuspicion
      mistakes++
      score.flags.push({
        key: 'contradiction',
        priority: PRIORITY.contradiction,
        vars: result.contradiction,
      })
    } else if (result.add) {
      score.adds.push(claim)
    }
  }
  for (const { claim, label } of conflicts) {
    const hit = sheet.find((e) => e.field === claim.field && personaEntryMatches(e, claim.value))
    if (hit) {
      score.suspicion += t.contradictionSuspicion
      mistakes++
      score.flags.push({
        key: 'contradiction',
        priority: PRIORITY.contradiction,
        vars: { old: hit.value, new: label },
      })
    }
  }

  // Too many replies in a stage that wants to be over (e.g. one excuse too many).
  if (stage.maxReplies !== undefined && job.stageReplies >= stage.maxReplies) {
    effect(stage.overLimit)
  }

  // A reply with a mistake in it earns no trust, however charming the rest of it is.
  if (mistakes > 0) score.trust = Math.min(score.trust, 0)
  if (mistakes === 0) {
    score.suspicion -= t.goodSuspicionDrop
    score.flags.push(
      score.trust >= t.onTopicTrust
        ? { key: 'good', priority: PRIORITY.good }
        : { key: 'ok', priority: PRIORITY.ok }
    )
  }
  return score
}

/** The reaction he leads with: the most important thing about the reply. */
export function topFlag(flags: readonly Flag[]): Flag | undefined {
  return [...flags].sort((a, b) => b.priority - a.priority)[0]
}

/** Payments that answered the persona's ask (not side requests or fraud: those are personal). */
export function mainPayments(job: Pick<JobState, 'payments'>) {
  return job.payments.filter((p) => !p.kind)
}

/** Game time a payment lands in the collector's account (once his "sent it" line has landed). */
export function paymentLandsAt(def: JobDef, payment: Payment): number {
  return payment.landsAt ?? payment.at + def.tuning.replyDelayMs
}

const ROUGH_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
]

/**
 * How a person remembers an amount a while later: "ten grand", "about $750". Deliberately
 * fuzzy (thousands round to the nearest five above $7,500), so a line that uses it is a trace a
 * careful skimmer can hide inside.
 */
export function roughAmount(n: number): string {
  // A bare rounded figure: lines supply their own hedge ("Sent {rough} or so", "the {rough}").
  if (n < 1_000) return formatAmount(Math.max(50, Math.round(n / 50) * 50))
  const k = n >= 7_500 ? Math.round(n / 5_000) * 5 : Math.round(n / 1_000)
  return k <= 20 ? `${ROUGH_WORDS[k]} grand` : `${k} grand`
}

/**
 * Money words for his lines, from what he has sent so far: {lastPaid} (exact), {lastRough},
 * {paidRough} (everything he's sent for her asks). Empty before his first payment.
 */
export function moneyVars(job: Pick<JobState, 'payments'>): Record<string, string> {
  const main = mainPayments(job)
  const last = main.at(-1)
  if (!last) return {}
  const total = main.reduce((sum, p) => sum + p.amount, 0)
  return {
    lastPaid: formatAmount(last.amount),
    lastRough: roughAmount(last.amount),
    paidRough: roughAmount(total),
  }
}

/** What's left of his hidden limit. */
export function remainingLimit(def: JobDef, job: Pick<JobState, 'payments'>): number {
  return Math.max(0, def.money.limit - job.payments.reduce((sum, p) => sum + p.amount, 0))
}

/** What he sends for an ask, from his trust and his mood after reading it. Null: nothing. */
export function payoutFor(
  def: JobDef,
  job: JobState,
  amount: number,
  trust: number,
  mood: Mood = 'neutral'
) {
  const tier = def.money.payoutTiers.find((t) => trust >= t.minTrust)
  if (!tier) return null
  // Big sums round to $50 (nobody sends $11,137); small ones are sent as asked.
  const step = amount >= 1_000 ? 50 : 1
  const payout = Math.min(
    Math.round((amount * tier.multiplier) / step) * step,
    remainingLimit(def, job)
  )
  // Suspicious, he'll still help a little. Not a lot.
  if (mood === 'wary' && payout > def.money.comfortable) {
    return { payout: def.money.comfortable, reaction: def.money.waryReaction }
  }
  return { payout, reaction: tier.reaction }
}

/** Email jobs (and anything else not run through a social persona) don't burn the persona. */
export function burnsPersona(def: JobDef): boolean {
  return (def.channel ?? 'dm') === 'dm'
}

/** How long he waits for a reply in a stage, and how many waits before he gives up (if ever). */
export function patienceFor(def: JobDef, stageId: string) {
  const stage = getStage(def, stageId)
  return {
    ms: stage?.patienceMs ?? def.tuning.patienceMs,
    giveUpAfter: stage?.giveUpAfterNudges ?? def.tuning.giveUpAfterNudges,
  }
}

export const NOT_YET_FLAG: Flag = { key: 'notYet', priority: PRIORITY.notYet }

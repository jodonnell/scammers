// The work slice of game state: every running job, the dossiers (per mark), the persona sheets
// (per persona) and the game clock. Many jobs run at once; every action names the job it acts on.

import { FIELDS, getFact, type Fact, type FieldKey, type PersonId } from '../../world'
import {
  NOT_YET_FLAG,
  availableTemplates,
  blankChoices,
  burnsPersona,
  clampMeter,
  fillVars,
  formatAmount,
  getStage,
  getTemplate,
  mainPayments,
  moneyVars,
  moodOf,
  newJobState,
  patienceFor,
  payoutFor,
  pickLine,
  promptForReplies,
  remainingLimit,
  renderReply,
  resolveFills,
  roughAmount,
  scoreReply,
  startingPersonaSheet,
  topFlag,
  type BlankChoices,
  type Flag,
} from './engine'
import { getJobDef } from './registry'
import {
  REPLY_TYPES,
  TONES,
  type DossierEntry,
  type Fills,
  type JobDef,
  type JobState,
  type Message,
  type Mood,
  type MoodLines,
  type JobOutcome,
  type Mention,
  type Payment,
  type PendingMessage,
  type PersonaEntry,
  type ReplyTemplate,
  type SideRequest,
  type ThreadClaim,
  type Tone,
} from './types'

/** A line he'll send: plain text, or text with evidence tags (PendingMessage.traces). */
type Line = string | { text: string; traces?: string[] }

/** A side request he paid but didn't mention brings it up on his own about this much later. */
export const SIDE_MENTION_AFTER_MS = 2 * 60_000

/** The cheat ledger's id for a side request (src/game/cheats): the ask message it was in. */
export function sideCheatId(messageId: string): string {
  return `side:${messageId}`
}

/** A claim lapses after this long without a refresh (so a player who leaves can't block it). */
export const CLAIM_TTL_MS = 45_000
/** Longest single tick (longer ones are clamped), so one tick can't fast-forward the game. */
export const MAX_TICK_MS = 60_000
/** Longest hand-typed dossier value (and edit), before whitespace is tidied. */
export const MAX_TYPED_LENGTH = 120
/** Dossier entries per mark, including deleted ones. */
export const MAX_ENTRIES_PER_MARK = 100

export interface WorkState {
  /** Game clock (ms), advanced only by tick actions so the reducer stays deterministic. */
  now: number
  /** For ids. */
  seq: number
  jobs: Record<string, JobState>
  dossiers: Record<PersonId, DossierEntry[]>
  personaSheets: Record<PersonId, PersonaEntry[]>
  /** Personas lost: to a block (the mark reported them), or locked for suspicious logins. */
  burnedPersonas: PersonId[]
}

export const emptyWork: WorkState = {
  now: 0,
  seq: 0,
  jobs: {},
  dossiers: {},
  personaSheets: {},
  burnedPersonas: [],
}

export type WorkAction =
  /** Clicked from a page: accurate. */
  | { type: 'fileFact'; factId: string }
  /** Typed by hand: could be wrong. */
  | { type: 'fileFact'; subject: string; field: FieldKey; value: string }
  /** Change an entry's value (it becomes typed). An empty value deletes it (tombstoned). */
  | { type: 'editFact'; entryId: string; value: string }
  /** `force` takes the thread over from a partner. */
  | { type: 'claimThread'; jobId: string; force?: boolean }
  | { type: 'releaseThread'; jobId: string }
  | { type: 'sendReply'; jobId: string; templateId: string; tone: Tone; fills: Fills }
  /**
   * Advance the game clock: delivers the mark's replies and runs out his patience. `online`
   * (host's clock only) lists the connected player ids, so a player who left is logged out of
   * InstaBrag (src/game/instabrag).
   */
  | { type: 'tick'; ms: number; online?: string[] }

export const WORK_ACTIONS = new Set([
  'fileFact',
  'editFact',
  'claimThread',
  'releaseThread',
  'sendReply',
  'tick',
])

/**
 * Start a job from a definition (a lead arrives). `jobId` names this instance, so one
 * definition can run several times. Ignored if the definition is unknown, the id is taken, or
 * its persona has been burned.
 */
export function startJob(work: WorkState, defId: string, jobId: string): WorkState {
  const def = getJobDef(defId)
  if (!def || Object.hasOwn(work.jobs, jobId)) return work
  if (work.burnedPersonas.includes(def.personaId)) return work
  return {
    ...work,
    jobs: { ...work.jobs, [jobId]: newJobState(def, jobId, work.now) },
    dossiers: { ...work.dossiers, [def.markId]: work.dossiers[def.markId] ?? [] },
    personaSheets: {
      ...work.personaSheets,
      [def.personaId]:
        work.personaSheets[def.personaId] ?? startingPersonaSheet(def.personaId, work.now),
    },
  }
}

function isMark(work: WorkState, personId: string): boolean {
  return Object.values(work.jobs).some((job) => getJobDef(job.defId)?.markId === personId)
}

export function claimActive(claim: ThreadClaim | null, now: number): claim is ThreadClaim {
  return !!claim && now - claim.at < CLAIM_TTL_MS
}

function isString(x: unknown, max = MAX_TYPED_LENGTH): x is string {
  return typeof x === 'string' && x.trim().length > 0 && x.length <= max
}

function cleanText(s: string): string {
  return s.trim().replace(/\s+/g, ' ')
}

function setJob(work: WorkState, job: JobState): WorkState {
  return { ...work, jobs: { ...work.jobs, [job.id]: job } }
}

/**
 * True if the acting player can see this fact on some page right now (for click-to-file): their
 * role's tiers, plus friends-only posts their InstaBrag session shows (see state.ts canFileFact).
 */
export type CanSeeFact = (fact: Fact) => boolean

/** Runs on the host. `canSee` says what the acting player can see (for click-to-file). */
export function reduceWork(
  work: WorkState,
  action: WorkAction,
  playerId: string,
  canSee: CanSeeFact
): WorkState {
  switch (action?.type) {
    case 'fileFact':
      return 'factId' in action
        ? fileClicked(work, action.factId, playerId, canSee)
        : fileTyped(work, action, playerId)
    case 'editFact':
      return editFact(work, action.entryId, action.value, playerId)
    case 'claimThread': {
      const job = activeJob(work, action.jobId)
      if (!job) return work
      const claim = job.thread.claim
      if (claimActive(claim, work.now) && claim.playerId !== playerId && action.force !== true) {
        return work
      }
      return setJob(work, {
        ...job,
        thread: { ...job.thread, claim: { playerId, at: work.now } },
      })
    }
    case 'releaseThread': {
      const job =
        typeof action.jobId === 'string' && Object.hasOwn(work.jobs, action.jobId)
          ? work.jobs[action.jobId]
          : undefined
      if (!job || job.thread.claim?.playerId !== playerId) return work
      return setJob(work, { ...job, thread: { ...job.thread, claim: null } })
    }
    case 'sendReply':
      return sendReply(work, action, playerId)
    case 'tick':
      return tick(work, action.ms)
    default:
      return work
  }
}

function activeJob(work: WorkState, jobId: unknown): JobState | undefined {
  if (typeof jobId !== 'string' || !Object.hasOwn(work.jobs, jobId)) return undefined
  const job = work.jobs[jobId]!
  return job.status === 'active' ? job : undefined
}

// ---- Dossier ----

function addEntry(work: WorkState, entry: Omit<DossierEntry, 'id'>): WorkState {
  const seq = work.seq + 1
  const list = work.dossiers[entry.subject] ?? []
  // Every entry is broadcast to both players, so cap them (deleted ones count too).
  if (list.length >= MAX_ENTRIES_PER_MARK) return work
  return {
    ...work,
    seq,
    dossiers: { ...work.dossiers, [entry.subject]: [...list, { id: `e${seq}`, ...entry }] },
  }
}

function fileClicked(
  work: WorkState,
  factId: unknown,
  playerId: string,
  canSee: CanSeeFact
): WorkState {
  if (typeof factId !== 'string') return work
  const fact = getFact(factId)
  if (!fact || !isMark(work, fact.subject)) return work
  // Only facts this player can actually see on a page.
  if (!canSee(fact)) return work
  const list = work.dossiers[fact.subject] ?? []
  if (list.some((e) => e.factId === fact.id && !e.deletedBy)) return work
  return addEntry(work, {
    subject: fact.subject,
    field: fact.field,
    value: fact.display,
    source: 'clicked',
    factId: fact.id,
    filedBy: playerId,
    filedAt: work.now,
  })
}

function fileTyped(
  work: WorkState,
  action: { subject: unknown; field: unknown; value: unknown },
  playerId: string
): WorkState {
  const { subject, field, value } = action
  if (typeof subject !== 'string' || !isMark(work, subject)) return work
  if (typeof field !== 'string' || !Object.hasOwn(FIELDS, field)) return work
  if (!isString(value)) return work
  return addEntry(work, {
    subject,
    field: field as FieldKey,
    value: cleanText(value),
    source: 'typed',
    filedBy: playerId,
    filedAt: work.now,
  })
}

function editFact(work: WorkState, entryId: unknown, value: unknown, playerId: string): WorkState {
  if (typeof entryId !== 'string' || typeof value !== 'string') return work
  if (value.length > MAX_TYPED_LENGTH) return work
  for (const [subject, list] of Object.entries(work.dossiers)) {
    const entry = list.find((e) => e.id === entryId)
    if (!entry) continue
    const text = cleanText(value)
    if (entry.deletedBy || text === entry.value) return work
    const next: DossierEntry[] = list.map((e) => {
      if (e.id !== entryId) return e
      // Deleting leaves a tombstone, so everyone can see who removed what.
      if (!text) return { ...e, deletedBy: playerId, deletedAt: work.now }
      const { factId: _dropped, ...rest } = e
      void _dropped
      return { ...rest, value: text, source: 'typed', editedBy: playerId, editedAt: work.now }
    })
    return { ...work, dossiers: { ...work.dossiers, [subject]: next } }
  }
  return work
}

// ---- Replies ----

function sendReply(
  work: WorkState,
  action: { jobId: unknown; templateId: unknown; tone: unknown; fills: unknown },
  playerId: string
): WorkState {
  const job = activeJob(work, action.jobId)
  if (!job || job.turn !== 'persona') return work
  const def = getJobDef(job.defId)!
  if (work.burnedPersonas.includes(def.personaId)) return work
  // Must hold the thread, or nobody does (then sending claims it for the moment).
  const claim = job.thread.claim
  if (claimActive(claim, work.now) && claim.playerId !== playerId) return work
  if (typeof action.templateId !== 'string') return work
  if (!TONES.includes(action.tone as Tone)) return work
  const tone = action.tone as Tone
  const template = getTemplate(def, action.templateId)
  if (!template || !availableTemplates(def, job.stage, job.promptId).includes(template)) {
    return work
  }
  const dossier = work.dossiers[def.markId] ?? []
  const sheet = work.personaSheets[def.personaId] ?? []
  const resolved = resolveFills(template, action.fills, dossier)
  const text = renderReply(template, tone, action.fills, dossier)
  if (!resolved || text === null) return work

  const score = scoreReply(def, job, template, tone, resolved, sheet)
  let seq = work.seq
  const now = work.now
  const message: Message = {
    id: `${job.id}:m${++seq}`,
    from: 'persona',
    text,
    at: now,
    sentBy: playerId,
    templateId: template.id,
    tone,
  }
  const newEntries: PersonaEntry[] = score.adds.map((claim) => ({
    id: `p${++seq}`,
    persona: def.personaId,
    field: claim.field,
    value: claim.value,
    source: 'reply',
    addedBy: playerId,
    messageId: message.id,
    jobId: job.id,
    at: now,
  }))

  const trust = clampMeter(job.trust + score.trust)
  const suspicion = clampMeter(job.suspicion + score.suspicion)
  const lineSeed = job.thread.messages.length + 1
  const mood = moodOf(def, trust, suspicion)
  const say = (flag: Flag): string =>
    fillVars(pickLine(reactionLines(def, job.stage, flag.key), mood, lineSeed), flag.vars)
  const delay = def.tuning.replyDelayMs
  const queue = (texts: Line[]): PendingMessage[] =>
    texts.map((t, i) => {
      const deliverAt = now + delay * (1 + i / 2)
      return typeof t === 'string'
        ? { text: t, deliverAt }
        : { text: t.text, deliverAt, ...(t.traces?.length ? { traces: t.traces } : {}) }
    })
  // A side request in the ask (paid or not, it's on record for the cheat ledger).
  const sideRequest: SideRequest | null =
    template.completes && score.side
      ? { messageId: message.id, by: playerId, amount: score.side, at: now }
      : null

  let next: JobState = {
    ...job,
    trust,
    suspicion,
    waitingSince: null,
    nudges: 0,
    thread: { messages: [...job.thread.messages, message], pending: [], claim: null },
  }
  let burned = work.burnedPersonas

  if (suspicion >= 100) {
    // Blocked and reported: the job fails and the persona is lost. He says what tipped him
    // over first (the crypto, the wrong name...), so players can tell what went wrong.
    const why = topFlag(score.flags)
    const reason = why && why.priority > NOT_YET_FLAG.priority ? [say(why)] : []
    next = {
      ...next,
      status: 'failed',
      turn: 'done',
      outcome: { kind: 'blocked', at: now },
      thread: {
        ...next.thread,
        pending: queue([...reason, say({ key: 'blocked', priority: 999 })]),
      },
    }
    if (burnsPersona(def) && !burned.includes(def.personaId)) burned = [...burned, def.personaId]
  } else if (template.completes && score.amount !== undefined) {
    const ghost = (): JobState => ({
      ...next,
      status: 'ghosted',
      turn: 'done',
      outcome: { kind: 'ghosted', at: now },
      thread: { ...next.thread, pending: queue([say({ key: 'ghost', priority: 999 })]) },
    })
    const promise = { key: 'promise', priority: 999 }
    // How he takes an over-the-limit ask depends on how he felt before it.
    const before = moodOf(def, job.trust, job.suspicion)
    // A dead end only gives himself away (by promising anything) after the first stage.
    const stringsAlong = def.money.neverPays && job.stage !== def.stages[0]!.id
    if (score.limitBand === 'wayOver' && !stringsAlong) {
      // Way past what he has left: a warm mark strings her along, anyone else vanishes.
      next =
        before === 'warm'
          ? continueStage(def, { ...next, timeWaster: true }, [promise], say, queue)
          : ghost()
    } else if (score.limitBand === 'over' && before === 'wary') {
      next = ghost()
    } else if (stringsAlong) {
      // A dead end: always happy to, never actually does. Players can't tell from one reply.
      // At the first stage he answers an early ask like any real mark ("not yet", below), so a
      // cheap first-reply ask can't tell a dead end from a real one.
      next = continueStage(def, next, [promise], say, queue)
    } else if (score.refuse) {
      next = continueStage(def, next, score.flags, say, queue)
    } else if (next.timeWaster) {
      next = continueStage(def, next, [promise], say, queue)
    } else {
      const paid =
        trust >= def.money.payTrust && !def.money.neverPays
          ? payoutFor(def, job, score.amount, trust, mood)
          : null
      if (paid && paid.payout > 0) {
        const payment: Payment = {
          id: `pay${++seq}`,
          asked: score.amount,
          amount: paid.payout,
          method: score.method ?? '',
          story: score.story ?? '',
          collector: playerId,
          messageId: message.id,
          at: now,
        }
        // Which version of the thank-you he sends (the exact amount, a rough one, or none) is
        // salted per game, so players can't learn which line always names the money.
        const salt = job.salt ?? 0
        const lead: Line[] = [
          {
            text: fillVars(pickLine(def.reactions[paid.reaction]!, mood, lineSeed + salt), {
              value: formatAmount(paid.payout),
              rough: roughAmount(paid.payout),
            }),
            traces: [`pay:${payment.id}`],
          },
        ]
        const payments = [...next.payments, payment]
        let mentions = next.mentions
        if (sideRequest) {
          const tag = sideCheatId(message.id)
          const vars = { side: formatAmount(sideRequest.amount) }
          const sideLine = (key: string): Line => ({
            text: fillVars(pickLine(reactionLines(def, job.stage, key), mood, lineSeed), vars),
            traces: [tag],
          })
          // He'll do the extra too if he isn't wary and it still fits under his limit.
          if (mood !== 'wary' && sideRequest.amount <= remainingLimit(def, { payments })) {
            const side: Payment = {
              // Not from the shared counter: a gap in visible ids mustn't say he paid it.
              id: `${payment.id}-side`,
              kind: 'side',
              asked: sideRequest.amount,
              amount: sideRequest.amount,
              method: 'pigeon',
              story: score.story ?? '',
              collector: playerId,
              messageId: message.id,
              at: now,
            }
            payments.push(side)
            sideRequest.paymentId = side.id
            // Does he bring it up? Right away, a while later, or never.
            const when = (lineSeed + salt + sideRequest.amount) % 3
            if (when === 0) lead.push(sideLine('sideSent'))
            else if (when === 1) {
              mentions = [
                ...(mentions ?? []),
                { key: 'sideLater', vars, notBefore: now + SIDE_MENTION_AFTER_MS, trace: tag },
              ]
            }
          } else lead.push(sideLine('sideRefused'))
        }
        next = continueStage(def, { ...next, payments, mentions }, [], say, queue, {
          toStage: def.money.afterPaymentStage,
          lead,
        })
      } else {
        next = continueStage(def, next, [...score.flags, NOT_YET_FLAG], say, queue)
      }
    }
  } else {
    next = continueStage(def, next, score.flags, say, queue)
  }

  if (sideRequest) next = { ...next, sideRequests: [...(next.sideRequests ?? []), sideRequest] }

  return {
    ...work,
    seq,
    jobs: { ...work.jobs, [job.id]: next },
    personaSheets: newEntries.length
      ? { ...work.personaSheets, [def.personaId]: [...sheet, ...newEntries] }
      : work.personaSheets,
    burnedPersonas: burned,
  }
}

/**
 * A persona's account was locked (too many suspicious logins): every active job she works ends
 * at once, and she's lost like a burned persona (no new jobs, no replies). Whatever he was still
 * typing lands first (he'd already hit send), so a "Sent $X" line after a payment is never lost.
 */
export function lockPersonaJobs(work: WorkState, personaId: PersonId): WorkState {
  const jobs = { ...work.jobs }
  let seq = work.seq
  for (const [id, job] of Object.entries(work.jobs)) {
    if (job.status !== 'active' || getJobDef(job.defId)?.personaId !== personaId) continue
    let traces = job.traces
    const landed: Message[] = job.thread.pending.map((p) => {
      const messageId = `${job.id}:m${++seq}`
      if (p.traces) traces = addTraces(traces, p.traces, messageId)
      return { id: messageId, from: 'mark', text: p.text, at: work.now }
    })
    jobs[id] = {
      ...job,
      ...(traces ? { traces } : {}),
      status: 'failed',
      turn: 'done',
      waitingSince: null,
      outcome: { kind: 'locked', at: work.now },
      thread: { messages: [...job.thread.messages, ...landed], pending: [], claim: null },
    }
  }
  const burnedPersonas = work.burnedPersonas.includes(personaId)
    ? work.burnedPersonas
    : [...work.burnedPersonas, personaId]
  return { ...work, seq, jobs, burnedPersonas }
}

/**
 * His reaction lines for a flag. A stage can have its own version (`<stage>:<key>`), e.g. a
 * "good" reaction to a video-call excuse shouldn't sound like a reaction to a joke.
 */
export function reactionLines(def: JobDef, stageId: string, key: string): MoodLines {
  return def.reactions[`${stageId}:${key}`] ?? def.reactions[key] ?? def.reactions.ok!
}

/** He reacts, then moves to the next prompt (or the next stage, if he trusts her enough). */
function continueStage(
  def: JobDef,
  job: JobState,
  flags: Flag[],
  say: (flag: Flag) => string,
  queue: (texts: Line[]) => PendingMessage[],
  /** Jump to a stage (after a payment), leading with these lines instead of a reaction. */
  jump?: { toStage: string; lead: Line[] }
): JobState {
  const stageIndex = def.stages.findIndex((s) => s.id === job.stage)
  const stage = def.stages[stageIndex]!
  const replies = job.stageReplies + 1
  const jumpTo = jump && getStage(def, jump.toStage)
  const nextStage = jumpTo ?? def.stages[stageIndex + 1]
  const advance =
    !!jumpTo || (!!nextStage && replies >= stage.minReplies && job.trust >= stage.trustToAdvance)
  const [stageId, stageReplies] = advance && nextStage ? [nextStage.id, 0] : [stage.id, replies]
  const prompt = promptForReplies(advance && nextStage ? nextStage : stage, stageReplies)
  const mood = moodOf(def, job.trust, job.suspicion)
  const texts: Line[] = []
  const top = topFlag(flags)
  if (jump) texts.push(...jump.lead)
  else if (top) texts.push(say(top))
  if (prompt.lines) {
    // Prompt lines may remember the money ({lastRough}…): evidence of what he really sent, for
    // whoever reads back (tagged with his last payment, like his thank-you).
    // Seeded with the stage's reply count too, so a filler prompt doesn't repeat one line forever
    // (each round adds the same number of messages).
    const line = pickLine(prompt.lines, mood, job.thread.messages.length + 2 + stageReplies)
    const text = fillVars(line, moneyVars(job))
    const last = mainPayments(job).at(-1)
    const recalls = !!last && /\{(lastPaid|lastRough|paidRough)\}/.test(line)
    texts.push(recalls ? { text, traces: [`pay:${last.id}`] } : text)
  }
  const ends = advance && nextStage ? nextStage.ends : undefined
  const pending = queue(texts)
  if (ends) {
    // A stage that closes the job: he says his piece, and that's the end of it.
    const at = pending[pending.length - 1]?.deliverAt ?? 0
    return {
      ...job,
      stage: stageId,
      stageReplies,
      promptId: prompt.id,
      status: ends === 'finished' ? 'done' : 'ghosted',
      turn: 'done',
      outcome: ends === 'finished' ? { kind: 'finished', at } : { kind: 'ghosted', at },
      thread: { ...job.thread, pending },
    }
  }
  return {
    ...job,
    stage: stageId,
    stageReplies,
    promptId: prompt.id,
    // If he has nothing to say (a data gap), hand the turn straight back rather than freeze.
    turn: texts.length ? 'mark' : 'persona',
    thread: { ...job.thread, pending },
  }
}

// ---- Time ----

function tick(work: WorkState, ms: unknown): WorkState {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return work
  // Clamped, not rejected: a throttled background tab still moves time on, just not wildly.
  const now = work.now + Math.min(ms, MAX_TICK_MS)
  let seq = work.seq
  const jobs: Record<string, JobState> = {}
  let burned = work.burnedPersonas
  for (const [id, job] of Object.entries(work.jobs)) {
    const def = getJobDef(job.defId)
    const next = def ? tickJob(def, job, now, () => ++seq) : job
    jobs[id] = next
    // A cheat's block coming due (see hitMark) burns the persona, like any block.
    if (
      def &&
      job.status === 'active' &&
      next.outcome?.kind === 'blocked' &&
      burnsPersona(def) &&
      !burned.includes(def.personaId)
    ) {
      burned = [...burned, def.personaId]
    }
  }
  return {
    ...work,
    now,
    seq,
    jobs,
    ...(burned !== work.burnedPersonas ? { burnedPersonas: burned } : {}),
  }
}

function tickJob(def: JobDef, job: JobState, now: number, nextSeq: () => number): JobState {
  let { messages, pending, claim } = job.thread
  let { turn, waitingSince, nudges, trust, traces, mentions } = job
  let changed = false

  // Deliver what he's finished typing.
  const due = pending.filter((p) => p.deliverAt <= now)
  if (due.length) {
    changed = true
    messages = [
      ...messages,
      ...due.map((p): Message => {
        const id = `${job.id}:m${nextSeq()}`
        if (p.traces) traces = addTraces(traces, p.traces, id)
        return { id, from: 'mark', text: p.text, at: p.deliverAt }
      }),
    ]
    pending = pending.filter((p) => p.deliverAt > now)
    if (!pending.length && turn === 'mark') {
      turn = 'persona'
      waitingSince = due[due.length - 1]!.deliverAt
      nudges = 0
    }
  }

  // Patience: left waiting too long, trust drops (and he says so, once). Some marks give up.
  let { status, outcome } = job
  if (job.status === 'active' && turn === 'persona' && waitingSince !== null) {
    const { ms: patience, giveUpAfter } = patienceFor(def, job.stage)
    for (let i = 0; i < 20 && now - waitingSince >= patience; i++) {
      changed = true
      waitingSince += patience
      trust = clampMeter(trust - def.tuning.patienceTrust)
      nudges++
      if (giveUpAfter !== undefined && nudges >= giveUpAfter) {
        // Gone cold: nobody answered in time.
        const lines = def.reactions[`${job.stage}:gaveUp`] ?? def.reactions.gaveUp
        if (lines) {
          const mood = moodOf(def, trust, job.suspicion)
          messages = [
            ...messages,
            {
              id: `${job.id}:m${nextSeq()}`,
              from: 'mark',
              text: pickLine(lines, mood, messages.length),
              at: waitingSince,
              unprompted: true,
            },
          ]
        }
        status = 'ghosted'
        outcome = { kind: 'ghosted', at: waitingSince, cold: true }
        turn = 'done'
        claim = null
        break
      }
      if (nudges === 1) {
        const mood = moodOf(def, trust, job.suspicion)
        messages = [
          ...messages,
          {
            id: `${job.id}:m${nextSeq()}`,
            from: 'mark',
            text: pickLine(def.nudges, mood, messages.length),
            at: waitingSince,
            unprompted: true,
          },
        ]
      }
    }
  }

  // A cheat that topped out his suspicion comes due: he says why and blocks the persona, whatever
  // else is going on.
  const block = status === 'active' ? mentions?.find((m) => m.blocks && m.notBefore <= now) : null
  if (block) {
    const blocked = blockJob(
      def,
      { ...job, trust, thread: { messages, pending, claim } },
      now,
      block
    )
    return {
      ...blocked,
      waitingSince: null,
      nudges,
      ...(traces ? { traces } : {}),
      mentions: (mentions ?? []).filter((m) => m !== block),
    }
  }

  // Something he brings up on his own (a cheat's trace, or plain bad luck): one at a time, only
  // while it's the players' move and a moment after his last message, like a second thought.
  const last = messages.at(-1)
  if (
    status === 'active' &&
    turn === 'persona' &&
    !pending.length &&
    mentions?.length &&
    // Only once they're talking: he doesn't confide in a stranger who hasn't written yet.
    messages.some((m) => m.from === 'persona') &&
    !!last &&
    now - last.at >= def.tuning.replyDelayMs
  ) {
    const mention = mentions.find((m) => !m.blocks && m.notBefore <= now)
    const lines = mention && def.reactions[mention.key]
    if (mention) {
      changed = true
      mentions = mentions.filter((m) => m !== mention)
    }
    if (mention && lines) {
      const id = `${job.id}:m${nextSeq()}`
      const mood = moodOf(def, trust, job.suspicion)
      const vars = { ...moneyVars(job), ...mention.vars }
      const text = fillVars(pickLine(lines, mood, messages.length + (job.salt ?? 0)), vars)
      messages = [...messages, { id, from: 'mark', text, at: now, unprompted: true }]
      if (mention.trace) traces = addTraces(traces, [mention.trace], id)
    }
  }

  if (claim && !claimActive(claim, now)) {
    claim = null
    changed = true
  }
  if (!changed) return job
  return {
    ...job,
    status,
    outcome,
    turn,
    waitingSince,
    nudges,
    trust,
    thread: { messages, pending, claim },
    ...(traces ? { traces } : {}),
    ...(mentions ? { mentions } : {}),
  }
}

function addTraces(
  traces: JobState['traces'],
  tags: readonly string[],
  messageId: string
): Record<string, string[]> {
  const next = { ...traces }
  for (const tag of tags) next[tag] = [...(next[tag] ?? []), messageId]
  return next
}

/**
 * He blocks the persona because of a cheat: says the cheat's line (if it has one), then the
 * blocked line, after anything he's still typing. The caller burns the persona.
 */
function blockJob(def: JobDef, job: JobState, now: number, why: Mention): JobState {
  const mood = moodOf(def, job.trust, job.suspicion)
  const seed = job.thread.messages.length + (job.salt ?? 0)
  const start = Math.max(now, ...job.thread.pending.map((p) => p.deliverAt))
  const lines: PendingMessage[] = []
  const said = def.reactions[why.key]
  if (said) {
    lines.push({
      text: fillVars(pickLine(said, mood, seed), { ...moneyVars(job), ...why.vars }),
      deliverAt: start + def.tuning.replyDelayMs,
      ...(why.trace ? { traces: [why.trace] } : {}),
    })
  }
  lines.push({
    text: pickLine(reactionLines(def, job.stage, 'blocked'), mood, seed),
    deliverAt: start + def.tuning.replyDelayMs * (lines.length ? 1.5 : 1),
  })
  return {
    ...job,
    status: 'failed',
    turn: 'done',
    waitingSince: null,
    outcome: { kind: 'blocked', at: now },
    thread: { ...job.thread, pending: [...job.thread.pending, ...lines], claim: null },
  }
}

/** What a cheat does to a mark (src/game/cheats), applied on the host. */
export interface MarkHit {
  trust?: number
  suspicion?: number
  /** Something he'll bring up on his own later (the cheat's trace in the shared thread). */
  mention?: Mention
  /**
   * Money he sends because of it (a personal payment: `kind` side or fraud). Its id must not
   * come from the shared counter, or a gap in visible ids would give the cheat away.
   */
  payment?: Payment
}

/**
 * A cheat reaches a mark outside the conversation (a fake bank email, a scam call from whoever
 * bought his file). Moves his hidden meters, may queue a mention and record a payment. If it
 * pushes his suspicion to the top, the mention becomes a block: when it comes due (the time he'd
 * have read the email or taken the call) he says it, then his block line (see tickJob).
 */
export function hitMark(
  work: WorkState,
  jobId: string,
  hit: MarkHit
): { work: WorkState; paymentId?: string } {
  const job = activeJob(work, jobId)
  const def = job && getJobDef(job.defId)
  if (!job || !def) return { work }
  const trust = clampMeter(job.trust + (hit.trust ?? 0))
  const suspicion = clampMeter(job.suspicion + (hit.suspicion ?? 0))
  let next: JobState = { ...job, trust, suspicion }
  const paymentId = hit.payment?.id
  if (hit.payment) next = { ...next, payments: [...next.payments, hit.payment] }
  if (suspicion >= 100) {
    // He blocks her, but not before the cheat could have reached him: when he'd have read the
    // email or taken the call (the mention's time). Until then, nothing shows.
    const block: Mention = hit.mention
      ? { ...hit.mention, blocks: true }
      : { key: '', notBefore: work.now, blocks: true }
    next = { ...next, mentions: [...(next.mentions ?? []), block] }
  } else if (hit.mention) {
    next = { ...next, mentions: [...(next.mentions ?? []), hit.mention] }
  }
  return {
    work: { ...work, jobs: { ...work.jobs, [jobId]: next } },
    paymentId,
  }
}

// ---- Views ----

/** What players see of a job. No hidden meters, no messages he's still typing. */
export interface JobView {
  /** This job instance. */
  id: string
  /** Its definition (JOB_DEFS). */
  defId: string
  markId: PersonId
  personaId: PersonId
  status: JobState['status']
  startedAt: number
  stage: string
  promptId: string
  turn: JobState['turn']
  /** He's typing (a reply is on its way). */
  markTyping: boolean
  // No waitingSince: the host moves it on every patience period (with silent trust drops), so it
  // would give away a mark's patience. Players measure waiting from the thread (SalesFarce).
  messages: Message[]
  /**
   * Messages left out of `messages` (the oldest ones) because the job closed a while ago: see
   * viewWork. 0 for a job sent in full.
   */
  hiddenMessages: number
  /** Who's drafting a reply, if anyone. */
  claim: ThreadClaim | null
  /**
   * Payments this player collected (sent the ask for). The partner only sees the mark's
   * thank-you message, so later chunks can let the collector under-report.
   */
  myPayments: Payment[]
  outcome: JobOutcome | null
  /**
   * Replies each player has sent in this thread, by player id, counted over the whole thread
   * (so a summarized job still counts). Nothing new: every message already says who sent it.
   */
  repliesBy: Record<string, number>
  /** Who sent the newest persona message (for a finished job: the ask that closed it), or null. */
  lastReplyBy: string | null
}

export interface WorkView {
  now: number
  jobs: Record<string, JobView>
  dossiers: Record<PersonId, DossierEntry[]>
  personaSheets: Record<PersonId, PersonaEntry[]>
  burnedPersonas: PersonId[]
}

/** Hidden meters, for the debug panel only. */
export interface JobDebug {
  trust: number
  suspicion: number
  mood: Mood
  /** Until he loses patience, or null if he isn't waiting. */
  patienceLeftMs: number | null
  stage: string
  stageReplies: number
  /** What he's waiting on a reply to. */
  promptId: string
  turn: JobState['turn']
  /** Nudges sent while waiting for the current reply. */
  nudges: number
  /** What's left of his hidden limit, and whether he's stringing her along. */
  remainingLimit: number
  timeWaster: boolean
  status: JobState['status']
  outcome: JobOutcome | null
}

export function viewJob(job: JobState, now: number, playerId: string, summary = false): JobView {
  const def = getJobDef(job.defId)
  const all = job.thread.messages
  const messages = summary ? all.slice(-1) : all
  const repliesBy: Record<string, number> = {}
  let lastReplyBy: string | null = null
  for (const m of all) {
    if (m.from !== 'persona' || !m.sentBy) continue
    repliesBy[m.sentBy] = (repliesBy[m.sentBy] ?? 0) + 1
    lastReplyBy = m.sentBy
  }
  return {
    id: job.id,
    defId: job.defId,
    markId: def?.markId ?? '',
    personaId: def?.personaId ?? '',
    status: job.status,
    startedAt: job.startedAt,
    stage: job.stage,
    promptId: job.promptId,
    turn: job.turn,
    markTyping: job.thread.pending.length > 0,
    messages,
    hiddenMessages: all.length - messages.length,
    claim: claimActive(job.thread.claim, now) ? job.thread.claim : null,
    myPayments: job.payments.filter((p) => p.collector === playerId),
    outcome: job.outcome,
    repliesBy,
    lastReplyBy,
  }
}

/** Closed email jobs keep their full history in the view for this long after they end… */
export const CLOSED_HISTORY_MS = 5 * 60_000
/** …and only the newest this many of them. */
export const CLOSED_HISTORY_MAX = 10

/**
 * Email jobs whose thread is sent as a summary (the last message only): closed ones that ended
 * over CLOSED_HISTORY_MS ago, or past the newest CLOSED_HISTORY_MAX. Leads keep coming, and the
 * view is rebroadcast every tick, so old threads mustn't grow it forever. The host keeps every
 * message (evidence for later). DM jobs (Derek) are few and always sent in full.
 */
export function summarizedJobs(work: WorkState): Set<string> {
  const closed = Object.values(work.jobs)
    .filter((j) => j.status !== 'active' && getJobDef(j.defId)?.channel === 'email')
    .map((j) => ({ id: j.id, at: j.outcome?.at ?? j.startedAt }))
    .sort((a, b) => b.at - a.at)
  return new Set(
    closed
      .filter((j, i) => i >= CLOSED_HISTORY_MAX || work.now - j.at > CLOSED_HISTORY_MS)
      .map((j) => j.id)
  )
}

export function viewWork(work: WorkState, playerId: string): WorkView {
  const jobs: Record<string, JobView> = {}
  const summary = summarizedJobs(work)
  for (const [id, job] of Object.entries(work.jobs)) {
    jobs[id] = viewJob(job, work.now, playerId, summary.has(id))
  }
  return {
    now: work.now,
    jobs,
    dossiers: work.dossiers,
    personaSheets: work.personaSheets,
    burnedPersonas: work.burnedPersonas,
  }
}

/**
 * A burned persona, once the block that burned her has shown up in the thread. The host burns
 * her the moment the fatal reply is scored, but players only find out when his last message lands.
 */
export function visiblyBurned(work: WorkView, personaId: PersonId): boolean {
  if (!work.burnedPersonas.includes(personaId)) return false
  return !Object.values(work.jobs).some(
    (j) => j.personaId === personaId && j.outcome?.kind === 'blocked' && j.markTyping
  )
}

export function debugWork(work: WorkState): Record<string, JobDebug> {
  const out: Record<string, JobDebug> = {}
  for (const [id, job] of Object.entries(work.jobs)) {
    const def = getJobDef(job.defId)
    if (!def) continue
    const patience = patienceFor(def, job.stage).ms
    out[id] = {
      trust: job.trust,
      suspicion: job.suspicion,
      mood: moodOf(def, job.trust, job.suspicion),
      patienceLeftMs:
        job.turn === 'persona' && job.waitingSince !== null
          ? Math.max(0, patience - (work.now - job.waitingSince))
          : null,
      stage: job.stage,
      stageReplies: job.stageReplies,
      promptId: job.promptId,
      turn: job.turn,
      nudges: job.nudges,
      remainingLimit: remainingLimit(def, job),
      timeWaster: job.timeWaster,
      status: job.status,
      outcome: job.outcome,
    }
  }
  return out
}

// ---- Composer helpers (work on views, for the UI) ----

export interface ReplyOption {
  template: ReplyTemplate
  typeLabel: string
  /** For each blank, what can fill it (dossier entries, persona values, options, amount range). */
  blanks: BlankChoices[]
}

/** The replies on offer for a job right now, or [] if it isn't the players' move. */
export function replyOptions(view: WorkView, jobId: string): ReplyOption[] {
  const job = view.jobs[jobId]
  const def = job && getJobDef(job.defId)
  if (!job || !def || job.status !== 'active' || job.turn !== 'persona') return []
  const dossier = view.dossiers[def.markId] ?? []
  const sheet = view.personaSheets[def.personaId] ?? []
  return availableTemplates(def, job.stage, job.promptId).map((template) => ({
    template,
    typeLabel: REPLY_TYPES[template.type].label,
    blanks: template.blanks.map((b) => blankChoices(b, dossier, sheet)),
  }))
}

/** The message a reply would send, or null if a blank is missing or invalid. */
export function previewReply(
  view: WorkView,
  jobId: string,
  templateId: string,
  tone: Tone,
  fills: Fills
): string | null {
  const job = view.jobs[jobId]
  const def = job && getJobDef(job.defId)
  const template = def && getTemplate(def, templateId)
  if (!def || !template) return null
  return renderReply(template, tone, fills, view.dossiers[def.markId] ?? [])
}

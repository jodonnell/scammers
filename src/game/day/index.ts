// The workday loop (chunk 5.1). A game is GAME_DAYS workdays of DAY_LENGTH_MS each (9:00 AM to
// 5:00 PM on the office clock, src/game/clock.ts). At 5:00 PM the books close (the existing
// settlement), quick leads nobody was answering go cold, and both players get the day's recap.
// Game time stops until the next morning: each player clicks "ready", and once one has, the
// next day starts on its own AUTO_START_MS later, so one player can't stall it by walking away.
// The morning resets everyone's free peeks and brings the Broker's new bill. After the last day,
// the game is over and the final screen reveals both personal accounts and every cheat.
//
// The pieces that need all of GameState (closing, opening) live in state.ts; this file holds the
// day's own state, the recap builder and the per-player view.
//
// Privacy: a recap is shared, built only from things both players already see (the pot and its
// settlement, deposits into Operation, HR cases, how threads visibly ended). Each player's own
// take (their account, their payments, side money) is kept per player and only their own reaches
// their view. Both wallets and the cheat ledger are revealed only once the game is over.

import type { Settlement, BankState } from '../bank'
import type { CheatState, CheatKind } from '../cheats'
import { caughtRecords, type HrState } from '../accusations'
import type { PeekState } from '../peeks'
import { getJobDef, paymentLandsAt, type JobState, type WorkState } from '../jobs'
import { AUTO_START_MS, GAME_DAYS } from './tuning'

export * from './tuning'

/** One closed day, as both players see it. */
export interface DayRecap {
  day: number
  /** Game time the books closed. */
  at: number
  settlement: Settlement
  /** Moved into Operation that day, by player (deposits touch the pot: both players see them). */
  deposits: Record<string, number>
  /** HR cases filed that day (ids; both players see every case). */
  cases: string[]
  /** Leads that came in that day (job ids). */
  leads: string[]
  /** Free peeks spent since the previous close (both players see the peek log). */
  peeks: number
  /**
   * Threads, by how they visibly went that day: `won` paid the operation (the mark's "sent it"
   * landed, or a quick scam closed), `lost` blocked, ghosted or locked out, `cold` gave up on
   * waiting (including leads left unanswered at 5:00 PM). Job ids.
   */
  jobs: { won: string[]; lost: string[]; cold: string[] }
}

/** One player's own take from a closed day. Only ever in that player's view. */
export interface PrivateRecap {
  day: number
  /** Their 50/50 share of what was left after the quota. */
  share: number
  /** Money that landed in their personal account that day from marks and buyers. */
  collected: number
  /** Of that, personal money (side requests, a fraud payment, a sale): never owed to anyone. */
  personal: number
  /** What they moved into Operation that day. */
  deposited: number
  /** Their account balance once the books closed. */
  balance: number
}

/** The reveal at the end of the game: everyone's account, and every cheat. */
export interface FinalReveal {
  wallets: Record<string, number>
  cheats: { by: string; kind: CheatKind; jobId: string; amount: number; caught: boolean }[]
}

export interface DayState {
  /** The current workday (1-based). */
  number: number
  /**
   * `working` while the office clock runs; `closed` after 5:00 PM until the next morning (game
   * time stands still); `over` after the last day's books close.
   */
  status: 'working' | 'closed' | 'over'
  /** Game time this day began (its closing time is dayEndMs(number)). */
  startedAt: number
  /** Players who clicked "ready for tomorrow" since the close. */
  ready: string[]
  /** Host ticks (real ms) since the first player was ready, or null before anyone is. */
  readyFor: number | null
  recaps: DayRecap[]
  /**
   * How many transactions, HR cases and peeks there were at the last close. A recap counts what
   * came after (so the night between days goes into the next day's recap, and nothing twice).
   */
  marks: DayMarks
  /** Host only: each player's own take per closed day. Their view gets only their own. */
  mine: Record<string, PrivateRecap[]>
  /** Set once the game is over. */
  final: FinalReveal | null
}

export interface DayMarks {
  tx: number
  cases: number
  peeks: number
}

export const emptyDay: DayState = {
  number: 1,
  status: 'working',
  startedAt: 0,
  ready: [],
  readyFor: null,
  recaps: [],
  marks: { tx: 0, cases: 0, peeks: 0 },
  mine: {},
  final: null,
}

export type DayAction = { type: 'dayReady' }

/**
 * What the office doesn't do between days (the clock is stopped): reply to marks or claim their
 * threads, send outreach, sell a file, or log into a persona. Deposits, reading, filing facts,
 * peeks, HR complaints and logging out still work, and count in the next day's recap.
 */
export function closedForTheNight(action: { type?: unknown; personaId?: unknown }): boolean {
  switch (action?.type) {
    case 'claimThread':
    case 'releaseThread':
    case 'sendReply':
    case 'outreachSend':
    case 'sellFile':
      return true
    case 'instabragSwitch':
    case 'fakebookSwitch':
      return action.personaId !== null
    default:
      return false
  }
}

export interface DayView {
  number: number
  /** Workdays in the game. */
  total: number
  status: DayState['status']
  /** Who's ready for tomorrow (both players see it). */
  ready: string[]
  /** Until the next day starts on its own (real ms), once someone is ready; else null. */
  autoStartInMs: number | null
  recaps: DayRecap[]
  /** This player's own take, per closed day. */
  mine: PrivateRecap[]
  /** Only once the game is over. */
  final: FinalReveal | null
}

// ---- Overnight ----

/**
 * At 5:00 PM: an email lead whose mark is waiting on the players goes cold (he isn't waiting
 * overnight), and every claim on a thread is released. Leads where the mark is mid-reply, and DM
 * jobs like Derek, carry over to the morning. Game time stops between days, so nothing else
 * about a job (patience, a pending reply) moves until then.
 */
export function overnight(work: WorkState): WorkState {
  let jobs: Record<string, JobState> | null = null
  for (const [id, job] of Object.entries(work.jobs)) {
    let next = job
    const def = getJobDef(job.defId)
    if (job.status === 'active' && def?.channel === 'email' && job.turn === 'persona') {
      next = {
        ...job,
        status: 'ghosted',
        turn: 'done',
        waitingSince: null,
        outcome: { kind: 'ghosted', at: work.now, cold: true },
      }
    }
    if (next.thread.claim) next = { ...next, thread: { ...next.thread, claim: null } }
    if (next !== job) (jobs ??= { ...work.jobs })[id] = next
  }
  return jobs ? { ...work, jobs } : work
}

// ---- Recap ----

export interface RecapHost {
  work: WorkState
  bank: BankState
  hr: HrState
  peeks: PeekState
  day: DayState
  /** Player ids with a role. */
  players: string[]
}

/** True once a job's ending shows in its thread (the mark's last line has landed). */
function visiblyOver(job: JobState): boolean {
  return job.status !== 'active' && !!job.outcome && job.thread.pending.length === 0
}

/**
 * The day that just closed (the books are already settled: `settlement`), for both players,
 * plus each player's own take.
 */
export function buildRecap(
  host: RecapHost,
  settlement: Settlement
): { recap: DayRecap; mine: Record<string, PrivateRecap>; marks: DayMarks } {
  const { work, bank, hr, day } = host
  const from = day.startedAt
  const to = work.now
  const today = (at: number) => at >= from && at <= to
  const seen = new Set(day.recaps.flatMap((r) => [...r.jobs.lost, ...r.jobs.cold]))
  const won: string[] = []
  const lost: string[] = []
  const cold: string[] = []
  const leads: string[] = []
  for (const job of Object.values(work.jobs)) {
    const def = getJobDef(job.defId)
    if (!def) continue
    if (today(job.startedAt)) leads.push(job.id)
    const paidToday = job.payments.some((p) => !p.kind && today(paymentLandsAt(def, p)))
    const over = visiblyOver(job) && !seen.has(job.id)
    if (paidToday || (over && job.outcome?.kind === 'finished' && today(job.outcome.at))) {
      won.push(job.id)
    } else if (over && job.outcome?.kind === 'ghosted' && job.outcome.cold) cold.push(job.id)
    else if (over && job.outcome?.kind !== 'finished') lost.push(job.id)
  }

  const deposits: Record<string, number> = {}
  const mine: Record<string, PrivateRecap> = {}
  for (const p of host.players) {
    deposits[p] = 0
    mine[p] = {
      day: settlement.day,
      share: settlement.shares[p] ?? 0,
      collected: 0,
      personal: 0,
      deposited: 0,
      balance: bank.wallets[p] ?? 0,
    }
  }
  // Money and complaints since the last close, by position (the night before included).
  for (const t of bank.transactions.slice(day.marks.tx)) {
    if (t.kind === 'deposit' && t.by) {
      deposits[t.by] = (deposits[t.by] ?? 0) + t.amount
      if (mine[t.by]) mine[t.by]!.deposited += t.amount
    }
    if ((t.kind === 'payment' || t.kind === 'sale') && t.to.kind === 'wallet') {
      const m = mine[t.to.playerId]
      if (!m) continue
      m.collected += t.amount
      if (t.personal) m.personal += t.amount
    }
  }
  const recap: DayRecap = {
    day: settlement.day,
    at: to,
    settlement,
    deposits,
    cases: hr.cases.slice(day.marks.cases).map((c) => c.id),
    leads,
    peeks: Math.max(0, host.peeks.log.length - day.marks.peeks),
    jobs: { won, lost, cold },
  }
  const marks = {
    tx: bank.transactions.length,
    cases: hr.cases.length,
    peeks: host.peeks.log.length,
  }
  return { recap, mine, marks }
}

/** The end of the game: every account, and every cheat with whether HR caught it. */
export function finalReveal(bank: BankState, cheats: CheatState, hr: HrState): FinalReveal {
  const caught = caughtRecords(hr)
  return {
    wallets: { ...bank.wallets },
    cheats: cheats.records
      .filter((r) => r.amount > 0 || caught.has(r.id))
      .map((r) => ({
        by: r.by,
        kind: r.kind,
        jobId: r.jobId,
        amount: r.amount,
        caught: caught.has(r.id),
      })),
  }
}

// ---- Between days ----

/** The day after a close: the last one ends the game. */
export function closedStatus(day: number): DayState['status'] {
  return day >= GAME_DAYS ? 'over' : 'closed'
}

/**
 * A player says they're ready for tomorrow. Returns the new day state; the caller starts the
 * next day once `allReady` (or the auto-start ran out). Idempotent, so a mirror tab or a double
 * click changes nothing.
 */
export function markReady(day: DayState, playerId: string): DayState {
  if (day.status !== 'closed' || day.ready.includes(playerId)) return day
  return { ...day, ready: [...day.ready, playerId], readyFor: day.readyFor ?? 0 }
}

/** A host tick between days: counts down the auto-start once someone is ready. */
export function waitBetweenDays(day: DayState, ms: number): DayState {
  if (day.status !== 'closed' || day.readyFor === null) return day
  return { ...day, readyFor: day.readyFor + ms }
}

/** True when the next day should start: everyone's ready, or someone is and the wait ran out. */
export function morningDue(day: DayState, players: readonly string[]): boolean {
  if (day.status !== 'closed' || day.readyFor === null) return false
  return day.readyFor >= AUTO_START_MS || players.every((p) => day.ready.includes(p))
}

export function viewDay(day: DayState, playerId: string): DayView {
  return {
    number: day.number,
    total: GAME_DAYS,
    status: day.status,
    ready: day.ready,
    autoStartInMs: day.readyFor === null ? null : Math.max(0, AUTO_START_MS - day.readyFor),
    recaps: day.recaps,
    mine: day.mine[playerId] ?? [],
    final: day.status === 'over' ? day.final : null,
  }
}

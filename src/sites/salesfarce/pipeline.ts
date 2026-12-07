// SalesFarce's numbers, kept out of the components so they can be tested on their own. Built
// only from the player's own GameView, and only from parts both players already see:
//
// - Jobs: statuses, who sent each reply (every message says), when things happened. Outcomes
//   show only once the mark's last line has landed (visibleOutcome), never stage names, hidden
//   meters, limits or whether a lead is a dead end.
// - Money: the Operation pot, the quota and settlements, and deposits into Operation (each one
//   touches the pot, so both players see it). The partner's personal account and incoming
//   payments are never in this player's view; "your take" uses only this player's own.

import { caseRecord } from '../../game/accusations'
import type { BankView, Settlement } from '../../game/bank'
import { getJobDef, paymentLandsAt, type JobView } from '../../game/jobs'
import type { GameView } from '../../game/state'
import { visibleOutcome } from '../commotion/workspace'
import { getPerson } from '../../world'

// ---- Pipeline ----

export type StageId = 'yourMove' | 'inProgress' | 'newLead' | 'waiting' | 'won' | 'lost' | 'cold'

export interface StageInfo {
  id: StageId
  label: string
  blurb: string
  closed: boolean
}

/** Pipeline stages in the order the page lists them: what needs you first. */
export const STAGES: readonly StageInfo[] = [
  {
    id: 'yourMove',
    label: 'Your Move',
    blurb: 'They wrote back. Nobody’s on it. Every second is a second.',
    closed: false,
  },
  {
    id: 'newLead',
    label: 'New Leads',
    blurb: 'Fresh opportunities nobody has touched. Somebody touch them.',
    closed: false,
  },
  {
    id: 'inProgress',
    label: 'In Progress',
    blurb: 'A rep is drafting a reply right now.',
    closed: false,
  },
  {
    id: 'waiting',
    label: 'Waiting on Mark',
    blurb: 'Ball’s in their court. Refreshing won’t help. You’ll refresh anyway.',
    closed: false,
  },
  {
    id: 'won',
    label: 'Closed Won',
    blurb: 'Money moved. Somebody ring the bell.',
    closed: true,
  },
  {
    id: 'lost',
    label: 'Closed Lost',
    blurb: 'Blocked, ghosted or locked out. Learnings were had.',
    closed: true,
  },
  {
    id: 'cold',
    label: 'Went Cold',
    blurb: 'Nobody answered in time, so they stopped asking.',
    closed: true,
  },
]

export function stageInfo(id: StageId): StageInfo {
  return STAGES.find((s) => s.id === id)!
}

/** Where a job sits in the pipeline, as far as the thread has shown. */
export function stageOf(job: JobView): StageId {
  switch (visibleOutcome(job)) {
    case 'finished':
      return 'won'
    case 'cold':
      return 'cold'
    case 'blocked':
    case 'ghosted':
    case 'locked':
      return 'lost'
  }
  if (job.markTyping || job.turn !== 'persona') return 'waiting'
  if (job.claim) return 'inProgress'
  return totalReplies(job) === 0 ? 'newLead' : 'yourMove'
}

/** Why a lost job was lost, as the thread showed it. */
export function lostReason(job: JobView): string | null {
  switch (visibleOutcome(job)) {
    case 'blocked':
      return 'Blocked us'
    case 'ghosted':
      return 'Ghosted'
    case 'locked':
      return 'Account locked'
    default:
      return null
  }
}

export function totalReplies(job: JobView): number {
  return Object.values(job.repliesBy).reduce((a, b) => a + b, 0)
}

export interface Opportunity {
  job: JobView
  stage: StageId
  markName: string
  /** The lead email's subject: what the deal is called. */
  title: string
  channel: 'email' | 'dm'
  /** Who the players write as: the persona, or the scam's business alias. */
  writingAs: string
  /** The newest message in the thread, if any. */
  last: { at: number; by: { kind: 'mark' } | { kind: 'rep'; playerId: string } } | null
  /** Deposited into Operation for this job (deposits that named one of its payments). */
  deposited: number
  /** Closed jobs: when the mark's last line landed. */
  closedAt: number | null
  /**
   * Waiting on the players (Your Move, New Leads): since his newest message landed, or since the
   * lead arrived for an email mark whose first email isn't in the thread. Only what the thread
   * shows, so it never reveals his patience. Null otherwise.
   */
  waitingFrom: number | null
}

export function opportunities(view: Pick<GameView, 'work' | 'bank'>): Opportunity[] {
  return Object.values(view.work.jobs).map((job) => {
    const def = getJobDef(job.defId)
    const stage = stageOf(job)
    const lastMsg = job.messages.at(-1)
    const last = lastMsg
      ? {
          at: lastMsg.at,
          by:
            lastMsg.from === 'mark'
              ? ({ kind: 'mark' } as const)
              : ({ kind: 'rep', playerId: lastMsg.sentBy ?? '' } as const),
        }
      : null
    const closed = stageInfo(stage).closed
    let waitingFrom: number | null = null
    if (stage === 'yourMove' || stage === 'newLead') {
      // It's the players' turn, so the newest message is his.
      if (lastMsg) waitingFrom = lastMsg.at
      else if (def?.startsWaiting) waitingFrom = job.startedAt
    }
    return {
      job,
      stage,
      markName: getPerson(job.markId)?.name ?? 'Unknown prospect',
      title: def?.lead.subject ?? 'Untitled opportunity',
      channel: def?.channel === 'email' ? 'email' : 'dm',
      writingAs: def?.alias?.name ?? getPerson(job.personaId)?.name ?? 'the persona',
      last,
      deposited: view.bank.deposits.byJob[job.id] ?? 0,
      closedAt: closed ? (last?.at ?? job.outcome?.at ?? job.startedAt) : null,
      waitingFrom,
    }
  })
}

/**
 * Opportunities by stage. Open stages: longest-waiting first (who's been left hanging). Closed
 * stages: most recently closed first.
 */
export function groupPipeline(opps: readonly Opportunity[]): Record<StageId, Opportunity[]> {
  const out = Object.fromEntries(STAGES.map((s) => [s.id, [] as Opportunity[]])) as Record<
    StageId,
    Opportunity[]
  >
  for (const o of opps) out[o.stage].push(o)
  for (const s of STAGES) {
    out[s.id].sort((a, b) =>
      s.closed
        ? (b.closedAt ?? 0) - (a.closedAt ?? 0)
        : (a.waitingFrom ?? a.last?.at ?? a.job.startedAt) -
          (b.waitingFrom ?? b.last?.at ?? b.job.startedAt)
    )
  }
  return out
}

// ---- Stats ----

export interface RepStats {
  playerId: string
  /** Replies sent, across every thread. */
  replies: number
  /** Closed Won jobs whose winning ask this rep sent. */
  won: number
  /** Deposited into Operation (shared: every deposit touches the pot). */
  deposited: number
  deposits: number
  /** HR complaints this rep filed that were upheld, and dismissed (chunk 4.4). */
  complaintsWon: number
  complaintsLost: number
}

/** Per-rep numbers for the leaderboard, in the order given. */
export function repStats(
  view: Pick<GameView, 'work' | 'bank'> & Partial<Pick<GameView, 'hr'>>,
  playerIds: readonly string[]
): RepStats[] {
  const jobs = Object.values(view.work.jobs)
  return playerIds.map((playerId) => {
    const hr = caseRecord(view.hr?.cases ?? [], playerId)
    return {
      playerId,
      complaintsWon: hr.won,
      complaintsLost: hr.lost,
      replies: jobs.reduce((sum, j) => sum + (j.repliesBy[playerId] ?? 0), 0),
      won: jobs.filter((j) => stageOf(j) === 'won' && j.lastReplyBy === playerId).length,
      deposited: view.bank.deposits.byPlayer[playerId]?.total ?? 0,
      deposits: view.bank.deposits.byPlayer[playerId]?.count ?? 0,
    }
  })
}

export interface TeamStats {
  open: number
  won: number
  lost: number
  cold: number
  /** Won ÷ (won + lost + cold), or null before anything has closed. */
  winRate: number | null
  /** Average from the lead arriving to the Closed Won line landing, or null. */
  avgCloseMs: number | null
  /** Longest a thread has been waiting on a reply right now, or null. */
  longestWaitMs: number | null
}

export function teamStats(view: Pick<GameView, 'work' | 'bank'>): TeamStats {
  const opps = opportunities(view)
  const count = (s: StageId) => opps.filter((o) => o.stage === s).length
  const won = opps.filter((o) => o.stage === 'won')
  const closed = opps.filter((o) => stageInfo(o.stage).closed).length
  const waits = opps.flatMap((o) => (o.waitingFrom === null ? [] : [view.work.now - o.waitingFrom]))
  return {
    open: opps.length - closed,
    won: won.length,
    lost: count('lost'),
    cold: count('cold'),
    winRate: closed ? won.length / closed : null,
    avgCloseMs: won.length
      ? won.reduce((sum, o) => sum + ((o.closedAt ?? 0) - o.job.startedAt), 0) / won.length
      : null,
    longestWaitMs: waits.length ? Math.max(...waits) : null,
  }
}

// ---- Money ----

export interface QuotaProgress {
  pot: number
  /** Today's quota plus debt carried in. */
  owed: number
  quota: number
  debt: number
  /** 0–100. */
  pct: number
  /** Until the books close, or null once they have (until 5.1 adds more days). */
  closesInMs: number | null
  closesAt: number | null
  last: Settlement | null
}

export function quotaProgress(bank: BankView, now: number): QuotaProgress {
  const owed = bank.quota + bank.debt
  return {
    pot: bank.pot,
    owed,
    quota: bank.quota,
    debt: bank.debt,
    pct: owed > 0 ? Math.min(100, Math.round((bank.pot / owed) * 100)) : 100,
    closesInMs: bank.closesAt === null ? null : Math.max(0, bank.closesAt - now),
    closesAt: bank.closesAt,
    last: bank.settlements.at(-1) ?? null,
  }
}

export interface MyTake {
  /** What marks have sent to your own account (once their "sent it" line has landed). */
  collected: number
  /** What you moved into Operation. */
  deposited: number
  /** Your profit shares from closed days. */
  shares: number
  /** Your personal account balance right now. */
  balance: number
}

/** This player's own money. Only ever their own: the partner's isn't in the view. */
export function myTake(view: Pick<GameView, 'work' | 'bank'>, selfId: string | null): MyTake {
  let collected = 0
  for (const job of Object.values(view.work.jobs)) {
    const def = getJobDef(job.defId)
    for (const p of job.myPayments) {
      if (def && view.work.now >= paymentLandsAt(def, p)) collected += Math.round(p.amount)
    }
  }
  const shares = selfId
    ? view.bank.settlements.reduce((sum, s) => sum + (s.shares[selfId] ?? 0), 0)
    : 0
  return {
    collected,
    deposited: selfId ? (view.bank.deposits.byPlayer[selfId]?.total ?? 0) : 0,
    shares,
    balance: view.bank.wallet ?? 0,
  }
}

// ---- Formatting ----

/** "2h 05m", "4m 10s", "12s". */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  if (h) return `${h}h ${pad(m)}m`
  if (m) return `${m}m ${pad(s % 60)}s`
  return `${s}s`
}

/** Motivational banners, one per few game minutes. */
export const BANNERS: readonly string[] = [
  'Every “no” is just a “yes” that hasn’t been emotionally prepared yet.',
  'Leave no lonely heart unmonetized.',
  'There is no “I” in team. There is, however, an “I” in “wire it today.”',
  'Ask not what your mark can do for you. Ask for a specific dollar amount.',
  'Trust is earned. Then it’s spent. That’s the business model.',
  'Smile when you type. They can’t tell, but you’ll know.',
  'The quota doesn’t care about your feelings. Neither does the Broker.',
  'Be the persona you wish to see in the world.',
  'Somewhere a man named Gary is ready to believe. Find Gary.',
  'Synergy is when two people lie in the same direction.',
]

export function bannerFor(now: number): string {
  return BANNERS[Math.floor(now / 180_000) % BANNERS.length]!
}

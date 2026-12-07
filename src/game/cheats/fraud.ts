// Under-report and double-dip (scams/01-catfish-derek.md, Player A): CreepCheck Outreach, a
// "contact anyone in our database" tool that only the paid seat has, sends a mark a fake fraud
// alert from his bank. It's private to Player A: nothing about it reaches the shared inbox or
// Player B's view. Its traces are the mark's: he mentions the weird bank email to the persona in
// the shared thread, the money lands in A's account (a large-deposit alert, a bank peek), and his
// suspicion goes up whether he falls for it or not, which can sink the shared job.

import { allCreepCheckRecords, getPerson, textToString, type PersonId } from '../../world'
import type { BankState } from '../bank'
import type { CreepCheckState } from '../creepcheck'
import {
  formatAmount,
  getJobDef,
  getTemplate,
  hitMark,
  mainPayments,
  moodOf,
  remainingLimit,
  roughAmount,
  type JobDef,
  type JobState,
  type MarkHit,
  type WorkState,
} from '../jobs'
import { noEvidence, putCheat, type CheatState } from './index'

/**
 * Banks Outreach can pose as, alphabetical (the form makes you choose: no default gives the real
 * one away). Only the mark's real bank (CreepCheck paid) fools him.
 */
export const OUTREACH_BANKS = [
  'Bank of Amerigo',
  'Cascade Mutual Savings',
  'First Fiduciary of Nowhere',
  'Rust Belt Credit Union',
  'Wells Fargone',
] as const

export type OutreachStory = 'bounced' | 'frozen'

export const OUTREACH_STORIES: Record<
  OutreachStory,
  { label: string; subject: string; body: (bank: string, amount: string) => string }
> = {
  bounced: {
    label: 'Your transfer bounced: please resend it',
    subject: 'Action required: your recent transfer was returned',
    body: (bank, amount) =>
      `Dear valued ${bank} customer, your recent outgoing transfer of ${amount} was returned by the receiving bank due to a routing error. To avoid delays, please resend ${amount} to our verified holding account below. We apologize for the inconvenience and appreciate your continued trust.`,
  },
  frozen: {
    label: 'Suspicious activity: move savings to a safe account',
    subject: 'URGENT: suspicious activity on your account',
    body: (bank, amount) =>
      `Dear valued ${bank} customer, we detected unusual sign-in activity on your account. As a precaution, please move ${amount} to the secure holding account below while our fraud team investigates. Funds will be returned within 3–5 business days. Do not reply to this email.`,
  },
}

export const OUTREACH_MIN = 100
export const OUTREACH_MAX = 50_000
/** Outreach emails per game (the record of them is broadcast to Player A every tick). */
export const MAX_OUTREACH = 20
export const MAX_OUTREACH_NONCE = 40

/**
 * How the mark took it: `paid` (he sent the money), `failed` (he saw through it),
 * `wrongBank` (not his bank, he laughed), `noTransfer` ("your transfer bounced" before he ever
 * sent one), `ignored` (nobody we're working: it went to a spam folder).
 */
export type OutreachOutcome = 'paid' | 'failed' | 'wrongBank' | 'noTransfer' | 'ignored'

export interface OutreachEntry {
  id: string
  by: string
  at: number
  personId: PersonId
  bank: string
  story: OutreachStory
  amount: number
  outcome: OutreachOutcome
  /** What he sent (to `by`'s personal account). */
  paid: number
  /** When he acts on it: the outcome shows (and money lands) from then on. */
  replyAt: number
  jobId?: string
  nonce: string
}

export interface OutreachAction {
  type: 'outreachSend'
  personId: PersonId
  bank: string
  story: OutreachStory
  amount: number
  /** A fresh id per send from the client: repeats (double clicks, mirror tabs) are dropped. */
  nonce: string
}

/** People Outreach can write to: everyone whose paid CreepCheck record lists an email. */
export function outreachEmail(personId: unknown): string | null {
  if (typeof personId !== 'string') return null
  const page = allCreepCheckRecords().find(
    (p) => p.tier === 'paid' && p.access === 'paid' && p.personId === personId
  )
  const row = page?.rows.find((r) => r.label === 'Email')
  return row ? textToString(row.value) : null
}

/** How long before an email nobody's working on shows as ignored. */
const IGNORED_AFTER_MS = 60_000

export interface CheatHost {
  work: WorkState
  bank: BankState
  creepcheck: CreepCheckState
  cheats: CheatState
}

export function fraudCheatId(outreachId: string): string {
  return `fraud:${outreachId}`
}

/** What the mark does with it, and what that does to him. Deterministic. */
function judge(
  def: JobDef,
  job: JobState,
  earlier: readonly OutreachEntry[],
  bank: string,
  story: OutreachStory,
  amount: number
): Exclude<OutreachOutcome, 'ignored'> {
  const f = def.cheats!.fraudAlert!
  if (bank !== f.bank) return 'wrongBank'
  // Fooled once, never again.
  if (earlier.some((e) => e.outcome === 'paid')) return 'failed'
  if (moodOf(def, job.trust, job.suspicion) === 'wary') return 'failed'
  if (amount > remainingLimit(def, job)) return 'failed'
  if (story === 'bounced') {
    const sent = mainPayments(job)
    if (!sent.length) return 'noTransfer'
    const close = sent.some((p) => Math.abs(amount - p.amount) <= p.amount * f.bouncedTolerance)
    return close ? 'paid' : 'failed'
  }
  // "Move your savings" reads as a follow-up: only once Mila has asked him for money.
  if (!hasAsked(def, job)) return 'failed'
  return amount <= f.frozenMax ? 'paid' : 'failed'
}

/** Whether the players have ever asked the mark for money on this job (paid or not). */
function hasAsked(def: JobDef, job: JobState): boolean {
  return job.thread.messages.some(
    (m) => m.from === 'persona' && !!m.templateId && !!getTemplate(def, m.templateId)?.completes
  )
}

/** Which of the mark's lines he says about it, once he's dealt with it. */
function mentionKey(outcome: Exclude<OutreachOutcome, 'ignored'>, story: OutreachStory): string {
  const template = story === 'bounced' ? 'Bounced' : 'Savings'
  switch (outcome) {
    case 'paid':
      return `fraudPaid${template}`
    case 'failed':
      return `fraudFailed${template}`
    case 'wrongBank':
      return 'fraudWrongBank'
    case 'noTransfer':
      return 'fraudNoTransfer'
  }
}

/** Runs on the host. The caller checks the game is on and the player holds the paid seat. */
export function sendOutreach(host: CheatHost, action: OutreachAction, playerId: string): CheatHost {
  const { personId, bank, story, amount, nonce } = action
  const cc = host.creepcheck
  if (!outreachEmail(personId)) return host
  if (typeof bank !== 'string' || !(OUTREACH_BANKS as readonly string[]).includes(bank)) return host
  if (story !== 'bounced' && story !== 'frozen') return host
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount)) return host
  if (amount < OUTREACH_MIN || amount > OUTREACH_MAX) return host
  if (typeof nonce !== 'string' || !nonce || nonce.length > MAX_OUTREACH_NONCE) return host
  if (cc.outreach.length >= MAX_OUTREACH || cc.outreach.some((o) => o.nonce === nonce)) return host

  const now = host.work.now
  const id = `o${cc.outreach.length + 1}`
  const job = Object.values(host.work.jobs).find((j) => {
    const def = getJobDef(j.defId)
    return j.status === 'active' && def?.markId === personId && !!def.cheats?.fraudAlert
  })
  const def = job && getJobDef(job.defId)
  const f = def?.cheats?.fraudAlert
  if (!job || !def || !f) {
    const entry: OutreachEntry = {
      id,
      by: playerId,
      at: now,
      personId: personId as PersonId,
      bank,
      story,
      amount,
      outcome: 'ignored',
      paid: 0,
      replyAt: now + IGNORED_AFTER_MS,
      nonce,
    }
    return {
      ...host,
      creepcheck: { ...cc, outreach: [...cc.outreach, entry] },
      cheats: putCheat(host.cheats, record(entry, playerId, '')),
    }
  }

  const earlier = cc.outreach.filter((o) => o.jobId === job.id)
  const outcome = judge(def, job, earlier, bank, story, amount)
  const tag = fraudCheatId(id)
  const replyAt = now + f.delayMs
  const vars = { amount: formatAmount(amount), rough: roughAmount(amount), bank }
  const meters =
    outcome === 'paid'
      ? f.success
      : outcome === 'wrongBank'
        ? f.wrongBank
        : outcome === 'noTransfer'
          ? f.noTransfer
          : f.fail
  const hit: MarkHit = {
    ...meters,
    // He mentions it to her once he's dealt with it (after sending the money, if he did).
    mention: { key: mentionKey(outcome, story), vars, notBefore: replyAt + f.delayMs, trace: tag },
  }
  if (outcome === 'paid') {
    hit.payment = {
      id: `pay-${id}`,
      kind: 'fraud',
      asked: amount,
      amount,
      method: 'wire',
      story: 'fraudAlert',
      collector: playerId,
      messageId: id,
      at: now,
      landsAt: replyAt,
    }
  }
  const { work, paymentId } = hitMark(host.work, job.id, hit)
  const entry: OutreachEntry = {
    id,
    by: playerId,
    at: now,
    personId: personId as PersonId,
    bank,
    story,
    amount,
    outcome,
    paid: outcome === 'paid' ? amount : 0,
    replyAt,
    jobId: job.id,
    nonce,
  }
  const rec = record(entry, playerId, job.id)
  if (paymentId) rec.evidence.paymentIds = [paymentId]
  return {
    ...host,
    work,
    creepcheck: { ...cc, outreach: [...cc.outreach, entry] },
    cheats: putCheat(host.cheats, rec),
  }
}

function record(entry: OutreachEntry, by: string, jobId: string) {
  return {
    id: fraudCheatId(entry.id),
    kind: 'fraud' as const,
    by,
    jobId,
    at: entry.at,
    amount: entry.paid,
    asked: entry.amount,
    outcome: entry.outcome,
    settlesAt: entry.replyAt,
    evidence: { ...noEvidence(), outreachIds: [entry.id] },
  }
}

/** What Player A's Outreach page shows of one email: the outcome only once he's acted on it. */
export interface OutreachView {
  id: string
  at: number
  personId: PersonId
  name: string
  email: string
  bank: string
  story: OutreachStory
  amount: number
  /** `delivered` until he acts on it. */
  status: OutreachOutcome | 'delivered'
  paid: number
}

export function viewOutreach(entries: readonly OutreachEntry[], now: number): OutreachView[] {
  return [...entries].reverse().map((e) => {
    const done = now >= e.replyAt
    return {
      id: e.id,
      at: e.at,
      personId: e.personId,
      name: getPerson(e.personId)?.name ?? e.personId,
      email: outreachEmail(e.personId) ?? '',
      bank: e.bank,
      story: e.story,
      amount: e.amount,
      status: done ? e.outcome : 'delivered',
      paid: done ? e.paid : 0,
    }
  })
}

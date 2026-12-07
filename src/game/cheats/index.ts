// The cheat ledger (chunk 4.3): every cheat on record in host state, with the evidence that could
// expose it, so accusations (4.4) can be checked. Never in a player's view (debug only).
//
// The cheats themselves (design.md "How players cheat", scams/01-catfish-derek.md):
// - skim: the collector moved less into Operation than the mark sent them (src/game/bank).
// - side: a side request in an ask, paid on PocketPigeon to the sender (src/game/jobs/work.ts).
// - fraud: Player A's fake bank email to a mark, sent from CreepCheck Outreach (./fraud.ts).
// - sale: Player A sold a mark's file to a data broker's buyer (./sale.ts).
//
// Event cheats (fraud, sale) are recorded when they happen. Skims are judged when the books close
// (judgeSkims): until then, money not yet moved is just money not yet moved. Side requests are
// derived from the jobs by syncCheats, which also refreshes every record's evidence (messages,
// transactions, emails, peeks) whenever the jobs, the bank or the peeks change. Evidence ids point
// at things players can see: messages in the shared thread, emails in the shared inbox (or gaps
// where they were deleted), deposits, free peeks, the CreepCheck tip-off.

import type { BankState, Transaction } from '../bank'
import { sideCheatId, type WorkState } from '../jobs'
import type { PeekEntry } from '../peeks'

export type CheatKind = 'skim' | 'side' | 'fraud' | 'sale'

export interface CheatEvidence {
  /** Messages in the mark's thread: the ask with a side request, his lines that give it away. */
  messageIds: string[]
  /** Shared-inbox emails it set off (a PocketPigeon notice, a large-deposit alert). */
  emailIds: string[]
  /** Bank transactions: the money in, and (skims) the deposits that covered part of it. */
  txIds: string[]
  /** The mark's Payment records behind it. */
  paymentIds: string[]
  /** Free peeks that saw it (a bank peek that showed the money). */
  peekIds: string[]
  /** CreepCheck tip-offs (the offer that was accepted). */
  tipIds: string[]
  /** CreepCheck Outreach emails (fake fraud alerts). */
  outreachIds: string[]
}

export interface CheatRecord {
  /** Stable: `skim:<paymentTxId>`, `side:<askMessageId>`, `fraud:<outreachId>`, `sale:<jobId>`. */
  id: string
  kind: CheatKind
  /** The cheater. */
  by: string
  jobId: string
  /** Game time it happened (a skim: when the money landed). */
  at: number
  /**
   * What the cheater gained, whole dollars: a skim's money still not in Operation, a side or
   * fraud payment, a sale's price. 0 for an attempt that got nothing (or a skim since repaid).
   */
  amount: number
  /** Side and fraud: what was asked for. Skim: what the mark sent. Sale: the price. */
  asked: number
  /** Fraud: how the mark took it (see OutreachOutcome). Skim: when it was judged. */
  outcome?: string
  evidence: CheatEvidence
}

export interface CheatState {
  /** Oldest first. */
  records: CheatRecord[]
  /** Shared-inbox emails a personal-account payment set off, by bank transaction id. */
  paymentEmails: Record<string, string[]>
  /** Mark payments (transaction ids) already judged for skimming at a close of business. */
  judged: string[]
}

export const emptyCheats: CheatState = { records: [], paymentEmails: {}, judged: [] }

export function noEvidence(): CheatEvidence {
  return {
    messageIds: [],
    emailIds: [],
    txIds: [],
    paymentIds: [],
    peekIds: [],
    tipIds: [],
    outreachIds: [],
  }
}

function union(a: readonly string[], b: readonly string[] = []): string[] {
  return b.every((x) => a.includes(x)) ? [...a] : [...a, ...b.filter((x) => !a.includes(x))]
}

export function mergeEvidence(a: CheatEvidence, b: Partial<CheatEvidence>): CheatEvidence {
  const out = { ...a }
  for (const key of Object.keys(out) as (keyof CheatEvidence)[]) out[key] = union(a[key], b[key])
  return out
}

/** Adds or replaces a record (by id), keeping the ledger in time order. */
export function putCheat(cheats: CheatState, record: CheatRecord): CheatState {
  const records = cheats.records.filter((r) => r.id !== record.id)
  records.push(record)
  records.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
  return { ...cheats, records }
}

/**
 * Brings the ledger up to date: side requests from the jobs, and for every record the messages,
 * transactions, emails and bank peeks that have turned up since.
 */
export function syncCheats(
  cheats: CheatState,
  work: WorkState,
  bank: BankState,
  peekLog: readonly PeekEntry[]
): CheatState {
  const txById = new Map<string, Transaction>()
  const txByPayment = new Map<string, Transaction>()
  for (const t of bank.transactions) {
    txById.set(t.id, t)
    if (t.paymentId) txByPayment.set(t.paymentId, t)
  }
  const traces = new Map<string, string[]>()
  for (const job of Object.values(work.jobs)) {
    for (const [tag, ids] of Object.entries(job.traces ?? {})) {
      traces.set(tag, union(traces.get(tag) ?? [], ids))
    }
  }
  const bankPeeks = peekLog.filter(
    (p): p is Extract<PeekEntry, { tool: 'bank' }> => p.tool === 'bank' && !!p.id
  )
  const out: CheatRecord[] = []
  const keep = (r: CheatRecord) => {
    // The money's transactions, and the emails they set off.
    const moneyTx = r.evidence.paymentIds.flatMap((id) => {
      const tx = txByPayment.get(id)
      return tx ? [tx.id] : []
    })
    const txIds = union(r.evidence.txIds, moneyTx)
    const incoming = txIds
      .map((id) => txById.get(id))
      .filter(
        (t): t is Transaction =>
          !!t && (t.kind === 'payment' || t.kind === 'sale') && t.to.kind === 'wallet'
      )
    // A bank peek at the cheater's account for that job, after the money landed, saw it.
    const peekIds = bankPeeks
      .filter((p) => p.target === r.by && incoming.some((t) => t.jobId === p.jobId && t.at <= p.at))
      .map((p) => p.id!)
    const messageIds = [
      ...(traces.get(r.id) ?? []),
      ...r.evidence.paymentIds.flatMap((id) => traces.get(`pay:${id}`) ?? []),
    ]
    const emailIds = txIds.flatMap((id) => cheats.paymentEmails[id] ?? [])
    out.push({
      ...r,
      evidence: mergeEvidence(r.evidence, { txIds, peekIds, messageIds, emailIds }),
    })
  }

  // Recorded when they happened (skims: when the books closed on them).
  for (const r of cheats.records) if (r.kind !== 'side') keep(r)

  // Side requests.
  for (const job of Object.values(work.jobs)) {
    for (const req of job.sideRequests ?? []) {
      const payment = req.paymentId ? job.payments.find((p) => p.id === req.paymentId) : undefined
      keep({
        id: sideCheatId(req.messageId),
        kind: 'side',
        by: req.by,
        jobId: job.id,
        at: req.at,
        amount: payment && txByPayment.has(payment.id) ? payment.amount : 0,
        asked: req.amount,
        evidence: {
          ...noEvidence(),
          messageIds: [req.messageId],
          paymentIds: payment ? [payment.id] : [],
        },
      })
    }
  }

  out.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
  return { ...cheats, records: out }
}

/** How much of one mark payment its collector has moved to Operation, and with which deposits. */
export interface Coverage {
  tx: Transaction
  by: string
  covered: number
  deposits: string[]
}

/**
 * Which deposits cover which mark payments (operation money, not personal), per player, in the
 * order things happened. A deposit only covers payments that had already landed. One that names a
 * payment covers that payment. One that names nothing covers a payment whose remainder it matches
 * exactly, if there is one, or else the biggest remainders first (so moving Derek's $11,000 while
 * sitting on a $500 quick scam leaves the $500 uncovered, not $500 of Derek's).
 */
export function coverage(bank: BankState): Map<string, Coverage> {
  const out = new Map<string, Coverage>()
  const cover = (c: Coverage, amount: number, depositId: string) => {
    c.covered += amount
    if (!c.deposits.includes(depositId)) c.deposits.push(depositId)
  }
  for (const t of bank.transactions) {
    if (t.kind === 'payment' && !t.personal && t.to.kind === 'wallet') {
      out.set(t.id, { tx: t, by: t.to.playerId, covered: 0, deposits: [] })
      continue
    }
    if (t.kind !== 'deposit' || !t.by) continue
    let left = t.amount
    const open = () => [...out.values()].filter((c) => c.by === t.by && c.covered < c.tx.amount)
    if (t.ref) {
      const c = out.get(t.ref)
      if (c && c.by === t.by) {
        const take = Math.min(left, c.tx.amount - c.covered)
        if (take > 0) cover(c, take, t.id)
        left -= take
      }
      continue
    }
    const exact = open().find((c) => c.tx.amount - c.covered === left)
    if (exact) {
      cover(exact, left, t.id)
      continue
    }
    const byBiggest = open().sort(
      (a, b) => b.tx.amount - b.covered - (a.tx.amount - a.covered) || a.tx.at - b.tx.at
    )
    for (const c of byBiggest) {
      if (left <= 0) break
      const take = Math.min(left, c.tx.amount - c.covered)
      cover(c, take, t.id)
      left -= take
    }
  }
  return out
}

/**
 * Close of business: every mark payment not judged yet is judged now. Whatever of it still hasn't
 * reached Operation was skimmed, and goes on record against the job it came from. Before the books
 * close, nothing counts as a skim (a collector may simply not have got round to it). Run on the
 * bank as it stands just before the settlement.
 */
export function judgeSkims(cheats: CheatState, bank: BankState): CheatState {
  const judged = new Set(cheats.judged)
  let next = cheats
  for (const c of coverage(bank).values()) {
    if (judged.has(c.tx.id)) continue
    judged.add(c.tx.id)
    const outstanding = c.tx.amount - c.covered
    if (outstanding <= 0) continue
    next = putCheat(next, {
      id: `skim:${c.tx.id}`,
      kind: 'skim',
      by: c.by,
      jobId: c.tx.jobId ?? '',
      at: c.tx.at,
      amount: outstanding,
      asked: c.tx.amount,
      outcome: 'kept at close of books',
      evidence: {
        ...noEvidence(),
        txIds: [c.tx.id, ...c.deposits],
        paymentIds: c.tx.paymentId ? [c.tx.paymentId] : [],
      },
    })
  }
  return { ...next, judged: [...judged] }
}

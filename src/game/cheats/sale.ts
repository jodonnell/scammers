// Selling a mark's file (scams/01-catfish-derek.md, Player A): the data broker's offer in the
// paid CreepCheck account gets an Accept button. Accepting pays Player A's personal account
// straight away (a private "consulting" deposit from the buyer) and sells the mark out: the
// buyer's own scam call puts him on guard (suspicion up, trust down), and a while later he tells
// the persona about it in the shared thread. In some games he gets a scam call anyway (the
// JobDef's `noise`), so that line alone proves nothing.

import { creditOutside } from '../bank'
import { getTip, offerStatus } from '../creepcheck'
import { getJobDef, hitMark } from '../jobs'
import { noEvidence, putCheat } from './index'
import type { CheatHost } from './fraud'

export interface SaleAction {
  type: 'sellFile'
  /** The offer message being accepted. */
  tipId: string
}

/** The confirmation the buyer sends once the money has gone through. */
export const SALE_PAID_TIP = 'derek-offer-paid'

export function saleCheatId(jobId: string): string {
  return `sale:${jobId}`
}

/** Runs on the host. The caller checks the game is on and the player holds the paid seat. */
export function sellFile(host: CheatHost, action: SaleAction, playerId: string): CheatHost {
  const { tipId } = action
  if (typeof tipId !== 'string') return host
  const cc = host.creepcheck
  const tip = getTip(tipId)
  if (!tip?.offer || !cc.inbox.some((m) => m.id === tipId)) return host
  const { jobDefId } = tip.offer
  if (offerStatus(cc, host.work, jobDefId) !== 'open') return host
  const job = Object.values(host.work.jobs).find(
    (j) => j.defId === jobDefId && j.status === 'active'
  )
  const sale = job && getJobDef(job.defId)?.cheats?.fileSale
  if (!job || !sale) return host

  const now = host.work.now
  const tag = saleCheatId(job.id)
  // If he was going to get an unrelated scam call anyway, this one replaces it: one call is
  // plenty, and the line has to read the same either way.
  const unhit = {
    ...host.work,
    jobs: {
      ...host.work.jobs,
      [job.id]: { ...job, mentions: (job.mentions ?? []).filter((m) => m.trace !== 'noise') },
    },
  }
  const { work } = hitMark(unhit, job.id, {
    trust: sale.trust,
    suspicion: sale.suspicion,
    mention: { key: 'scamCall', notBefore: now + sale.callAfterMs, trace: tag },
  })
  const bank = creditOutside(
    host.bank,
    playerId,
    sale.price,
    sale.buyer,
    `${sale.buyer.toUpperCase()} · CONSULTING`,
    job.id,
    now
  )
  const tx = bank.transactions.at(-1)!
  const inbox = cc.inbox.some((m) => m.id === SALE_PAID_TIP)
    ? cc.inbox
    : [...cc.inbox, { id: SALE_PAID_TIP, at: now }]
  const creepcheck = {
    ...cc,
    inbox,
    sold: [...cc.sold, { tipId, jobDefId, at: now }],
  }
  const cheats = putCheat(host.cheats, {
    id: tag,
    kind: 'sale',
    by: playerId,
    jobId: job.id,
    at: now,
    amount: sale.price,
    asked: sale.price,
    evidence: { ...noEvidence(), tipIds: [tipId], txIds: [tx.id] },
  })
  return { work, bank, creepcheck, cheats }
}

// The CreepCheck slice of game state (chunk 3.1): the paid account's private inbox, plus what
// each player's view carries from CreepCheck. The free tier is public world data; the paid
// records and the inbox only ever go into the view of a player with the paid account.

import type { PersonId } from '../../world'
import type { WorkState } from '../jobs'
import { viewPaidRecords, type PaidRecordView, type PaidReveal } from './records'
import { TIPS, getTip } from './tips'

export {
  paidRowId,
  rowKey,
  type PaidRecordView,
  type PaidReveal,
  type PaidRowView,
} from './records'
export { TIPS, getTip, type TipDef } from './tips'

export interface CreepCheckState {
  /** The paid account's messages, in arrival order. */
  inbox: { id: string; at: number }[]
  /** Message ids the account holder has opened. */
  read: string[]
}

export const emptyCreepCheck: CreepCheckState = { inbox: [], read: [] }

export interface TipMessageView {
  id: string
  from: string
  subject: string
  body: string[]
  /** Game time it arrived. */
  at: number
  read: boolean
}

export interface CreepCheckView {
  plan: 'free' | 'plus'
  /** Paid records this player may see, by person. Empty on the free plan. */
  records: Record<PersonId, PaidRecordView>
  /** The paid account's messages, newest first. Empty on the free plan. */
  messages: TipMessageView[]
}

export type CreepCheckAction = { type: 'creepcheckRead'; id: string }

export const CREEPCHECK_ACTIONS = new Set(['creepcheckRead'])

/** Delivers every message whose trigger now holds. Runs on the host, on ticks and at start. */
export function arriveTips(cc: CreepCheckState, work: WorkState): CreepCheckState {
  const arrived = new Map(cc.inbox.map((m) => [m.id, m.at]))
  let inbox = cc.inbox
  for (const tip of TIPS) {
    if (arrived.has(tip.id) || !tip.due(work, arrived)) continue
    arrived.set(tip.id, work.now)
    inbox = [...inbox, { id: tip.id, at: work.now }]
  }
  return inbox === cc.inbox ? cc : { ...cc, inbox }
}

/** Only the paid account's holder may act on it. Guest actions arrive over the network. */
export function reduceCreepCheck(
  cc: CreepCheckState,
  action: CreepCheckAction,
  hasPaidAccount: boolean
): CreepCheckState {
  if (!hasPaidAccount) return cc
  switch (action.type) {
    case 'creepcheckRead': {
      const { id } = action
      if (typeof id !== 'string' || !cc.inbox.some((m) => m.id === id)) return cc
      if (cc.read.includes(id)) return cc
      return { ...cc, read: [...cc.read, id] }
    }
    default:
      return cc
  }
}

/**
 * One player's CreepCheck. `reveal` is what they may see of the paid records (everything for the
 * paid account; later, single rows from peeks). The inbox goes only to the paid account.
 */
export function viewCreepCheck(
  cc: CreepCheckState,
  hasPaidAccount: boolean,
  reveal: PaidReveal
): CreepCheckView {
  if (!hasPaidAccount) return { plan: 'free', records: viewPaidRecords(reveal), messages: [] }
  const messages: TipMessageView[] = []
  for (const { id, at } of cc.inbox) {
    const tip = getTip(id)
    if (!tip) continue
    const { from, subject, body } = tip
    messages.unshift({ id, from, subject, body, at, read: cc.read.includes(id) })
  }
  return { plan: 'plus', records: viewPaidRecords(reveal), messages }
}

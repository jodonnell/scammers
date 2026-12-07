// A conversation's one-line status ("Your move", "Chief is typing…"), shared by InstaBrag DMs
// and GeeMale threads. Built only from the player's view (no hidden meters), and outcomes only
// show once the mark's last message has landed.

import type { JobView, Message } from '../../game/jobs'
import { getPerson } from '../../world'
import { partnerClaim } from './draft'

export function lastMessage(job: JobView): Message | undefined {
  return job.messages[job.messages.length - 1]
}

export function firstName(personId: string): string {
  return getPerson(personId)?.name.split(' ')[0] ?? 'Someone'
}

export type ThreadStatus =
  | 'blocked'
  | 'locked'
  | 'ghosted'
  | 'cold'
  | 'finished'
  | 'markTyping'
  | 'partnerTyping'
  | 'youTyping'
  | 'yourMove'
  | 'waiting'

export function threadStatus(job: JobView, selfId: string | null): ThreadStatus {
  if (job.markTyping) return 'markTyping'
  if (job.outcome?.kind === 'blocked') return 'blocked'
  if (job.outcome?.kind === 'locked') return 'locked'
  if (job.outcome?.kind === 'finished') return 'finished'
  if (job.outcome?.kind === 'ghosted' && job.outcome.cold) return 'cold'
  if (job.outcome?.kind === 'ghosted' || job.status !== 'active') return 'ghosted'
  if (partnerClaim(job, selfId)) return 'partnerTyping'
  if (job.claim) return 'youTyping'
  return job.turn === 'persona' ? 'yourMove' : 'waiting'
}

/** "Chief is typing…" etc., for inbox lists and thread headers. */
export function statusText(status: ThreadStatus, markName: string, partnerName: string): string {
  switch (status) {
    case 'blocked':
      return `${markName} blocked you`
    case 'locked':
      return 'Account locked'
    case 'ghosted':
      return `${markName} stopped replying`
    case 'cold':
      return `${markName} gave up waiting`
    case 'finished':
      return 'Done'
    case 'markTyping':
      return `${markName} is typing…`
    case 'partnerTyping':
      return `${partnerName} is typing…`
    case 'youTyping':
      return 'You’re replying'
    case 'yourMove':
      return 'Your move'
    case 'waiting':
      return `Waiting on ${markName}`
  }
}

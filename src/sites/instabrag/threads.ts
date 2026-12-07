// The DM inbox as InstaBrag shows it: which jobs are persona DM threads, and a one-line status
// for each. Built only from the player's view (no hidden meters).

import type { JobView, Message, WorkView } from '../../game/jobs'
import { getPerson } from '../../world'
import { partnerClaim } from './draft'

/** Jobs worked through a persona's InstaBrag DMs, most recent activity first. */
export function dmJobs(work: WorkView): JobView[] {
  return Object.values(work.jobs)
    .filter((job) => !!getPerson(job.personaId)?.handles.instabrag)
    .sort((a, b) => lastActivity(b) - lastActivity(a) || a.id.localeCompare(b.id))
}

function lastActivity(job: JobView): number {
  return job.messages[job.messages.length - 1]?.at ?? job.startedAt
}

export function lastMessage(job: JobView): Message | undefined {
  return job.messages[job.messages.length - 1]
}

/** Threads waiting on the players, with nobody drafting a reply yet. */
export function yourMoveCount(work: WorkView, jobs: readonly JobView[] = dmJobs(work)): number {
  return jobs.filter((j) => j.status === 'active' && j.turn === 'persona' && !j.claim).length
}

export function firstName(personId: string): string {
  return getPerson(personId)?.name.split(' ')[0] ?? 'Someone'
}

export type ThreadStatus =
  'blocked' | 'ghosted' | 'markTyping' | 'partnerTyping' | 'youTyping' | 'yourMove' | 'waiting'

export function threadStatus(job: JobView, selfId: string | null): ThreadStatus {
  if (job.markTyping) return 'markTyping'
  if (job.outcome?.kind === 'blocked') return 'blocked'
  if (job.outcome?.kind === 'ghosted' || job.status !== 'active') return 'ghosted'
  if (partnerClaim(job, selfId)) return 'partnerTyping'
  if (job.claim) return 'youTyping'
  return job.turn === 'persona' ? 'yourMove' : 'waiting'
}

/** "Chief is typing…" etc., for the inbox list and thread header. */
export function statusText(status: ThreadStatus, markName: string, partnerName: string): string {
  switch (status) {
    case 'blocked':
      return `${markName} blocked you`
    case 'ghosted':
      return `${markName} stopped replying`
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

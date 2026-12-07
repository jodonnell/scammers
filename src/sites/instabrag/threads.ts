// The DM inbox as InstaBrag shows it: which jobs are persona DM threads. Thread statuses are
// shared with GeeMale (src/components/composer/threadStatus.ts).

import type { JobView, WorkView } from '../../game/jobs'
import { getPerson } from '../../world'

export {
  firstName,
  lastMessage,
  statusText,
  threadStatus,
  type ThreadStatus,
} from '../../components/composer/threadStatus'

/** Jobs worked through a persona's InstaBrag DMs, most recent activity first. */
export function dmJobs(work: WorkView): JobView[] {
  return Object.values(work.jobs)
    .filter((job) => !!getPerson(job.personaId)?.handles.instabrag)
    .sort((a, b) => lastActivity(b) - lastActivity(a) || a.id.localeCompare(b.id))
}

function lastActivity(job: JobView): number {
  return job.messages[job.messages.length - 1]?.at ?? job.startedAt
}

/** Threads waiting on the players, with nobody drafting a reply yet. */
export function yourMoveCount(work: WorkView, jobs: readonly JobView[] = dmJobs(work)): number {
  return jobs.filter((j) => j.status === 'active' && j.turn === 'persona' && !j.claim).length
}

// GeeMale's view of email jobs: which threads are waiting on the players. Built only from the
// player's view (no hidden meters).

import { getJobDef, type JobView, type WorkView } from '../../game/jobs'
import type { MailView } from '../../game/mail'

/** Email jobs whose thread is in the mailbox, waiting on a reply, with nobody drafting one. */
export function yourMoveThreads(work: WorkView, mail: MailView): JobView[] {
  const threaded = new Set(mail.emails.filter((e) => e.kind === 'thread').map((e) => e.jobId))
  return Object.values(work.jobs).filter(
    (j) =>
      threaded.has(j.id) &&
      getJobDef(j.defId)?.channel === 'email' &&
      j.status === 'active' &&
      j.turn === 'persona' &&
      !j.markTyping &&
      !j.claim
  )
}

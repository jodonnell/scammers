import { formatGameTime } from '../../game/clock'
import { getJobDef } from '../../game/jobs'
import { archivedEmails, inboxEmails, unreadCount } from '../../game/mail'
import { useGameRoom } from '../../game/room'
import { routeHref, useRoute } from '../../router'
import type { SiteInfo } from '../registry'
import '../sites.css'
import { useTabChrome } from '../useTabChrome'
import { EmailList } from './EmailList'
import { EmailView } from './EmailView'
import { yourMoveThreads } from './threads'
import { ThreadView } from './ThreadView'
import './geemale.css'
import { Logo } from './Logo'

// Routes: #/geemale (inbox), #/geemale/archive, #/geemale/m/<emailId>, #/geemale/t/<jobId>
// (an email job's conversation thread).

/** GeeMale: the shared inbox. Both players see the same mail; opening one reads it for both. */
export function GeeMale({ site }: { site: SiteInfo }) {
  const route = useRoute()
  const { state } = useGameRoom()
  const inbox = inboxEmails(state.mail)
  const archive = archivedEmails(state.mail)
  const unread = unreadCount(inbox)
  const emailId = route[1] === 'm' ? route[2] : undefined
  const threadJobId = route[1] === 't' ? route[2] : undefined
  const openArchived =
    (!!emailId && archive.some((e) => e.id === emailId)) ||
    (!!threadJobId && archive.some((e) => e.kind === 'thread' && e.jobId === threadJobId))
  const folder = route[1] === 'archive' || openArchived ? 'archive' : 'inbox'
  const waiting = yourMoveThreads(state.work, state.mail).length

  const threadJob = threadJobId ? state.work.jobs[threadJobId] : undefined
  const threadSubject = threadJob ? getJobDef(threadJob.defId)?.lead.subject : undefined

  useTabChrome(
    site,
    threadSubject ?? (folder === 'archive' ? 'Archive' : unread ? `Inbox (${unread})` : 'Inbox')
  )

  return (
    <div className="site-page gm">
      <header className="gm-topbar">
        <a className="gm-brand" href={routeHref('geemale')} aria-label="GeeMale inbox">
          <Logo />
        </a>
        <div className="gm-search" aria-hidden="true">
          Search mail (it’s all incriminating)
        </div>
        <span className="gm-clock" title="Office time">
          {formatGameTime(state.work.now)}
        </span>
      </header>
      <div className="gm-body">
        <nav className="gm-sidebar" aria-label="Folders">
          <button className="gm-compose" disabled title="Nobody wants to hear from you. Yet.">
            Compose
          </button>
          <a
            className={`gm-folder ${folder === 'inbox' ? 'active' : ''}`}
            href={routeHref('geemale')}
          >
            <span>Inbox</span>
            {unread > 0 && <span className="gm-count">{unread}</span>}
          </a>
          <a
            className={`gm-folder ${folder === 'archive' ? 'active' : ''}`}
            href={routeHref('geemale', 'archive')}
          >
            <span>Archive</span>
          </a>
          {waiting > 0 && (
            <p
              className="gm-waiting"
              title="Threads where the mark is waiting and nobody is replying"
            >
              {waiting} {waiting === 1 ? 'thread is' : 'threads are'} waiting on you
            </p>
          )}
          <p className="gm-storage">Storage: 0.01 GB of 15 GB used. Plenty of room for evidence.</p>
        </nav>
        <main className="gm-main">
          {threadJobId ? (
            <ThreadView key={threadJobId} jobId={threadJobId} />
          ) : emailId ? (
            <EmailView emailId={emailId} />
          ) : (
            <EmailList
              emails={folder === 'archive' ? archive : inbox}
              gaps={state.mail.deleted.filter((d) => d.archived === (folder === 'archive'))}
              folder={folder}
            />
          )}
        </main>
      </div>
    </div>
  )
}

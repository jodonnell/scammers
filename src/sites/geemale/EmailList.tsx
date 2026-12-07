import { firstName, statusText, threadStatus } from '../../components/composer/threadStatus'
import { Photo } from '../../components/Photo'
import { formatGameTime } from '../../game/clock'
import { emailSnippet, threadRoute, type Email } from '../../game/mail'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import { routeHref } from '../../router'

const EMPTY = {
  inbox: 'Inbox zero. Either you’re very organized or very suspicious.',
  archive: 'Nothing archived. Every crime is still front and center.',
}

export function EmailList({ emails, folder }: { emails: Email[]; folder: 'inbox' | 'archive' }) {
  const { state, dispatch, players, selfId } = useGameRoom()

  if (!emails.length) return <p className="gm-empty">{EMPTY[folder]}</p>

  return (
    <ul className="gm-list" aria-label={folder === 'archive' ? 'Archive' : 'Inbox'}>
      {emails.map((email) => {
        const job =
          email.kind === 'thread' && email.jobId ? state.work.jobs[email.jobId] : undefined
        const status = job ? threadStatus(job, selfId) : null
        const partner = job?.claim && job.claim.playerId !== selfId ? job.claim.playerId : null
        const link =
          email.kind === 'thread' && email.jobId
            ? routeHref(...threadRoute(email.jobId))
            : routeHref('geemale', 'm', email.id)
        return (
          <li key={email.id} className={`gm-row ${email.openedBy ? 'read' : 'unread'}`}>
            <a className="gm-row-link" href={link}>
              <Photo label={email.from.name} alt="" size={28} round className="gm-avatar" />
              <span className="gm-row-from">
                {email.from.name}
                {email.count && email.count > 1 ? (
                  <span className="gm-row-count"> {email.count}</span>
                ) : null}
              </span>
              {job && status && (
                <span className={`gm-status gm-status-${status}`}>
                  {statusText(
                    status,
                    firstName(job.markId),
                    partner ? playerName(players, selfId, partner) : 'Your partner'
                  )}
                </span>
              )}
              <span className="gm-row-text">
                <span className="gm-row-subject">{email.subject}</span>
                <span className="gm-row-snippet"> — {emailSnippet(email, job)}</span>
              </span>
              <span className="gm-row-time">{formatGameTime(email.at)}</span>
            </a>
            <span className="gm-row-actions">
              <button
                className="gm-icon-btn"
                title={email.archived ? 'Move to inbox' : 'Archive'}
                aria-label={`${email.archived ? 'Move to inbox' : 'Archive'}: ${email.subject}`}
                onClick={() =>
                  dispatch({ type: 'archiveEmail', emailId: email.id, archived: !email.archived })
                }
              >
                {email.archived ? '↩' : '▤'}
              </button>
              <button
                className="gm-icon-btn"
                title="Delete"
                aria-label={`Delete: ${email.subject}`}
                onClick={() => dispatch({ type: 'deleteEmail', emailId: email.id })}
              >
                🗑
              </button>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

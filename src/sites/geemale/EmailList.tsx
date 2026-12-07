import { EvidenceButton } from '../../components/EvidenceButton'
import { firstName, statusText, threadStatus } from '../../components/composer/threadStatus'
import { Photo } from '../../components/Photo'
import { formatGameStamp } from '../../game/clock'
import {
  emailSnippet,
  personalize,
  threadRoute,
  type DeletedEmailView,
  type Email,
} from '../../game/mail'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import { routeHref } from '../../router'

const EMPTY = {
  inbox: 'Inbox zero. Either you’re very organized or very suspicious.',
  archive: 'Nothing archived. Every crime is still front and center.',
}

/**
 * The inbox (or archive), newest first. A deleted email leaves a gap where it was, saying who
 * deleted something and when, and nothing about what it was. Archived emails say who archived
 * them: archiving hides nothing from a partner who looks.
 */
export function EmailList({
  emails,
  gaps = [],
  folder,
}: {
  emails: Email[]
  gaps?: DeletedEmailView[]
  folder: 'inbox' | 'archive'
}) {
  const { state, dispatch, players, selfId } = useGameRoom()

  if (!emails.length && !gaps.length) return <p className="gm-empty">{EMPTY[folder]}</p>

  const rows: ({ gap: false; email: Email } | { gap: true; d: DeletedEmailView })[] = [
    ...emails.map((email) => ({ gap: false as const, email })),
    ...gaps.map((d) => ({ gap: true as const, d })),
  ]
  // Emails come sorted newest first; slot each gap in by when its email arrived.
  rows.sort((a, b) => (b.gap ? b.d.at : b.email.at) - (a.gap ? a.d.at : a.email.at))

  return (
    <ul className="gm-list" aria-label={folder === 'archive' ? 'Archive' : 'Inbox'}>
      {rows.map((row) => {
        if (row.gap) {
          const { d } = row
          return (
            <li key={d.id} className="gm-row gm-gap" data-testid="gm-gap">
              <span className="gm-gap-text">
                🗑 Deleted by {playerName(players, selfId, d.deletedBy)} at{' '}
                {formatGameStamp(d.deletedAt, state.work.now)}
              </span>
              <EvidenceButton evidence={{ kind: 'email', id: d.id }} />
              <span className="gm-row-time">{formatGameStamp(d.at, state.work.now)}</span>
            </li>
          )
        }
        const email = personalize(row.email, (id) => playerName(players, selfId, id))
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
              {email.archived && email.archivedBy && (
                <span className="gm-row-archived">
                  Archived by {playerName(players, selfId, email.archivedBy)}
                </span>
              )}
              <span className="gm-row-time">{formatGameStamp(email.at, state.work.now)}</span>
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

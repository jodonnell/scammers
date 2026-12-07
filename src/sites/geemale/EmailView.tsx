import { useEffect } from 'react'
import { Photo } from '../../components/Photo'
import { formatGameTime } from '../../game/clock'
import { useGameRoom } from '../../game/room'
import { routeHref } from '../../router'
import { getFact, type Text } from '../../world'
import { playerName } from './people'

/**
 * World text as plain text for now. Fact references keep their id in a data attribute so
 * click-to-file (2.3) can pick them up.
 */
function EmailBody({ body }: { body: Text }) {
  return (
    <div className="gm-message-body">
      {body.map((part, i) =>
        typeof part === 'string' ? (
          part
        ) : (
          <span key={i} className="gm-fact" data-fact={part.fact}>
            {part.text ?? getFact(part.fact)?.display ?? ''}
          </span>
        )
      )}
    </div>
  )
}

export function EmailView({ emailId }: { emailId: string }) {
  const { state, dispatch, players, selfId } = useGameRoom()
  const email = state.mail.emails.find((e) => e.id === emailId)
  const unopened = !!email && !email.openedBy

  // Opening an email reads it for both players.
  useEffect(() => {
    if (unopened) dispatch({ type: 'openEmail', emailId })
  }, [unopened, emailId, dispatch])

  const back = routeHref('geemale', ...(email?.archived ? ['archive'] : []))

  if (!email) {
    return (
      <div className="gm-message">
        <p className="gm-empty">
          This email has been deleted, or never existed. Either way, nobody saw anything.
        </p>
        <a className="gm-back" href={routeHref('geemale')}>
          ← Back to inbox
        </a>
      </div>
    )
  }

  const leave = () => {
    window.location.hash = back
  }

  return (
    <article className="gm-message">
      <div className="gm-message-toolbar">
        <a className="gm-back" href={back} aria-label="Back">
          ←
        </a>
        <button
          className="gm-tool"
          onClick={() => {
            dispatch({ type: 'archiveEmail', emailId, archived: !email.archived })
            leave()
          }}
        >
          {email.archived ? 'Move to inbox' : 'Archive'}
        </button>
        <button
          className="gm-tool"
          onClick={() => {
            dispatch({ type: 'deleteEmail', emailId })
            leave()
          }}
        >
          Delete
        </button>
      </div>
      <h1 className="gm-message-subject">{email.subject}</h1>
      <div className="gm-message-head">
        <Photo label={email.from.name} alt="" size={40} round className="gm-avatar" />
        <div className="gm-message-from">
          <strong>{email.from.name}</strong> <span>&lt;{email.from.address}&gt;</span>
          <div className="gm-message-to">to the shared inbox</div>
        </div>
        <div className="gm-message-meta">
          <div>{formatGameTime(email.at, true)}</div>
          {email.openedBy && (
            <div className="gm-opened">
              Opened by {playerName(players, selfId, email.openedBy)}
              {email.openedAt !== null && ` at ${formatGameTime(email.openedAt)}`}
            </div>
          )}
        </div>
      </div>
      <EmailBody body={email.body} />
      {email.links.length > 0 && (
        <div className="gm-message-links">
          {email.links.map((link) => (
            <a
              key={link.route.join('/')}
              className="gm-link-btn"
              href={routeHref(...link.route)}
              target="_blank"
              rel="noopener"
            >
              {link.label}
            </a>
          ))}
        </div>
      )}
    </article>
  )
}

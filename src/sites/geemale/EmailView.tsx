import { useEffect } from 'react'
import { EvidenceButton } from '../../components/EvidenceButton'
import { FactText } from '../../components/FactText'
import { Photo } from '../../components/Photo'
import { formatGameStamp } from '../../game/clock'
import { personalize } from '../../game/mail'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import { routeHref } from '../../router'

export function EmailView({ emailId }: { emailId: string }) {
  const { state, dispatch, players, selfId } = useGameRoom()
  const found = state.mail.emails.find((e) => e.id === emailId)
  // HR rulings name the players as this reader knows them.
  const email = found && personalize(found, (id) => playerName(players, selfId, id))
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
        {email.kind !== 'hr' && (
          <EvidenceButton evidence={{ kind: 'email', id: email.id }} className="gm-evidence" />
        )}
      </div>
      <h1 className="gm-message-subject">{email.subject}</h1>
      <div className="gm-message-head">
        <Photo label={email.from.name} alt="" size={40} round className="gm-avatar" />
        <div className="gm-message-from">
          <strong>{email.from.name}</strong> <span>&lt;{email.from.address}&gt;</span>
          <div className="gm-message-to">to the shared inbox</div>
        </div>
        <div className="gm-message-meta">
          <div>{formatGameStamp(email.at, state.work.now, true)}</div>
          {email.openedBy && (
            <div className="gm-opened">
              Opened by {playerName(players, selfId, email.openedBy)}
              {email.openedAt !== null && ` at ${formatGameStamp(email.openedAt, state.work.now)}`}
            </div>
          )}
          {email.archived && email.archivedBy && (
            <div className="gm-opened">
              Archived by {playerName(players, selfId, email.archivedBy)}
              {email.archivedAt !== undefined &&
                ` at ${formatGameStamp(email.archivedAt, state.work.now)}`}
            </div>
          )}
        </div>
      </div>
      <FactText as="div" className="gm-message-body" text={email.body} />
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

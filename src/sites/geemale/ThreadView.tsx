import { OfficeClosed } from '../../components/OfficeClosed'
import { useOfficeOpen } from '../../components/useOfficeOpen'
import { useEffect, useRef } from 'react'
import { Composer, Dots } from '../../components/composer/Composer'
import { EvidenceButton } from '../../components/EvidenceButton'
import { firstName, statusText, threadStatus } from '../../components/composer/threadStatus'
import { useReplySession } from '../../components/composer/useReplySession'
import { FactText } from '../../components/FactText'
import { Photo } from '../../components/Photo'
import { formatGameStamp } from '../../game/clock'
import { getJobDef, replyOptions, type JobView } from '../../game/jobs'
import { emailBody, threadEmailFor } from '../../game/mail'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import { routeHref } from '../../router'
import { getPerson } from '../../world'
import { commotionMarkRoute, linkProps } from '../links'

/**
 * An email job's conversation: the mark's lead, then every email back and forth, with the
 * shared reply composer at the bottom (the same flow as InstaBrag DMs: claim, draft, send).
 * Players write as the job's alias. Opening the thread reads it for both players.
 */
export function ThreadView({ jobId }: { jobId: string }) {
  const { state, dispatch, players, selfId } = useGameRoom()
  const job = state.work.jobs[jobId]
  const def = job ? getJobDef(job.defId) : undefined
  const email = threadEmailFor(state.mail, jobId)

  // Opening the thread reads it for both players (again each time the mark writes back).
  const unopenedId = email && !email.openedBy ? email.id : null
  useEffect(() => {
    if (unopenedId) dispatch({ type: 'openEmail', emailId: unopenedId })
  }, [unopenedId, dispatch])

  if (!job || !def || def.channel !== 'email') {
    return (
      <div className="gm-message">
        <p className="gm-empty">This conversation doesn’t exist. Maybe it never did.</p>
        <a className="gm-back" href={routeHref('geemale')}>
          ← Back to inbox
        </a>
      </div>
    )
  }

  const back = routeHref('geemale', ...(email?.archived ? ['archive'] : []))
  const leave = () => {
    window.location.hash = back
  }

  return (
    <article className="gm-message gm-thread">
      <div className="gm-message-toolbar">
        <a className="gm-back" href={back} aria-label="Back">
          ←
        </a>
        {email && (
          <>
            <button
              className="gm-tool"
              onClick={() => {
                dispatch({ type: 'archiveEmail', emailId: email.id, archived: !email.archived })
                leave()
              }}
            >
              {email.archived ? 'Move to inbox' : 'Archive'}
            </button>
            <button
              className="gm-tool"
              onClick={() => {
                dispatch({ type: 'deleteEmail', emailId: email.id })
                leave()
              }}
            >
              Delete
            </button>
          </>
        )}
        <a
          className="gm-tool gm-tool-link"
          {...linkProps(commotionMarkRoute(job.markId), 'geemale')}
        >
          {firstName(job.markId)}’s dossier
        </a>
      </div>
      <h1 className="gm-message-subject">{def.lead.subject}</h1>
      {email?.openedBy && (
        <p className="gm-thread-opened">
          Opened by {playerName(players, selfId, email.openedBy)}
          {email.openedAt !== null && ` at ${formatGameStamp(email.openedAt, state.work.now)}`}
        </p>
      )}
      <ol className="gm-thread-list" aria-label="Conversation">
        <li className="gm-thread-msg">
          <MessageHead
            name={def.lead.from}
            address={def.lead.fromAddress}
            at={job.startedAt}
            to="to the shared inbox"
          />
          <FactText
            as="div"
            className="gm-message-body"
            text={email ? emailBody(email) : def.lead.body}
          />
        </li>
        {job.hiddenMessages > 0 && (
          <li className="gm-thread-hidden">
            This thread closed a while ago. {job.hiddenMessages} earlier{' '}
            {job.hiddenMessages === 1 ? 'email is' : 'emails are'} folded away; here’s how it ended.
          </li>
        )}
        {job.messages.map((m) => {
          const ours = m.from === 'persona'
          return (
            <li key={m.id} className={`gm-thread-msg ${ours ? 'gm-thread-ours' : ''}`}>
              <MessageHead
                name={ours ? (def.alias?.name ?? 'You') : def.lead.from}
                address={ours ? (def.alias?.address ?? '') : def.lead.fromAddress}
                at={m.at}
                to={
                  ours
                    ? `to ${def.lead.from}${m.sentBy ? ` · sent by ${playerName(players, selfId, m.sentBy)}` : ''}`
                    : 'to the shared inbox'
                }
              />
              <p className="gm-message-body">{m.text}</p>
              <EvidenceButton evidence={{ kind: 'message', id: m.id }} className="gm-evidence" />
            </li>
          )
        })}
        {job.markTyping && (
          <li className="gm-thread-typing" aria-label={`${firstName(job.markId)} is writing`}>
            <Dots /> {firstName(job.markId)} is writing back…
          </li>
        )}
      </ol>
      <ThreadFooter job={job} />
    </article>
  )
}

function MessageHead({
  name,
  address,
  at,
  to,
}: {
  name: string
  address: string
  at: number
  to: string
}) {
  const { state } = useGameRoom()
  return (
    <div className="gm-message-head">
      <Photo label={name} alt="" size={36} round className="gm-avatar" />
      <div className="gm-message-from">
        <strong>{name}</strong> <span>&lt;{address}&gt;</span>
        <div className="gm-message-to">{to}</div>
      </div>
      <div className="gm-message-meta">{formatGameStamp(at, state.work.now, true)}</div>
    </div>
  )
}

const OUTCOME_TEXT = {
  finished: (mark: string) => `${mark} paid up and has nothing more to say. Done.`,
  cold: (mark: string) => `${mark} gave up waiting for a reply. The lead went cold.`,
  ghosted: (mark: string) => `${mark} stopped replying. The thread is dead.`,
  blocked: (mark: string) => `${mark} reported the email as a scam. This one’s over.`,
} as const

function ThreadFooter({ job }: { job: JobView }) {
  const { state, selfId } = useGameRoom()
  const def = getJobDef(job.defId)!
  const markName = firstName(job.markId)
  const alias = def.alias?.name ?? 'the alias'
  const session = useReplySession(job, false)
  const { drafting, partner, partnerName, discardedBy } = session
  const status = threadStatus(job, selfId)
  const officeOpen = useOfficeOpen()

  // Keep the composer in view when it opens.
  const foot = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (drafting) foot.current?.scrollIntoView?.({ block: 'nearest' })
  }, [drafting])

  let body
  if (job.status !== 'active') {
    const outcome =
      status === 'finished' || status === 'cold' || status === 'blocked' || status === 'ghosted'
        ? status
        : null
    body = outcome ? (
      <p className={`gm-thread-outcome gm-thread-outcome-${outcome}`} role="status">
        {OUTCOME_TEXT[outcome](getPerson(job.markId)?.name ?? markName)}
      </p>
    ) : null
  } else if (!officeOpen) {
    body = <OfficeClosed />
  } else if (drafting) {
    body = (
      <Composer
        key={session.turn}
        job={job}
        options={replyOptions(state.work, job.id)}
        site="geemale"
        personaName={alias}
        alias
        partnerName={partnerName}
        burned={false}
        turn={session.turn}
        onClose={session.close}
        onActivity={session.touch}
        onTakeOver={session.takeOver}
      />
    )
  } else if (job.turn !== 'persona') {
    body = <p className="gm-thread-wait">{statusText(status, markName, partnerName)}</p>
  } else if (partner) {
    body = (
      <div className="gm-thread-claimed" role="status">
        <span>
          <Dots /> <strong>{partnerName}</strong> is replying…
        </span>
        <button type="button" className="gm-tool" onClick={session.takeOver}>
          Take over
        </button>
      </div>
    )
  } else {
    body = (
      <div className="gm-thread-reply-bar">
        <button type="button" className="gm-reply-btn" onClick={session.open}>
          <span aria-hidden="true">↩ </span>
          {session.hasDraft ? 'Resume draft' : `Reply as ${alias}`}
        </button>
        <span className="gm-thread-hint">
          Opening the composer holds the thread while you draft.
        </span>
      </div>
    )
  }

  return (
    <div className="gm-thread-foot" ref={foot}>
      {discardedBy && (
        <div className="gm-thread-discarded" role="alert">
          <span>{discardedBy} replied first. Your draft was discarded.</span>
          <button type="button" className="gm-tool" onClick={session.close}>
            OK
          </button>
        </div>
      )}
      {body}
    </div>
  )
}

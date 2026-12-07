import { useEffect, useRef, useState } from 'react'
import { formatGameTime } from '../../game/clock'
import { replyOptions, type JobView } from '../../game/jobs'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import { getPerson } from '../../world'
import {
  commotionMarkRoute,
  href,
  instaBragDmRoute,
  instaBragInboxRoute,
  linkProps,
  profileRoute,
} from '../links'
import type { SiteInfo } from '../registry'
import { useTabChrome } from '../useTabChrome'
import { Avatar } from './Avatar'
import { Composer, Dots } from './Composer'
import { partnerClaim } from './draft'
import { dropOldDrafts, hasDraft } from './draftStore'
import { dmJobs, firstName, lastMessage, statusText, threadStatus } from './threads'
import { useThreadClaim } from './useThreadClaim'

/**
 * The personas' DMs: an inbox of threads on the left, the open thread on the right. Shared by
 * both players: either can reply as the persona, and both see every message (and who sent it).
 */
export function Messages({ site, jobId }: { site: SiteInfo; jobId?: string }) {
  const { state, players, selfId } = useGameRoom()
  const jobs = dmJobs(state.work)
  const job = jobId ? jobs.find((j) => j.id === jobId) : undefined
  const personas = [...new Set(jobs.map((j) => j.personaId))]
  useTabChrome(
    site,
    job
      ? `${getPerson(job.markId)?.name ?? 'Chat'} · Messages`
      : jobId
        ? 'Chat not found'
        : 'Messages'
  )

  return (
    <main className={`ib-dm ${job ? 'ib-dm-open' : ''}`}>
      <aside className="ib-dm-list" aria-label="Conversations">
        <header className="ib-dm-list-head">
          <h1>{personas.length === 1 ? getPerson(personas[0]!)?.handles.instabrag : 'Messages'}</h1>
          <p>Shared inbox. You and your partner both reply as the persona.</p>
        </header>
        {jobs.length === 0 && (
          <p className="ib-empty">No conversations yet. Check GeeMale for leads.</p>
        )}
        <ul>
          {jobs.map((j) => {
            const status = threadStatus(j, selfId)
            const partner = partnerClaim(j, selfId)
            const text = statusText(
              status,
              firstName(j.markId),
              partner ? playerName(players, selfId, partner.playerId) : 'Your partner'
            )
            const last = lastMessage(j)
            return (
              <li key={j.id}>
                <a
                  href={href(instaBragDmRoute(j.id))}
                  className={`ib-dm-row ${j.id === job?.id ? 'active' : ''}`}
                  aria-current={j.id === job?.id ? 'page' : undefined}
                >
                  <Avatar personId={j.markId} size={48} />
                  <span className="ib-dm-row-text">
                    <strong>{getPerson(j.markId)?.name}</strong>
                    <span className="ib-dm-row-sub">
                      as {firstName(j.personaId)} · {last ? clip(last.text, 42) : 'No messages yet'}
                    </span>
                    <span className={`ib-dm-status ib-dm-status-${status}`}>{text}</span>
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      </aside>
      <section className="ib-dm-thread">
        {job ? (
          <Thread key={job.id} job={job} />
        ) : (
          <div className="ib-dm-empty">
            <div className="ib-dm-empty-icon" aria-hidden="true">
              ✉
            </div>
            <h2>{jobId ? 'This conversation isn’t available' : 'Your messages'}</h2>
            <p>
              {jobId
                ? 'It may have been deleted, or it never existed.'
                : 'Pick a conversation. Somebody out there is waiting to be lied to.'}
            </p>
            {jobId && <a href={href(instaBragInboxRoute())}>Back to messages</a>}
          </div>
        )}
      </section>
    </main>
  )
}

function Thread({ job }: { job: JobView }) {
  const { state, dispatch, players, selfId } = useGameRoom()
  const markName = firstName(job.markId)
  const personaName = firstName(job.personaId)
  const mark = getPerson(job.markId)
  const markProfile = profileRoute('instabrag', job.markId)
  const burned = state.work.burnedPersonas.includes(job.personaId)

  // The composer belongs to one turn: once anyone sends (a new persona message), it closes.
  const personaMessages = job.messages.filter((m) => m.from === 'persona')
  const personaCount = personaMessages.length
  const [openedAt, setOpenedAt] = useState<number | null>(null)
  const drafting =
    openedAt === personaCount && job.status === 'active' && job.turn === 'persona' && !burned
  const lastInput = useRef(0)
  useThreadClaim({ job, selfId, now: state.work.now, drafting, lastInput, dispatch })
  useEffect(() => dropOldDrafts(job.id, personaCount), [job.id, personaCount])

  // The partner sent while this player had the composer open: say so, don't just vanish.
  const lastSentBy = personaMessages[personaCount - 1]?.sentBy
  const discardedBy =
    openedAt !== null && personaCount === openedAt + 1 && lastSentBy && lastSentBy !== selfId
      ? playerName(players, selfId, lastSentBy)
      : null

  const partner = partnerClaim(job, selfId)
  const partnerName = partner ? playerName(players, selfId, partner.playerId) : 'Your partner'
  const touch = () => {
    lastInput.current = performance.now()
  }
  const open = () => {
    touch()
    setOpenedAt(personaCount)
  }
  const takeOver = () => {
    touch()
    dispatch({ type: 'claimThread', jobId: job.id, force: true })
    setOpenedAt(personaCount)
  }

  // Keep the newest message in view.
  const scroller = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [job.messages.length, job.markTyping, drafting])

  const showOutcome = !!job.outcome && !job.markTyping

  let footer
  if (job.status !== 'active') {
    footer = showOutcome ? null : (
      <p className="ib-dm-wait">
        <Dots /> {markName} is typing…
      </p>
    )
  } else if (drafting) {
    footer = (
      <Composer
        key={personaCount}
        job={job}
        options={replyOptions(state.work, job.id)}
        partnerName={partnerName}
        burned={burned}
        turn={personaCount}
        onClose={() => setOpenedAt(null)}
        onActivity={touch}
        onTakeOver={takeOver}
      />
    )
  } else if (job.turn !== 'persona') {
    footer = (
      <p className="ib-dm-wait">
        {markName} has {personaName}’s message{job.markTyping ? ' and is typing…' : '.'}
      </p>
    )
  } else if (partner) {
    footer = (
      <div className="ib-dm-claimed" role="status">
        <span>
          <Dots /> <strong>{partnerName}</strong> is typing…
        </span>
        <button type="button" className="ib-btn" onClick={takeOver}>
          Take over
        </button>
      </div>
    )
  } else {
    footer = (
      <div className="ib-dm-reply-bar">
        <button type="button" className="ib-btn ib-btn-primary" onClick={open}>
          {hasDraft(job.id, personaCount) ? 'Resume draft' : `Reply as ${personaName}`}
        </button>
        <span className="ib-dm-hint">Opening the composer holds the thread while you draft.</span>
      </div>
    )
  }

  return (
    <>
      <header className="ib-dm-head">
        <Avatar personId={job.markId} size={40} />
        <div>
          <h2>{mark?.name}</h2>
          <p>
            {markProfile && (
              <a href={href(markProfile)} target="_blank" rel="noopener">
                @{mark?.handles.instabrag}
              </a>
            )}{' '}
            · you’re messaging as <strong>{getPerson(job.personaId)?.name}</strong>
          </p>
        </div>
        <a
          className="ib-btn ib-dm-dossier"
          {...linkProps(commotionMarkRoute(job.markId), 'instabrag')}
        >
          {markName}’s dossier
        </a>
      </header>
      <ol className="ib-msgs" aria-label="Messages" ref={scroller}>
        {job.messages.length === 0 && (
          <li className="ib-msgs-intro">
            <Avatar personId={job.markId} size={72} />
            <strong>{mark?.name}</strong>
            <span>
              {markName} doesn’t know {personaName} yet. Say hi with something from his page.
            </span>
          </li>
        )}
        {job.messages.map((m) => (
          <li key={m.id} className={`ib-msg ib-msg-${m.from}`}>
            {m.from === 'mark' && <Avatar personId={job.markId} size={28} />}
            <div className="ib-msg-body">
              <p className="ib-bubble">{m.text}</p>
              <span className="ib-msg-meta">
                {m.from === 'persona' && m.sentBy
                  ? `sent by ${playerName(players, selfId, m.sentBy)} · `
                  : ''}
                {formatGameTime(m.at)}
              </span>
            </div>
          </li>
        ))}
        {job.markTyping && (
          <li className="ib-msg ib-msg-mark ib-msg-typing" aria-label={`${markName} is typing`}>
            <Avatar personId={job.markId} size={28} />
            <div className="ib-msg-body">
              <p className="ib-bubble">
                <Dots />
              </p>
            </div>
          </li>
        )}
        {showOutcome && job.outcome && (
          <li className={`ib-outcome ib-outcome-${job.outcome.kind}`} role="status">
            {job.outcome.kind === 'blocked' ? (
              <>
                <strong>
                  {markName} blocked @{getPerson(job.personaId)?.handles.instabrag} and reported the
                  account.
                </strong>
                <span>
                  {personaName} is burned: InstaBrag has locked her profile. This job has failed.
                </span>
              </>
            ) : (
              <>
                <strong>{markName} stopped replying.</strong>
                <span>Left on read since. The thread is dead.</span>
              </>
            )}
          </li>
        )}
      </ol>
      <footer className="ib-dm-foot">
        {discardedBy && (
          <div className="ib-dm-discarded" role="alert">
            <span>{discardedBy} sent a reply first. Your draft was discarded.</span>
            <button type="button" className="ib-btn" onClick={() => setOpenedAt(null)}>
              OK
            </button>
          </div>
        )}
        {footer}
      </footer>
    </>
  )
}

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s
}

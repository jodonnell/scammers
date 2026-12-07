// The end of a workday (chunk 5.1), on top of every tab: the day's recap (both players see the
// same one), this player's own take (only theirs), and "ready for tomorrow". After the last day
// it becomes the final screen, which reveals both personal accounts and every cheat.
//
// Built only from this player's GameView: the recap and the final reveal come from the host
// already filtered (src/game/day), so nothing here can show the partner's private money early.

import { useState } from 'react'
import { CHARGE_INFO } from '../game/accusations'
import type { CheatKind } from '../game/cheats'
import { dayName, formatGameTime } from '../game/clock'
import type { DayRecap, FinalReveal, PrivateRecap } from '../game/day'
import { formatAmount } from '../game/jobs'
import { playerName } from '../game/players'
import { useGameRoom } from '../game/room'
import type { GameView } from '../game/state'
import { getPerson } from '../world'
import { employeeOfTheDay } from './dayText'
import './daySummary.css'

/** The day-end screen, or a slim bar once this tab has put it away. */
export function DaySummary() {
  const { state } = useGameRoom()
  const { day } = state
  // Put away per tab and per day, so tomorrow's close opens it again.
  const [hiddenFor, setHiddenFor] = useState<string | null>(null)
  if (day.status === 'working') return null
  const key = `${day.status}-${day.number}`
  const recap = day.recaps.at(-1)
  if (!recap) return null
  if (hiddenFor === key) return <SummaryBar onOpen={() => setHiddenFor(null)} />
  return (
    <div className="ds-backdrop" role="dialog" aria-modal="true" aria-labelledby="ds-title">
      <div className="ds-sheet">
        {day.status === 'over' ? <GameOver /> : <DayOver recap={recap} />}
        <button type="button" className="ds-link" onClick={() => setHiddenFor(key)}>
          {day.status === 'over' ? 'Look around the office one last time' : 'Back to my desk'}
        </button>
      </div>
    </div>
  )
}

function useNames() {
  const { players, selfId } = useGameRoom()
  const name = (id: string) => playerName(players, selfId, id)
  const Name = (id: string) => {
    const n = name(id)
    return n === 'you' ? 'You' : n
  }
  return { name, Name, selfId }
}

function SummaryBar({ onOpen }: { onOpen: () => void }) {
  const { state } = useGameRoom()
  const { Name, selfId } = useNames()
  const over = state.day.status === 'over'
  const { ready, autoStartInMs } = state.day
  const are = ready.length > 1 || ready[0] === selfId
  const tomorrow = dayName(state.day.number + 1)
  return (
    <div className="ds-bar" role="status">
      <span>
        {over
          ? 'The trial run is over.'
          : `${dayName(state.day.number)} is over. The clock is stopped until you’re both back.`}
      </span>
      {!over && ready.length > 0 && (
        <span className="ds-bar-ready" data-testid="ds-bar-ready">
          {ready.map((id) => Name(id)).join(' and ')} {are ? 'are' : 'is'} ready
          {autoStartInMs !== null && ` · ${tomorrow} starts in ${Math.ceil(autoStartInMs / 1000)}s`}
        </span>
      )}
      <button type="button" onClick={onOpen}>
        {over ? 'Final results' : 'Summary and tomorrow'}
      </button>
    </div>
  )
}

function DayOver({ recap }: { recap: DayRecap }) {
  const { state } = useGameRoom()
  const mine = state.day.mine.find((m) => m.day === recap.day)
  return (
    <>
      <p className="ds-eyebrow">
        Day {recap.day} of {state.day.total} · {formatGameTime(recap.at)}
      </p>
      <h1 id="ds-title">{dayName(recap.day)} is over</h1>
      <RecapBody recap={recap} />
      {mine && <MyTake mine={mine} />}
      <Ready />
    </>
  )
}

/** The shared part of a day's recap. */
function RecapBody({ recap }: { recap: DayRecap }) {
  const { state } = useGameRoom()
  const { name, Name } = useNames()
  const s = recap.settlement
  const owed = s.quota + s.debtBefore
  const players = Object.keys(s.shares)
  const cases = recap.cases
    .map((id) => state.hr.cases.find((c) => c.id === id))
    .filter((c) => c !== undefined)
  return (
    <>
      <section className={`ds-quota ${s.shortfall > 0 ? 'ds-short' : 'ds-hit'}`}>
        <h2>{s.shortfall > 0 ? 'Short of quota' : 'Quota paid'}</h2>
        <p>
          The Broker was owed <strong>{formatAmount(owed)}</strong>
          {s.debtBefore > 0 && ` (${formatAmount(s.debtBefore)} of it from before)`} and took{' '}
          <strong>{formatAmount(s.paid)}</strong> from Operation.
        </p>
        {s.shortfall > 0 ? (
          <p>
            <strong>{formatAmount(s.shortfall)}</strong> carries over as debt
            {recap.day < state.day.total ? ', on top of tomorrow’s quota.' : '.'}
          </p>
        ) : (
          <p>No debt. The operation lives.</p>
        )}
      </section>

      <section>
        <h2>The split</h2>
        <ul className="ds-rows">
          {players.map((p) => (
            <li key={p}>
              <span>{Name(p)}</span>
              <span>
                {formatAmount(s.shares[p] ?? 0)} profit share · moved{' '}
                {formatAmount(recap.deposits[p] ?? 0)} to Operation today
              </span>
            </li>
          ))}
          {s.kept > 0 && (
            <li>
              <span>Left in Operation</span>
              <span>{formatAmount(s.kept)}</span>
            </li>
          )}
        </ul>
        <p className="ds-muted">{employeeOfTheDay(recap, name)}</p>
      </section>

      <section>
        <h2>Threads</h2>
        <ul className="ds-rows">
          <JobRow label="Paid up" ids={recap.jobs.won} jobs={state.work.jobs} />
          <JobRow label="Lost" ids={recap.jobs.lost} jobs={state.work.jobs} />
          <JobRow label="Went cold" ids={recap.jobs.cold} jobs={state.work.jobs} />
          <li>
            <span>New leads</span>
            <span>{recap.leads.length}</span>
          </li>
          <li>
            <span>Free peeks spent</span>
            <span>{recap.peeks}</span>
          </li>
        </ul>
      </section>

      <section>
        <h2>HR</h2>
        {cases.length ? (
          <ul className="ds-rows">
            {cases.map((c) => (
              <li key={c.id}>
                <span>
                  {Name(c.by)} vs. {name(c.against)}: {CHARGE_INFO[c.charge].label}
                </span>
                <span>
                  {c.verdict === 'upheld'
                    ? `Upheld, ${formatAmount(c.amount)} to ${name(c.by)}`
                    : `Dismissed, ${name(c.by)} paid ${formatAmount(c.amount)}`}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ds-muted">No complaints filed. HR spent the day on a cake schedule.</p>
        )}
      </section>
    </>
  )
}

/** Mark names listed per row of the threads table. */
const MAX_NAMES = 5

function JobRow({
  label,
  ids,
  jobs,
}: {
  label: string
  ids: string[]
  jobs: GameView['work']['jobs']
}) {
  // Each mark once (a mark can come back after going cold), and only the first few.
  const names = [
    ...new Set(
      ids.map((id) => {
        const job = jobs[id]
        return job ? (getPerson(job.markId)?.name ?? job.markId) : id
      })
    ),
  ]
  const shown = names.slice(0, MAX_NAMES).join(', ')
  const more =
    names.length > MAX_NAMES
      ? ` and ${names.length - MAX_NAMES} more mark${names.length - MAX_NAMES === 1 ? '' : 's'}`
      : ''
  return (
    <li>
      <span>{label}</span>
      <span>
        {ids.length ? (
          <>
            {ids.length} thread{ids.length === 1 ? '' : 's'}{' '}
            <span className="ds-muted">
              ({shown}
              {more})
            </span>
          </>
        ) : (
          '0'
        )}
      </span>
    </li>
  )
}

/** This player's own money from the day. Only theirs is ever in their view. */
function MyTake({ mine }: { mine: PrivateRecap }) {
  return (
    <section className="ds-mine">
      <h2>Your take</h2>
      <p className="ds-muted">Only you can see this part.</p>
      <ul className="ds-rows">
        <li>
          <span>Landed in your account today</span>
          <span>
            {formatAmount(mine.collected)}
            {mine.personal > 0 && ` (${formatAmount(mine.personal)} of it all yours)`}
          </span>
        </li>
        <li>
          <span>You moved to Operation</span>
          <span>{formatAmount(mine.deposited)}</span>
        </li>
        <li>
          <span>Your profit share</span>
          <span>{formatAmount(mine.share)}</span>
        </li>
        <li className="ds-total">
          <span>Your account now</span>
          <span>{formatAmount(mine.balance)}</span>
        </li>
      </ul>
    </section>
  )
}

function Ready() {
  const { state, dispatch, selfId } = useGameRoom()
  const { Name } = useNames()
  const { day } = state
  const tomorrow = dayName(day.number + 1)
  const meReady = !!selfId && day.ready.includes(selfId)
  const others = Object.keys(state.roles).filter((id) => id !== selfId)
  const waitingOn = others.filter((id) => !day.ready.includes(id))
  const secs = day.autoStartInMs === null ? null : Math.ceil(day.autoStartInMs / 1000)
  return (
    <section className="ds-ready">
      {meReady ? (
        <p>
          You’re ready.{' '}
          {waitingOn.length
            ? `Waiting for ${waitingOn.map((id) => Name(id)).join(' and ')}.`
            : 'Opening up…'}
        </p>
      ) : (
        <button
          type="button"
          className="ds-primary"
          disabled={!state.myRole}
          onClick={() => dispatch({ type: 'dayReady' })}
        >
          Ready for {tomorrow}
        </button>
      )}
      {!meReady && day.ready.length > 0 && (
        <p>{day.ready.map((id) => Name(id)).join(' and ')} is ready to go.</p>
      )}
      {secs !== null && (
        <p className="ds-muted" data-testid="ds-autostart">
          {tomorrow} starts on its own in {secs}s.
        </p>
      )}
      {secs === null && (
        <p className="ds-muted">
          The clock is stopped. {tomorrow} starts when you’re both ready, or a minute after the
          first of you is.
        </p>
      )}
    </section>
  )
}

const CHEAT_VERB: Record<CheatKind, string> = {
  skim: 'kept',
  side: 'slipped in a side payment of',
  fraud: 'phished',
  sale: 'sold a mark’s file for',
}

function GameOver() {
  const { state } = useGameRoom()
  const { name, Name } = useNames()
  const final = state.day.final
  const debt = state.bank.debt
  const paidBroker = state.day.recaps.reduce((sum, r) => sum + r.settlement.paid, 0)
  return (
    <>
      <p className="ds-eyebrow">Final results · {state.day.total} days</p>
      <h1 id="ds-title">The trial run is over</h1>
      <section className={`ds-quota ${debt > 0 ? 'ds-short' : 'ds-hit'}`}>
        <h2>{debt > 0 ? 'The operation owes the Broker' : 'The operation survived'}</h2>
        <p>
          The Broker got <strong>{formatAmount(paidBroker)}</strong> over {state.day.total} days.
          {debt > 0
            ? ` You still owe him ${formatAmount(debt)}. He has your desk numbers.`
            : ' Nothing owed. He’ll be in touch, which isn’t good news either.'}
        </p>
      </section>
      <section>
        <h2>Day by day</h2>
        <ul className="ds-rows">
          {state.day.recaps.map((r) => (
            <li key={r.day}>
              <span>{dayName(r.day)}</span>
              <span>
                {r.settlement.shortfall > 0
                  ? `short ${formatAmount(r.settlement.shortfall)}`
                  : 'quota paid'}{' '}
                · {r.jobs.won.length} paid up · {r.cases.length} HR case
                {r.cases.length === 1 ? '' : 's'}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {final && <Reveal final={final} name={name} Name={Name} />}
    </>
  )
}

/** The finale: both accounts and the cheat ledger, only once the game is over. */
function Reveal({
  final,
  name,
  Name,
}: {
  final: FinalReveal
  name: (id: string) => string
  Name: (id: string) => string
}) {
  const { state } = useGameRoom()
  const players = Object.keys(state.roles)
  const ranked = [...players].sort((a, b) => (final.wallets[b] ?? 0) - (final.wallets[a] ?? 0))
  const [top, next] = ranked
  const tie = top && next && (final.wallets[top] ?? 0) === (final.wallets[next] ?? 0)
  const markOf = (jobId: string) => {
    const job = state.work.jobs[jobId]
    return job ? (getPerson(job.markId)?.name ?? job.markId) : 'a mark'
  }
  return (
    <>
      <section className="ds-mine">
        <h2>Personal accounts, revealed</h2>
        <ul className="ds-rows">
          {ranked.map((p) => (
            <li key={p} className={p === top && !tie ? 'ds-total' : ''}>
              <span>{Name(p)}</span>
              <span>{formatAmount(final.wallets[p] ?? 0)}</span>
            </li>
          ))}
        </ul>
        <p className="ds-muted">
          {!top
            ? ''
            : tie
              ? 'Dead even. Either you trusted each other completely or you cheated exactly the same.'
              : `${Name(top)} walk${name(top) === 'you' ? '' : 's'} away richer.`}
        </p>
      </section>
      <section>
        <h2>What really happened</h2>
        {final.cheats.length ? (
          <ul className="ds-rows" data-testid="ds-cheats">
            {final.cheats.map((c, i) => (
              <li key={i}>
                <span>
                  {c.amount > 0
                    ? `${Name(c.by)} ${CHEAT_VERB[c.kind]} ${formatAmount(c.amount)}`
                    : `${Name(c.by)} tried ${CHARGE_INFO[c.kind].phrase}`}{' '}
                  ({markOf(c.jobId)})
                </span>
                <span>{c.caught ? 'caught by HR' : 'never caught'}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ds-muted">
            Nobody cheated. Not once. HR has flagged this as the most suspicious thing of all.
          </p>
        )}
      </section>
    </>
  )
}

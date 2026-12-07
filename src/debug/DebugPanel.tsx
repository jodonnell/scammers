// Dev builds only: a floating overlay with every job's hidden meters, loaded by App when the URL
// has `?debug`. Turning it on adds this player to the host's debugPlayers (setDebug), so the
// meters only ever reach the player who asked. Fast-forward goes through the host's own system
// ticks (dispatchSystem in the host's main tab), never a player action.

import { useEffect, useState } from 'react'
import { OFFICE_SPEED, dayEndMs, formatDayTime, formatGameTime } from '../game/clock'
import { switchablePersonas } from '../game/instabrag'
import { formatAmount, getJobDef, MAX_TICK_MS, type JobDebug } from '../game/jobs'
import { useGameRoom } from '../game/room'
import { getPerson } from '../world'
import { skipTicks } from './flag'
import './debug.css'

const COLLAPSED_KEY = 'scammers-debug-collapsed'
const SKIPS = [
  { label: '+10s', ms: 10_000 },
  { label: '+1m', ms: 60_000 },
  { label: '+5m', ms: 5 * 60_000 },
]

type SkipMessage = { type: 'skip'; ms: number } | { type: 'ack' }

/** How long a host site tab waits for the main tab to confirm a fast-forward. */
export const SKIP_ACK_MS = 1000
const NO_ACK_HINT = 'Fast-forward needs ?debug on the host’s main tab too.'

/** Host tabs that aren't the main tab ask it to fast-forward over this channel. */
function openSkipChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null
  const seat = new URLSearchParams(window.location.search).get('seat') ?? ''
  return new BroadcastChannel(`scammers-debug${seat ? `-${seat}` : ''}`)
}

export default function DebugPanel() {
  const room = useGameRoom()
  const { status, state, role, isMainTab, dispatch, dispatchSystem } = room
  const playing = status === 'connected' && state.phase === 'playing'
  const debugOff = state.debug === null
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === '1')
  const [hint, setHint] = useState<string | null>(null)

  // Ask the host for this player's hidden meters (again after a reconnect).
  useEffect(() => {
    if (playing && debugOff) dispatch({ type: 'setDebug', on: true })
  }, [playing, debugOff, dispatch])

  // The host's main tab owns the clock: it runs fast-forwards, including ones from its other tabs.
  const isClockTab = playing && role === 'host' && isMainTab
  useEffect(() => {
    if (!isClockTab) return
    const channel = openSkipChannel()
    if (!channel) return
    channel.onmessage = (ev: MessageEvent<SkipMessage>) => {
      if (ev.data?.type !== 'skip') return
      for (const ms of skipTicks(ev.data.ms, MAX_TICK_MS)) dispatchSystem({ type: 'tick', ms })
      channel.postMessage({ type: 'ack' } satisfies SkipMessage)
    }
    return () => channel.close()
  }, [isClockTab, dispatchSystem])

  const skip = (ms: number) => {
    if (isClockTab) {
      for (const t of skipTicks(ms, MAX_TICK_MS)) dispatchSystem({ type: 'tick', ms: t })
      return
    }
    // Another host tab: ask the main tab, and say so if it never answers (no ?debug there).
    const channel = openSkipChannel()
    if (!channel) return setHint(NO_ACK_HINT)
    const timer = setTimeout(() => {
      channel.close()
      setHint(NO_ACK_HINT)
    }, SKIP_ACK_MS)
    channel.onmessage = (ev: MessageEvent<SkipMessage>) => {
      if (ev.data?.type !== 'ack') return
      clearTimeout(timer)
      channel.close()
      setHint(null)
    }
    channel.postMessage({ type: 'skip', ms } satisfies SkipMessage)
  }

  const toggle = () => {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? '0' : '1')
    setCollapsed(!collapsed)
  }

  if (!playing) return null
  // Active jobs first (newest on top), finished ones after: with the lead pipeline there are
  // soon a dozen, so each is one line until opened.
  const jobs = Object.entries(state.debug ?? {}).sort(
    ([a, da], [b, db]) =>
      Number(da.status !== 'active') - Number(db.status !== 'active') ||
      (state.work.jobs[b]?.startedAt ?? 0) - (state.work.jobs[a]?.startedAt ?? 0)
  )
  const active = jobs.filter(([, d]) => d.status === 'active').length
  // One office minute before close: real ticks all the way, so every mechanic runs on the way.
  const toLastMinute = dayEndMs(state.day.number) - 60_000 / OFFICE_SPEED - state.work.now

  return (
    <aside className="debug-panel" aria-label="Debug panel">
      <button className="debug-head" onClick={toggle} aria-expanded={!collapsed}>
        <span>DEBUG</span>
        <span className="debug-time" title="Office clock (game time in real seconds)">
          {formatDayTime(state.work.now)} ({Math.floor(state.work.now / 1000)}s)
        </span>
      </button>
      {!collapsed && (
        <div className="debug-body">
          {debugOff && <p className="debug-muted">Waiting for the host (dev builds only)…</p>}
          {!debugOff && (
            <p className="debug-muted">
              Day {state.day.number}/{state.day.total} · {state.day.status} · {active} active ·{' '}
              {jobs.length} jobs
            </p>
          )}
          {jobs.map(([jobId, d]) => (
            <JobMeters key={jobId} jobId={jobId} defId={state.work.jobs[jobId]?.defId} d={d} />
          ))}
          {state.debugLogins && (
            <div className="debug-logins" title="InstaBrag suspicious-login meters (host only)">
              <p className="debug-muted">Suspicious logins</p>
              {switchablePersonas().map((p) => (
                <Meter
                  key={p.id}
                  label={p.name.split(' ')[0]!}
                  value={Math.round(state.debugLogins?.[p.id] ?? 0)}
                  kind="suspicion"
                />
              ))}
            </div>
          )}
          {state.debugPeeks && (
            <p className="debug-muted" title="Free peeks left today, per player (host only)">
              Peeks left:{' '}
              {Object.entries(state.debugPeeks)
                .map(([id, left]) => `${state.roles[id] ?? '?'} ${left}`)
                .join(' · ')}
            </p>
          )}
          {state.debugBank && (
            <div className="debug-bank" title="Wells Fargone balances (host only)">
              <p className="debug-muted">
                Bank: pot {formatAmount(state.debugBank.pot)}
                {state.debugBank.debt > 0 && ` · owes ${formatAmount(state.debugBank.debt)}`}
                {' · '}
                {Object.keys(state.roles)
                  .sort((a, b) => (state.roles[a]! < state.roles[b]! ? -1 : 1))
                  .map(
                    (id) => `${state.roles[id]} ${formatAmount(state.debugBank?.wallets[id] ?? 0)}`
                  )
                  .join(' · ')}
              </p>
              {state.day.status === 'working' && (
                <button onClick={() => dispatch({ type: 'debugCloseBooks' })}>
                  End the day now
                </button>
              )}
            </div>
          )}
          {state.debugCheats && state.debugCheats.length > 0 && (
            <div
              className="debug-cheats"
              title="The cheat ledger (host only), and which HR case caught each"
            >
              <p className="debug-muted">Cheats</p>
              <ul>
                {state.debugCheats.map((c) => (
                  <li key={c.id}>
                    {state.roles[c.by] ?? '?'} {c.kind} {formatAmount(c.amount)}
                    {c.asked !== c.amount && ` of ${formatAmount(c.asked)}`}
                    {c.outcome && ` · ${c.outcome}`} · {formatGameTime(c.at)}
                    {c.caughtIn && <strong> · caught ({c.caughtIn})</strong>}
                    <span className="debug-muted">
                      {' '}
                      · msgs {c.evidence.messageIds.length} · mail {c.evidence.emailIds.length} · tx{' '}
                      {c.evidence.txIds.length} · peeks {c.evidence.peekIds.length}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {role === 'host' && (
            <div className="debug-skip" title="Sent as host system ticks from the main tab">
              <span>Fast-forward</span>
              {SKIPS.map((s) => (
                <button key={s.ms} onClick={() => skip(s.ms)}>
                  {s.label}
                </button>
              ))}
              {state.day.status === 'working' && toLastMinute > 0 && (
                <button onClick={() => skip(toLastMinute)} title="Fast-forward to 4:59 PM">
                  4:59 PM
                </button>
              )}
            </div>
          )}
          {role === 'host' && hint && <p className="debug-muted">{hint}</p>}
        </div>
      )}
    </aside>
  )
}

function JobMeters({ jobId, defId, d }: { jobId: string; defId?: string; d: JobDebug }) {
  const def = defId ? getJobDef(defId) : undefined
  const mark = def ? (getPerson(def.markId)?.name ?? def.markId) : jobId
  const outcome = d.outcome ? `${d.outcome.kind} at ${formatGameTime(d.outcome.at, true)}` : '—'
  const patience = d.patienceLeftMs === null ? '' : ` · ${Math.ceil(d.patienceLeftMs / 1000)}s`
  const tag = def?.deadEnd ? ' · dead end' : ''
  return (
    <details className={`debug-job ${d.status === 'active' ? '' : 'debug-job-over'}`}>
      <summary>
        <span className="debug-job-name">{mark}</span>{' '}
        <span className={`debug-mood debug-mood-${d.mood}`}>{d.mood}</span>
        <span className="debug-job-line">
          {d.status === 'active' ? d.stage : (d.outcome?.kind ?? d.status)} · T{d.trust} S
          {d.suspicion}
          {patience}
          {tag}
        </span>
      </summary>
      <Meter label="Trust" value={d.trust} kind="trust" />
      <Meter label="Suspicion" value={d.suspicion} kind="suspicion" />
      <dl>
        <dt>Job</dt>
        <dd>
          {jobId} ({defId})
        </dd>
        <dt>Stage</dt>
        <dd>
          {d.stage} ({d.stageReplies} replies)
        </dd>
        <dt>Prompt</dt>
        <dd>{d.promptId}</dd>
        <dt>Turn</dt>
        <dd>{d.turn}</dd>
        <dt>Patience</dt>
        <dd>
          {d.patienceLeftMs === null ? '—' : `${Math.ceil(d.patienceLeftMs / 1000)}s`}
          {d.nudges > 0 && ` (nudged ×${d.nudges})`}
        </dd>
        <dt>Limit left</dt>
        <dd>{formatAmount(d.remainingLimit)}</dd>
        <dt>Time-waster</dt>
        <dd>{d.timeWaster ? 'yes' : 'no'}</dd>
        <dt>Outcome</dt>
        <dd>
          {d.status} · {outcome}
        </dd>
      </dl>
    </details>
  )
}

function Meter({ label, value, kind }: { label: string; value: number; kind: string }) {
  return (
    <div className="debug-meter">
      <span>{label}</span>
      <span className="debug-bar">
        <span className={`debug-fill debug-fill-${kind}`} style={{ width: `${value}%` }} />
      </span>
      <span className="debug-num">{value}</span>
    </div>
  )
}

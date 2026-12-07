import { useState } from 'react'
import { formatGameStamp, formatGameTime } from '../../game/clock'
import { formatAmount } from '../../game/jobs'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import type { GameView, Role } from '../../game/state'
import { useRoute } from '../../router'
import {
  commotionMarkRoute,
  href,
  jobThreadLabel,
  jobThreadRoute,
  linkProps,
  salesFarceHomeRoute,
  salesFarceHrRoute,
  salesFarceLeaderboardRoute,
  salesFarcePipelineRoute,
  wellsFargoneHomeRoute,
} from '../links'
import type { SiteInfo } from '../registry'
import '../sites.css'
import { useTabChrome } from '../useTabChrome'
import { HrPage } from './Hr'
import { Logo, Mascot } from './Logo'
import {
  STAGES,
  bannerFor,
  formatDuration,
  groupPipeline,
  lostReason,
  myTake,
  opportunities,
  quotaProgress,
  repStats,
  teamStats,
  totalReplies,
  type Opportunity,
  type StageId,
} from './pipeline'
import './salesfarce.css'

// Routes: #/salesfarce (home), #/salesfarce/pipeline, #/salesfarce/leaderboard, #/salesfarce/hr.
//
// Everything comes from the player's own view through ./pipeline: shared job threads, the pot,
// settlements and deposits into Operation (both players see those), plus this player's own
// payments and balance. The partner's personal account never reaches this page.

type Tab = 'home' | 'pipeline' | 'leaderboard' | 'hr'

const TAB_TITLES: Record<Tab, string> = {
  home: 'Home',
  pipeline: 'Pipeline',
  leaderboard: 'Leaderboard',
  hr: 'HR',
}

export function SalesFarce({ site }: { site: SiteInfo }) {
  const route = useRoute()
  const tab: Tab =
    route[1] === 'pipeline' || route[1] === 'leaderboard' || route[1] === 'hr' ? route[1] : 'home'
  useTabChrome(site, TAB_TITLES[tab])
  return (
    <div className="site-page sf">
      <TopBar tab={tab} />
      <main className="sf-main">
        {tab === 'pipeline' ? (
          <PipelinePage />
        ) : tab === 'leaderboard' ? (
          <Leaderboard />
        ) : tab === 'hr' ? (
          <HrPage />
        ) : (
          <Home />
        )}
      </main>
      <footer className="sf-footer">
        SalesFarce is a registered trademark of nobody, for legal reasons. Customer success is not
        guaranteed. Customer is used loosely.
      </footer>
    </div>
  )
}

function TopBar({ tab }: { tab: Tab }) {
  const nav = (id: Tab, label: string, to: string[]) => (
    <a href={href(to)} className={tab === id ? 'sf-nav-on' : undefined}>
      {label}
    </a>
  )
  return (
    <header className="sf-top">
      <div className="sf-global">
        <a className="sf-brand" href={href(salesFarceHomeRoute())}>
          <Logo />
          <span className="sf-name">SalesFarce</span>
        </a>
        <span className="sf-search" aria-hidden="true">
          Search Opportunities, Marks, and more…
        </span>
        <span className="sf-trial">Trial: 30 days left (we say that every day)</span>
      </div>
      <nav className="sf-nav" aria-label="SalesFarce">
        <span className="sf-app">Sales Crimes</span>
        {nav('home', 'Home', salesFarceHomeRoute())}
        {nav('pipeline', 'Pipeline', salesFarcePipelineRoute())}
        {nav('leaderboard', 'Leaderboard', salesFarceLeaderboardRoute())}
        {nav('hr', 'HR', salesFarceHrRoute())}
      </nav>
    </header>
  )
}

// ---- Names ----

/** Player ids in role order (A, then B). */
function reps(view: GameView): string[] {
  const order: Role[] = ['A', 'B']
  return Object.keys(view.roles).sort(
    (a, b) => order.indexOf(view.roles[a]!) - order.indexOf(view.roles[b]!)
  )
}

function useRepName() {
  const { players, selfId } = useGameRoom()
  return (id: string, capital = false) => {
    const name = playerName(players, selfId, id)
    return capital && name === 'you' ? 'You' : name
  }
}

// ---- Home ----

function Home() {
  const { state, selfId } = useGameRoom()
  const now = state.work.now
  const opps = opportunities(state)
  const groups = groupPipeline(opps)
  const hot = [...groups.yourMove, ...groups.newLead].slice(0, 5)
  return (
    <>
      <section className="sf-banner" aria-label="Motivation">
        <Mascot />
        <div>
          <p className="sf-banner-who">Rocco, Chief Motivation Officer, says:</p>
          <p className="sf-banner-line">{bannerFor(now)}</p>
        </div>
      </section>
      <div className="sf-grid">
        <QuotaCard />
        <TakeCard selfId={selfId} />
      </div>
      <section className="sf-card" aria-label="Pipeline at a glance">
        <div className="sf-card-head">
          <h2>Pipeline at a glance</h2>
          <a href={href(salesFarcePipelineRoute())}>View full pipeline</a>
        </div>
        <ul className="sf-funnel">
          {STAGES.map((s) => (
            <li key={s.id} className={`sf-funnel-${s.id}`}>
              <a href={href(salesFarcePipelineRoute())}>
                <strong>{groups[s.id].length}</strong>
                <span>{s.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
      <section className="sf-card" aria-label="Needs attention">
        <div className="sf-card-head">
          <h2>Needs attention</h2>
          <span className="sf-muted">Longest waiting first</span>
        </div>
        {hot.length ? (
          <OppTable opps={hot} />
        ) : (
          <p className="sf-muted">
            Nobody is waiting on you. Rocco finds this suspicious. Go check GeeMale.
          </p>
        )}
      </section>
      <TeamTiles />
    </>
  )
}

function QuotaCard() {
  const { state } = useGameRoom()
  const q = quotaProgress(state.bank, state.work.now)
  return (
    <section className="sf-card sf-quota" aria-label="Today’s quota">
      <div className="sf-card-head">
        <h2>Today’s quota</h2>
        <a {...linkProps(wellsFargoneHomeRoute(), 'salesfarce')}>Operation account</a>
      </div>
      {q.closesInMs !== null ? (
        <>
          <p className="sf-quota-nums">
            <strong data-testid="sf-pot">{formatAmount(q.pot)}</strong>
            <span> of {formatAmount(q.owed)}</span>
          </p>
          <div
            className={`sf-bar ${q.pct >= 100 ? 'sf-bar-done' : ''}`}
            role="progressbar"
            aria-label="Operation account toward today’s quota"
            aria-valuemin={0}
            aria-valuemax={q.owed}
            aria-valuenow={Math.min(q.pot, q.owed)}
          >
            <span style={{ width: `${q.pct}%` }} />
          </div>
          <p>
            {q.pct >= 100
              ? `Quota covered with ${formatAmount(q.pot - q.owed)} to spare. Ring the bell.`
              : `${formatAmount(q.owed - q.pot)} to go.`}{' '}
            Books close at {formatGameTime(q.closesAt ?? 0)}:{' '}
            <strong data-testid="sf-closes-in">{formatDuration(q.closesInMs)}</strong> left.
          </p>
          <p className="sf-muted">
            {formatAmount(q.quota)} quota
            {q.debt > 0 && ` + ${formatAmount(q.debt)} carried over from yesterday`}. Only money in
            Operation counts. Money in your pocket counts for nothing (to the Broker).
          </p>
        </>
      ) : (
        <p className="sf-muted">The books are closed for today. Rocco is resting his eyes.</p>
      )}
      {q.last && (
        <p className="sf-settled">
          Day {q.last.day} closed at {formatGameTime(q.last.at)}: {formatAmount(q.last.paid)} to the
          Broker
          {q.last.shortfall > 0
            ? `, ${formatAmount(q.last.shortfall)} short (now debt).`
            : '. Quota hit.'}
        </p>
      )}
    </section>
  )
}

function TakeCard({ selfId }: { selfId: string | null }) {
  const { state } = useGameRoom()
  const take = myTake(state, selfId)
  return (
    <section className="sf-card" aria-label="Your take">
      <div className="sf-card-head">
        <h2>Your take</h2>
        <span className="sf-private">Only you can see this</span>
      </div>
      <dl className="sf-take">
        <div>
          <dt>Collected from marks</dt>
          <dd data-testid="sf-collected">{formatAmount(take.collected)}</dd>
        </div>
        <div>
          <dt>Moved to Operation</dt>
          <dd>{formatAmount(take.deposited)}</dd>
        </div>
        <div>
          <dt>Profit share</dt>
          <dd>{formatAmount(take.shares)}</dd>
        </div>
        <div>
          <dt>In your pocket</dt>
          <dd data-testid="sf-balance">{formatAmount(take.balance)}</dd>
        </div>
      </dl>
      <p className="sf-muted">
        Your partner sees what you move to Operation, not your bank balance. You get the same
        courtesy. Sleep well.
      </p>
    </section>
  )
}

function TeamTiles() {
  const { state } = useGameRoom()
  const t = teamStats(state)
  return (
    <section className="sf-card" aria-label="Team highlights">
      <div className="sf-card-head">
        <h2>Team highlights</h2>
        <a href={href(salesFarceLeaderboardRoute())}>Leaderboard</a>
      </div>
      <ul className="sf-tiles">
        <Tile label="Open opportunities" value={String(t.open)} />
        <Tile label="Closed Won" value={String(t.won)} />
        <Tile
          label="Win rate"
          value={t.winRate === null ? '—' : `${Math.round(t.winRate * 100)}%`}
        />
        <Tile
          label="Avg. time to close"
          value={t.avgCloseMs === null ? '—' : formatDuration(t.avgCloseMs)}
        />
        <Tile
          label="Longest unanswered"
          value={t.longestWaitMs === null ? '—' : formatDuration(t.longestWaitMs)}
        />
        <Tile label="Went cold" value={String(t.cold)} />
      </ul>
    </section>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <li>
      <strong>{value}</strong>
      <span>{label}</span>
    </li>
  )
}

// ---- Pipeline ----

/** Closed stages show this many before "Show all". */
const CLOSED_SHOWN = 5

function PipelinePage() {
  const { state } = useGameRoom()
  const groups = groupPipeline(opportunities(state))
  return (
    <>
      <div className="sf-page-head">
        <h1>Opportunities</h1>
        <p className="sf-muted">
          Every lead the Broker has sent, by stage. Both of you see the same pipeline.
        </p>
      </div>
      <nav className="sf-jump" aria-label="Stages">
        {STAGES.map((s) => (
          <button key={s.id} type="button" onClick={() => jumpTo(s.id)}>
            {s.label} <span className="sf-count">{groups[s.id].length}</span>
          </button>
        ))}
      </nav>
      {STAGES.map((s) => (
        <StageSection key={s.id} id={s.id} opps={groups[s.id]} />
      ))}
    </>
  )
}

/** In-page jumps as buttons, not #anchors: the hash is the route. */
function jumpTo(id: StageId) {
  document.getElementById(`sf-${id}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

function StageSection({ id, opps }: { id: StageId; opps: Opportunity[] }) {
  const info = STAGES.find((s) => s.id === id)!
  const [all, setAll] = useState(false)
  const shown = info.closed && !all ? opps.slice(0, CLOSED_SHOWN) : opps
  return (
    <section className={`sf-card sf-stage sf-stage-${id}`} id={`sf-${id}`} aria-label={info.label}>
      <div className="sf-card-head">
        <h2>
          {info.label} <span className="sf-count">{opps.length}</span>
        </h2>
        <span className="sf-muted">{info.blurb}</span>
      </div>
      {opps.length ? <OppTable opps={shown} /> : <p className="sf-muted sf-empty">Nothing here.</p>}
      {shown.length < opps.length && (
        <button className="sf-more" onClick={() => setAll(true)}>
          Show all {opps.length}
        </button>
      )}
    </section>
  )
}

function OppTable({ opps }: { opps: Opportunity[] }) {
  return (
    <div className="sf-table-wrap">
      <table className="sf-table">
        <thead>
          <tr>
            <th>Mark</th>
            <th>Opportunity</th>
            <th>Channel</th>
            <th>Status</th>
            <th>Last activity</th>
            <th>Replies</th>
            <th>To Operation</th>
            <th>Links</th>
          </tr>
        </thead>
        <tbody>
          {opps.map((o) => (
            <OppRow key={o.job.id} o={o} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function OppRow({ o }: { o: Opportunity }) {
  const { state, selfId } = useGameRoom()
  const repName = useRepName()
  const now = state.work.now
  const job = o.job
  const markFirst = o.markName.split(' ')[0]
  let status: string
  switch (o.stage) {
    case 'waiting':
      status = job.markTyping ? `${markFirst} is typing…` : `Waiting on ${markFirst}`
      break
    case 'inProgress':
      status =
        job.claim?.playerId === selfId
          ? 'You’re replying'
          : `${repName(job.claim!.playerId, true)} is replying`
      break
    case 'yourMove':
    case 'newLead':
      status =
        o.waitingFrom !== null
          ? `Waiting ${formatDuration(now - o.waitingFrom)}`
          : o.stage === 'newLead'
            ? 'Untouched'
            : 'Your move'
      break
    case 'won':
      status = job.lastReplyBy ? `Won by ${repName(job.lastReplyBy)}` : 'Won'
      break
    case 'lost':
      status = lostReason(job) ?? 'Lost'
      break
    case 'cold':
      status = 'Gave up waiting'
      break
  }
  const lastBy = !o.last
    ? null
    : o.last.by.kind === 'mark'
      ? markFirst
      : `${repName(o.last.by.playerId, true)} as ${o.writingAs.split(' ')[0]}`
  const replies = Object.entries(job.repliesBy)
  return (
    <tr data-testid={`sf-opp-${job.id}`}>
      <td className="sf-mark">{o.markName}</td>
      <td className="sf-title" title={o.title}>
        {o.title}
      </td>
      <td>{o.channel === 'email' ? 'Email' : `DMs as ${o.writingAs.split(' ')[0]}`}</td>
      <td>
        <span className={`sf-pill sf-pill-${o.stage}`}>{status}</span>
      </td>
      <td>
        {o.last ? (
          <>
            {formatGameStamp(o.last.at, state.work.now)}
            <span className="sf-muted"> · {lastBy}</span>
          </>
        ) : (
          <>
            {formatGameStamp(job.startedAt, state.work.now)}
            <span className="sf-muted">
              {' '}
              · {o.channel === 'email' ? `${markFirst}’s first email` : 'the Broker’s tip'}
            </span>
          </>
        )}
      </td>
      <td>
        {totalReplies(job) === 0 ? (
          <span className="sf-muted">0</span>
        ) : (
          replies.map(([id, n]) => (
            <span key={id} className="sf-reps">
              {repName(id, true)} {n}
            </span>
          ))
        )}
      </td>
      <td>{o.deposited ? formatAmount(o.deposited) : <span className="sf-muted">—</span>}</td>
      <td className="sf-links">
        <a {...linkProps(jobThreadRoute(job), 'salesfarce')}>{jobThreadLabel(job)}</a>
        <a {...linkProps(commotionMarkRoute(job.markId), 'salesfarce')}>Dossier</a>
      </td>
    </tr>
  )
}

// ---- Leaderboard ----

function Leaderboard() {
  const { state } = useGameRoom()
  const repName = useRepName()
  const ids = reps(state)
  const stats = repStats(state, ids)
  const t = teamStats(state)
  const top = (key: 'replies' | 'won' | 'deposited') => {
    const best = Math.max(...stats.map((s) => s[key]))
    const leaders = stats.filter((s) => s[key] === best)
    return best > 0 && leaders.length === 1 ? leaders[0]!.playerId : null
  }
  const awards = [
    { key: 'replies' as const, title: 'Keyboard Warrior', what: 'most replies sent' },
    { key: 'won' as const, title: 'Bell Ringer', what: 'most Closed Won' },
    { key: 'deposited' as const, title: 'Team Player', what: 'most moved to Operation' },
  ]
  return (
    <>
      <div className="sf-page-head">
        <h1>Leaderboard</h1>
        <p className="sf-muted">
          Healthy competition between the only two employees. HR has been notified (there is no HR).
        </p>
      </div>
      <section className="sf-card" aria-label="Awards">
        <ul className="sf-awards">
          {awards.map((a) => {
            const who = top(a.key)
            return (
              <li key={a.key}>
                <span className="sf-award-title">{a.title}</span>
                <strong>{who ? repName(who, true) : 'Dead heat'}</strong>
                <span className="sf-muted">{a.what}</span>
              </li>
            )
          })}
        </ul>
      </section>
      <section className="sf-card" aria-label="Reps">
        <div className="sf-card-head">
          <h2>By rep</h2>
        </div>
        <div className="sf-table-wrap">
          <table className="sf-table sf-board">
            <thead>
              <tr>
                <th>Rep</th>
                <th>Replies sent</th>
                <th>Closed Won</th>
                <th>Deposits</th>
                <th>Moved to Operation</th>
                <th>HR complaints won</th>
                <th>HR complaints lost</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((s) => (
                <tr key={s.playerId} data-testid={`sf-rep-${s.playerId}`}>
                  <td className="sf-mark">{repName(s.playerId, true)}</td>
                  <td>{s.replies}</td>
                  <td>{s.won}</td>
                  <td>{s.deposits}</td>
                  <td>{formatAmount(s.deposited)}</td>
                  <td>{s.complaintsWon}</td>
                  <td>{s.complaintsLost}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="sf-muted">
          Closed Won goes to whoever sent the winning ask. Moved to Operation counts deposits, which
          both of you can see. Bank balances stay private. If the threads and that column tell
          different stories, that’s a conversation. Or an{' '}
          <a href={href(salesFarceHrRoute())}>HR complaint</a>.
        </p>
      </section>
      <section className="sf-card" aria-label="Team">
        <div className="sf-card-head">
          <h2>Team</h2>
        </div>
        <ul className="sf-tiles">
          <Tile label="Closed Won" value={String(t.won)} />
          <Tile label="Closed Lost" value={String(t.lost)} />
          <Tile label="Ghost town (went cold)" value={String(t.cold)} />
          <Tile
            label="Win rate"
            value={t.winRate === null ? '—' : `${Math.round(t.winRate * 100)}%`}
          />
          <Tile
            label="Avg. lead to Closed Won"
            value={t.avgCloseMs === null ? '—' : formatDuration(t.avgCloseMs)}
          />
          <Tile label="Still open" value={String(t.open)} />
        </ul>
      </section>
    </>
  )
}

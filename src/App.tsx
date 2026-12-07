import { lazy, Suspense, useCallback, useEffect, useRef } from 'react'
import { SessionBar } from './components/SessionBar'
import { Toaster } from './components/Toaster'
import { useHostClock } from './game/clock'
import { GameRoomContext, useGameRoom, type GameRoom } from './game/room'
import { initialGameState, reduceGame, viewGame } from './game/state'
import { useRoom } from './net/useRoom'
import { useRoute } from './router'
import { DaySummary } from './screens/DaySummary'
import { Home } from './screens/Home'
import { Lobby } from './screens/Lobby'
import { WaitingRoom } from './screens/WaitingRoom'
import './screens/shell.css'
import { ComingSoon } from './sites/ComingSoon'
import { Commotion } from './sites/commotion/Commotion'
import { CreepCheck } from './sites/creepcheck/CreepCheck'
import { Fakebook } from './sites/fakebook/Fakebook'
import { GeeMale } from './sites/geemale/GeeMale'
import { InstaBrag } from './sites/instabrag/InstaBrag'
import { findSite, type SiteInfo } from './sites/registry'
import { SalesFarce } from './sites/salesfarce/SalesFarce'
import { Snoogle } from './sites/snoogle/Snoogle'
import { Threddit } from './sites/threddit/Threddit'
import { useTabChrome } from './sites/useTabChrome'
import { WellsFargone } from './sites/wellsfargone/WellsFargone'
import { WorkedUp } from './sites/workedup/WorkedUp'
import { debugRequested } from './debug/flag'

/**
 * Dev builds only, and only with `?debug` in the URL. In production `import.meta.env.DEV` is
 * false, so this is null and the panel's module isn't even bundled.
 */
const DebugPanel =
  import.meta.env.DEV && debugRequested(window.location.search)
    ? lazy(() => import('./debug/DebugPanel'))
    : null

function App() {
  const room: GameRoom = useRoom({
    initialState: initialGameState,
    reduce: reduceGame,
    view: viewGame,
  })
  const route = useRoute()
  const site = findSite(route[0])
  const playing = room.status === 'connected' && room.state.phase === 'playing'
  const showSite = site && playing ? site : undefined

  // Only the host's main tab moves the game clock.
  // Ticks carry who's connected, so a player who left gets logged out of InstaBrag and Fakebook.
  const { dispatchSystem } = room
  const online = useRef<string[]>([])
  useEffect(() => {
    online.current = room.players.map((p) => p.id)
  }, [room.players])
  const tick = useCallback(
    (ms: number) => dispatchSystem({ type: 'tick', ms, online: online.current }),
    [dispatchSystem]
  )
  // Between days the clock is stopped, but ticks still count down the next morning's auto-start.
  // After the last day nothing moves any more.
  const over = room.state.day.status === 'over'
  useHostClock({ enabled: playing && !over && room.role === 'host' && room.isMainTab, tick })

  return (
    <GameRoomContext.Provider value={room}>
      {showSite ? (
        <>
          <SitePage site={showSite} />
          <Toaster />
        </>
      ) : (
        <Shell blockedSite={site} />
      )}
      {playing && <SessionBar />}
      {playing && <DaySummary />}
      {DebugPanel && (
        <Suspense fallback={null}>
          <DebugPanel />
        </Suspense>
      )}
    </GameRoomContext.Provider>
  )
}

/**
 * Picks the page component for a site. Sites are added here as they're built. Each site page
 * calls useTabChrome itself.
 */
function SitePage({ site }: { site: SiteInfo }) {
  switch (site.id) {
    case 'geemale':
      return <GeeMale site={site} />
    case 'snoogle':
      return <Snoogle site={site} />
    case 'workedup':
      return <WorkedUp site={site} />
    case 'threddit':
      return <Threddit site={site} />
    case 'instabrag':
      return <InstaBrag site={site} />
    case 'fakebook':
      return <Fakebook site={site} />
    case 'commotion':
      return <Commotion site={site} />
    case 'creepcheck':
      return <CreepCheck site={site} />
    case 'wellsfargone':
      return <WellsFargone site={site} />
    case 'salesfarce':
      return <SalesFarce site={site} />
    default:
      return <ComingSoon site={site} />
  }
}

/** Lobby, waiting room and home screen. */
function Shell({ blockedSite }: { blockedSite?: SiteInfo }) {
  const room = useGameRoom()
  const connected = room.status === 'connected'
  // Site pages set their own tab title and icon (they can add a subtitle, e.g. "Inbox (3)").
  useTabChrome(undefined)

  return (
    <div className="app-shell">
      <header className="shell-header">
        <div className="brand">
          <span className="dot" />
          <div>
            <p className="eyebrow">Two-player co-op</p>
            <h1>Scammers</h1>
          </div>
        </div>
        {connected && (
          <nav>
            <button className="ghost" onClick={room.leave}>
              Leave
            </button>
          </nav>
        )}
      </header>

      <main className="shell-main">
        {blockedSite && (
          <p className="notice">
            {blockedSite.name} opens once you're in a game. Start or join one below.
          </p>
        )}
        {!connected && <Lobby />}
        {connected && room.state.phase === 'lobby' && <WaitingRoom />}
        {connected && room.state.phase === 'playing' && <Home />}
      </main>
    </div>
  )
}

export default App

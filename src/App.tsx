import { GameRoomContext, useGameRoom, type GameRoom } from './game/room'
import { initialGameState, reduceGame, viewGame } from './game/state'
import { useRoom } from './net/useRoom'
import { useRoute } from './router'
import { Home } from './screens/Home'
import { Lobby } from './screens/Lobby'
import { WaitingRoom } from './screens/WaitingRoom'
import './screens/shell.css'
import { ComingSoon } from './sites/ComingSoon'
import { findSite, type SiteInfo } from './sites/registry'
import { useTabChrome } from './sites/useTabChrome'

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

  useTabChrome(showSite)

  return (
    <GameRoomContext.Provider value={room}>
      {showSite ? <SitePage site={showSite} /> : <Shell blockedSite={site} />}
    </GameRoomContext.Provider>
  )
}

/** Picks the page component for a site. Sites are added here as they're built. */
function SitePage({ site }: { site: SiteInfo }) {
  return <ComingSoon site={site} />
}

/** Lobby, waiting room and home screen. */
function Shell({ blockedSite }: { blockedSite?: SiteInfo }) {
  const room = useGameRoom()
  const connected = room.status === 'connected'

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

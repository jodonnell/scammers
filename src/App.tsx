import { useState } from 'react'
import './App.css'
import { initialGameState, reduceGame, viewGame } from './game/state'
import { inviteLinkForRoom, roomCodeFromUrl } from './net/roomCode'
import { useRoom } from './net/useRoom'

const NAME_KEY = 'scammers.playerName'

function App() {
  const room = useRoom({ initialState: initialGameState, reduce: reduceGame, view: viewGame })
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '')
  const [joinCode, setJoinCode] = useState(() => roomCodeFromUrl() ?? '')
  const [copied, setCopied] = useState(false)

  const playerName = name.trim() || 'Player'
  const saveName = () => localStorage.setItem(NAME_KEY, name.trim())
  const busy = room.status === 'connecting'
  const inRoom = room.status === 'connected'

  const copyInvite = async () => {
    if (!room.roomCode) return
    await navigator.clipboard.writeText(inviteLinkForRoom(room.roomCode))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const nameOf = (id: string | null) => room.players.find((p) => p.id === id)?.name ?? 'someone'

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
        {inRoom && (
          <nav>
            <button className="ghost" onClick={room.leave}>
              Leave
            </button>
          </nav>
        )}
      </header>

      <main className="shell-main">
        {!inRoom && (
          <section className="panel lobby">
            <p className="eyebrow">Lobby</p>
            <label className="field">
              <span>Your name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={saveName}
                placeholder="Player"
                maxLength={32}
              />
            </label>

            <div className="grid">
              <div className="stack">
                <h2>Host a game</h2>
                <p className="muted">Get a room code to send to your partner.</p>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    saveName()
                    void room.host(playerName)
                  }}
                >
                  Host Game
                </button>
              </div>

              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  saveName()
                  void room.join(joinCode, playerName)
                }}
              >
                <h2>Join a game</h2>
                <input
                  className="code-input"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ROOM CODE"
                  aria-label="Room code"
                  maxLength={8}
                  autoComplete="off"
                />
                <button className="primary" type="submit" disabled={busy || !joinCode.trim()}>
                  Join
                </button>
              </form>
            </div>

            {busy && (
              <p className="muted">
                {room.role === 'host' ? 'Opening room…' : `Joining ${room.roomCode}…`}
              </p>
            )}
            {room.status === 'error' && (
              <p className="error" role="alert">
                {room.error}
              </p>
            )}
          </section>
        )}

        {inRoom && (
          <>
            <section className="panel">
              <p className="eyebrow">Room code</p>
              <div className="room-code-row">
                <span className="room-code">{room.roomCode}</span>
                {room.role === 'host' && (
                  <button className="ghost" onClick={() => void copyInvite()}>
                    {copied ? 'Copied!' : 'Copy invite link'}
                  </button>
                )}
              </div>
              <ul>
                {room.players.map((p) => (
                  <li key={p.id}>
                    {p.name}
                    {p.isHost && ' (host)'}
                    {p.id === room.selfId && ' (you)'}
                  </li>
                ))}
              </ul>
              {room.players.length < 2 && <p className="muted">Waiting for your partner…</p>}
            </section>

            <section className="panel stack">
              <p className="eyebrow">Connection test</p>
              <p className="muted">
                Shared clicks: <strong>{room.state.clicks}</strong>
                {room.state.lastClickBy && ` (last by ${nameOf(room.state.lastClickBy)})`}
              </p>
              <button className="primary" onClick={() => room.dispatch({ type: 'click' })}>
                Click
              </button>
              <p className="muted">
                Your secret clicks: <strong>{room.state.mySecretClicks}</strong> (your partner can't
                see these)
              </p>
              <button className="ghost" onClick={() => room.dispatch({ type: 'secretClick' })}>
                Secret click
              </button>
              <p className="muted">
                Open this page in another tab to see the multi-tab sync: it mirrors this one.
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  )
}

export default App

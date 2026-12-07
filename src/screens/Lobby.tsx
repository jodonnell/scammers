import { useState } from 'react'
import { useGameRoom } from '../game/room'
import { roomCodeFromUrl } from '../net/roomCode'

const NAME_KEY = 'scammers.playerName'

/** Before connecting: pick a name, then host or join. */
export function Lobby() {
  const room = useGameRoom()
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '')
  const [joinCode, setJoinCode] = useState(() => roomCodeFromUrl() ?? '')

  const playerName = name.trim() || 'Player'
  const saveName = () => localStorage.setItem(NAME_KEY, name.trim())
  const busy = room.status === 'connecting'

  return (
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
  )
}

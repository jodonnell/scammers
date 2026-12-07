import { useState } from 'react'
import { useGameRoom } from '../game/room'
import { ROLE_INFO } from '../game/state'
import { inviteLinkForRoom } from '../net/roomCode'

/** Room code, invite link and the player list with roles. */
export function RoomInfo() {
  const room = useGameRoom()
  const [copied, setCopied] = useState(false)

  const copyInvite = async () => {
    if (!room.roomCode) return
    await navigator.clipboard.writeText(inviteLinkForRoom(room.roomCode))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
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
        {room.players.map((p) => {
          const role = room.state.roles[p.id]
          return (
            <li key={p.id}>
              {p.name}
              {p.isHost && ' (host)'}
              {p.id === room.selfId && ' (you)'}
              {role && <span className="role-tag">{ROLE_INFO[role].title}</span>}
            </li>
          )
        })}
      </ul>
      {room.players.length < 2 && <p className="muted">Waiting for your partner…</p>}
    </section>
  )
}

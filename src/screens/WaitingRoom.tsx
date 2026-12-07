import { useGameRoom } from '../game/room'
import { ROLE_INFO, bothRolesTaken, type Role } from '../game/state'
import { RoomInfo } from './RoomInfo'

/** Connected, game not started: pick roles, then start. */
export function WaitingRoom() {
  const room = useGameRoom()
  const { roles, myRole } = room.state
  const nameOf = (role: Role) => {
    const id = Object.keys(roles).find((pid) => roles[pid] === role)
    return room.players.find((p) => p.id === id)?.name
  }
  const ready = room.players.length === 2 && bothRolesTaken(roles)

  return (
    <>
      <RoomInfo />
      <section className="panel stack">
        <p className="eyebrow">Pick your role</p>
        <div className="role-grid">
          {(['A', 'B'] as const).map((role) => {
            const holder = nameOf(role)
            const mine = myRole === role
            return (
              <button
                key={role}
                className={`role-card${mine ? ' selected' : ''}`}
                aria-pressed={mine}
                onClick={() => room.dispatch({ type: 'pickRole', role: mine ? null : role })}
              >
                <strong>{ROLE_INFO[role].title}</strong>
                <span>{ROLE_INFO[role].perk}</span>
                <span className="role-holder">{holder ? `Taken by ${holder}` : 'Available'}</span>
              </button>
            )
          })}
        </div>
        <button
          className="primary"
          disabled={!ready}
          onClick={() =>
            room.dispatch({ type: 'start', seed: Math.floor(Math.random() * 0x100000000) })
          }
        >
          Start game
        </button>
        {!ready && <p className="muted">Both players need to pick a role.</p>}
      </section>
    </>
  )
}

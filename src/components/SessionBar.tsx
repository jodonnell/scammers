// A reminder on every page while this player is logged into a persona from an unrecognized
// device (Player A on InstaBrag): the session keeps raising her suspicious-login meter on the
// host, so it shouldn't be easy to forget. Player B's burner phone never shows it.

import { useGameRoom } from '../game/room'
import { getPerson } from '../world'
import './sessionBar.css'

export function SessionBar() {
  const { state, dispatch } = useGameRoom()
  const { as, unrecognized } = state.instabrag
  if (!as || !unrecognized) return null
  const handle = getPerson(as)?.handles.instabrag ?? as
  return (
    <div className="session-bar" role="status" aria-label="InstaBrag session">
      <span>
        Logged into InstaBrag as <strong>@{handle}</strong> from this computer
      </span>
      <button type="button" onClick={() => dispatch({ type: 'instabragSwitch', personaId: null })}>
        Log out
      </button>
    </div>
  )
}

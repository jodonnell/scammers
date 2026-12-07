// A reminder on every page while this player is logged into a persona from an unrecognized
// device (Player A on InstaBrag or Fakebook): the session keeps raising her suspicious-login
// meter on the host, so it shouldn't be easy to forget. Player B's burner phone never shows it.

import { useGameRoom } from '../game/room'
import { getPerson } from '../world'
import './sessionBar.css'

export function SessionBar() {
  const { state, dispatch } = useGameRoom()
  const ib = state.instabrag.as && state.instabrag.unrecognized ? state.instabrag.as : null
  const fb = state.fakebook.as && state.fakebook.unrecognized ? state.fakebook.as : null
  if (!ib && !fb) return null
  return (
    <div className="session-bars">
      {ib && (
        <div className="session-bar" role="status" aria-label="InstaBrag session">
          <span>
            Logged into InstaBrag as <strong>@{getPerson(ib)?.handles.instabrag ?? ib}</strong> from
            this computer
          </span>
          <button
            type="button"
            onClick={() => dispatch({ type: 'instabragSwitch', personaId: null })}
          >
            Log out
          </button>
        </div>
      )}
      {fb && (
        <div className="session-bar" role="status" aria-label="Fakebook session">
          <span>
            Logged into Fakebook as <strong>{getPerson(fb)?.name ?? fb}</strong> from this computer
          </span>
          <button
            type="button"
            onClick={() => dispatch({ type: 'fakebookSwitch', personaId: null })}
          >
            Log out
          </button>
        </div>
      )}
    </div>
  )
}

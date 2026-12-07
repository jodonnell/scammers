import { useEffect, useState, useSyncExternalStore } from 'react'
import { RoomClient, type RoomOptions } from './RoomClient'
import { SharedRoom, openTabChannel } from './SharedRoom'

/**
 * React binding for a room shared across this player's tabs. Options are read once on first
 * render. Returns the current room snapshot plus host/join/leave/dispatch.
 */
export function useRoom<S, A, V = S>(options: RoomOptions<S, A, V>) {
  const [room] = useState(() => new SharedRoom(new RoomClient(options), openTabChannel()))
  const snapshot = useSyncExternalStore(room.subscribe, room.getSnapshot)

  useEffect(() => {
    // Closing the main tab tears down the connection right away so the other player
    // finds out immediately instead of waiting for the heartbeat timeout.
    window.addEventListener('pagehide', room.dispose)
    return () => {
      window.removeEventListener('pagehide', room.dispose)
      room.dispose()
    }
  }, [room])

  return {
    ...snapshot,
    host: room.host,
    join: room.join,
    leave: room.leave,
    dispatch: room.dispatch,
    /** Host's main tab only; a no-op elsewhere. For system actions like clock ticks. */
    dispatchSystem: room.dispatchSystem,
    /** This tab owns the connection (re-read on every snapshot change). */
    isMainTab: room.isMainTab(),
  }
}

import { useEffect, useState, useSyncExternalStore } from 'react'
import { RoomClient, type RoomOptions } from './RoomClient'

/**
 * React binding for RoomClient. Options are read once on first render.
 * Returns the current room snapshot plus host/join/leave/dispatch.
 */
export function useRoom<S, A>(options: RoomOptions<S, A>) {
  const [client] = useState(() => new RoomClient(options))
  const snapshot = useSyncExternalStore(client.subscribe, client.getSnapshot)

  useEffect(() => {
    // Closing the tab tears down the connection right away so the other side
    // finds out immediately instead of waiting for the heartbeat timeout.
    window.addEventListener('pagehide', client.leave)
    return () => {
      window.removeEventListener('pagehide', client.leave)
      client.leave()
    }
  }, [client])

  return {
    ...snapshot,
    host: client.host,
    join: client.join,
    leave: client.leave,
    dispatch: client.dispatch,
  }
}

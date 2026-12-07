// Wire protocol between host and guests. The host is authoritative: guests send
// actions, the host runs them through the game reducer and broadcasts the full state.

/** Bump when the message format changes so mismatched builds refuse to connect. */
export const PROTOCOL_VERSION = 1

/**
 * The player id the host uses for its own system actions (e.g. clock ticks). PeerJS ids are
 * never empty, so no peer can claim it.
 */
export const SYSTEM_PLAYER_ID = ''

export interface Player {
  id: string
  name: string
  isHost: boolean
}

export type GuestMessage<A> =
  | { type: 'hello'; name: string; version: number }
  | { type: 'action'; action: A }
  | { type: 'ping' }

export type HostMessage<S> =
  | { type: 'welcome'; playerId: string }
  | { type: 'state'; state: S; players: Player[] }
  | { type: 'reject'; reason: string }
  | { type: 'ping' }

/** Minimal shape check; the game reducer is responsible for validating action payloads. */
export function isMessage(raw: unknown): raw is { type: string } {
  return (
    typeof raw === 'object' && raw !== null && typeof (raw as { type?: unknown }).type === 'string'
  )
}

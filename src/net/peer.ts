// The subset of PeerJS that RoomClient uses. Tests substitute an in-memory fake.

export interface PeerErrorLike {
  type: string
  message?: string
}

export interface ConnLike {
  /** The remote peer's id. */
  readonly peer: string
  on(event: 'open' | 'close', fn: () => void): unknown
  on(event: 'data', fn: (data: unknown) => void): unknown
  on(event: 'error', fn: (err: unknown) => void): unknown
  send(data: unknown): void
  close(): void
}

export interface PeerLike {
  readonly id: string
  readonly destroyed: boolean
  on(event: 'open', fn: (id: string) => void): unknown
  on(event: 'connection', fn: (conn: ConnLike) => void): unknown
  on(event: 'error', fn: (err: PeerErrorLike) => void): unknown
  on(event: 'disconnected', fn: () => void): unknown
  connect(id: string, options?: { reliable?: boolean }): ConnLike
  reconnect(): void
  destroy(): void
}

/** Pass an id to claim it (host), or omit it to get a random one (guest). */
export type PeerFactory = (id?: string) => Promise<PeerLike>

/** Default factory: loads PeerJS lazily and uses its free public signaling server. */
export const createPeerJsPeer: PeerFactory = async (id) => {
  const { Peer } = await import('peerjs')
  const peer = id ? new Peer(id) : new Peer()
  return peer as unknown as PeerLike
}

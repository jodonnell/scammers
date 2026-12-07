import {
  createPeerJsPeer,
  type ConnLike,
  type PeerErrorLike,
  type PeerFactory,
  type PeerLike,
} from './peer'
import {
  PROTOCOL_VERSION,
  SYSTEM_PLAYER_ID,
  isMessage,
  type GuestMessage,
  type HostMessage,
  type Player,
} from './protocol'
import { generateRoomCode, isValidRoomCode, normalizeRoomCode, peerIdForRoom } from './roomCode'

export type RoomStatus = 'idle' | 'connecting' | 'connected' | 'error'
export type RoomRole = 'host' | 'guest'

export interface RoomSnapshot<V> {
  status: RoomStatus
  role: RoomRole | null
  roomCode: string | null
  /** This browser's player id once connected. */
  selfId: string | null
  players: Player[]
  /** This player's view of the game state (see RoomOptions.view). */
  state: V
  error: string | null
}

export interface RoomOptions<S, A, V = S> {
  initialState: S
  /** Runs only on the host. Must return a new object to signal a change (treat state as immutable). */
  reduce: (state: S, action: A, playerId: string) => S
  /**
   * What each player is allowed to see. Runs on the host; only the result is sent to that
   * player, so anything left out never reaches their browser. Default: the full state.
   * Called with playerId '' while not in a room.
   */
  view?: (state: S, playerId: string) => V
  /** Including the host. Default 2. */
  maxPlayers?: number
  createPeer?: PeerFactory
  /** How often to ping the other side. Default 2s. */
  heartbeatMs?: number
  /** Drop a peer we haven't heard from in this long. Default 10s. */
  peerTimeoutMs?: number
  /** Give up joining if the host can't be reached in this long. Default 15s. */
  joinTimeoutMs?: number
  /** Attempts at finding an unused room code. Default 5. */
  maxCodeAttempts?: number
}

interface GuestEntry {
  conn: ConnLike
  name: string
  lastSeen: number
}

type OpenResult = { peer: PeerLike } | { error: PeerErrorLike }

/**
 * Host-authoritative room over PeerJS. One instance per browser tab; call host() or join().
 * Framework-agnostic: subscribe()/getSnapshot() plug straight into useSyncExternalStore.
 */
export class RoomClient<S, A, V = S> {
  private readonly opts: Required<Omit<RoomOptions<S, A, V>, 'initialState' | 'reduce'>> &
    Pick<RoomOptions<S, A, V>, 'initialState' | 'reduce'>
  private snapshot: RoomSnapshot<V>
  /** Host only: the authoritative state. Players (including the host's UI) only see views of it. */
  private fullState: S
  private readonly listeners = new Set<() => void>()

  private peer: PeerLike | null = null
  private selfName = ''
  /** Incremented on every host/join/leave so callbacks from a torn-down session are ignored. */
  private generation = 0
  private timers: ReturnType<typeof setTimeout>[] = []

  // Host side
  private readonly guests = new Map<string, GuestEntry>()
  // Guest side
  private hostConn: ConnLike | null = null
  private hostLastSeen = 0

  constructor(options: RoomOptions<S, A, V>) {
    this.fullState = options.initialState
    this.opts = {
      view: (state) => state as unknown as V,
      maxPlayers: 2,
      createPeer: createPeerJsPeer,
      heartbeatMs: 2000,
      peerTimeoutMs: 10000,
      joinTimeoutMs: 15000,
      maxCodeAttempts: 5,
      ...options,
    }
    this.snapshot = this.idleSnapshot()
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): RoomSnapshot<V> => this.snapshot

  /** Create a room with a fresh code. Resolves once the room is open (or failed). */
  host = async (name: string): Promise<void> => {
    const gen = this.reset()
    this.selfName = name
    this.fullState = this.opts.initialState
    this.update({ status: 'connecting', role: 'host' })

    for (let attempt = 0; attempt < this.opts.maxCodeAttempts; attempt++) {
      const code = generateRoomCode()
      const result = await this.openPeer(peerIdForRoom(code))
      if (gen !== this.generation) {
        if ('peer' in result) result.peer.destroy()
        return
      }
      if ('error' in result) {
        if (result.error.type === 'unavailable-id') continue // code taken, try another
        return this.fail(describePeerError(result.error))
      }
      return this.startHosting(result.peer, code, gen)
    }
    this.fail('Could not find a free room code. Try again.')
  }

  /** Join an existing room by code. Resolves once connected (or failed). */
  join = async (rawCode: string, name: string): Promise<void> => {
    const code = normalizeRoomCode(rawCode)
    const gen = this.reset()
    this.selfName = name
    if (!isValidRoomCode(code)) {
      return this.fail('Room codes are 5 letters/numbers.')
    }
    this.update({ status: 'connecting', role: 'guest', roomCode: code })

    const result = await this.openPeer()
    if (gen !== this.generation) {
      if ('peer' in result) result.peer.destroy()
      return
    }
    if ('error' in result) return this.fail(describePeerError(result.error))

    const peer = result.peer
    this.peer = peer
    let settle!: () => void
    const done = new Promise<void>((resolve) => (settle = resolve))
    const stopWaiting = this.subscribe(() => {
      if (this.snapshot.status !== 'connecting' || gen !== this.generation) settle()
    })

    peer.on('error', (err) => {
      if (gen !== this.generation) return
      if (this.snapshot.status !== 'connecting') return console.warn('[room] peer error', err)
      this.fail(
        err.type === 'peer-unavailable'
          ? `No game found with code ${code}.`
          : describePeerError(err)
      )
    })

    const conn = peer.connect(peerIdForRoom(code), { reliable: true })
    this.hostConn = conn
    this.addTimer(
      setTimeout(() => {
        if (gen === this.generation && this.snapshot.status === 'connecting') {
          this.fail("Couldn't reach the host. Their network may be blocking peer-to-peer.")
        }
      }, this.opts.joinTimeoutMs)
    )

    conn.on('open', () => {
      if (gen !== this.generation) return
      this.sendToHost({ type: 'hello', name, version: PROTOCOL_VERSION })
    })
    conn.on('data', (raw) => {
      if (gen !== this.generation || !isMessage(raw)) return
      this.hostLastSeen = Date.now()
      const msg = raw as HostMessage<V>
      switch (msg.type) {
        case 'welcome':
          this.update({ status: 'connected', selfId: msg.playerId })
          this.startGuestHeartbeat(gen)
          break
        case 'state':
          this.update({ state: msg.state, players: msg.players })
          break
        case 'reject':
          this.fail(msg.reason)
          break
      }
    })
    const onLost = () => {
      if (gen !== this.generation) return
      this.fail(
        this.snapshot.status === 'connected' ? 'The host left the game.' : 'Connection closed.'
      )
    }
    conn.on('close', onLost)
    conn.on('error', onLost)

    await done
    stopWaiting()
  }

  /** Disconnect and return to idle. Safe to call at any time. */
  leave = (): void => {
    this.reset()
    this.update(this.idleSnapshot())
  }

  /** Host applies the action locally; guests forward it to the host. Ignored when not connected. */
  /**
   * Host only (a no-op on guests): run an action as the system rather than as a player, e.g. a
   * clock tick. The reducer sees playerId SYSTEM_PLAYER_ID, which no peer can have.
   */
  dispatchSystem = (action: A): void => {
    const { status, role } = this.snapshot
    if (status === 'connected' && role === 'host') this.applyAction(action, SYSTEM_PLAYER_ID)
  }

  dispatch = (action: A): void => {
    const { status, role, selfId } = this.snapshot
    if (status !== 'connected' || !selfId) return
    if (role === 'host') this.applyAction(action, selfId)
    else this.sendToHost({ type: 'action', action })
  }

  // ---- host internals ----

  private startHosting(peer: PeerLike, code: string, gen: number) {
    this.peer = peer
    peer.on('connection', (conn) => this.acceptGuest(conn, gen))
    // Losing the signaling server doesn't break existing connections, but new guests need it.
    peer.on('disconnected', () => {
      if (gen === this.generation && !peer.destroyed) peer.reconnect()
    })
    peer.on('error', (err) => {
      if (gen === this.generation) console.warn('[room] peer error', err)
    })
    this.update({
      status: 'connected',
      roomCode: code,
      selfId: peer.id,
      players: [{ id: peer.id, name: this.selfName, isHost: true }],
      state: this.opts.view(this.fullState, peer.id),
    })

    this.addTimer(
      setInterval(() => {
        const now = Date.now()
        for (const [id, guest] of this.guests) {
          if (now - guest.lastSeen > this.opts.peerTimeoutMs) this.dropGuest(id, gen)
          else safeSend(guest.conn, { type: 'ping' } satisfies HostMessage<V>)
        }
      }, this.opts.heartbeatMs)
    )
  }

  private acceptGuest(conn: ConnLike, gen: number) {
    conn.on('data', (raw) => {
      if (gen !== this.generation || !isMessage(raw)) return
      const msg = raw as GuestMessage<A>
      const known = this.guests.get(conn.peer)

      if (msg.type === 'hello') {
        if (known) return
        if (msg.version !== PROTOCOL_VERSION) {
          return this.reject(conn, 'Game version mismatch. Both players should refresh the page.')
        }
        if (this.guests.size + 1 >= this.opts.maxPlayers) {
          return this.reject(conn, 'That room is full.')
        }
        this.guests.set(conn.peer, {
          conn,
          name: String(msg.name).slice(0, 32) || 'Player',
          lastSeen: Date.now(),
        })
        safeSend(conn, { type: 'welcome', playerId: conn.peer } satisfies HostMessage<V>)
        this.update({ players: this.currentPlayers() })
        this.broadcastState()
        return
      }

      if (!known) return // ignore anything before hello
      known.lastSeen = Date.now()
      if (msg.type === 'action') this.applyAction(msg.action, conn.peer)
    })
    conn.on('close', () => this.dropGuest(conn.peer, gen))
    conn.on('error', () => this.dropGuest(conn.peer, gen))
  }

  private reject(conn: ConnLike, reason: string) {
    safeSend(conn, { type: 'reject', reason } satisfies HostMessage<V>)
    // Give the message a moment to flush before closing.
    this.addTimer(setTimeout(() => conn.close(), 500))
  }

  private dropGuest(id: string, gen: number) {
    if (gen !== this.generation) return
    const guest = this.guests.get(id)
    if (!guest) return
    this.guests.delete(id)
    guest.conn.close()
    this.update({ players: this.currentPlayers() })
    this.broadcastState()
  }

  private applyAction(action: A, playerId: string) {
    let next: S
    try {
      next = this.opts.reduce(this.fullState, action, playerId)
    } catch (err) {
      console.error('[room] reducer threw on action', action, err)
      return
    }
    if (next === this.fullState) return
    this.fullState = next
    this.update({ state: this.opts.view(next, this.snapshot.selfId ?? '') })
    this.broadcastState()
  }

  private broadcastState() {
    const { players } = this.snapshot
    for (const [id, guest] of this.guests) {
      const state = this.opts.view(this.fullState, id)
      safeSend(guest.conn, { type: 'state', state, players } satisfies HostMessage<V>)
    }
  }

  private currentPlayers(): Player[] {
    const self: Player = { id: this.peer?.id ?? '', name: this.selfName, isHost: true }
    const others = [...this.guests].map(([id, g]) => ({ id, name: g.name, isHost: false }))
    return [self, ...others]
  }

  // ---- guest internals ----

  private startGuestHeartbeat(gen: number) {
    this.addTimer(
      setInterval(() => {
        if (gen !== this.generation) return
        if (Date.now() - this.hostLastSeen > this.opts.peerTimeoutMs) {
          this.fail('Lost connection to the host.')
        } else {
          this.sendToHost({ type: 'ping' })
        }
      }, this.opts.heartbeatMs)
    )
  }

  private sendToHost(msg: GuestMessage<A>) {
    if (this.hostConn) safeSend(this.hostConn, msg)
  }

  // ---- shared ----

  /** Resolves when the peer registers with the signaling server, or with the error if it can't. */
  private async openPeer(id?: string): Promise<OpenResult> {
    let peer: PeerLike
    try {
      peer = await this.opts.createPeer(id)
    } catch (err) {
      return { error: { type: 'browser-incompatible', message: String(err) } }
    }
    return new Promise((resolve) => {
      let settled = false
      peer.on('open', () => {
        if (settled) return
        settled = true
        resolve({ peer })
      })
      peer.on('error', (error) => {
        if (settled) return
        settled = true
        peer.destroy()
        resolve({ error })
      })
    })
  }

  private reset(): number {
    this.generation++
    for (const t of this.timers) clearTimeout(t) // clearTimeout also clears intervals
    this.timers = []
    this.guests.clear()
    this.hostConn = null
    this.peer?.destroy() // closes all data connections
    this.peer = null
    return this.generation
  }

  private fail(message: string) {
    const { role, roomCode } = this.snapshot
    this.reset()
    this.update({ ...this.idleSnapshot(), status: 'error', role, roomCode, error: message })
  }

  private addTimer(t: ReturnType<typeof setTimeout>) {
    this.timers.push(t)
  }

  private idleSnapshot(): RoomSnapshot<V> {
    this.fullState = this.opts.initialState
    return {
      status: 'idle',
      role: null,
      roomCode: null,
      selfId: null,
      players: [],
      state: this.opts.view(this.opts.initialState, ''),
      error: null,
    }
  }

  private update(patch: Partial<RoomSnapshot<V>>) {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const l of this.listeners) l()
  }
}

function safeSend(conn: ConnLike, msg: unknown) {
  try {
    conn.send(msg)
  } catch (err) {
    console.warn('[room] send failed', err)
  }
}

function describePeerError(err: PeerErrorLike): string {
  switch (err.type) {
    case 'browser-incompatible':
      return "This browser doesn't support peer-to-peer connections."
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
      return "Couldn't reach the matchmaking server. Check your connection and try again."
    default:
      return err.message || `Connection error (${err.type}).`
  }
}

// In-memory stand-in for PeerJS so networking can be tested without WebRTC.
import type { ConnLike, PeerErrorLike, PeerFactory, PeerLike } from '../src/net/peer'

type Listener = (...args: never[]) => void

class Emitter {
  private listeners = new Map<string, Listener[]>()
  on(event: string, fn: Listener): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), fn])
    return this
  }
  emit(event: string, ...args: unknown[]) {
    for (const fn of this.listeners.get(event) ?? []) (fn as (...a: unknown[]) => void)(...args)
  }
}

const tick = (fn: () => void) => queueMicrotask(fn)
// Signaling-server responses arrive on a later task, like real network I/O.
const later = (fn: () => void) => setTimeout(fn, 0)

export class FakeConn extends Emitter implements ConnLike {
  other!: FakeConn
  closed = false
  readonly peer: string
  constructor(peer: string) {
    super()
    this.peer = peer
  }
  send(data: unknown) {
    if (this.closed) return
    const copy = structuredClone(data)
    tick(() => !this.other.closed && this.other.emit('data', copy))
  }
  close() {
    if (this.closed) return
    this.closed = true
    this.other.closed = true
    tick(() => {
      this.emit('close')
      this.other.emit('close')
    })
  }
}

export class FakePeer extends Emitter implements PeerLike {
  destroyed = false
  readonly conns: FakeConn[] = []
  readonly id: string
  private readonly net: FakeNetwork

  constructor(net: FakeNetwork, id?: string) {
    super()
    this.net = net
    this.id = id ?? `guest-${++net.counter}`
    later(() => {
      if (net.peers.has(this.id)) {
        this.emit('error', { type: 'unavailable-id' } satisfies PeerErrorLike)
      } else {
        net.peers.set(this.id, this)
        this.emit('open', this.id)
      }
    })
  }

  connect(id: string): FakeConn {
    const local = new FakeConn(id)
    this.conns.push(local)
    later(() => {
      const target = this.net.peers.get(id)
      if (!target || target.destroyed) {
        this.emit('error', { type: 'peer-unavailable' } satisfies PeerErrorLike)
        return
      }
      const remote = new FakeConn(this.id)
      local.other = remote
      remote.other = local
      target.conns.push(remote)
      target.emit('connection', remote)
      tick(() => {
        remote.emit('open')
        local.emit('open')
      })
    })
    return local
  }

  reconnect() {}

  destroy() {
    if (this.destroyed) return
    this.destroyed = true
    if (this.net.peers.get(this.id) === this) this.net.peers.delete(this.id)
    for (const c of this.conns) if (c.other) c.close()
  }
}

export class FakeNetwork {
  peers = new Map<string, FakePeer>()
  counter = 0
  createPeer: PeerFactory = async (id) => new FakePeer(this, id)
}

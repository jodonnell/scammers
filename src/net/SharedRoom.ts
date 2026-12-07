import type { RoomClient, RoomSnapshot } from './RoomClient'

// Lets one player use several tabs (email, banking, ...). The tab that hosts or joins is the
// "main" tab and owns the network connection. Other tabs in the same browser mirror its
// snapshot over BroadcastChannel and forward their actions to it. Closing the main tab
// leaves the game.

type TabMessage<V, A> =
  | { type: 'hello' }
  | { type: 'snapshot'; snapshot: RoomSnapshot<V> }
  | { type: 'dispatch'; action: A }
  | { type: 'leave' }

/** Minimal BroadcastChannel surface so tests can pass a fake. */
export interface ChannelLike {
  postMessage(msg: unknown): void
  onmessage: ((ev: MessageEvent) => void) | null
  close(): void
}

export class SharedRoom<S, A, V> {
  private readonly client: RoomClient<S, A, V>
  private readonly channel: ChannelLike | null
  /** True while this tab owns a session (from host/join until it ends). */
  private isMain = false
  /** The main tab's snapshot, when another tab is main. */
  private mirrored: RoomSnapshot<V> | null = null
  private readonly listeners = new Set<() => void>()

  constructor(client: RoomClient<S, A, V>, channel: ChannelLike | null) {
    this.client = client
    this.channel = channel
    client.subscribe(() => {
      if (this.isMain) {
        const snapshot = client.getSnapshot()
        this.post({ type: 'snapshot', snapshot })
        // Session over: stop claiming main so this tab can mirror another one again.
        if (snapshot.status === 'idle' || snapshot.status === 'error') this.isMain = false
      }
      this.notify()
    })
    if (channel) {
      channel.onmessage = (ev) => this.receive(ev.data as TabMessage<V, A>)
      this.post({ type: 'hello' }) // ask an existing main tab for its snapshot
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): RoomSnapshot<V> =>
    !this.isMain && this.mirrored ? this.mirrored : this.client.getSnapshot()

  host = (name: string) => {
    this.becomeMain()
    return this.client.host(name)
  }

  join = (code: string, name: string) => {
    this.becomeMain()
    return this.client.join(code, name)
  }

  leave = () => {
    if (!this.isMain && this.mirrored) {
      this.post({ type: 'leave' })
      this.mirrored = null
      this.notify()
    } else {
      this.client.leave()
    }
  }

  dispatch = (action: A) => {
    if (!this.isMain && this.mirrored) this.post({ type: 'dispatch', action })
    else this.client.dispatch(action)
  }

  /** Host's main tab only (never forwarded from other tabs). See RoomClient.dispatchSystem. */
  dispatchSystem = (action: A) => {
    if (this.isMain) this.client.dispatchSystem(action)
  }

  /** True if this tab owns the connection (it hosted or joined), not a mirror of another tab. */
  isMainTab = (): boolean => this.isMain

  /** Call when the tab closes or the component unmounts. Leaves the game if this is the main tab. */
  dispose = () => {
    if (this.isMain) this.client.leave()
  }

  private becomeMain() {
    this.isMain = true
    this.mirrored = null
  }

  private receive(msg: TabMessage<V, A>) {
    switch (msg.type) {
      case 'hello':
        if (this.isMain) this.post({ type: 'snapshot', snapshot: this.client.getSnapshot() })
        break
      case 'snapshot':
        if (this.isMain) return
        this.mirrored = msg.snapshot.status === 'idle' ? null : msg.snapshot
        this.notify()
        break
      case 'dispatch':
        if (this.isMain) this.client.dispatch(msg.action)
        break
      case 'leave':
        if (this.isMain) this.client.leave()
        break
    }
  }

  private post(msg: TabMessage<V, A>) {
    this.channel?.postMessage(msg)
  }

  private notify() {
    for (const l of this.listeners) l()
  }
}

/**
 * Tabs that share a channel act as one player. Add `?seat=2` (any value) to the URL to give a
 * tab its own channel, e.g. to play both sides in one browser while testing.
 */
export function openTabChannel(search: string = window.location.search): ChannelLike | null {
  if (typeof BroadcastChannel === 'undefined') return null
  const seat = new URLSearchParams(search).get('seat') ?? ''
  return new BroadcastChannel(`scammers-room${seat ? `-${seat}` : ''}`)
}

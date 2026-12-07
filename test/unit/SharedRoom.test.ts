import { RoomClient } from '../../src/net/RoomClient'
import { SharedRoom, type ChannelLike } from '../../src/net/SharedRoom'
import {
  initialGameState,
  reduceGame,
  viewGame,
  type GameAction,
  type GameState,
  type GameView,
} from '../testGame'
import { FakeNetwork } from '../fakePeer'

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

/** In-memory BroadcastChannel: delivers to every other channel on the same bus. */
class FakeBus {
  channels = new Set<FakeChannel>()
}
class FakeChannel implements ChannelLike {
  onmessage: ((ev: MessageEvent) => void) | null = null
  private readonly bus: FakeBus
  constructor(bus: FakeBus) {
    this.bus = bus
    bus.channels.add(this)
  }
  postMessage(msg: unknown) {
    const data = structuredClone(msg)
    for (const c of this.bus.channels) {
      if (c !== this) queueMicrotask(() => c.onmessage?.({ data } as MessageEvent))
    }
  }
  close() {
    this.bus.channels.delete(this)
  }
}

describe('SharedRoom', () => {
  let net: FakeNetwork
  let bus: FakeBus
  const rooms: SharedRoom<GameState, GameAction, GameView>[] = []

  const makeTab = () => {
    const client = new RoomClient<GameState, GameAction, GameView>({
      initialState: initialGameState,
      reduce: reduceGame,
      view: viewGame,
      createPeer: net.createPeer,
    })
    const room = new SharedRoom(client, new FakeChannel(bus))
    rooms.push(room)
    return room
  }

  beforeEach(() => {
    net = new FakeNetwork()
    bus = new FakeBus()
  })

  afterEach(() => {
    for (const r of rooms.splice(0)) r.dispose()
  })

  it('mirrors the main tab and forwards actions from other tabs', async () => {
    const main = makeTab()
    await main.host('Jacob')
    const second = makeTab() // opened after hosting: asks main for its snapshot
    await flush()

    expect(second.getSnapshot().status).toBe('connected')
    expect(second.getSnapshot().roomCode).toBe(main.getSnapshot().roomCode)

    second.dispatch({ type: 'secretClick' })
    await flush()
    await flush()
    expect(main.getSnapshot().state.mySecretClicks).toBe(1)
    expect(second.getSnapshot().state.mySecretClicks).toBe(1)
    expect(net.peers.size).toBe(1) // only the main tab is on the network
    // Only the main tab runs things like the host's clock.
    expect(main.isMainTab()).toBe(true)
    expect(second.isMainTab()).toBe(false)
    main.leave()
    expect(main.isMainTab()).toBe(false)
  })

  it('returns other tabs to the lobby when the main tab closes', async () => {
    const main = makeTab()
    await main.host('Jacob')
    const second = makeTab()
    await flush()

    main.dispose()
    await flush()
    expect(second.getSnapshot().status).toBe('idle')
  })

  it('leaving from a mirror tab leaves the game', async () => {
    const main = makeTab()
    await main.host('Jacob')
    const second = makeTab()
    await flush()

    second.leave()
    await flush()
    expect(main.getSnapshot().status).toBe('idle')
  })
})

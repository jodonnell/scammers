import { RoomClient, type RoomOptions } from '../../src/net/RoomClient'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { peerIdForRoom } from '../../src/net/roomCode'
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

describe('RoomClient', () => {
  let net: FakeNetwork
  const clients: RoomClient<GameState, GameAction, GameView>[] = []

  const makeClient = (opts: Partial<RoomOptions<GameState, GameAction, GameView>> = {}) => {
    const c = new RoomClient<GameState, GameAction, GameView>({
      initialState: initialGameState,
      reduce: reduceGame,
      view: viewGame,
      createPeer: net.createPeer,
      ...opts,
    })
    clients.push(c)
    return c
  }

  beforeEach(() => {
    net = new FakeNetwork()
  })

  afterEach(() => {
    for (const c of clients.splice(0)) c.leave()
  })

  async function hostAndJoin() {
    const host = makeClient()
    await host.host('Jacob')
    const guest = makeClient()
    await guest.join(host.getSnapshot().roomCode!.toLowerCase(), 'Chief')
    await flush()
    return { host, guest }
  }

  it('hosts a room with a code', async () => {
    const host = makeClient()
    await host.host('Jacob')
    const snap = host.getSnapshot()
    expect(snap.status).toBe('connected')
    expect(snap.role).toBe('host')
    expect(snap.roomCode).toMatch(/^[A-Z2-9]{5}$/)
    expect(snap.players).toEqual([{ id: snap.selfId, name: 'Jacob', isHost: true }])
  })

  it('lets a guest join and see both players', async () => {
    const { host, guest } = await hostAndJoin()
    const g = guest.getSnapshot()
    expect(g.status).toBe('connected')
    expect(g.role).toBe('guest')
    expect(g.players.map((p) => p.name)).toEqual(['Jacob', 'Chief'])
    expect(host.getSnapshot().players.map((p) => p.name)).toEqual(['Jacob', 'Chief'])
  })

  it('applies actions from either player on the host and syncs state', async () => {
    const { host, guest } = await hostAndJoin()
    const guestId = guest.getSnapshot().selfId

    guest.dispatch({ type: 'click' })
    await flush()
    expect(host.getSnapshot().state).toMatchObject({ clicks: 1, lastClickBy: guestId })
    expect(guest.getSnapshot().state).toMatchObject({ clicks: 1, lastClickBy: guestId })

    host.dispatch({ type: 'click' })
    await flush()
    expect(guest.getSnapshot().state).toMatchObject({
      clicks: 2,
      lastClickBy: host.getSnapshot().selfId,
    })
  })

  it('runs system actions on the host only, as the system player', async () => {
    const { host, guest } = await hostAndJoin()
    host.dispatchSystem({ type: 'click' })
    await flush()
    expect(guest.getSnapshot().state).toMatchObject({ clicks: 1, lastClickBy: SYSTEM_PLAYER_ID })
    guest.dispatchSystem({ type: 'click' })
    await flush()
    expect(host.getSnapshot().state).toMatchObject({ clicks: 1 })
  })

  it('only sends each player their own private state', async () => {
    const { host, guest } = await hostAndJoin()
    const sent: unknown[] = []
    const conn = (
      guest as unknown as { hostConn: { on: (e: string, f: (d: unknown) => void) => void } }
    ).hostConn
    conn.on('data', (d) => sent.push(d))

    host.dispatch({ type: 'secretClick' })
    host.dispatch({ type: 'secretClick' })
    guest.dispatch({ type: 'secretClick' })
    await flush()

    expect(host.getSnapshot().state.mySecretClicks).toBe(2)
    expect(guest.getSnapshot().state.mySecretClicks).toBe(1)
    // The host's count never went over the wire.
    expect(JSON.stringify(sent)).not.toContain('secretClicks')
    expect(sent.every((m) => (m as { state?: GameView }).state?.mySecretClicks !== 2)).toBe(true)
  })

  it('reports a missing room', async () => {
    const guest = makeClient()
    await guest.join('ABCDE', 'Chief')
    expect(guest.getSnapshot()).toMatchObject({
      status: 'error',
      error: 'No game found with code ABCDE.',
    })
  })

  it('rejects malformed codes without connecting', async () => {
    const guest = makeClient()
    await guest.join('nope', 'Chief')
    expect(guest.getSnapshot().status).toBe('error')
    expect(net.peers.size).toBe(0)
  })

  it('rejects a third player when the room is full', async () => {
    const { host } = await hostAndJoin()
    const third = makeClient()
    await third.join(host.getSnapshot().roomCode!, 'Extra')
    expect(third.getSnapshot()).toMatchObject({ status: 'error', error: 'That room is full.' })
    expect(host.getSnapshot().players).toHaveLength(2)
  })

  it('picks another code if one is already taken', async () => {
    const random = vi.spyOn(Math, 'random')
    // First code "AAAAA" is taken, second attempt gets "BBBBB".
    random.mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0)
    random.mockReturnValueOnce(0).mockReturnValueOnce(0)
    random.mockReturnValue(1 / 32)
    const squatter = await net.createPeer(peerIdForRoom('AAAAA'))
    await flush()

    const host = makeClient()
    await host.host('Jacob')
    expect(host.getSnapshot().roomCode).toBe('BBBBB')
    random.mockRestore()
    squatter.destroy()
  })

  it('tells the guest when the host leaves', async () => {
    const { host, guest } = await hostAndJoin()
    host.leave()
    await flush()
    expect(guest.getSnapshot()).toMatchObject({
      status: 'error',
      error: 'The host left the game.',
    })
  })

  it('removes a guest who leaves', async () => {
    const { host, guest } = await hostAndJoin()
    guest.leave()
    await flush()
    expect(host.getSnapshot().players.map((p) => p.name)).toEqual(['Jacob'])
  })

  it('drops a guest that stops responding', async () => {
    vi.useFakeTimers()
    try {
      const host = makeClient({ heartbeatMs: 100, peerTimeoutMs: 300 })
      const hostDone = host.host('Jacob')
      await vi.advanceTimersByTimeAsync(50)
      await hostDone
      const guest = makeClient({ heartbeatMs: 100, peerTimeoutMs: 300 })
      const joinDone = guest.join(host.getSnapshot().roomCode!, 'Chief')
      await vi.advanceTimersByTimeAsync(50)
      await joinDone
      expect(host.getSnapshot().players).toHaveLength(2)

      // Silence the guest without closing the connection (e.g. laptop lid closed).
      const conn = (guest as unknown as { hostConn: { send: () => void } }).hostConn
      conn.send = () => {}
      await vi.advanceTimersByTimeAsync(500)
      expect(host.getSnapshot().players).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })
})

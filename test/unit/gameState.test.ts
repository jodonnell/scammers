import { initialGameState, reduceGame, viewGame, type GameState } from '../../src/game/state'

describe('game state: roles and start', () => {
  const pick = (state: GameState, playerId: string, role: 'A' | 'B' | null) =>
    reduceGame(state, { type: 'pickRole', role }, playerId)

  it('lets each player pick a role', () => {
    let s = pick(initialGameState, 'p1', 'A')
    s = pick(s, 'p2', 'B')
    expect(s.roles).toEqual({ p1: 'A', p2: 'B' })
    expect(viewGame(s, 'p2').myRole).toBe('B')
  })

  it('takes a role from whoever had it', () => {
    let s = pick(initialGameState, 'p1', 'A')
    s = pick(s, 'p2', 'A')
    expect(s.roles).toEqual({ p2: 'A' })
  })

  it('switches roles and un-picks', () => {
    let s = pick(initialGameState, 'p1', 'A')
    s = pick(s, 'p1', 'B')
    expect(s.roles).toEqual({ p1: 'B' })
    s = pick(s, 'p1', null)
    expect(s.roles).toEqual({})
  })

  it('only starts once both roles are taken', () => {
    let s = pick(initialGameState, 'p1', 'A')
    expect(reduceGame(s, { type: 'start' }, 'p1').phase).toBe('lobby')
    s = pick(s, 'p2', 'B')
    s = reduceGame(s, { type: 'start' }, 'p1')
    expect(s.phase).toBe('playing')
    // Roles are locked once playing.
    expect(pick(s, 'p1', 'B')).toBe(s)
  })

  it('ignores malformed actions', () => {
    const bad = { type: 'pickRole', role: 'Z' } as unknown as Parameters<typeof reduceGame>[1]
    expect(reduceGame(initialGameState, bad, 'p1')).toBe(initialGameState)
  })
})

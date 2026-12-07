// Helpers for rendering sites against a real game state, seen through viewGame.
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { GameRoomContext, type GameRoom } from '../src/game/room'
import { initialGameState, reduceGame, viewGame, type GameState } from '../src/game/state'

export const A = 'player-a'
export const B = 'player-b'

/** Both roles picked (Jacob is A, Chief is B) and the game started. */
export function startedGame(): GameState {
  let s = reduceGame(initialGameState, { type: 'pickRole', role: 'A' }, A)
  s = reduceGame(s, { type: 'pickRole', role: 'B' }, B)
  return reduceGame(s, { type: 'start' }, A)
}

export function fakeRoom(state: GameState, self: string, dispatch = vi.fn()): GameRoom {
  return {
    status: 'connected',
    role: self === A ? 'host' : 'guest',
    roomCode: 'ABCD',
    selfId: self,
    players: [
      { id: A, name: 'Jacob', isHost: true },
      { id: B, name: 'Chief', isHost: false },
    ],
    state: viewGame(state, self),
    error: null,
    host: vi.fn(),
    join: vi.fn(),
    leave: vi.fn(),
    dispatch,
    dispatchSystem: vi.fn(),
    isMainTab: true,
  } as unknown as GameRoom
}

export function renderWithRoom(ui: ReactNode, state: GameState, self = A, dispatch = vi.fn()) {
  return render(
    <GameRoomContext.Provider value={fakeRoom(state, self, dispatch)}>
      {ui}
    </GameRoomContext.Provider>
  )
}

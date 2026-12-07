// Placeholder game state: a shared button so you can check that actions round-trip
// between both browsers. Replace with the real game.

export interface GameState {
  clicks: number
  lastClickBy: string | null
}

export type GameAction = { type: 'click' }

export const initialGameState: GameState = { clicks: 0, lastClickBy: null }

/** Runs on the host only. Guest actions arrive over the network, so validate their shape. */
export function reduceGame(state: GameState, action: GameAction, playerId: string): GameState {
  switch (action?.type) {
    case 'click':
      return { clicks: state.clicks + 1, lastClickBy: playerId }
    default:
      return state
  }
}

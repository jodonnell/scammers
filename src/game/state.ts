// Placeholder game state: a shared button so you can check that actions round-trip
// between both browsers, plus a private per-player count to show how hidden info works.
// Replace with the real game.

/** The full, authoritative state. Lives only in the host's browser. */
export interface GameState {
  clicks: number
  lastClickBy: string | null
  /** Private per player: each player only ever receives their own entry. */
  secretClicks: Record<string, number>
}

/** What one player sees. Built by viewGame on the host and sent to that player. */
export interface GameView {
  clicks: number
  lastClickBy: string | null
  mySecretClicks: number
}

export type GameAction = { type: 'click' } | { type: 'secretClick' }

export const initialGameState: GameState = { clicks: 0, lastClickBy: null, secretClicks: {} }

/** Runs on the host only. Guest actions arrive over the network, so validate their shape. */
export function reduceGame(state: GameState, action: GameAction, playerId: string): GameState {
  switch (action?.type) {
    case 'click':
      return { ...state, clicks: state.clicks + 1, lastClickBy: playerId }
    case 'secretClick':
      return {
        ...state,
        secretClicks: {
          ...state.secretClicks,
          [playerId]: (state.secretClicks[playerId] ?? 0) + 1,
        },
      }
    default:
      return state
  }
}

/** Runs on the host. Anything not copied here never leaves the host's browser. */
export function viewGame(state: GameState, playerId: string): GameView {
  return {
    clicks: state.clicks,
    lastClickBy: state.lastClickBy,
    mySecretClicks: state.secretClicks[playerId] ?? 0,
  }
}

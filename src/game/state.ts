// Game state. The host holds the full GameState; each player receives a GameView built by
// viewGame, so anything private to one player must be left out of the other's view.

export type Role = 'A' | 'B'

export const ROLE_INFO: Record<Role, { title: string; perk: string; youPerk: string }> = {
  A: {
    title: 'Player A',
    perk: 'Has the paid CreepCheck account',
    youPerk: 'You have the paid CreepCheck account.',
  },
  B: {
    title: 'Player B',
    perk: 'Runs the fake social media profiles',
    youPerk: 'You run the fake social media profiles.',
  },
}

/** The full, authoritative state. Lives only in the host's browser. */
export interface GameState {
  phase: 'lobby' | 'playing'
  /** playerId → role */
  roles: Record<string, Role>
}

/** What one player sees. */
export interface GameView {
  phase: GameState['phase']
  roles: Record<string, Role>
  myRole: Role | null
}

export type GameAction = { type: 'pickRole'; role: Role | null } | { type: 'start' }

export const initialGameState: GameState = { phase: 'lobby', roles: {} }

export function bothRolesTaken(roles: Record<string, Role>): boolean {
  const taken = Object.values(roles)
  return taken.includes('A') && taken.includes('B')
}

/** Runs on the host only. Guest actions arrive over the network, so validate their shape. */
export function reduceGame(state: GameState, action: GameAction, playerId: string): GameState {
  switch (action?.type) {
    case 'pickRole': {
      if (state.phase !== 'lobby') return state
      if (action.role !== null && action.role !== 'A' && action.role !== 'B') return state
      // Picking a role takes it from whoever had it, so a player who left can't block it.
      const roles: Record<string, Role> = {}
      for (const [id, role] of Object.entries(state.roles)) {
        if (id !== playerId && role !== action.role) roles[id] = role
      }
      if (action.role) roles[playerId] = action.role
      return { ...state, roles }
    }
    case 'start':
      if (state.phase !== 'lobby' || !bothRolesTaken(state.roles)) return state
      return { ...state, phase: 'playing' }
    default:
      return state
  }
}

/** Runs on the host. Anything not copied here never leaves the host's browser. */
export function viewGame(state: GameState, playerId: string): GameView {
  return { phase: state.phase, roles: state.roles, myRole: state.roles[playerId] ?? null }
}

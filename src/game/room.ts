import { createContext, useContext } from 'react'
import type { useRoom } from '../net/useRoom'
import type { GameAction, GameState, GameView } from './state'

export type GameRoom = ReturnType<typeof useRoom<GameState, GameAction, GameView>>

export const GameRoomContext = createContext<GameRoom | null>(null)

/** The current room and game view, for any screen or site. */
export function useGameRoom(): GameRoom {
  const room = useContext(GameRoomContext)
  if (!room) throw new Error('useGameRoom must be used inside GameRoomContext')
  return room
}

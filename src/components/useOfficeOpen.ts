import { useGameRoom } from '../game/room'

/** True while a workday is running: between days (chunk 5.1) the office is closed. */
export function useOfficeOpen(): boolean {
  return useGameRoom().state.day.status === 'working'
}

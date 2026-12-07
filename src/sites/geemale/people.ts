import type { Player } from '../../net/protocol'

/** A player's name as GeeMale shows it: "you" for yourself. */
export function playerName(players: readonly Player[], selfId: string | null, id: string): string {
  if (id === selfId) return 'you'
  return players.find((p) => p.id === id)?.name ?? 'your partner'
}

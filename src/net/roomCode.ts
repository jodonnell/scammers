// Room codes are short, shareable, and avoid look-alike characters (no I/O/0/1).
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const ROOM_CODE_LENGTH = 5

// Namespaces our peer ids on the shared PeerJS signaling server so a room code
// can't collide with some other app's peer.
const PEER_ID_PREFIX = 'scammers-game-v1-'

export function generateRoomCode(random: () => number = Math.random): string {
  let code = ''
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(random() * ROOM_CODE_ALPHABET.length)]
  }
  return code
}

/** Uppercases and strips spaces/dashes so "abc-de" and " ABCDE " both work. */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function isValidRoomCode(code: string): boolean {
  return (
    code.length === ROOM_CODE_LENGTH && [...code].every((ch) => ROOM_CODE_ALPHABET.includes(ch))
  )
}

export function peerIdForRoom(code: string): string {
  return PEER_ID_PREFIX + code
}

/** Link that opens the game with the join code pre-filled. */
export function inviteLinkForRoom(code: string, location: Location = window.location): string {
  return `${location.origin}${location.pathname}?room=${code}`
}

export function roomCodeFromUrl(search: string = window.location.search): string | null {
  const raw = new URLSearchParams(search).get('room')
  if (!raw) return null
  const code = normalizeRoomCode(raw)
  return isValidRoomCode(code) ? code : null
}

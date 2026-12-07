import {
  ROOM_CODE_LENGTH,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  roomCodeFromUrl,
} from '../../src/net/roomCode'

describe('room codes', () => {
  it('generates valid codes', () => {
    for (let i = 0; i < 100; i++) {
      const code = generateRoomCode()
      expect(code).toHaveLength(ROOM_CODE_LENGTH)
      expect(isValidRoomCode(code)).toBe(true)
    }
  })

  it('normalizes user input', () => {
    expect(normalizeRoomCode(' ab-c de ')).toBe('ABCDE')
  })

  it('rejects look-alike characters and wrong lengths', () => {
    expect(isValidRoomCode('ABCD0')).toBe(false)
    expect(isValidRoomCode('ABCDI')).toBe(false)
    expect(isValidRoomCode('ABCD')).toBe(false)
  })

  it('reads a code from the invite link query string', () => {
    expect(roomCodeFromUrl('?room=abcde')).toBe('ABCDE')
    expect(roomCodeFromUrl('?room=nope')).toBeNull()
    expect(roomCodeFromUrl('')).toBeNull()
  })
})

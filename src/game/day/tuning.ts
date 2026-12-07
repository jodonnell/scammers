// Workday loop numbers (chunk 5.1), all in one place.
//
// Mechanics run on game time (`work.now`), which moves at real speed: a mark's 4-second reply
// takes 4 real seconds. The office clock on the wall is compressed: one workday, 9:00 AM to
// 5:00 PM, takes DAY_LENGTH_MS of game time (src/game/clock.ts maps between them).

/** Real (game) time one workday takes: 9:00 AM to 5:00 PM on the office clock. */
export const DAY_LENGTH_MS = 20 * 60_000

/** Workdays in a game. The books close on the last one and the game is over. */
export const GAME_DAYS = 3

/**
 * Between days, once one player says they're ready, the next day starts on its own after this
 * long (host ticks, real time) even if the other player never clicks.
 */
export const AUTO_START_MS = 60_000

/** What the office calls each workday. Day 1 is a Monday. */
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const

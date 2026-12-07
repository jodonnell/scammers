// Accusation numbers (chunk 4.4), all in one place so they're easy to tune.

/** A wrong accusation costs the accuser this much, paid to the accused. */
export const PENALTY = 500
/** The filing bond: a complaint needs at least this much in the accuser's account (the penalty). */
export const BOND = PENALTY
/** After a wrong accusation, the accused can't be accused (or charged for cheats) for this long. */
export const IMMUNITY_MS = 5 * 60_000
/** Between any two complaints by the same player (game time). */
export const COOLDOWN_MS = 60_000
/** After a dismissed complaint, before that player can file another. */
export const DISMISSED_COOLDOWN_MS = 3 * 60_000
/** A general "cheating on this job" charge recovers this share of what's found. */
export const GENERAL_SHARE = 0.5
/** Evidence items per complaint. */
export const MIN_EVIDENCE = 1
export const MAX_EVIDENCE = 3
/** Complaints per game (the case history is in every view). */
export const MAX_CASES = 40
export const MAX_NONCE_LENGTH = 40

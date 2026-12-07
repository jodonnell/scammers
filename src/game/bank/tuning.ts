// Money tuning (chunk 4.1). All amounts are whole dollars.

import { DAY_LENGTH_MS } from '../day/tuning'

/** What the Broker takes from the Operation account at close of business, every day. */
export const DAILY_QUOTA = 15_000

/**
 * Game time day 1's books close: 5:00 PM on the office clock, one workday in (src/game/clock.ts).
 * Day d closes at d × this (dayEndMs).
 */
export const CLOSE_OF_BUSINESS_MS = DAY_LENGTH_MS

/** Longest memo on a transfer. */
export const MAX_MEMO_LENGTH = 60

/** Biggest single transfer the bank will take (a sanity cap on guest input). */
export const MAX_TRANSFER = 10_000_000

/** Smallest transfer, unless it empties the account (so $1 spam can't flood the ledger). */
export const MIN_TRANSFER = 10

/** Nonces kept per player (on their newest deposits), for dropping repeated transfers. */
export const MAX_NONCES = 50

/** Transactions sent in each player's view (newest first); the host keeps them all. */
export const VIEW_TRANSACTIONS = 100

/** Longest client nonce on a transfer (dedupes double clicks). */
export const MAX_NONCE_LENGTH = 40

/**
 * The last four digits of each role's personal account, as the bank's emails and pages show
 * them. The shared inbox gets the bank's alerts, so an alert names an account, not a person.
 */
export const ACCOUNT_DIGITS = { A: '2210', B: '7730' } as const

/** The Operation account's last four digits. */
export const POT_DIGITS = '0001'

/**
 * Incoming money at or over these amounts (highest first) sends a "large deposit" alert to the
 * shared inbox, saying only "more than $X". A trace with slack in it: skim inside the bracket
 * and the alert can't tell.
 */
export const LARGE_ALERT_BRACKETS = [50_000, 20_000, 10_000, 5_000] as const

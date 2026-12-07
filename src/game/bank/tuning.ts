// Money tuning (chunk 4.1). All amounts are whole dollars.

/** What the Broker takes from the Operation account at close of business, every day. */
export const DAILY_QUOTA = 15_000

/** Game time the books close on day 1: 5:00 PM (game time 0 is 9:00 AM). */
export const CLOSE_OF_BUSINESS_MS = 8 * 60 * 60_000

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

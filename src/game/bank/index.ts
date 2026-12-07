// Wells Fargone (chunk 4.1): the shared "Operation" pot, each player's personal account, and
// every movement of money between them.
//
// - A mark's payment lands in the collector's personal account (whoever sent the ask), once his
//   "sent it" message has had time to land (creditPayments, on host ticks).
// - The collector moves money into the pot with a transfer: any amount up to their balance. That
//   is the skimming opportunity; 4.3 adds its traces.
// - At close of business the pot pays the Broker's quota (plus any carried debt) and the rest
//   splits 50/50 into the players' accounts (settleDay). An odd dollar stays in the pot.
//
// Privacy: a player's view carries their own balance and only the transactions that touch the
// pot or their own account. The partner's balance and incoming payments never leave the host.

import { getPerson, type PersonId } from '../../world'
import { getJobDef, paymentLandsAt, type WorkState } from '../jobs'
import {
  CLOSE_OF_BUSINESS_MS,
  DAILY_QUOTA,
  MAX_MEMO_LENGTH,
  MAX_NONCE_LENGTH,
  MAX_NONCES,
  MAX_TRANSFER,
  MIN_TRANSFER,
  VIEW_TRANSACTIONS,
} from './tuning'

export * from './tuning'

/** Where money sits or comes from. */
export type Account =
  | { kind: 'pot' }
  | { kind: 'wallet'; playerId: string }
  /** A mark paying in. `via` is how the bank labels it ("QuickBuck", "Wire"…). */
  | { kind: 'mark'; personId: PersonId; via: string }
  | { kind: 'broker' }
  /** Anyone outside the operation who pays a player (a data broker buying a file). */
  | { kind: 'outside'; name: string }

export interface Transaction {
  id: string
  at: number
  /**
   * payment: mark → collector. deposit: player → pot. quota: pot → Broker. split: pot → player.
   * sale: an outside buyer → player (selling a mark's file). hr: player → player, an HR ruling
   * on an accusation (chunk 4.4): money recovered from a cheater, or a wrong accuser's penalty.
   */
  kind: 'payment' | 'deposit' | 'quota' | 'split' | 'sale' | 'hr'
  from: Account
  to: Account
  /** Whole dollars, always positive. */
  amount: number
  memo: string
  /** The job the money came from (payments; deposits that name a payment). */
  jobId?: string
  /** payment: the job's Payment record it credits. */
  paymentId?: string
  /**
   * Personal money (a side request, a fraud payment, a sale): the player's own, not owed to the
   * operation, so it isn't listed as waiting to move. Only ever in its owner's view.
   */
  personal?: true
  /** deposit: the incoming payment transaction it's for, if the player picked one. */
  ref?: string
  /** deposit: who sent it. */
  by?: string
  /** deposit: the client's id for this transfer, so a double click only moves money once. */
  nonce?: string
  /** quota and split: the workday they settle. */
  day?: number
}

/** One close of business. Both players see it (it's all pot money). */
export interface Settlement {
  day: number
  at: number
  /** The day's quota. */
  quota: number
  /** Debt carried in from earlier days. */
  debtBefore: number
  /** What the Broker got (at most quota + debtBefore). */
  paid: number
  /** quota + debtBefore − paid: carried to the next day as debt. */
  shortfall: number
  /** Each player's 50/50 share, by player id. */
  shares: Record<string, number>
  /** Left in the pot after the split (an odd dollar). */
  kept: number
}

export interface BankState {
  /**
   * Ids for transactions touching the pot (`op<n>`), which both players see. Counted apart from
   * each player's private ones (`w-<playerId>-<n>`, per player), so neither player's visible ids
   * have gaps that would count the partner's private payments.
   */
  potSeq: number
  /** Per-player counters for transactions only that player's account sees. */
  walletSeq: Record<string, number>
  /** The shared Operation account's balance. */
  pot: number
  /** Personal account balances, by player id. */
  wallets: Record<string, number>
  /** Owed to the Broker from earlier days. */
  debt: number
  /** Every movement, oldest first. */
  transactions: Transaction[]
  settlements: Settlement[]
}

export const emptyBank: BankState = {
  potSeq: 0,
  walletSeq: {},
  pot: 0,
  wallets: {},
  debt: 0,
  transactions: [],
  settlements: [],
}

export type BankAction = {
  type: 'deposit'
  /** Whole dollars, up to the player's balance. */
  amount: number
  memo?: string
  /** An incoming payment transaction in the player's own account, if they say what it's for. */
  ref?: string
  /** A fresh id per transfer from the client: repeats (double clicks, mirror tabs) are dropped. */
  nonce: string
}

export const BANK_ACTIONS = new Set(['deposit'])

// ---- Payments landing ----

/** How each payment method shows up on a statement. */
const VIA: Record<string, string> = {
  wire: 'Incoming wire',
  overseas: 'Intl wire',
  escrow: 'Escrow release',
  pigeon: 'PocketPigeon',
  giftCards: 'Gift card cash-out',
  crypto: 'CoinFlop sale',
  moneyOrder: 'Money order',
  check: 'Mobile check deposit',
  voucher: 'Kiosk voucher',
  portal: 'Portal payment',
}

export function viaFor(method: string): string {
  return VIA[method] ?? 'QuickBuck'
}

/**
 * Credits every payment whose "sent it" message has landed by now (the mark's reply delay after
 * the ask) to the collector's account. Each payment lands once (matched by paymentId).
 */
export function creditPayments(bank: BankState, work: WorkState): BankState {
  let credited: Set<string> | null = null
  let next = bank
  for (const [jobId, job] of Object.entries(work.jobs)) {
    if (!job.payments.length) continue
    const def = getJobDef(job.defId)
    if (!def) continue
    for (const payment of job.payments) {
      const landsAt = paymentLandsAt(def, payment)
      if (work.now < landsAt) continue
      credited ??= new Set(bank.transactions.flatMap((t) => (t.paymentId ? [t.paymentId] : [])))
      if (credited.has(payment.id)) continue
      credited.add(payment.id)
      const amount = Math.round(payment.amount)
      if (!(amount > 0)) continue
      const name = getPerson(def.markId)?.name ?? 'Unknown sender'
      next = addTx(
        next,
        {
          kind: 'payment',
          at: landsAt,
          from: { kind: 'mark', personId: def.markId, via: viaFor(payment.method) },
          to: { kind: 'wallet', playerId: payment.collector },
          amount,
          memo: `${viaFor(payment.method)} from ${name.toUpperCase()}`,
          jobId,
          paymentId: payment.id,
          ...(payment.kind ? { personal: true as const } : {}),
        },
        { [payment.collector]: amount }
      )
    }
  }
  return next
}

/**
 * Money from outside the operation straight into a player's personal account (a buyer paying
 * for a mark's file). Private: only that player's view shows it.
 */
export function creditOutside(
  bank: BankState,
  playerId: string,
  amount: number,
  from: string,
  memo: string,
  jobId: string,
  now: number
): BankState {
  return addTx(
    bank,
    {
      kind: 'sale',
      at: now,
      from: { kind: 'outside', name: from },
      to: { kind: 'wallet', playerId },
      amount,
      memo,
      jobId,
      personal: true,
    },
    { [playerId]: amount }
  )
}

/**
 * Money one player's account pays another's on an HR ruling (chunk 4.4). Both players see it, so
 * its id is the ruling's own (`hr-<caseId>`), never from either player's private counter. The
 * caller makes sure `amount` is positive and no more than `from` holds.
 */
export function hrTransfer(
  bank: BankState,
  from: string,
  to: string,
  amount: number,
  memo: string,
  id: string,
  now: number
): BankState {
  return addTx(
    bank,
    {
      kind: 'hr',
      at: now,
      from: { kind: 'wallet', playerId: from },
      to: { kind: 'wallet', playerId: to },
      amount,
      memo,
    },
    { [from]: -amount, [to]: amount },
    0,
    id
  )
}

/** Appends a transaction and applies balance changes (`wallets` deltas, `pot` delta). */
function addTx(
  bank: BankState,
  tx: Omit<Transaction, 'id'>,
  walletDeltas: Record<string, number> = {},
  potDelta = 0,
  fixedId?: string
): BankState {
  const wallets = { ...bank.wallets }
  for (const [id, d] of Object.entries(walletDeltas)) wallets[id] = (wallets[id] ?? 0) + d
  const shared = tx.from.kind === 'pot' || tx.to.kind === 'pot'
  const owner =
    tx.to.kind === 'wallet' ? tx.to.playerId : tx.from.kind === 'wallet' ? tx.from.playerId : ''
  let { potSeq, walletSeq } = bank
  let id: string
  if (fixedId) id = fixedId
  else if (shared) id = `op${++potSeq}`
  else {
    const n = (walletSeq[owner] ?? 0) + 1
    walletSeq = { ...walletSeq, [owner]: n }
    id = `w-${owner}-${n}`
  }
  return {
    ...bank,
    potSeq,
    walletSeq,
    wallets,
    pot: bank.pot + potDelta,
    transactions: [...bank.transactions, { id, ...tx }],
  }
}

// ---- Transfers ----

function cleanMemo(memo: unknown): string | null {
  if (memo === undefined) return ''
  if (typeof memo !== 'string' || memo.length > MAX_MEMO_LENGTH * 2) return null
  const text = memo.trim().replace(/\s+/g, ' ')
  return text.length > MAX_MEMO_LENGTH ? null : text
}

/** Runs on the host. The caller checks the game is on and the player has a role. */
export function reduceBank(
  bank: BankState,
  action: BankAction,
  playerId: string,
  now: number
): BankState {
  if (action?.type !== 'deposit') return bank
  const { amount, ref, nonce } = action
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount)) return bank
  const balance = bank.wallets[playerId] ?? 0
  if (amount <= 0 || amount > MAX_TRANSFER || amount > balance) return bank
  // A floor, so $1 spam can't flood the ledger (the last few dollars can always go).
  if (amount < MIN_TRANSFER && amount !== balance) return bank
  if (typeof nonce !== 'string' || !nonce || nonce.length > MAX_NONCE_LENGTH) return bank
  if (bank.transactions.some((t) => t.by === playerId && t.nonce === nonce)) return bank
  const memo = cleanMemo(action.memo)
  if (memo === null) return bank
  let jobId: string | undefined
  if (ref !== undefined) {
    // Only an incoming payment to this player's own account.
    const incoming = typeof ref === 'string' ? bank.transactions.find((t) => t.id === ref) : null
    if (!incoming || incoming.kind !== 'payment' || !isWallet(incoming.to, playerId)) return bank
    // No more than what's left of that payment.
    if (amount > incoming.amount - namedDeposits(bank.transactions, ref as string)) return bank
    jobId = incoming.jobId
  }
  const next = addTx(
    bank,
    {
      kind: 'deposit',
      at: now,
      from: { kind: 'wallet', playerId },
      to: { kind: 'pot' },
      amount,
      memo,
      by: playerId,
      nonce,
      ...(ref !== undefined ? { ref } : {}),
      ...(jobId ? { jobId } : {}),
    },
    { [playerId]: -amount },
    amount
  )
  return capNonces(next, playerId)
}

/** Total of deposits naming this incoming payment. */
function namedDeposits(transactions: readonly Transaction[], paymentTxId: string): number {
  let sum = 0
  for (const t of transactions) if (t.kind === 'deposit' && t.ref === paymentTxId) sum += t.amount
  return sum
}

/** Keeps nonces on only the player's newest MAX_NONCES deposits (enough to catch a double click). */
function capNonces(bank: BankState, playerId: string): BankState {
  let over = bank.transactions.filter((t) => t.by === playerId && t.nonce).length - MAX_NONCES
  if (over <= 0) return bank
  const transactions = bank.transactions.map((t) => {
    if (over <= 0 || t.by !== playerId || !t.nonce) return t
    over--
    const { nonce: _nonce, ...rest } = t
    void _nonce
    return rest
  })
  return { ...bank, transactions }
}

function isWallet(account: Account, playerId: string): boolean {
  return account.kind === 'wallet' && account.playerId === playerId
}

// ---- Close of business ----

/** The day whose books close next (1 until the first settlement). */
export function nextDay(bank: BankState): number {
  return bank.settlements.length + 1
}

/**
 * True when day 1's books are due: its close of business has passed and it isn't settled yet.
 * The workday loop (5.1) will decide when later days close and call settleDay itself.
 */
export function booksDue(bank: BankState, now: number): boolean {
  return bank.settlements.length === 0 && now >= CLOSE_OF_BUSINESS_MS
}

/**
 * Closes a day's books: the pot pays the Broker the quota plus any carried debt (as much as it
 * holds; the rest carries over as debt), then what's left splits evenly between `players` in
 * whole dollars. An odd dollar stays in the pot for tomorrow.
 */
export function settleDay(
  bank: BankState,
  players: readonly string[],
  now: number,
  quota = DAILY_QUOTA
): { bank: BankState; settlement: Settlement } {
  const day = nextDay(bank)
  const owed = quota + bank.debt
  const paid = Math.min(bank.pot, owed)
  let next = bank
  if (paid > 0) {
    const memo = bank.debt > 0 ? `Day ${day} quota + past due` : `Day ${day} quota`
    next = addTx(
      next,
      {
        kind: 'quota',
        at: now,
        from: { kind: 'pot' },
        to: { kind: 'broker' },
        amount: paid,
        memo,
        day,
      },
      {},
      -paid
    )
  }
  const share = players.length ? Math.floor(next.pot / players.length) : 0
  const shares: Record<string, number> = {}
  for (const playerId of players) {
    shares[playerId] = share
    if (share <= 0) continue
    next = addTx(
      next,
      {
        kind: 'split',
        at: now,
        from: { kind: 'pot' },
        to: { kind: 'wallet', playerId },
        amount: share,
        memo: `Day ${day} profit share (50/50)`,
        day,
      },
      { [playerId]: share },
      -share
    )
  }
  const settlement: Settlement = {
    day,
    at: now,
    quota,
    debtBefore: bank.debt,
    paid,
    shortfall: owed - paid,
    shares,
    kept: next.pot,
  }
  return {
    bank: { ...next, debt: owed - paid, settlements: [...next.settlements, settlement] },
    settlement,
  }
}

// ---- Views ----

export interface BankView {
  /** The Operation account's balance (shared). */
  pot: number
  /** Owed to the Broker from earlier days. */
  debt: number
  /** Today's quota. */
  quota: number
  /** When today's books close (game time), or null once settled (until 5.1 adds days). */
  closesAt: number | null
  /** This player's own balance, or null without a role. Never the partner's. */
  wallet: number | null
  /**
   * The newest VIEW_TRANSACTIONS transactions touching the pot or this player's own account,
   * oldest first. A deposit from the partner shows its amount, the job it's for and its memo,
   * but not which of their payments it named.
   */
  transactions: Transaction[]
  /** Older visible transactions left out of `transactions` (the view is rebroadcast every tick). */
  olderTransactions: number
  /**
   * This player's incoming payments not yet fully covered by deposits naming them, oldest first,
   * with what's left (`left`). Never trimmed, so old payments can still be moved.
   */
  waiting: { tx: Transaction; left: number }[]
  settlements: Settlement[]
  /**
   * Every deposit into Operation so far, totaled by depositor and by the job it named (if any),
   * over the whole history rather than the trimmed `transactions`. Deposits touch the pot, so
   * both players see each one anyway: this is shared, never anyone's wallet.
   */
  deposits: DepositTotals
}

export interface DepositTotals {
  byPlayer: Record<string, { total: number; count: number }>
  byJob: Record<string, number>
}

/** Totals of every deposit into Operation (see BankView.deposits). */
export function depositTotals(transactions: readonly Transaction[]): DepositTotals {
  const byPlayer: DepositTotals['byPlayer'] = {}
  const byJob: DepositTotals['byJob'] = {}
  for (const t of transactions) {
    if (t.kind !== 'deposit' || t.to.kind !== 'pot' || !t.by) continue
    const mine = byPlayer[t.by] ?? { total: 0, count: 0 }
    byPlayer[t.by] = { total: mine.total + t.amount, count: mine.count + 1 }
    if (t.jobId) byJob[t.jobId] = (byJob[t.jobId] ?? 0) + t.amount
  }
  return { byPlayer, byJob }
}

/** True if the player may see this transaction: it touches the pot or their own account. */
export function canSeeTx(tx: Transaction, playerId: string): boolean {
  return (
    tx.from.kind === 'pot' ||
    tx.to.kind === 'pot' ||
    isWallet(tx.from, playerId) ||
    isWallet(tx.to, playerId)
  )
}

export function viewBank(bank: BankState, playerId: string, hasRole: boolean): BankView {
  const visible: Transaction[] = []
  const waiting: { tx: Transaction; left: number }[] = []
  for (const tx of bank.transactions) {
    if (tx.kind === 'payment' && !tx.personal && isWallet(tx.to, playerId)) {
      const left = tx.amount - namedDeposits(bank.transactions, tx.id)
      if (left > 0) waiting.push({ tx, left })
    }
    if (!canSeeTx(tx, playerId)) continue
    if (tx.by && tx.by !== playerId) {
      // The partner's deposit: what reached the pot and what they wrote, nothing about where
      // in their own account it came from.
      const { ref: _ref, nonce: _nonce, ...rest } = tx
      void _ref
      void _nonce
      visible.push(rest)
    } else visible.push(tx)
  }
  const transactions = visible.slice(-VIEW_TRANSACTIONS)
  return {
    pot: bank.pot,
    debt: bank.debt,
    quota: DAILY_QUOTA,
    closesAt: bank.settlements.length ? null : CLOSE_OF_BUSINESS_MS,
    wallet: hasRole ? (bank.wallets[playerId] ?? 0) : null,
    transactions,
    olderTransactions: visible.length - transactions.length,
    waiting,
    settlements: bank.settlements,
    deposits: depositTotals(bank.transactions),
  }
}

/** Everyone's balances, for the debug panel only (dev builds, debug players). */
export interface BankDebug {
  pot: number
  debt: number
  wallets: Record<string, number>
}

export function debugBank(bank: BankState): BankDebug {
  return { pot: bank.pot, debt: bank.debt, wallets: { ...bank.wallets } }
}

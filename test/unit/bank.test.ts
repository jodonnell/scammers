// Chunk 4.1: Wells Fargone. Payments land with the collector, deposits move money to the shared
// pot, and close of business pays the Broker and splits the rest.
import {
  CLOSE_OF_BUSINESS_MS,
  DAILY_QUOTA,
  MAX_MEMO_LENGTH,
  MAX_NONCES,
  MIN_TRANSFER,
  VIEW_TRANSACTIONS,
  emptyBank,
  settleDay,
  type BankState,
} from '../../src/game/bank'
import { DEREK_JOB_DEF, lockPersonaJobs, type Fills, type Tone } from '../../src/game/jobs'
import { QUICK_TUNING } from '../../src/game/jobs/quick/tuning'
import {
  initialGameState,
  reduceGame,
  startJobWithLead,
  viewGame,
  type GameAction,
  type GameState,
} from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'

const A = 'player-a'
const B = 'player-b'

/** Started, with the random lead pipeline off so each test controls its leads. */
function game(): GameState {
  let s = reduceGame(initialGameState, { type: 'pickRole', role: 'A' }, A)
  s = reduceGame(s, { type: 'pickRole', role: 'B' }, B)
  s = reduceGame(s, { type: 'start', seed: 1 }, A)
  return { ...s, leads: { ...s.leads, nextAt: 1e12 } }
}

const act = (s: GameState, action: GameAction, player: string) => reduceGame(s, action, player)
const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)
const wait = (s: GameState, ms: number) => {
  for (let left = ms; left > 0; left -= 30_000) s = tick(s, Math.min(30_000, left))
  return s
}
let nonce = 0
const deposit = (
  s: GameState,
  player: string,
  amount: number,
  extra: { memo?: string; ref?: string; nonce?: string } = {}
) => act(s, { type: 'deposit', amount, nonce: extra.nonce ?? `n${++nonce}`, ...extra }, player)
/** Money in a player's account, straight into host state (for settlement tests). */
const fund = (s: GameState, wallets: Record<string, number>, pot = 0): GameState => ({
  ...s,
  bank: { ...s.bank, wallets: { ...s.bank.wallets, ...wallets }, pot },
})

/** A quick scam run to payment: `asker` sends the ask, `worker` the reply before it. */
function quickScamPaid(s: GameState, worker: string, asker: string): GameState {
  s = startJobWithLead(s, 'support-doreen', 'q1')
  s = act(s, { type: 'fileFact', factId: 'doreen.grandson' }, worker)
  const entry = s.work.dossiers.doreen!.find((e) => e.factId === 'doreen.grandson')!.id
  s = act(
    s,
    {
      type: 'sendReply',
      jobId: 'q1',
      templateId: 'answer.grandson',
      tone: 'sweet',
      fills: { grandson: entry },
    },
    worker
  )
  s = tick(s, QUICK_TUNING.replyDelayMs * 2)
  const fills: Fills = { amount: 300, method: 'giftCards' }
  const ask = { type: 'sendReply', jobId: 'q1', templateId: 'ask.removal', tone: 'sweet', fills }
  return act(s, ask as GameAction, asker)
}

describe('payments land in the collector’s account', () => {
  it('a quick scam pays whoever sent the ask, once his message lands', () => {
    // B did the research and the first reply; A sent the ask.
    let s = quickScamPaid(game(), B, A)
    expect(s.work.jobs.q1!.payments).toHaveLength(1)
    // Not yet: he's still typing "Sent $300".
    expect(s.bank.wallets[A] ?? 0).toBe(0)
    s = tick(s, QUICK_TUNING.replyDelayMs)
    expect(s.bank.wallets).toEqual({ [A]: 300 })
    expect(s.bank.pot).toBe(0)
    expect(s.bank.transactions).toEqual([
      expect.objectContaining({
        kind: 'payment',
        amount: 300,
        to: { kind: 'wallet', playerId: A },
        from: { kind: 'mark', personId: 'doreen', via: 'Gift card cash-out' },
        jobId: 'q1',
        paymentId: s.work.jobs.q1!.payments[0]!.id,
      }),
    ])
    expect(s.bank.transactions[0]!.memo).toMatch(/DOREEN/)
    // It only lands once.
    s = wait(s, 60_000)
    expect(s.bank.wallets[A]).toBe(300)
    expect(s.bank.transactions).toHaveLength(1)
  })

  it('the other way round: B asks, B collects', () => {
    let s = quickScamPaid(game(), A, B)
    s = tick(s, QUICK_TUNING.replyDelayMs * 2)
    expect(s.bank.wallets).toEqual({ [B]: 300 })
  })

  it('Derek’s payout goes to the player who asked, even when the partner worked the thread', () => {
    let s = game()
    const reply = (templateId: string, tone: Tone, fills: Fills, player: string) => {
      const next = act(s, { type: 'sendReply', jobId: 'derek', templateId, tone, fills }, player)
      expect(next, templateId).not.toBe(s)
      s = next
      for (let i = 0; i < 20 && s.work.jobs.derek!.thread.pending.length; i++) s = tick(s, 1000)
    }
    const filed = (factId: string, player: string) => {
      s = act(s, { type: 'fileFact', factId }, player)
      return `e${s.work.seq}`
    }
    // B works the whole thread...
    reply('opener.hook', 'funny', { hook: filed('derek.petName', B) }, B)
    reply('answer.trail', 'funny', { trail: 'Wildwood Trail' }, B)
    reply('answer.sisterNamed', 'sweet', { sister: filed('derek.sister', A) }, B)
    reply('answer.city', 'funny', { city: 'Denver' }, B)
    reply('excuse.pick', 'funny', { excuse: 'camera' }, B)
    expect(s.work.jobs.derek!.stage).toBe('ask')
    // ...and A swoops in with the ask.
    reply('ask.money', 'funny', { story: 'client', amount: 10_000, method: 'wire' }, A)
    expect(s.bank.wallets).toEqual({ [A]: 11_000 })
    const tx = s.bank.transactions[0]!
    expect(tx).toMatchObject({ kind: 'payment', amount: 11_000, jobId: 'derek' })
    expect(tx.memo).toBe('Incoming wire from DEREK POLLARD')
    // B's view has no trace of it in the bank.
    expect(viewGame(s, B).bank).toMatchObject({ wallet: 0, transactions: [] })
    expect(JSON.stringify(viewGame(s, B).bank)).not.toContain('11000')
  })
})

describe('wallets are private, the pot is shared', () => {
  it('each view has only its own balance and the transactions it may see', () => {
    let s = quickScamPaid(game(), A, A)
    s = tick(s, QUICK_TUNING.replyDelayMs * 2)
    s = deposit(s, A, 200, { memo: 'Doreen' })
    const a = viewGame(s, A).bank
    const b = viewGame(s, B).bank
    expect(a.wallet).toBe(100)
    expect(b.wallet).toBe(0)
    expect(a.pot).toBe(200)
    expect(b.pot).toBe(200)
    expect(a.transactions.map((t) => t.kind)).toEqual(['payment', 'deposit'])
    // B sees the deposit into the pot, with its memo, but not the payment behind it.
    expect(b.transactions).toEqual([
      expect.objectContaining({ kind: 'deposit', amount: 200, memo: 'Doreen', by: A }),
    ])
    // (The thread itself says "Sent $300": that's the mark's trace, not the bank's.)
    expect(JSON.stringify(viewGame(s, B))).not.toContain('"wallets"')
    const bank = JSON.stringify(b)
    expect(bank).not.toContain('300')
    expect(bank).not.toContain('DOREEN')
  })

  it('a partner’s deposit shows what reached the pot, not which payment it named', () => {
    let s = quickScamPaid(game(), A, A)
    s = tick(s, QUICK_TUNING.replyDelayMs * 2)
    const ref = s.bank.transactions[0]!.id
    s = deposit(s, A, 300, { ref, nonce: 'abc' })
    expect(viewGame(s, A).bank.transactions[1]).toMatchObject({ ref, nonce: 'abc', jobId: 'q1' })
    const theirs = viewGame(s, B).bank.transactions[0]!
    expect(theirs).toMatchObject({ amount: 300, jobId: 'q1' })
    expect(theirs).not.toHaveProperty('ref')
    expect(theirs).not.toHaveProperty('nonce')
  })

  it('a player without a role has no account and sees only the pot', () => {
    let s = fund(game(), { [A]: 500 })
    s = deposit(s, A, 500)
    const view = viewGame(s, 'stranger').bank
    expect(view.wallet).toBeNull()
    expect(view.pot).toBe(500)
    expect(deposit(s, 'stranger', 1)).toBe(s)
  })

  it('debug views show every balance, only to debug players', () => {
    let s = fund(game(), { [A]: 700, [B]: 50 }, 10)
    expect(viewGame(s, A).debugBank).toBeNull()
    s = act(s, { type: 'setDebug', on: true }, A)
    expect(viewGame(s, A).debugBank).toEqual({ pot: 10, debt: 0, wallets: { [A]: 700, [B]: 50 } })
    expect(viewGame(s, B).debugBank).toBeNull()
  })
})

describe('deposits', () => {
  const funded = () => fund(game(), { [A]: 1_000 })

  it('moves any amount up to the balance (skimming is just depositing less)', () => {
    let s = deposit(funded(), A, 400, { memo: '  for   Glenda ' })
    expect(s.bank.wallets[A]).toBe(600)
    expect(s.bank.pot).toBe(400)
    expect(s.bank.transactions.at(-1)).toMatchObject({
      kind: 'deposit',
      from: { kind: 'wallet', playerId: A },
      to: { kind: 'pot' },
      amount: 400,
      memo: 'for Glenda',
      by: A,
    })
    s = deposit(s, A, 600)
    expect(s.bank.wallets[A]).toBe(0)
    expect(s.bank.pot).toBe(1_000)
  })

  it('rejects bad amounts, memos, refs and repeats', () => {
    const s = funded()
    for (const amount of [0, -5, 1_001, 1.5, NaN, Infinity, '100' as unknown as number]) {
      expect(deposit(s, A, amount), String(amount)).toBe(s)
    }
    expect(deposit(s, A, 10, { memo: 'x'.repeat(MAX_MEMO_LENGTH + 1) })).toBe(s)
    expect(deposit(s, A, 10, { memo: 7 as unknown as string })).toBe(s)
    expect(deposit(s, A, 10, { ref: 'tx999' })).toBe(s)
    expect(act(s, { type: 'deposit', amount: 10 } as GameAction, A)).toBe(s)
    // B has no money to deposit.
    expect(deposit(s, B, 1)).toBe(s)
    // The same nonce twice (a double click) moves money once.
    const once = deposit(s, A, 100, { nonce: 'same' })
    expect(deposit(once, A, 100, { nonce: 'same' })).toBe(once)
    // Not before the game starts.
    const lobby = { ...initialGameState, roles: { [A]: 'A' as const }, bank: s.bank }
    expect(deposit(lobby, A, 10)).toBe(lobby)
  })

  it('can only name a payment that landed in your own account', () => {
    let s = quickScamPaid(game(), B, B)
    s = tick(s, QUICK_TUNING.replyDelayMs * 2)
    s = fund(s, { [A]: 1_000 })
    const bPayment = s.bank.transactions[0]!.id
    expect(deposit(s, A, 10, { ref: bPayment })).toBe(s)
    expect(deposit(s, B, 10, { ref: bPayment }).bank.pot).toBe(10)
  })
})

describe('ids, limits and the bounded view', () => {
  it('visible ids have no gaps from the partner’s private payments', () => {
    // A collects a payment (private), B then gets money and both deposit.
    let s = quickScamPaid(game(), A, A)
    s = tick(s, QUICK_TUNING.replyDelayMs * 2)
    s = fund(s, { [B]: 100 })
    s = deposit(s, B, 50)
    s = deposit(s, A, 300)
    const ids = (player: string) => viewGame(s, player).bank.transactions.map((t) => t.id)
    expect(ids(B)).toEqual(['op1', 'op2'])
    expect(ids(A)).toEqual([`w-${A}-1`, 'op1', 'op2'])
    // Without A's private payment, B's ids are the same.
    let t = fund(game(), { [A]: 300, [B]: 100 })
    t = deposit(t, B, 50)
    t = deposit(t, A, 300)
    expect(viewGame(t, B).bank.transactions.map((x) => x.id)).toEqual(ids(B))
  })

  it('has a minimum transfer, unless it empties the account', () => {
    const s = fund(game(), { [A]: 25 })
    expect(deposit(s, A, MIN_TRANSFER - 1)).toBe(s)
    expect(deposit(s, A, MIN_TRANSFER).bank.pot).toBe(MIN_TRANSFER)
    const small = fund(game(), { [A]: 4 })
    expect(deposit(small, A, 4).bank.pot).toBe(4)
  })

  it('won’t move more in a payment’s name than is left of it', () => {
    let s = quickScamPaid(game(), A, A)
    s = tick(s, QUICK_TUNING.replyDelayMs * 2)
    s = fund(s, { [A]: 1_000 })
    const ref = s.bank.transactions[0]!.id
    expect(deposit(s, A, 301, { ref })).toBe(s)
    s = deposit(s, A, 200, { ref })
    expect(viewGame(s, A).bank.waiting).toEqual([
      { tx: expect.objectContaining({ id: ref }), left: 100 },
    ])
    expect(deposit(s, A, 101, { ref })).toBe(s)
    s = deposit(s, A, 100, { ref })
    expect(viewGame(s, A).bank.waiting).toEqual([])
    // Untagged money still moves.
    expect(deposit(s, A, 100).bank.pot).toBe(400)
  })

  it('keeps only the newest nonces and sends only the newest transactions', () => {
    let s = fund(game(), { [A]: 10_000 })
    const n = Math.max(MAX_NONCES, VIEW_TRANSACTIONS) + 10
    for (let i = 0; i < n; i++) s = deposit(s, A, 10, { nonce: `k${i}` })
    expect(s.bank.transactions).toHaveLength(n)
    expect(s.bank.transactions.filter((t) => t.nonce)).toHaveLength(MAX_NONCES)
    expect(s.bank.transactions.at(-1)!.nonce).toBe(`k${n - 1}`)
    const view = viewGame(s, B).bank
    expect(view.transactions).toHaveLength(VIEW_TRANSACTIONS)
    expect(view.olderTransactions).toBe(n - VIEW_TRANSACTIONS)
    expect(view.transactions.at(-1)!.id).toBe(`op${n}`)
    expect(view.pot).toBe(10 * n)
  })

  it('a payment line delivered early by a persona lock is credited exactly once', () => {
    let s = game()
    const job = s.work.jobs.derek!
    const payment = {
      id: 'payX',
      asked: 5_000,
      amount: 5_000,
      method: 'wire',
      story: 'client',
      collector: B,
      messageId: 'm',
      at: s.work.now,
    }
    const pending = [
      { text: 'Sent $5,000.', deliverAt: s.work.now + DEREK_JOB_DEF.tuning.replyDelayMs },
    ]
    s = {
      ...s,
      work: {
        ...s.work,
        jobs: {
          ...s.work.jobs,
          derek: { ...job, turn: 'mark', payments: [payment], thread: { ...job.thread, pending } },
        },
      },
    }
    // Mila is locked before his line lands: it's delivered at once.
    s = { ...s, work: lockPersonaJobs(s.work, 'mila') }
    expect(s.work.jobs.derek!.thread.messages.at(-1)!.text).toBe('Sent $5,000.')
    s = wait(s, 60_000)
    expect(s.bank.wallets).toEqual({ [B]: 5_000 })
    expect(s.bank.transactions.filter((t) => t.paymentId === 'payX')).toHaveLength(1)
  })
})

describe('close of business', () => {
  const bank = (pot: number, debt = 0): BankState => ({ ...emptyBank, pot, debt })

  it('quota met: the Broker gets the quota, the rest splits 50/50', () => {
    const { bank: after, settlement } = settleDay(bank(25_000), [A, B], 100)
    expect(settlement).toEqual({
      day: 1,
      at: 100,
      quota: DAILY_QUOTA,
      debtBefore: 0,
      paid: 15_000,
      shortfall: 0,
      shares: { [A]: 5_000, [B]: 5_000 },
      kept: 0,
    })
    expect(after).toMatchObject({ pot: 0, debt: 0, wallets: { [A]: 5_000, [B]: 5_000 } })
    expect(after.transactions.map((t) => [t.kind, t.amount])).toEqual([
      ['quota', 15_000],
      ['split', 5_000],
      ['split', 5_000],
    ])
  })

  it('an odd dollar stays in the pot', () => {
    const { bank: after, settlement } = settleDay(bank(15_001 + 2_000), [A, B], 0)
    expect(settlement.shares).toEqual({ [A]: 1_000, [B]: 1_000 })
    expect(settlement.kept).toBe(1)
    expect(after.pot).toBe(1)
  })

  it('short: the pot pays what it has and the rest carries over as debt', () => {
    const { bank: after, settlement } = settleDay(bank(9_000), [A, B], 0)
    expect(settlement).toMatchObject({ paid: 9_000, shortfall: 6_000, shares: { [A]: 0, [B]: 0 } })
    expect(after).toMatchObject({ pot: 0, debt: 6_000 })
    expect(after.transactions.map((t) => t.kind)).toEqual(['quota'])
    // Next day the debt is owed on top of the quota.
    const day2 = settleDay({ ...after, pot: 25_000 }, [A, B], 1)
    expect(day2.settlement).toMatchObject({ day: 2, debtBefore: 6_000, paid: 21_000, shortfall: 0 })
    expect(day2.settlement.shares).toEqual({ [A]: 2_000, [B]: 2_000 })
    expect(day2.bank.debt).toBe(0)
  })

  it('an empty pot pays nothing and owes the lot', () => {
    const { bank: after, settlement } = settleDay(bank(0), [A, B], 0)
    expect(settlement).toMatchObject({ paid: 0, shortfall: DAILY_QUOTA })
    expect(after.transactions).toEqual([])
  })

  it('runs at 5:00 PM on host ticks, once, with the Broker’s note', () => {
    let s = fund(game(), { [A]: 20_000 })
    s = deposit(s, A, 18_000)
    s = { ...s, work: { ...s.work, now: CLOSE_OF_BUSINESS_MS - 1_000 } }
    s = tick(s, 500)
    expect(s.bank.settlements).toEqual([])
    s = tick(s, 1_000)
    expect(s.bank.settlements).toHaveLength(1)
    expect(s.bank.wallets).toEqual({ [A]: 2_000 + 1_500, [B]: 1_500 })
    const note = s.mail.emails.at(-1)!
    expect(note).toMatchObject({ kind: 'statement', subject: 'Day 1: received' })
    s = tick(s, 1_000)
    expect(s.bank.settlements).toHaveLength(1)
    // Both players see the settlement and their split, never the other's balance.
    expect(viewGame(s, B).bank).toMatchObject({ wallet: 1_500, pot: 0, closesAt: null })
    expect(viewGame(s, B).bank.settlements[0]!.shares).toEqual({ [A]: 1_500, [B]: 1_500 })
  })

  it('a short day sends the scary note', () => {
    let s = fund(game(), { [A]: 4_000 })
    s = deposit(s, A, 4_000)
    s = act(s, { type: 'setDebug', on: true }, B)
    s = act(s, { type: 'debugCloseBooks' }, B)
    expect(s.bank).toMatchObject({ pot: 0, debt: 11_000 })
    const note = s.mail.emails.at(-1)!
    expect(note.subject).toBe('Day 1: you’re short')
    expect(JSON.stringify(note.body)).toContain('$11,000')
  })

  it('closing the books early is a dev tool for debug players only', () => {
    const s = fund(game(), {}, 20_000)
    expect(act(s, { type: 'debugCloseBooks' }, A)).toBe(s)
    const on = act(s, { type: 'setDebug', on: true }, A)
    const closed = act(on, { type: 'debugCloseBooks' }, A)
    expect(closed.bank.settlements).toHaveLength(1)
    // Only day 1, once, until the workday loop.
    expect(act(closed, { type: 'debugCloseBooks' }, A)).toBe(closed)
    // Players can't tick, and the system can't close books.
    expect(reduceGame(on, { type: 'debugCloseBooks' }, SYSTEM_PLAYER_ID)).toBe(on)
  })
})

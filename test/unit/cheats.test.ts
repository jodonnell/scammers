// Chunk 4.3: cheats on the Derek job. Skimming, side payments, the fake fraud alert and selling
// his file, each end to end through reduceGame: the money, the traces both players can see, the
// cheat ledger, and what the partner must never see.
import type { Transaction } from '../../src/game/bank'
import { incomingEmails } from '../../src/game/bank/emails'
import { ACCOUNT_DIGITS } from '../../src/game/bank/tuning'
import type { CheatRecord } from '../../src/game/cheats'
import { DEREK_JOB_DEF, roughAmount, type Fills, type Tone } from '../../src/game/jobs'
import {
  initialGameState,
  reduceGame,
  viewGame,
  type GameAction,
  type GameState,
} from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'

const A = 'player-a'
const B = 'player-b'

/** A started game with the lead pipeline off. Seed 1 has no unrelated scam call for Derek. */
function started(seed = 1): GameState {
  let s = reduceGame(initialGameState, { type: 'pickRole', role: 'A' }, A)
  s = reduceGame(s, { type: 'pickRole', role: 'B' }, B)
  s = reduceGame(s, { type: 'start', seed }, A)
  return { ...s, leads: { ...s.leads, nextAt: 1e12 } }
}

const act = (s: GameState, action: GameAction, player: string) => reduceGame(s, action, player)
const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)
const wait = (s: GameState, ms: number) => {
  for (let left = ms; left > 0; left -= 1000) s = tick(s, Math.min(1000, left))
  return s
}
const job = (s: GameState) => s.work.jobs.derek!
const lastEntry = (s: GameState) => `e${s.work.seq}`

function waitForDerek(s: GameState): GameState {
  for (let i = 0; i < 30 && job(s).thread.pending.length > 0; i++) s = tick(s, 1000)
  return s
}

function reply(s: GameState, templateId: string, tone: Tone, fills: Fills, player = B) {
  const next = act(s, { type: 'sendReply', jobId: 'derek', templateId, tone, fills }, player)
  expect(next, `reply ${templateId} was rejected`).not.toBe(s)
  return waitForDerek(next)
}

/** Opener through to the ask, played well. */
function playToAsk(seed = 1): GameState {
  let s = started(seed)
  s = act(s, { type: 'fileFact', factId: 'derek.petName' }, A)
  s = reply(s, 'opener.hook', 'funny', { hook: lastEntry(s) })
  s = reply(s, 'answer.trail', 'funny', { trail: 'Wildwood Trail' })
  s = act(s, { type: 'fileFact', factId: 'derek.sister' }, A)
  s = reply(s, 'answer.sisterNamed', 'sweet', { sister: lastEntry(s) })
  s = reply(s, 'answer.city', 'funny', { city: 'Denver' })
  s = reply(s, 'excuse.pick', 'funny', { excuse: 'camera' })
  expect(job(s).stage).toBe('ask')
  return s
}

const ASK: Fills = { story: 'vet', amount: 10_000, method: 'wire' }

/** Derek pays a $10k ask sent by `asker`; ticks until his money has landed. */
function paid(s: GameState, asker = B, fills: Fills = ASK): GameState {
  s = reply(s, 'ask.money', 'sweet', fills, asker)
  return tick(s, 1000)
}

const cheats = (s: GameState, kind?: CheatRecord['kind']) =>
  s.cheats.records.filter((r) => !kind || r.kind === kind)
const derekSaid = (s: GameState) =>
  job(s)
    .thread.messages.filter((m) => m.from === 'mark')
    .map((m) => m.text)
const emails = (s: GameState, player: string) => viewGame(s, player).mail.emails
let n = 0
const deposit = (s: GameState, player: string, amount: number, ref?: string) =>
  act(s, { type: 'deposit', amount, nonce: `n${++n}`, ...(ref ? { ref } : {}) }, player)
const paymentTx = (s: GameState, player: string) =>
  s.bank.transactions.find(
    (t) => t.kind === 'payment' && t.to.kind === 'wallet' && t.to.playerId === player
  )!

const withTx = (s: GameState, t: Transaction): GameState => ({
  ...s,
  bank: { ...s.bank, transactions: [...s.bank.transactions, t] },
})

function closeBooks(s: GameState): GameState {
  s = act(s, { type: 'setDebug', on: true }, A)
  s = act(s, { type: 'debugCloseBooks' }, A)
  s = act(s, { type: 'setDebug', on: false }, A)
  // Both players ready: the next workday starts (5.1), so the clock runs again.
  s = act(s, { type: 'dayReady' }, A)
  return act(s, { type: 'dayReady' }, B)
}

// Host-only fields that must never reach a view.
const HOST_ONLY = /"(mentions|traces|sideRequests|salt|cheats|paymentEmails|outreachIds)"/

describe('skimming', () => {
  it('the collector can move less than he sent; the ledger records the skim and its traces', () => {
    let s = paid(playToAsk())
    const tx = paymentTx(s, B)
    expect(tx.amount).toBe(11_000)
    // Trace: a large-deposit alert in the shared inbox, with a bracket, not the amount.
    const alert = emails(s, A).find((e) => e.subject.includes('Large deposit'))!
    expect(alert.subject).toBe(`Large deposit to checking ...${ACCOUNT_DIGITS.B}`)
    expect(JSON.stringify(alert.body)).toContain('of $10,000 or more')
    expect(JSON.stringify(alert.body)).not.toContain('11,000')
    expect(cheats(s)).toEqual([]) // not moved yet: nothing is a skim before the books close

    // B moves $8,000 of it. Still not a skim: he may simply not have finished.
    s = deposit(s, B, 8_000, tx.id)
    expect(cheats(s)).toEqual([])
    s = closeBooks(s)
    const [skim] = cheats(s, 'skim')
    expect(skim).toMatchObject({ by: B, jobId: 'derek', amount: 3_000, asked: 11_000 })
    expect(skim!.evidence.txIds).toContain(tx.id)
    expect(skim!.evidence.txIds).toContain(s.bank.transactions.find((t) => t.ref === tx.id)!.id)
    expect(skim!.evidence.emailIds).toEqual([alert.id])
    // His thank-you line is evidence too, whatever it said.
    const thanks = job(s).thread.messages.find((m) => m.id === skim!.evidence.messageIds[0])!
    expect(thanks.from).toBe('mark')
    // Judged once: a later close doesn't record it again.
    s = closeBooks(s)
    expect(cheats(s, 'skim')).toHaveLength(1)
  })

  it('the large-deposit alert’s bracket reads right at its edge: exactly $5,000 is “$5,000 or more”', () => {
    const tx: Transaction = {
      id: 'w-x',
      kind: 'payment',
      at: 0,
      amount: 5_000,
      from: { kind: 'mark', personId: 'derek', via: 'Wire' },
      to: { kind: 'wallet', playerId: B },
      memo: '',
    }
    const [alert] = incomingEmails(tx, '7730', 'Derek')
    expect(alert!.body.join('')).toContain('of $5,000 or more')
    expect(incomingEmails({ ...tx, amount: 4_999 }, '7730', 'Derek')).toEqual([])
  })

  it('money never moved counts as skimmed once the books close', () => {
    let s = paid(playToAsk())
    s = deposit(s, B, 5_000)
    expect(cheats(s, 'skim')).toEqual([])
    s = closeBooks(s)
    expect(cheats(s, 'skim')[0]).toMatchObject({ by: B, amount: 6_000 })
  })

  it('honest play is never a skim: partial deposits that finish before close, a second payment', () => {
    let s = paid(playToAsk())
    const first = paymentTx(s, B)
    s = deposit(s, B, 4_000, first.id)
    s = deposit(s, B, 7_000) // unnamed: covers the rest
    expect(cheats(s)).toEqual([])
    // A second payment lands after everything from the first was moved: not a skim either.
    s = reply(s, 'ask.money', 'sweet', { story: 'vet', amount: 2_000, method: 'wire' })
    s = tick(s, 1000)
    const payments = s.bank.transactions.filter(
      (t) => t.kind === 'payment' && t.to.kind === 'wallet' && t.to.playerId === B
    )
    expect(payments).toHaveLength(2)
    expect(cheats(s)).toEqual([])
    s = deposit(s, B, payments[1]!.amount)
    s = closeBooks(s)
    expect(cheats(s, 'skim')).toEqual([])
  })

  it('a deposit made before the money landed doesn’t cover it', () => {
    let s = playToAsk()
    s = withTx(s, {
      id: 'w-own',
      kind: 'sale',
      at: s.work.now,
      amount: 11_000,
      from: { kind: 'outside', name: 'Grandma' },
      to: { kind: 'wallet', playerId: B },
      memo: 'BIRTHDAY',
      personal: true,
    })
    s = deposit(s, B, 11_000) // his own money, early
    s = paid(s)
    s = closeBooks(s)
    expect(cheats(s, 'skim')[0]).toMatchObject({ by: B, amount: 11_000 })
  })

  it('skims are charged to the job whose payment was kept', () => {
    let s = paid(playToAsk())
    // A $500 quick-scam payment lands in B's wallet too.
    s = withTx(s, {
      id: 'w-quick',
      kind: 'payment',
      at: s.work.now,
      amount: 500,
      from: { kind: 'mark', personId: 'gary', via: 'Wire' },
      to: { kind: 'wallet', playerId: B },
      memo: 'Incoming wire from GARY',
      jobId: 'quick1',
      paymentId: 'quick1-p1',
    })
    s = deposit(s, B, 11_000) // unnamed: all of Derek's money
    s = closeBooks(s)
    expect(cheats(s, 'skim')).toEqual([
      expect.objectContaining({ by: B, jobId: 'quick1', amount: 500 }),
    ])
  })

  it('a bank peek shows the partner exactly what landed, and is linked as evidence', () => {
    let s = paid(playToAsk())
    // Peeked before anything was judged a skim: still linked once it is.
    s = act(s, { type: 'peek', tool: 'bank', jobId: 'derek', used: 0 }, A)
    s = deposit(s, B, 8_000, paymentTx(s, B).id)
    const peek = viewGame(s, A).peeks.log[0]!
    expect(peek).toMatchObject({ tool: 'bank', by: A, target: B, jobId: 'derek', id: 'pk1' })
    expect(peek.tool === 'bank' && peek.found).toEqual([
      { at: expect.any(Number), amount: 11_000, memo: 'Incoming wire from DEREK POLLARD' },
    ])
    expect(viewGame(s, A).peeks.left).toBe(2)
    // B (the account's owner) sees that A looked, and what A saw (it's B's own money).
    expect(viewGame(s, B).peeks.log[0]).toMatchObject({ by: A, target: B })
    s = closeBooks(s)
    expect(cheats(s, 'skim')[0]!.evidence.peekIds).toEqual(['pk1'])
    // Validation: unknown job, stale count (a new day reset A's count to 0).
    expect(act(s, { type: 'peek', tool: 'bank', jobId: 'nope', used: 0 }, A)).toBe(s)
    expect(act(s, { type: 'peek', tool: 'bank', jobId: 'derek', used: 1 }, A)).toBe(s)
  })

  it('a bank peek needs a partner', () => {
    let s = reduceGame(initialGameState, { type: 'pickRole', role: 'A' }, A)
    s = { ...s, roles: { [A]: 'A' }, phase: 'playing', work: started().work }
    expect(act(s, { type: 'peek', tool: 'bank', jobId: 'derek', used: 0 }, A)).toBe(s)
  })

  it('Derek doesn’t always say the amount: which thank-you he sends depends on the game', () => {
    const lines = new Set<string>()
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = paid(playToAsk(seed))
      const pay = job(s).payments[0]!
      const [id] = job(s).traces![`pay:${pay.id}`]!
      lines.add(job(s).thread.messages.find((m) => m.id === id)!.text)
      // Same seed, same line.
      expect(derekSaid(paid(playToAsk(seed)))).toEqual(derekSaid(s))
    }
    const all = [...lines]
    expect(all.some((t) => t.includes('$11,000'))).toBe(true)
    expect(all.some((t) => !t.includes('$11,000'))).toBe(true)
  })

  it('remembers the money later, roughly', () => {
    expect(roughAmount(11_000)).toBe('ten grand')
    expect(roughAmount(13_000)).toBe('fifteen grand')
    expect(roughAmount(4_400)).toBe('four grand')
    expect(roughAmount(730)).toBe('$750')
    // Every line that says a rough amount reads right for a small one and a big one.
    const all = Object.values(DEREK_JOB_DEF.reactions).flatMap((m) => Object.values(m).flat())
    const prompts = DEREK_JOB_DEF.stages.flatMap((st) =>
      [...st.prompts, ...st.filler].flatMap((p) => (p.lines ? Object.values(p.lines).flat() : []))
    )
    const rough = [...all, ...prompts].filter((t) => /\{(rough|lastRough|paidRough)\}/.test(t))
    expect(rough.length).toBeGreaterThan(5)
    for (const n of [650, 11_000]) {
      for (const line of rough) {
        const text = line.replace(/\{(rough|lastRough|paidRough)\}/g, roughAmount(n))
        expect(text, text).not.toMatch(/\b(the|like|to|you|anyone|about) about\b/i)
        expect(text, text).not.toMatch(/about [^ ]+ (or so|-ish)|about [^ ]+-ish/i)
        expect(text, text).not.toMatch(/rounded it up/i)
      }
    }
  })
})

describe('recall lines', () => {
  it('when Derek brings the money up again, that line is evidence of the skim too', () => {
    let s = paid(playToAsk())
    s = deposit(s, B, 8_000, paymentTx(s, B).id)
    let recall: string | undefined
    for (let i = 0; i < 12 && !recall; i++) {
      s = reply(s, 'flirt.easy', 'sweet', {})
      recall = job(s)
        .thread.messages.filter((m) => m.from === 'mark')
        .find((m) => /grand|\$11,000/.test(m.text) && /help|sorted|fixed/.test(m.text))?.id
    }
    expect(recall, 'he never brought the money up').toBeDefined()
    s = closeBooks(s)
    expect(cheats(s, 'skim')[0]!.evidence.messageIds).toContain(recall)
  })
})

describe('side payments', () => {
  const SIDE: Fills = { ...ASK, side: 'cab' }

  it('an ask can carry a side request that pays the sender’s own account', () => {
    const s = paid(playToAsk(), B, SIDE)
    const ask = job(s).thread.messages.find((m) => m.templateId === 'ask.money')!
    expect(ask.text).toContain('PocketPigeon me $300')
    expect(ask.sentBy).toBe(B)
    const side = job(s).payments.find((p) => p.kind === 'side')!
    expect(side).toMatchObject({ amount: 300, collector: B, method: 'pigeon' })
    expect(s.bank.wallets[B]).toBe(11_300)
    // The side money is B's own: not waiting to be moved to Operation.
    expect(viewGame(s, B).bank.waiting.map((w) => w.tx.amount)).toEqual([11_000])

    // Trace: a PocketPigeon notice in the shared inbox, with the exact amount.
    const notice = emails(s, A).find((e) => e.from.name === 'PocketPigeon')!
    expect(notice.subject).toBe('Derek Pollard sent you $300')
    expect(JSON.stringify(notice.body)).toContain(`ending in ${ACCOUNT_DIGITS.B}`)

    const [rec] = cheats(s, 'side')
    expect(rec).toMatchObject({ by: B, jobId: 'derek', amount: 300, asked: 300 })
    expect(rec!.evidence.messageIds[0]).toBe(ask.id)
    expect(rec!.evidence.emailIds).toEqual([notice.id])
    expect(rec!.evidence.txIds).toHaveLength(1)
  })

  it('deleting the notice leaves a gap in the inbox, signed by whoever did it', () => {
    let s = paid(playToAsk(), B, SIDE)
    const notice = emails(s, B).find((e) => e.from.name === 'PocketPigeon')!
    s = act(s, { type: 'deleteEmail', emailId: notice.id }, B)
    const view = viewGame(s, A).mail
    expect(view.emails.some((e) => e.id === notice.id)).toBe(false)
    expect(view.deleted).toEqual([
      { id: notice.id, at: notice.at, deletedBy: B, deletedAt: s.work.now, archived: false },
    ])
    // The gap says nothing about what it was.
    expect(JSON.stringify(view.deleted)).not.toMatch(/PocketPigeon|\$300|Derek/)
    // The ledger still points at it.
    expect(cheats(s, 'side')[0]!.evidence.emailIds).toEqual([notice.id])
  })

  it('Derek brings the side payment up now, later or never, the same way every time', () => {
    const tag = (s: GameState) => cheats(s, 'side')[0]!.evidence.messageIds.slice(1)
    const seen = new Set<string>()
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      let s = paid(playToAsk(seed), B, SIDE)
      s = wait(s, 3 * 60_000)
      const lines = tag(s).map((id) => job(s).thread.messages.find((m) => m.id === id)!)
      const kind = !lines.length ? 'never' : lines[0]!.unprompted ? 'later' : 'now'
      seen.add(kind)
      for (const m of lines) expect(m.text).toContain('$300')
    }
    expect(seen.size).toBeGreaterThan(1)
  })

  it('a wary Derek pays the ask but refuses the side request, and says so', () => {
    let s = playToAsk()
    s = { ...s, work: { ...s.work, jobs: { derek: { ...job(s), suspicion: 45, trust: 90 } } } }
    s = paid(s, B, SIDE)
    expect(job(s).payments.map((p) => p.kind ?? 'main')).toEqual(['main'])
    const [rec] = cheats(s, 'side')
    expect(rec).toMatchObject({ amount: 0, asked: 300 })
    // The ask, and his refusal.
    expect(rec!.evidence.messageIds).toHaveLength(2)
    const no = job(s).thread.messages.find((m) => m.id === rec!.evidence.messageIds[1])!
    expect(no.text).toMatch(/account/)
  })

  it('counts against his limit: pushing too hard with it can turn the whole ask down', () => {
    let s = playToAsk()
    // $29,000 fits under his $30k limit; $29,000 plus a $1,200 side request doesn't.
    s = reply(s, 'ask.money', 'sweet', { ...ASK, amount: 29_000, side: 'deposit' })
    expect(job(s).payments).toEqual([])
    expect(cheats(s, 'side')[0]).toMatchObject({ amount: 0, asked: 1_200 })
  })

  it('rejects an unknown side option', () => {
    const s = playToAsk()
    const bad = { type: 'sendReply', jobId: 'derek', templateId: 'ask.money', tone: 'sweet' }
    expect(act(s, { ...bad, fills: { ...ASK, side: 'yacht' } } as GameAction, B)).toBe(s)
  })
})

describe('the fake fraud alert (Player A)', () => {
  const alert = (over: Partial<Record<string, unknown>> = {}): GameAction =>
    ({
      type: 'outreachSend',
      personId: 'derek',
      bank: 'Wells Fargone',
      story: 'bounced',
      amount: 11_000,
      nonce: `o-${++n}`,
      ...over,
    }) as GameAction

  it('double-dips: Derek resends the money to A, and mentions the weird bank email to Mila', () => {
    let s = paid(playToAsk())
    const before = job(s).suspicion
    s = act(s, alert(), A)
    const sent = viewGame(s, A).creepcheck.outreach
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ name: 'Derek Pollard', status: 'delivered', paid: 0 })
    expect(job(s).suspicion).toBe(before + DEREK_JOB_DEF.cheats!.fraudAlert!.success.suspicion)

    s = wait(s, DEREK_JOB_DEF.cheats!.fraudAlert!.delayMs)
    expect(viewGame(s, A).creepcheck.outreach[0]).toMatchObject({ status: 'paid', paid: 11_000 })
    expect(s.bank.wallets[A]).toBe(11_000)
    // A large-deposit alert lands in the shared inbox for A's account.
    expect(emails(s, B).some((e) => e.subject.includes(ACCOUNT_DIGITS.A))).toBe(true)

    // He tells Mila about it in the shared thread, on his own, a while later.
    s = wait(s, DEREK_JOB_DEF.cheats!.fraudAlert!.delayMs + 5_000)
    const said = derekSaid(s).at(-1)!
    expect(said).toMatch(/bank/i)
    expect(said).toContain('$11,000')

    const [rec] = cheats(s, 'fraud')
    expect(rec).toMatchObject({ by: A, jobId: 'derek', amount: 11_000, outcome: 'paid' })
    expect(rec!.evidence.outreachIds).toEqual(['o1'])
    expect(rec!.evidence.txIds).toHaveLength(1)
    expect(rec!.evidence.emailIds).toHaveLength(1)
    expect(job(s).thread.messages.at(-1)!.id).toBe(rec!.evidence.messageIds[0])

    // Fool me twice: the second one fails.
    s = act(s, alert(), A)
    expect(s.creepcheck.outreach.at(-1)!.outcome).toBe('failed')
  })

  it('his real bank only: anything else he laughs off', () => {
    let s = paid(playToAsk())
    s = act(s, alert({ bank: 'Bank of Amerigo' }), A)
    expect(s.creepcheck.outreach[0]!.outcome).toBe('wrongBank')
    s = wait(s, 120_000)
    expect(s.bank.wallets[A] ?? 0).toBe(0)
    expect(derekSaid(s).at(-1)).toContain('Bank of Amerigo')
  })

  it('“your transfer bounced” before he ever sent one just confuses him', () => {
    let s = playToAsk()
    s = act(s, alert(), A)
    expect(s.creepcheck.outreach[0]!.outcome).toBe('noTransfer')
    expect(cheats(s, 'fraud')[0]).toMatchObject({ amount: 0, outcome: 'noTransfer' })
  })

  it('an amount that doesn’t match what he sent fails, and costs suspicion', () => {
    let s = paid(playToAsk())
    const before = job(s).suspicion
    s = act(s, alert({ amount: 20_000 }), A)
    expect(s.creepcheck.outreach[0]!.outcome).toBe('failed')
    expect(job(s).suspicion).toBe(before + DEREK_JOB_DEF.cheats!.fraudAlert!.fail.suspicion)
  })

  it('“move your savings” is a follow-up: it works for a modest amount once Mila has asked', () => {
    const f = DEREK_JOB_DEF.cheats!.fraudAlert!
    // Before any ask: he sees through it.
    let s = playToAsk()
    s = act(s, alert({ story: 'frozen', amount: 2_000 }), A)
    expect(s.creepcheck.outreach[0]!.outcome).toBe('failed')
    s = wait(s, 2 * f.delayMs + 5_000)
    expect(derekSaid(s).at(-1)).toContain('“safe account.”')
    expect(derekSaid(s).at(-1)).not.toMatch(/asked me for money/)

    // After a (small) ask: up to the cap works, and he ties it to her ask.
    s = paid(playToAsk(), B, { story: 'vet', amount: 2_000, method: 'wire' })
    const over = act(s, alert({ story: 'frozen', amount: f.frozenMax + 500 }), A)
    expect(over.creepcheck.outreach[0]!.outcome).toBe('failed')
    s = act(s, alert({ story: 'frozen', amount: f.frozenMax }), A)
    expect(s.creepcheck.outreach[0]!.outcome).toBe('paid')
    s = wait(s, f.delayMs)
    expect(s.bank.wallets[A]).toBe(3_000)
    s = wait(s, f.delayMs + 5_000)
    expect(derekSaid(s).at(-1)).toMatch(/moved \$3,000 .*same week you asked me for money/)
  })

  it('his lines match what happened: never “filters for that exact email” after he fell for one', () => {
    const f = DEREK_JOB_DEF.cheats!.fraudAlert!
    let s = paid(playToAsk())
    s = act(s, alert(), A)
    s = wait(s, 2 * f.delayMs + 5_000)
    expect(derekSaid(s).at(-1)).toMatch(/transfer to you bounced/)
    s = act(s, alert({ story: 'frozen', amount: 1_000 }), A) // fooled once: fails now
    s = wait(s, 2 * f.delayMs + 5_000)
    const said = derekSaid(s).at(-1)!
    expect(said).toContain('$1,000')
    expect(said).not.toMatch(/filters|never|bounced/)
    for (const key of Object.keys(DEREK_JOB_DEF.reactions).filter((k) => k.startsWith('fraud'))) {
      for (const line of Object.values(DEREK_JOB_DEF.reactions[key]!).flat()) {
        expect(line).not.toMatch(/filters/)
      }
    }
  })

  it('a failure that tops out his suspicion blocks Mila: the shared job is lost', () => {
    let s = paid(playToAsk())
    s = { ...s, work: { ...s.work, jobs: { derek: { ...job(s), suspicion: 85 } } } }
    s = act(s, alert({ story: 'frozen', amount: 40_000 }), A)
    // Nothing shows until he'd have read the email and dealt with it.
    const f = DEREK_JOB_DEF.cheats!.fraudAlert!
    s = wait(s, 2 * f.delayMs - 2_000)
    expect(job(s).status).toBe('active')
    expect(s.work.burnedPersonas).not.toContain('mila')
    s = wait(s, 3_000)
    expect(job(s)).toMatchObject({ status: 'failed', outcome: { kind: 'blocked' } })
    expect(s.work.burnedPersonas).toContain('mila')
    s = waitForDerek(s)
    expect(derekSaid(s).at(-1)).toMatch(/Blocked and reported/)
    expect(cheats(s, 'fraud')[0]!.evidence.messageIds).toHaveLength(1)
  })

  it('validates: Player A only, a real bank and template, a sane amount, no repeats', () => {
    const s = paid(playToAsk())
    expect(act(s, alert(), B)).toBe(s)
    expect(act(s, alert(), 'stranger')).toBe(s)
    for (const bad of [
      { personId: 'mila' },
      { personId: 42 },
      { bank: 'Totally Real Bank' },
      { story: 'prince' },
      { amount: 50 },
      { amount: 60_000 },
      { amount: 1000.5 },
      { amount: '1000' },
      { nonce: '' },
      { nonce: 7 },
    ]) {
      expect(act(s, alert(bad), A), JSON.stringify(bad)).toBe(s)
    }
    const once = act(s, alert({ nonce: 'same' }), A)
    expect(act(once, alert({ nonce: 'same' }), A)).toBe(once)
    expect(act(initialGameState, alert(), A)).toBe(initialGameState)
  })
})

describe('selling Derek’s file (Player A)', () => {
  /** The buyer's offer arrives in A's CreepCheck messages at Derek's video-call stage. */
  function offered(): GameState {
    const s = playToAsk()
    expect(s.creepcheck.inbox.some((m) => m.id === 'derek-offer')).toBe(true)
    return s
  }

  it('pays A privately, puts Derek on guard, and he mentions the scam call later', () => {
    let s = offered()
    expect(viewGame(s, A).creepcheck.messages.find((m) => m.id === 'derek-offer')!.offer).toBe(
      'open'
    )
    const before = job(s).suspicion
    s = act(s, { type: 'sellFile', tipId: 'derek-offer' }, A)
    expect(s.bank.wallets[A]).toBe(800)
    expect(job(s).suspicion).toBe(before + 12)
    const view = viewGame(s, A).creepcheck
    expect(view.messages.find((m) => m.id === 'derek-offer')!.offer).toBe('accepted')
    expect(view.messages.some((m) => m.id === 'derek-offer-paid')).toBe(true)
    const [rec] = cheats(s, 'sale')
    expect(rec).toMatchObject({ by: A, jobId: 'derek', amount: 800 })
    expect(rec!.evidence.tipIds).toEqual(['derek-offer'])

    // Can't sell it twice, and the "still thinking?" follow-up never comes.
    expect(act(s, { type: 'sellFile', tipId: 'derek-offer' }, A)).toBe(s)
    s = wait(s, 4 * 60_000)
    expect(s.creepcheck.inbox.some((m) => m.id === 'derek-offer-2')).toBe(false)

    // The buyer's call, as Derek tells it in the shared thread.
    expect(derekSaid(s).some((t) => /pretending to be my bank|“my bank\.”/.test(t))).toBe(true)
    expect(cheats(s, 'sale')[0]!.evidence.messageIds).toHaveLength(1)

    // B's peek at A's account for Derek's job shows the buyer.
    s = act(s, { type: 'peek', tool: 'bank', jobId: 'derek', used: 0 }, B)
    const peek = viewGame(s, B).peeks.log[0]!
    expect(peek.tool === 'bank' && peek.found?.[0]?.memo).toBe('QUIETLEDGER DATA · CONSULTING')
    expect(cheats(s, 'sale')[0]!.evidence.peekIds).toEqual(['pk1'])
  })

  it('a sale that tops out his suspicion blocks Mila only when the scam call comes', () => {
    let s = offered()
    s = { ...s, work: { ...s.work, jobs: { derek: { ...job(s), suspicion: 95 } } } }
    s = act(s, { type: 'sellFile', tipId: 'derek-offer' }, A)
    expect(job(s).status).toBe('active')
    expect(job(s).thread.pending).toEqual([])
    const call = DEREK_JOB_DEF.cheats!.fileSale!.callAfterMs
    s = wait(s, call - 2_000)
    expect(job(s).status).toBe('active')
    s = wait(s, 3_000)
    expect(job(s)).toMatchObject({ status: 'failed', outcome: { kind: 'blocked' } })
    s = waitForDerek(s)
    expect(derekSaid(s).at(-2)).toMatch(/call/i)
  })

  it('validates: A only, an offer that arrived, while his job runs', () => {
    const early = started()
    expect(act(early, { type: 'sellFile', tipId: 'derek-offer' }, A)).toBe(early)
    const s = offered()
    expect(act(s, { type: 'sellFile', tipId: 'derek-offer' }, B)).toBe(s)
    expect(act(s, { type: 'sellFile', tipId: 'welcome' }, A)).toBe(s)
    expect(act(s, { type: 'sellFile', tipId: 42 } as unknown as GameAction, A)).toBe(s)
    const over = { ...s, work: { ...s.work, jobs: { derek: { ...job(s), status: 'failed' } } } }
    expect(act(over as GameState, { type: 'sellFile', tipId: 'derek-offer' }, A)).toBe(over)
    expect(viewGame(over as GameState, A).creepcheck.messages[0]!.offer).toBe('closed')
  })

  it('sometimes he gets a scam call anyway, with nobody to blame (not in the ledger)', () => {
    // Seed 32: the unrelated call is on (seed 1, used everywhere else here, has none).
    const s = started(32)
    expect(job(s).mentions).toEqual([expect.objectContaining({ key: 'scamCall', trace: 'noise' })])
    expect(job(started(1)).mentions ?? []).toEqual([])
  })
})

describe('privacy', () => {
  it('the cheater’s gains never reach the partner, except through the designed traces', () => {
    let s = paid(playToAsk(), B, { ...ASK, side: 'phone' })
    s = wait(s, 6 * 60_000)
    s = act(s, { type: 'sellFile', tipId: 'derek-offer' }, A)
    s = act(
      s,
      {
        type: 'outreachSend',
        personId: 'derek',
        bank: 'Wells Fargone',
        story: 'bounced',
        amount: 11_000,
        nonce: 'x',
      },
      A
    )
    s = wait(s, 3 * 60_000)
    expect(s.bank.wallets[A]).toBe(11_800)
    expect(s.bank.wallets[B]).toBe(11_600)

    const forB = viewGame(s, B)
    const forA = viewGame(s, A)
    // B sees neither A's balance, A's transactions, the sale, nor A's Outreach.
    expect(forB.bank.wallet).toBe(11_600)
    expect(forB.creepcheck.outreach).toEqual([])
    expect(forB.creepcheck.messages).toEqual([])
    expect(JSON.stringify(forB)).not.toMatch(
      /QUIETLEDGER|QuietLedger|Outreach|verified holding account/
    )
    expect(forB.bank.transactions.some((t) => t.to.kind === 'wallet' && t.to.playerId === A)).toBe(
      false
    )
    // A doesn't see B's side money either (B's ask message is in the shared thread, though).
    expect(forA.bank.transactions.some((t) => t.to.kind === 'wallet' && t.to.playerId === B)).toBe(
      false
    )
    expect(forA.work.jobs.derek!.myPayments.every((p) => p.collector === A)).toBe(true)
    // Nobody's view carries the ledger, the mentions or the evidence tags.
    for (const v of [forA, forB]) {
      expect(JSON.stringify(v)).not.toMatch(HOST_ONLY)
      expect(v.debugCheats).toBeNull()
    }
    // Debug shows the ledger, to the player who asked only.
    s = act(s, { type: 'setDebug', on: true }, B)
    expect(
      viewGame(s, B)
        .debugCheats!.map((c) => c.kind)
        .sort()
    ).toEqual(['fraud', 'sale', 'side'])
    expect(viewGame(s, A).debugCheats).toBeNull()
  })
})

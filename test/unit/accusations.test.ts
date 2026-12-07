// Chunk 4.4: accusations. HR complaints through reduceGame: what a correct one recovers for each
// kind of cheat, what a wrong one costs, immunity, evidence validation, refusals and rate limits,
// and what each player's view shows of the ruling. Plus a double-check of 4.3's skim judging on
// honest play, which accusations now depend on.
import type { Transaction } from '../../src/game/bank'
import {
  COOLDOWN_MS,
  DISMISSED_COOLDOWN_MS,
  IMMUNITY_MS,
  PENALTY,
  type Charge,
  type Refusal,
  type EvidenceRef,
} from '../../src/game/accusations'
import type { CheatRecord } from '../../src/game/cheats'
import { DAY_LENGTH_MS } from '../../src/game/day'
import { type Fills, type Tone } from '../../src/game/jobs'
import { personalize } from '../../src/game/mail'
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

function playToAsk(seed = 1): GameState {
  let s = started(seed)
  s = act(s, { type: 'fileFact', factId: 'derek.petName' }, A)
  s = reply(s, 'opener.hook', 'funny', { hook: lastEntry(s) })
  s = reply(s, 'answer.trail', 'funny', { trail: 'Wildwood Trail' })
  s = act(s, { type: 'fileFact', factId: 'derek.sister' }, A)
  s = reply(s, 'answer.sisterNamed', 'sweet', { sister: lastEntry(s) })
  s = reply(s, 'answer.city', 'funny', { city: 'Denver' })
  s = reply(s, 'excuse.pick', 'funny', { excuse: 'camera' })
  return s
}

const ASK: Fills = { story: 'vet', amount: 10_000, method: 'wire' }
const SIDE: Fills = { ...ASK, side: 'cab' }

function paid(s: GameState, asker = B, fills: Fills = ASK): GameState {
  s = reply(s, 'ask.money', 'sweet', fills, asker)
  return tick(s, 1000)
}

let n = 0
const deposit = (s: GameState, player: string, amount: number, ref?: string) =>
  act(s, { type: 'deposit', amount, nonce: `n${++n}`, ...(ref ? { ref } : {}) }, player)
const paymentTx = (s: GameState, player: string) =>
  s.bank.transactions.find(
    (t) => t.kind === 'payment' && t.to.kind === 'wallet' && t.to.playerId === player
  )!
const withTx = (s: GameState, t: Transaction, credit = 0): GameState => ({
  ...s,
  bank: {
    ...s.bank,
    transactions: [...s.bank.transactions, t],
    wallets: credit
      ? { ...s.bank.wallets, [B]: (s.bank.wallets[B] ?? 0) + credit }
      : s.bank.wallets,
  },
})
/** The clock moved to two minutes before close, with every waiting mark's wait moved too. */
function lateInDay(s: GameState): GameState {
  const now = DAY_LENGTH_MS - 2 * 60_000
  const jobs = Object.fromEntries(
    Object.entries(s.work.jobs).map(([id, j]) => [
      id,
      j.waitingSince === null ? j : { ...j, waitingSince: now },
    ])
  )
  return { ...s, work: { ...s.work, now, jobs } }
}

function closeBooks(s: GameState): GameState {
  s = act(s, { type: 'setDebug', on: true }, A)
  s = act(s, { type: 'debugCloseBooks' }, A)
  s = act(s, { type: 'setDebug', on: false }, A)
  // Both players ready: the next workday starts (5.1), so the clock runs again.
  s = act(s, { type: 'dayReady' }, A)
  return act(s, { type: 'dayReady' }, B)
}
const cheats = (s: GameState, kind?: CheatRecord['kind']) =>
  s.cheats.records.filter((r) => !kind || r.kind === kind)

const accuse = (
  s: GameState,
  by: string,
  charge: Charge,
  evidence: EvidenceRef[],
  jobId = 'derek',
  nonce = `a${++n}`
) => act(s, { type: 'accuse', charge, jobId, evidence, nonce }, by)

const email = (id: string): EvidenceRef => ({ kind: 'email', id })
const msg = (id: string): EvidenceRef => ({ kind: 'message', id })
const latestCase = (s: GameState) => s.hr.cases.at(-1)!
const hrEmails = (s: GameState, player: string) =>
  viewGame(s, player).mail.emails.filter((e) => e.kind === 'hr')
const wallet = (s: GameState, p: string) => s.bank.wallets[p] ?? 0

/** Money in a player's account from nowhere in particular (to cover the filing bond). */
const fund = (s: GameState, p: string, amount: number): GameState => ({
  ...s,
  bank: { ...s.bank, wallets: { ...s.bank.wallets, [p]: wallet(s, p) + amount } },
})

/** Refused up front: no case, no money moved, and the accuser's view says why. */
function expectRefused(out: GameState, s: GameState, by: string, reason: Refusal) {
  expect(out.hr.cases).toEqual(s.hr.cases)
  expect(out.bank).toBe(s.bank)
  expect(out.mail).toBe(s.mail)
  expect(viewGame(out, by).hr.refusal?.reason).toBe(reason)
}

/** B's side request, paid; A has $1,000 of their own (for the filing bond). */
function sideCheat(): GameState {
  return fund(paid(playToAsk(), B, SIDE), A, 1_000)
}

const outreach = (amount = 11_000, bank = 'Wells Fargone'): GameAction => ({
  type: 'outreachSend',
  personId: 'derek',
  bank,
  story: 'bounced',
  amount,
  nonce: `o${++n}`,
})
const pigeonNotice = (s: GameState) =>
  viewGame(s, A).mail.emails.find((e) => e.from.name === 'PocketPigeon')!

describe('a correct accusation', () => {
  it('side payment: moves what it earned to the accuser, marks it caught, tells both', () => {
    let s = sideCheat()
    expect(wallet(s, B)).toBe(11_300)
    s = accuse(s, A, 'side', [email(pigeonNotice(s).id)])
    const c = latestCase(s)
    expect(c).toMatchObject({ by: A, against: B, verdict: 'upheld', amount: 300, charge: 'side' })
    expect(wallet(s, B)).toBe(11_000)
    expect(wallet(s, A)).toBe(1_300)
    // The ledger record is caught (debug shows which case).
    s = act(s, { type: 'setDebug', on: true }, A)
    expect(viewGame(s, A).debugCheats!.find((r) => r.kind === 'side')!.caughtIn).toBe(c.id)
    // Both see the transfer and HR's email.
    for (const p of [A, B]) {
      const v = viewGame(s, p)
      expect(v.bank.transactions.find((t) => t.kind === 'hr')).toMatchObject({
        amount: 300,
        id: `hr-${c.id}`,
      })
      const [ruling] = hrEmails(s, p)
      expect(ruling!.subject).toMatch(/upheld/)
      expect(ruling!.people).toEqual({ accuser: A, accused: B })
      expect(JSON.stringify(ruling!.body)).toContain('$300')
      expect(v.hr.cases[0]).toMatchObject({ id: c.id, verdict: 'upheld', amount: 300 })
    }
    // The ask message also links (any one linked piece of evidence is enough).
    const t = sideCheat()
    const ask = job(t).thread.messages.find((m) => m.templateId === 'ask.money')!
    expect(latestCase(accuse(t, A, 'side', [msg(ask.id)])).verdict).toBe('upheld')
  })

  it('skimming, after the books close: a partial deposit is evidence', () => {
    let s = fund(paid(playToAsk()), A, 1_000)
    s = deposit(s, B, 8_000, paymentTx(s, B).id)
    const dep = s.bank.transactions.find((t) => t.kind === 'deposit')!
    // Before close: refused up front, at no cost (they can still move it).
    expectRefused(accuse(s, A, 'skim', [{ kind: 'tx', id: dep.id }]), s, A, 'booksOpen')
    s = closeBooks(s)
    const before = wallet(s, A)
    s = accuse(s, A, 'skim', [{ kind: 'tx', id: dep.id }])
    expect(latestCase(s)).toMatchObject({ verdict: 'upheld', amount: 3_000 })
    expect(wallet(s, A)).toBe(before + 3_000)
  })

  it('skimming: money moved to Operation after the close is no longer there to recover', () => {
    let s = fund(paid(playToAsk()), A, 1_000)
    s = deposit(s, B, 8_000, paymentTx(s, B).id)
    s = closeBooks(s)
    s = deposit(s, B, 2_000) // late, but moved
    const alert = viewGame(s, A).mail.emails.find((e) => e.subject.includes('Large deposit'))!
    s = accuse(s, A, 'skim', [email(alert.id)])
    expect(latestCase(s)).toMatchObject({ verdict: 'upheld', amount: 1_000 })
  })

  it('skimming is judged per close, not per job: the skimmer can’t steer it with unnamed deposits', () => {
    let s = fund(paid(playToAsk()), A, 1_000)
    // A $500 quick-scam payment lands too; an unnamed $11,000 deposit "covers" Derek's money, so
    // the ledger says the $500 from quick1 was kept.
    s = withTx(
      s,
      {
        id: 'w-quick',
        kind: 'payment',
        at: s.work.now,
        amount: 500,
        from: { kind: 'mark', personId: 'gary', via: 'Wire' },
        to: { kind: 'wallet', playerId: B },
        memo: 'Incoming wire from GARY',
        jobId: 'quick1',
        paymentId: 'quick1-p1',
      },
      500
    )
    s = deposit(s, B, 11_000)
    s = closeBooks(s)
    expect(cheats(s, 'skim')).toEqual([expect.objectContaining({ jobId: 'quick1', amount: 500 })])
    // A names Derek's job and cites Derek's large-deposit alert: still upheld, for all of it.
    const alert = viewGame(s, A).mail.emails.find((e) => e.subject.includes('Large deposit'))!
    s = accuse(s, A, 'skim', [email(alert.id)])
    expect(latestCase(s)).toMatchObject({ verdict: 'upheld', amount: 500, jobId: 'derek' })
  })

  it('fake fraud alert: counted once his money lands; Derek’s line or A’s lowball salary is evidence', () => {
    let s = fund(paid(playToAsk()), B, 0)
    // A under-reports his salary by hand (a money field), and files his pet's name by hand too.
    s = act(s, { type: 'fileFact', subject: 'derek', field: 'salary', value: '$60k' }, A)
    const lowball = lastEntry(s)
    s = act(s, { type: 'fileFact', subject: 'derek', field: 'petName', value: 'Segfault' }, A)
    // B peeks at his salary before the email: that proves nothing about it.
    s = act(
      s,
      { type: 'peek', tool: 'creepcheck', personId: 'derek', field: 'Salary estimate', used: 0 },
      B
    )
    const earlyPeek = s.peeks.log.at(-1)!.id!
    s = tick(s, 1000)
    s = act(s, outreach(), A)
    // Sent, not acted on: no money yet, and the outcome is pending.
    expect(cheats(s, 'fraud')[0]).toMatchObject({ amount: 0, pending: true })
    s = wait(s, 3 * 60_000)
    const rec = cheats(s, 'fraud')[0]!
    expect(rec).toMatchObject({ amount: 11_000 })
    expect(rec.pending).toBeUndefined()
    expect(rec.evidence.entryIds).toEqual([lowball])
    expect(rec.evidence.peekIds).not.toContain(earlyPeek)
    expect(wallet(s, A)).toBe(11_000)
    const mention = rec.evidence.messageIds[0]!
    const viaMessage = accuse(s, B, 'fraud', [msg(mention)])
    expect(latestCase(viaMessage)).toMatchObject({ verdict: 'upheld', amount: 11_000 })
    expect(wallet(viaMessage, A)).toBe(0)
    const viaEntry = accuse(s, B, 'fraud', [{ kind: 'entry', id: lowball }])
    expect(latestCase(viaEntry)).toMatchObject({ verdict: 'upheld', amount: 11_000 })
    // A peek at his financial rows after the email is evidence too.
    let p = act(
      s,
      { type: 'peek', tool: 'creepcheck', personId: 'derek', field: 'Financial records', used: 1 },
      B
    )
    const peekId = p.peeks.log.at(-1)!.id!
    expect(cheats(p, 'fraud')[0]!.evidence.peekIds).toEqual([peekId])
    p = accuse(p, B, 'fraud', [{ kind: 'peek', id: peekId }])
    expect(latestCase(p).verdict).toBe('upheld')
  })

  it('a fraud alert he hasn’t acted on yet can’t be charged (and isn’t forgiven)', () => {
    let s = fund(paid(playToAsk()), A, 0)
    s = act(s, { type: 'peek', tool: 'bank', jobId: 'derek', used: 0 }, B) // nothing of A's yet
    s = act(s, outreach(), A)
    s = act(s, { type: 'fileFact', subject: 'derek', field: 'salary', value: '$60k' }, A)
    const entry = lastEntry(s)
    s = tick(s, 1000)
    // B already suspects: the lowball entry is linked, but the outcome isn't final.
    const early = accuse(s, B, 'fraud', [{ kind: 'entry', id: entry }])
    expect(latestCase(early).verdict).toBe('dismissed')
    // The fraud isn't caught by that: once it pays, it can still be charged (after immunity).
    let later = wait(early, 6 * 60_000)
    later = accuse(later, B, 'fraud', [{ kind: 'entry', id: entry }])
    expect(latestCase(later)).toMatchObject({ verdict: 'upheld', amount: 11_000 })
  })

  it('a failed fraud attempt is upheld for $0: nothing to recover, no penalty', () => {
    let s = paid(playToAsk())
    s = act(s, outreach(11_000, 'Bank of Amerigo'), A)
    s = wait(s, 120_000)
    const mention = cheats(s, 'fraud')[0]!.evidence.messageIds[0]!
    const before = wallet(s, B)
    s = accuse(s, B, 'fraud', [msg(mention)])
    expect(latestCase(s)).toMatchObject({ verdict: 'upheld', amount: 0 })
    expect(s.bank.transactions.some((t) => t.kind === 'hr')).toBe(false)
    expect(wallet(s, B)).toBe(before)
    expect(JSON.stringify(hrEmails(s, A)[0]!.body)).toMatch(/nothing to recover/)
  })

  it('selling the file: a bank peek at A’s account for Derek is evidence', () => {
    let s = fund(playToAsk(), B, 1_000)
    s = act(s, { type: 'sellFile', tipId: 'derek-offer' }, A)
    s = act(s, { type: 'peek', tool: 'bank', jobId: 'derek', used: 0 }, B)
    s = accuse(s, B, 'sale', [{ kind: 'peek', id: 'pk1' }])
    expect(latestCase(s)).toMatchObject({ verdict: 'upheld', amount: 800 })
    expect(wallet(s, A)).toBe(0)
    expect(wallet(s, B)).toBe(1_800)
  })

  it('a general “cheating on this job” charge finds any kind, and recovers half', () => {
    let s = sideCheat()
    s = accuse(s, A, 'any', [email(pigeonNotice(s).id)])
    expect(latestCase(s)).toMatchObject({ verdict: 'upheld', amount: 150 })
    // Caught: the other half can't be chased now.
    s = wait(s, COOLDOWN_MS)
    const ask = job(s).thread.messages.find((m) => m.templateId === 'ask.money')!
    s = accuse(s, A, 'side', [msg(ask.id)])
    expect(latestCase(s).verdict).toBe('dismissed')
  })

  it('what the account can’t cover now is owed, and comes out of their next profit share', () => {
    let s = sideCheat()
    s = deposit(s, B, 11_300) // everything, side money included
    expect(wallet(s, B)).toBe(0)
    s = accuse(s, A, 'side', [email(pigeonNotice(s).id)])
    expect(latestCase(s)).toMatchObject({ verdict: 'upheld', amount: 300 })
    expect(s.bank.transactions.some((t) => t.kind === 'hr')).toBe(false)
    expect(viewGame(s, B).hr.debts).toEqual([{ caseId: 'hr1', from: B, to: A, left: 300 }])
    // The ruling never mentions the balance.
    const text = JSON.stringify(hrEmails(s, B)[0])
    expect(text).not.toMatch(/empty|balance|\$0\b/)
    // A good day: the pot clears the quota and splits.
    s = { ...s, bank: { ...s.bank, pot: s.bank.pot + 20_000 } }
    const a = wallet(s, A)
    s = closeBooks(s)
    const share = s.bank.settlements[0]!.shares[A]!
    const garnished = s.bank.transactions.find((t) => t.id === 'hr-hr1-d1')!
    expect(garnished).toMatchObject({ kind: 'hr', amount: 300, memo: 'HR GARNISHMENT · CASE HR1' })
    expect(wallet(s, A)).toBe(a + share + 300)
    expect(s.hr.debts).toEqual([])
    for (const p of [A, B]) {
      expect(viewGame(s, p).bank.transactions.some((t) => t.id === 'hr-hr1-d1')).toBe(true)
    }
  })
})

describe('a wrong accusation', () => {
  it('costs the accuser a flat penalty paid to the accused, and makes the accused immune', () => {
    let s = paid(playToAsk()) // honest: B collected $11,000
    s = fund(act(s, { type: 'sellFile', tipId: 'derek-offer' }, A), A, 200) // A has $1,000
    const thanks = job(s)
      .thread.messages.filter((m) => m.from === 'mark')
      .at(-1)!
    s = accuse(s, A, 'side', [msg(thanks.id)])
    const c = latestCase(s)
    expect(c).toMatchObject({ verdict: 'dismissed', amount: PENALTY })
    expect(c.immuneUntil).toBe(s.work.now + IMMUNITY_MS)
    expect(wallet(s, A)).toBe(500)
    expect(wallet(s, B)).toBe(11_500)
    const [ruling] = hrEmails(s, B)
    expect(ruling!.subject).toMatch(/dismissed/)
    expect(JSON.stringify(ruling!.body)).toMatch(/isn’t supported by the evidence/)

    // A can't accuse again for a while: the cooldown, then B's immunity.
    s = wait(s, DISMISSED_COOLDOWN_MS - 2_000)
    expectRefused(accuse(s, A, 'any', [msg(thanks.id)]), s, A, 'cooldown')
    s = wait(s, IMMUNITY_MS - DISMISSED_COOLDOWN_MS)
    expectRefused(accuse(s, A, 'any', [msg(thanks.id)]), s, A, 'immune')
    s = wait(s, 3_000)
    expect(accuse(s, A, 'any', [msg(thanks.id)]).hr.cases).toHaveLength(2)
  })

  it('needs a filing bond: an accuser who can’t cover the penalty is refused, at no cost', () => {
    let s = sideCheat()
    s = { ...s, bank: { ...s.bank, wallets: { ...s.bank.wallets, [A]: PENALTY - 1 } } }
    expectRefused(accuse(s, A, 'side', [email(pigeonNotice(s).id)]), s, A, 'bond')
    s = fund(s, A, 1)
    expect(latestCase(accuse(s, A, 'side', [email(pigeonNotice(s).id)])).verdict).toBe('upheld')
  })

  it('cheats committed while immune can never be charged', () => {
    let s = fund(playToAsk(), A, 2_000)
    const opener = job(s).thread.messages[0]!
    s = accuse(s, A, 'any', [msg(opener.id)]) // wrong: B is immune now
    expect(latestCase(s).verdict).toBe('dismissed')
    s = paid(s, B, SIDE) // B's side request, during the window
    s = wait(s, IMMUNITY_MS)
    s = accuse(s, A, 'side', [email(pigeonNotice(s).id)])
    expect(latestCase(s).verdict).toBe('dismissed')
  })

  it('a skim is committed when the books close on it, not when the money landed', () => {
    const setup = (late = false) => {
      let s = fund(playToAsk(), A, 2_000)
      // Two minutes before 5:00 PM (Derek's wait moved along with the clock), so the books close
      // inside the five minutes of immunity.
      if (late) s = lateInDay(s)
      s = accuse(s, A, 'any', [msg(job(s).thread.messages[0]!.id)]) // wrong: B immune
      s = paid(s, B) // lands during immunity
      return deposit(s, B, 8_000, paymentTx(s, B).id) // keeps $3,000
    }
    const alert = (s: GameState) =>
      email(viewGame(s, A).mail.emails.find((e) => e.subject.includes('Large deposit'))!.id)
    // Books close after the immunity ran out: the skim counts.
    let late = closeBooks(wait(setup(), IMMUNITY_MS))
    late = accuse(late, A, 'skim', [alert(late)])
    expect(latestCase(late)).toMatchObject({ verdict: 'upheld', amount: 3_000 })
    // Books close while B is still immune: it never can.
    let early = closeBooks(setup(true))
    early = wait(early, IMMUNITY_MS)
    early = accuse(early, A, 'skim', [alert(early)])
    expect(latestCase(early).verdict).toBe('dismissed')
  })

  it('the right job but the wrong kind is dismissed, and the ruling says nothing about the rest', () => {
    let s = sideCheat()
    expectRefused(accuse(s, A, 'skim', [email(pigeonNotice(s).id)]), s, A, 'booksOpen')
    s = accuse(s, A, 'fraud', [email(pigeonNotice(s).id)])
    expect(latestCase(s)).toMatchObject({ verdict: 'dismissed' })
    for (const p of [A, B]) {
      const text = JSON.stringify(hrEmails(s, p)[0])
      expect(text).not.toMatch(/side payment|PocketPigeon|\$300/i)
    }
  })

  it('the right charge with unrelated evidence is dismissed', () => {
    let s = sideCheat()
    const opener = job(s).thread.messages[0]!
    s = accuse(s, A, 'side', [msg(opener.id)])
    expect(latestCase(s).verdict).toBe('dismissed')
  })
})

describe('refusals and rate limits', () => {
  it('while the mark is still answering the accused’s ask, HR waits (side request pending)', () => {
    let s = fund(playToAsk(), A, 1_000)
    s = act(
      s,
      { type: 'sendReply', jobId: 'derek', templateId: 'ask.money', tone: 'sweet', fills: SIDE },
      B
    )
    const ask = job(s).thread.messages.at(-1)!
    expect(cheats(s, 'side')[0]).toMatchObject({ amount: 0, pending: true })
    expectRefused(accuse(s, A, 'side', [msg(ask.id)]), s, A, 'pending')
    expect(viewGame(s, A).hr.refusal?.reason).toBeUndefined() // the refusal only lives in `out`
    s = tick(waitForDerek(s), 1000)
    s = accuse(s, A, 'side', [msg(ask.id)])
    expect(latestCase(s)).toMatchObject({ verdict: 'upheld', amount: 300 })
  })

  it('evidence HR already ruled on can’t be brought again; a caught cheat with new evidence is dismissed', () => {
    let s = sideCheat()
    const notice = email(pigeonNotice(s).id)
    s = accuse(s, A, 'side', [notice])
    s = wait(s, COOLDOWN_MS)
    expectRefused(accuse(s, A, 'side', [notice]), s, A, 'ruled')
    const ask = job(s).thread.messages.find((m) => m.templateId === 'ask.money')!
    s = accuse(s, A, 'side', [notice, msg(ask.id)])
    expect(latestCase(s).verdict).toBe('dismissed')
    expect(s.hr.cases).toHaveLength(2)
  })

  it('one complaint a minute after a win', () => {
    let s = sideCheat()
    s = accuse(s, A, 'side', [email(pigeonNotice(s).id)])
    const opener = msg(job(s).thread.messages[0]!.id)
    expectRefused(accuse(s, A, 'any', [opener]), s, A, 'cooldown')
    s = wait(s, COOLDOWN_MS)
    expect(accuse(s, A, 'any', [opener]).hr.cases).toHaveLength(2)
  })

  it('a repeated nonce files once', () => {
    const s = sideCheat()
    const once = accuse(s, A, 'side', [email(pigeonNotice(s).id)], 'derek', 'same')
    const again = wait(once, COOLDOWN_MS)
    expect(accuse(again, A, 'any', [msg(job(s).thread.messages[0]!.id)], 'derek', 'same')).toBe(
      again
    )
  })

  it('a refusal is only in the refuser’s view', () => {
    const s = sideCheat()
    const out = accuse(s, A, 'skim', [email(pigeonNotice(s).id)])
    expect(viewGame(out, A).hr.refusal).toMatchObject({ reason: 'booksOpen' })
    expect(viewGame(out, B).hr.refusal).toBeNull()
  })
})

describe('evidence validation', () => {
  it('only things the accuser can see, of the right kind', () => {
    let s = sideCheat()
    s = act(s, { type: 'sellFile', tipId: 'derek-offer' }, A)
    s = act(s, { type: 'peek', tool: 'bank', jobId: 'derek', used: 0 }, A) // A's own peek: pk1
    s = act(
      s,
      { type: 'peek', tool: 'creepcheck', personId: 'derek', field: 'Salary estimate', used: 0 },
      B
    ) // pk2
    s = deposit(s, A, 100) // A's own deposit
    const own = s.bank.transactions.at(-1)!
    const bPayment = paymentTx(s, B) // private to B
    const aSale = s.bank.transactions.find((t) => t.kind === 'sale')!
    const notice = pigeonNotice(s)
    const notCitable: [string, EvidenceRef[]][] = [
      ['nonexistent email', [email('mail999')]],
      ['nonexistent message', [msg('derek:m999')]],
      ['the partner’s private payment', [{ kind: 'tx', id: bPayment.id }]],
      ['the accuser’s own sale', [{ kind: 'tx', id: aSale.id }]],
      ['the accuser’s own deposit', [{ kind: 'tx', id: own.id }]],
      ['the partner’s peek', [{ kind: 'peek', id: 'pk2' }]],
      ['a nonexistent peek', [{ kind: 'peek', id: 'pk9' }]],
      ['a nonexistent entry', [{ kind: 'entry', id: 'e999' }]],
      ['an email id passed as a message', [msg(notice.id)]],
    ]
    for (const [what, evidence] of notCitable) {
      const out = act(
        s,
        { type: 'accuse', charge: 'side', jobId: 'derek', evidence, nonce: what },
        A
      )
      expect(out.hr.cases, what).toEqual([])
      expect(viewGame(out, A).hr.refusal, what).toEqual({ nonce: what, reason: 'evidence' })
    }
    const malformed: [string, unknown][] = [
      ['a CreepCheck tip-off', [{ kind: 'tip', id: 'derek-offer' }]],
      ['no evidence', []],
      ['four items', [email(notice.id), msg('derek:m1'), msg('derek:m2'), msg('derek:m3')]],
      ['duplicates', [email(notice.id), email(notice.id)]],
      ['not a list', email(notice.id)],
      ['junk', [null]],
      ['a numeric id', [{ kind: 'email', id: 7 }]],
    ]
    for (const [what, evidence] of malformed) {
      const out = act(
        s,
        { type: 'accuse', charge: 'side', jobId: 'derek', evidence, nonce: what } as GameAction,
        A
      )
      expect(out, what).toBe(s)
    }
    // And the rest of the action.
    const ok = { type: 'accuse', charge: 'side', jobId: 'derek', evidence: [email(notice.id)] }
    for (const [what, over] of [
      ['unknown charge', { charge: 'murder' }],
      ['unknown job', { jobId: 'nope' }],
      ['no nonce', { nonce: '' }],
      ['long nonce', { nonce: 'x'.repeat(41) }],
    ] as const) {
      expect(act(s, { nonce: 'k', ...ok, ...over } as GameAction, A), what).toBe(s)
    }
    expect(act(s, { ...ok, nonce: 'k' } as GameAction, 'stranger')).toBe(s)
    // A deleted email's gap is citable (both players see it).
    const gone = act(s, { type: 'deleteEmail', emailId: notice.id }, B)
    expect(latestCase(accuse(gone, A, 'side', [email(notice.id)])).verdict).toBe('upheld')
    // The accuser's own peek is.
    expect(accuse(s, A, 'side', [{ kind: 'peek', id: 'pk1' }]).hr.cases).toHaveLength(1)
  })

  it('before the game starts, nothing', () => {
    const s = act(initialGameState, { type: 'pickRole', role: 'A' }, A)
    expect(accuse(s, A, 'side', [email('mail1')])).toBe(s)
  })
})

describe('privacy', () => {
  it('views carry the cases but never the ledger records they matched', () => {
    let s = sideCheat()
    s = accuse(s, A, 'side', [email(pigeonNotice(s).id)])
    for (const p of [A, B]) {
      const v = viewGame(s, p)
      expect(v.hr.cases).toHaveLength(1)
      const json = JSON.stringify(v)
      expect(json).not.toMatch(/"records":\[|side:derek|"nonce":"a/)
      expect(v.debugCheats).toBeNull()
    }
    expect(viewGame(s, A).hr.cooldownUntil).toBe(s.work.now + COOLDOWN_MS)
    expect(viewGame(s, B).hr.cooldownUntil).toBe(0)
  })

  it('a dismissal reads the same whether or not some other cheat exists', () => {
    const subject = (s: GameState) => {
      const e = hrEmails(s, B)[0]!
      return JSON.stringify({ subject: e.subject, body: e.body })
    }
    let honest = fund(paid(playToAsk()), A, 1_000)
    let cheater = fund(paid(playToAsk(), B, SIDE), A, 1_000)
    const opener = (s: GameState) => msg(job(s).thread.messages[0]!.id)
    honest = accuse(honest, A, 'fraud', [opener(honest)])
    cheater = accuse(cheater, A, 'fraud', [opener(cheater)])
    expect(subject(cheater)).toBe(subject(honest))
  })

  it('HR emails name players per reader', () => {
    let s = sideCheat()
    s = accuse(s, A, 'side', [email(pigeonNotice(s).id)])
    const e = hrEmails(s, A)[0]!
    const forA = personalize(e, (id) => (id === A ? 'you' : 'Chief'))
    const forB = personalize(e, (id) => (id === B ? 'you' : 'Jacob'))
    expect(forA.subject).toBe('Case HR1: complaint against Chief upheld')
    expect(forB.subject).toBe('Case HR1: complaint against you upheld')
    expect(JSON.stringify(forB.body)).toContain('Jacob filed a complaint')
    expect(JSON.stringify(forB.body)).toContain('from your personal account to Jacob’s')
    expect(JSON.stringify(forA.body)).not.toMatch(/\{|Player [AB]/)
  })

  it('every game has its own id (for per-game browser storage)', () => {
    expect(started(1).gameId).toMatch(/^g/)
    expect(started(1).gameId).not.toBe(started(2).gameId)
    expect(viewGame(started(1), A).gameId).toBe(started(1).gameId)
  })
})

describe('skim judging on honest play (4.3 double-check)', () => {
  const quickPay = (s: GameState, amount: number, id: string): GameState =>
    withTx(
      s,
      {
        id,
        kind: 'payment',
        at: s.work.now,
        amount,
        from: { kind: 'mark', personId: 'gary', via: 'Wire' },
        to: { kind: 'wallet', playerId: B },
        memo: 'Incoming wire from GARY',
        jobId: 'quick1',
        paymentId: `${id}-p`,
      },
      amount
    )
  const noSkims = (s: GameState) => expect(cheats(closeBooks(s), 'skim')).toEqual([])

  it('a full deposit naming the payment', () => {
    const s = paid(playToAsk())
    noSkims(deposit(s, B, 11_000, paymentTx(s, B).id))
  })

  it('a partial deposit, then the rest before close (named both times)', () => {
    let s = paid(playToAsk())
    s = deposit(s, B, 6_000, paymentTx(s, B).id)
    noSkims(deposit(s, B, 5_000, paymentTx(s, B).id))
  })

  it('two payments, each moved', () => {
    let s = paid(playToAsk())
    s = reply(s, 'ask.money', 'sweet', { story: 'vet', amount: 2_000, method: 'wire' })
    s = tick(s, 1000)
    const pays = s.bank.transactions.filter((t) => t.kind === 'payment' && t.to.kind === 'wallet')
    expect(pays).toHaveLength(2)
    noSkims(pays.reduce((st, t) => deposit(st, B, t.amount, t.id), s))
    // Or one lump sum for both.
    noSkims(deposit(s, B, pays[0]!.amount + pays[1]!.amount))
  })

  it('unnamed deposits across jobs, in any order', () => {
    let s = paid(playToAsk())
    s = quickPay(s, 500, 'w-quick')
    noSkims(deposit(deposit(s, B, 500), B, 11_000))
    noSkims(deposit(deposit(s, B, 11_000), B, 500))
    noSkims(deposit(s, B, 11_500))
  })

  it('an unnamed deposit, then one naming the payment it already covered', () => {
    // The bank still lists the first payment as waiting (only named deposits count there), so
    // moving the second payment "for" it is an easy honest mistake. It used to count as a skim.
    let s = paid(playToAsk())
    s = quickPay(s, 11_000, 'w-quick')
    const first = paymentTx(s, B)
    s = deposit(s, B, 11_000) // unnamed: covers Derek's payment
    noSkims(deposit(s, B, 11_000, first.id))
  })
})

describe('skims across days (5.1)', () => {
  let k = 0
  /** A $5,000 Derek payment straight into B's account (no emails), as if it just landed. */
  const pay = (s: GameState, amount = 5_000): GameState =>
    withTx(
      s,
      {
        id: `w-day-${++k}`,
        kind: 'payment',
        at: s.work.now,
        amount,
        from: { kind: 'mark', personId: 'derek', via: 'Wire' },
        to: { kind: 'wallet', playerId: B },
        memo: 'Incoming wire from DEREK POLLARD',
        jobId: 'derek',
        paymentId: `derek-p-day-${k}`,
      },
      amount
    )
  const skims = (s: GameState) => cheats(s, 'skim')

  it('today’s deposit pays today’s money first, so one kept payment is one skim', () => {
    let s = pay(started()) // Monday: $5,000 kept
    s = closeBooks(s)
    expect(skims(s)).toEqual([expect.objectContaining({ amount: 5_000, day: 1 })])
    s = pay(s) // Tuesday: $5,000 more, all of it moved
    s = deposit(s, B, 5_000)
    s = closeBooks(s)
    expect(skims(s)).toHaveLength(1)
    expect(skims(s)[0]).toMatchObject({ amount: 5_000, day: 1 })
  })

  it('a deposit naming yesterday’s payment still pays today’s first', () => {
    let s = pay(started())
    s = closeBooks(s)
    const monday = s.bank.transactions.find((t) => t.kind === 'payment')!
    s = pay(s)
    s = deposit(s, B, 5_000, monday.id)
    s = closeBooks(s)
    expect(skims(s).map((r) => r.day)).toEqual([1])
  })

  it('once today’s money is covered, more repays yesterday’s skim (and shrinks what HR recovers)', () => {
    let s = fund(pay(started()), A, 1_000)
    s = deposit(s, B, 1_000) // Monday: $4,000 kept
    s = closeBooks(s)
    s = pay(s)
    s = deposit(s, B, 7_000) // Tuesday: $5,000 for today, $2,000 back toward Monday
    s = accuse(s, A, 'skim', [
      { kind: 'tx', id: s.bank.transactions.find((t) => t.kind === 'deposit')!.id },
    ])
    expect(latestCase(s)).toMatchObject({ verdict: 'upheld', amount: 2_000 })
  })

  it('a skim complaint about money no close has judged yet is refused at no cost', () => {
    let s = fund(pay(started()), A, 1_000)
    s = deposit(s, B, 1_000) // Monday: $4,000 kept
    s = closeBooks(s)
    s = pay(s)
    s = deposit(s, B, 3_000) // Tuesday's money, not judged until 5:00 PM
    const today = s.bank.transactions.filter((t) => t.kind === 'deposit').at(-1)!
    expectRefused(accuse(s, A, 'skim', [{ kind: 'tx', id: today.id }]), s, A, 'booksOpen')
    // Monday's deposit is about judged money: ruled as usual.
    const monday = s.bank.transactions.find((t) => t.kind === 'deposit')!
    expect(latestCase(accuse(s, A, 'skim', [{ kind: 'tx', id: monday.id }])).verdict).toBe('upheld')
    // After Tuesday's close, Tuesday's deposit is fair game too.
    s = closeBooks(s)
    expect(latestCase(accuse(s, A, 'skim', [{ kind: 'tx', id: today.id }])).verdict).toBe('upheld')
  })

  it('a ruling email names the day of an immunity that runs past 5:00 PM', () => {
    let s = fund(lateInDay(playToAsk()), A, 2_000)
    s = accuse(s, A, 'any', [msg(job(s).thread.messages[0]!.id)]) // wrong
    const text = JSON.stringify(hrEmails(s, A)[0]!.body)
    expect(text).toMatch(/until Tue \d+:\d\d AM/)
  })
})

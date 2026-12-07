// Chunk 5.1: the workday loop. Days close at 5:00 PM on the office clock, the recap and each
// player's own take, ready / auto-start, the next morning (peeks back, debt carried, the Broker's
// bill), jobs overnight, CreepCheck tips on day 2, the end of the game and its reveal.
import { fireEvent, screen } from '@testing-library/react'
import { DAILY_QUOTA } from '../../src/game/bank'
import { dayEndMs, formatGameTime } from '../../src/game/clock'
import { AUTO_START_MS, DAY_LENGTH_MS, GAME_DAYS } from '../../src/game/day'
import { LEAD_TUNING, QUICK_TUNING } from '../../src/game/jobs/quick/tuning'
import { findSite } from '../../src/sites/registry'
import { InstaBrag } from '../../src/sites/instabrag/InstaBrag'
import {
  reduceGame,
  startJobWithLead,
  viewGame,
  type GameAction,
  type GameState,
} from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { DaySummary } from '../../src/screens/DaySummary'
import { employeeOfTheDay } from '../../src/screens/dayText'
import { A, B, renderWithRoom, startedGame } from '../gameRoom'

/** Started, with the random lead pipeline off so each test controls its leads. */
function game(): GameState {
  const s = startedGame()
  return { ...s, leads: { ...s.leads, nextAt: 1e12 } }
}

const act = (s: GameState, action: GameAction, p: string) => reduceGame(s, action, p)
const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)

/** Ticks (60s at most, like the real clamp) until game time `at` or the day closes. */
function runTo(s: GameState, at: number): GameState {
  for (let i = 0; i < 1000 && s.work.now < at && s.day.status === 'working'; i++) {
    s = tick(s, Math.min(60_000, at - s.work.now))
  }
  return s
}
const closeDay = (s: GameState) => runTo(s, dayEndMs(s.day.number))
const ready = (s: GameState, p: string) => act(s, { type: 'dayReady' }, p)
const nextDay = (s: GameState) => ready(ready(closeDay(s), A), B)
const fund = (s: GameState, pot: number): GameState => ({ ...s, bank: { ...s.bank, pot } })

describe('the day closes at 5:00 PM', () => {
  it('ticks stop at exactly the close, the books settle, and game time stands still', () => {
    let s = runTo(game(), DAY_LENGTH_MS - 30_000)
    expect(s.day.status).toBe('working')
    expect(viewGame(s, A).bank.closesAt).toBe(DAY_LENGTH_MS)
    s = tick(s, 60_000) // would overshoot: clamped to 5:00 PM
    expect(s.work.now).toBe(DAY_LENGTH_MS)
    expect(formatGameTime(s.work.now)).toBe('5:00 PM')
    expect(s.day.status).toBe('closed')
    expect(s.bank.settlements).toHaveLength(1)
    expect(s.day.recaps[0]).toMatchObject({ day: 1, at: DAY_LENGTH_MS })
    expect(viewGame(s, A).bank.closesAt).toBeNull()
    // Between days ticks don't move game time.
    const later = tick(tick(s, 1000), 1000)
    expect(later.work.now).toBe(DAY_LENGTH_MS)
    expect(later.work).toBe(s.work)
  })

  it('the recap: the quota, the split, deposits, HR and threads, the same for both players', () => {
    let s = fund(game(), 0)
    s = { ...s, bank: { ...s.bank, wallets: { [A]: 20_000, [B]: 500 } } }
    s = act(s, { type: 'deposit', amount: 18_000, nonce: 'n1' }, A)
    s = act(s, { type: 'deposit', amount: 200, nonce: 'n2' }, B)
    s = closeDay(s)
    const recap = s.day.recaps[0]!
    expect(recap.settlement).toMatchObject({ quota: DAILY_QUOTA, paid: DAILY_QUOTA, shortfall: 0 })
    expect(recap.settlement.shares).toEqual({ [A]: 1_600, [B]: 1_600 })
    expect(recap.deposits).toEqual({ [A]: 18_000, [B]: 200 })
    expect(recap.leads).toContain('derek')
    expect(viewGame(s, A).day.recaps).toEqual(viewGame(s, B).day.recaps)
    expect(employeeOfTheDay(recap, (id) => (id === A ? 'Jacob' : 'you'))).toMatch(/Jacob/)
  })

  it('each player gets only their own take; the partner’s never reaches their view', () => {
    let s = game()
    s = { ...s, bank: { ...s.bank, wallets: { [A]: 7_777, [B]: 4_321 } } }
    s = closeDay(s)
    const a = viewGame(s, A).day
    const b = viewGame(s, B).day
    expect(a.mine).toEqual([expect.objectContaining({ day: 1, balance: 7_777 })])
    expect(b.mine).toEqual([expect.objectContaining({ day: 1, balance: 4_321 })])
    expect(JSON.stringify(viewGame(s, B))).not.toContain('7777')
    expect(JSON.stringify(viewGame(s, A))).not.toContain('4321')
    // No reveal before the game is over.
    expect(a.final).toBeNull()
    expect(s.day.final).toBeNull()
    // Someone without a role gets no take at all.
    expect(viewGame(s, 'stranger').day.mine).toEqual([])
  })
})

describe('starting the next day', () => {
  it('waits for both players, and starts at once when both are ready', () => {
    let s = closeDay(game())
    expect(act(s, { type: 'dayReady' }, 'stranger')).toBe(s)
    s = ready(s, A)
    expect(s.day).toMatchObject({ status: 'closed', ready: [A], readyFor: 0 })
    // A mirror tab or a double click changes nothing.
    expect(ready(s, A)).toBe(s)
    expect(viewGame(s, B).day.autoStartInMs).toBe(AUTO_START_MS)
    s = ready(s, B)
    expect(s.day).toMatchObject({ number: 2, status: 'working', ready: [], readyFor: null })
    expect(s.work.now).toBe(DAY_LENGTH_MS + 1)
    expect(formatGameTime(s.work.now)).toBe('9:00 AM')
    // Ready only means something between days.
    expect(ready(s, A)).toBe(s)
  })

  it('starts on its own a minute after the first player is ready, if the other is away', () => {
    let s = closeDay(game())
    // Nobody ready: the clock just waits.
    for (let i = 0; i < 5; i++) s = tick(s, 60_000)
    expect(s.day.status).toBe('closed')
    s = ready(s, B)
    s = tick(s, AUTO_START_MS / 2)
    expect(viewGame(s, A).day.autoStartInMs).toBe(AUTO_START_MS / 2)
    expect(s.day.status).toBe('closed')
    s = tick(s, AUTO_START_MS / 2)
    expect(s.day).toMatchObject({ number: 2, status: 'working' })
  })

  it('peeks come back in the morning; the log (and what it revealed) stays', () => {
    let s = act(game(), { type: 'peek', tool: 'bank', jobId: 'derek', used: 0 }, A)
    s = act(s, { type: 'peek', tool: 'bank', jobId: 'derek', used: 1 }, A)
    expect(viewGame(s, A).peeks.left).toBe(1)
    s = closeDay(s)
    expect(viewGame(s, A).peeks.left).toBe(1) // not until the morning
    s = ready(ready(s, A), B)
    expect(viewGame(s, A).peeks).toMatchObject({ left: 3, used: 0 })
    expect(viewGame(s, A).peeks.log).toHaveLength(2)
    expect(viewGame(s, B).peeks.log).toHaveLength(2)
  })

  it('a short day becomes debt on the next bill, with the Broker’s morning note', () => {
    let s = fund(game(), 9_000)
    s = closeDay(s)
    expect(s.bank.debt).toBe(DAILY_QUOTA - 9_000)
    expect(s.day.recaps[0]!.settlement.shortfall).toBe(6_000)
    s = ready(ready(s, A), B)
    const morning = viewGame(s, B).mail.emails.find((e) => e.subject.startsWith('Tuesday'))!
    expect(morning.subject).toBe('Tuesday: $21,000 by 5')
    expect(JSON.stringify(morning.body)).toContain('$6,000 you still owe')
    s = fund(s, 25_000)
    s = closeDay(s)
    expect(s.day.recaps[1]!.settlement).toMatchObject({
      day: 2,
      debtBefore: 6_000,
      paid: 21_000,
      shortfall: 0,
    })
    expect(s.bank.debt).toBe(0)
  })
})

describe('jobs overnight', () => {
  it('email leads waiting on the players go cold; one mid-reply and Derek carry over', () => {
    let s = runTo(game(), DAY_LENGTH_MS - 30_000)
    s = startJobWithLead(s, 'support-doreen', 'waiting')
    s = startJobWithLead(s, 'support-doreen', 'typing')
    s = runTo(s, DAY_LENGTH_MS - 1_000)
    expect(s.work.jobs.waiting!.turn).toBe('persona')
    // A claim on Derek's thread is released at close.
    s = act(s, { type: 'claimThread', jobId: 'derek' }, B)
    expect(s.work.jobs.derek!.thread.claim).not.toBeNull()
    s = act(s, { type: 'fileFact', factId: 'doreen.grandson' }, B)
    const entry = s.work.dossiers.doreen!.find((e) => e.factId === 'doreen.grandson')!.id
    s = act(
      s,
      {
        type: 'sendReply',
        jobId: 'typing',
        templateId: 'answer.grandson',
        tone: 'sweet',
        fills: { grandson: entry },
      },
      B
    )
    expect(s.work.jobs.typing!.turn).toBe('mark')
    s = closeDay(s)
    expect(s.work.jobs.waiting).toMatchObject({
      status: 'ghosted',
      outcome: { kind: 'ghosted', at: DAY_LENGTH_MS, cold: true },
    })
    expect(s.day.recaps[0]!.jobs.cold).toContain('waiting')
    expect(s.work.jobs.typing!.status).toBe('active')
    expect(s.work.jobs.derek!.status).toBe('active')
    expect(s.work.jobs.derek!.thread.claim).toBeNull()
    // Her answer lands in the morning, and the thread goes on.
    s = ready(ready(s, A), B)
    s = tick(s, QUICK_TUNING.replyDelayMs + 1_000)
    expect(s.work.jobs.typing).toMatchObject({ status: 'active', turn: 'persona' })
    // Derek's patience didn't run overnight.
    expect(s.work.jobs.derek!.nudges).toBe(0)
  })

  it('a cold lead is counted once, on the day it went cold', () => {
    let s = startJobWithLead(game(), 'support-doreen', 'q1')
    s = runTo(s, 5 * 60_000) // ignored: cold after 3 minutes
    expect(s.work.jobs.q1!.outcome).toMatchObject({ kind: 'ghosted', cold: true })
    s = nextDay(s)
    s = closeDay(s)
    expect(s.day.recaps[0]!.jobs.cold).toEqual(['q1'])
    expect(s.day.recaps[1]!.jobs.cold).not.toContain('q1')
  })
})

describe('CreepCheck tips on day 2', () => {
  it('each tip arrives once, and nothing re-fires after the pause', () => {
    let s = closeDay(startedGame())
    const day1 = s.creepcheck.inbox.map((m) => m.id)
    expect(day1).toEqual(expect.arrayContaining(['welcome', 'renewal']))
    s = ready(ready(s, A), B)
    s = closeDay(s)
    const ids = s.creepcheck.inbox.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.slice(0, day1.length)).toEqual(day1)
  })

  it('the follow-up still comes three minutes after the offer when the offer came late on day 1', () => {
    let s = startedGame()
    s = { ...s, leads: { ...s.leads, nextAt: 1e12 } }
    s = runTo(s, DAY_LENGTH_MS - 60_000)
    const offer = s.creepcheck.inbox.find((m) => m.id === 'derek-offer')
    expect(offer).toBeDefined()
    // Force a late offer: as if it arrived a minute before close.
    s = {
      ...s,
      creepcheck: {
        ...s.creepcheck,
        inbox: s.creepcheck.inbox
          .filter((m) => m.id !== 'derek-offer-2')
          .map((m) => (m.id === 'derek-offer' ? { ...m, at: s.work.now } : m)),
      },
    }
    s = nextDay(s)
    s = runTo(s, s.work.now + 2 * 60_000 - 1_000) // two minutes on the clock since the offer
    expect(s.creepcheck.inbox.some((m) => m.id === 'derek-offer-2')).toBe(false)
    s = runTo(s, s.work.now + 60_000)
    expect(s.creepcheck.inbox.filter((m) => m.id === 'derek-offer-2')).toHaveLength(1)
  })
})

describe('the end of the game', () => {
  function played(): GameState {
    // A sells Derek's file on day 1, and nobody ever catches it.
    let s = runTo(game(), 7 * 60_000)
    s = act(s, { type: 'sellFile', tipId: 'derek-offer' }, A)
    for (let d = 1; d < GAME_DAYS; d++) s = nextDay(s)
    s = { ...s, bank: { ...s.bank, wallets: { [A]: 1_234, [B]: 5_678 } } }
    return closeDay(s)
  }

  it(`ends after day ${GAME_DAYS}: everything stops`, () => {
    const s = played()
    expect(s.day).toMatchObject({ number: GAME_DAYS, status: 'over' })
    expect(s.bank.settlements).toHaveLength(GAME_DAYS)
    expect(tick(s, 1000)).toBe(s)
    expect(ready(s, A)).toBe(s)
    expect(act(s, { type: 'deposit', amount: 100, nonce: 'late' }, A)).toBe(s)
    const last = viewGame(s, A).mail.emails.find(
      (e) => e.subject === `Day ${GAME_DAYS}: you’re short`
    )
    expect(JSON.stringify(last!.body)).not.toContain('tomorrow')
  })

  it('reveals both accounts and the cheat ledger to both players, only now', () => {
    const s = played()
    for (const p of [A, B]) {
      const final = viewGame(s, p).day.final!
      expect(final.wallets).toEqual({ [A]: 1_234, [B]: 5_678 })
      expect(final.cheats).toEqual([
        { by: A, kind: 'sale', jobId: 'derek', amount: 800, caught: false },
      ])
    }
  })

  it('the end screen shows the reveal', () => {
    renderWithRoom(<DaySummary />, played(), A)
    expect(screen.getByRole('heading', { name: 'The trial run is over' })).toBeTruthy()
    expect(screen.getByText('$5,678')).toBeTruthy()
    expect(screen.getByTestId('ds-cheats')).toHaveTextContent(
      'You sold a mark’s file for $800 (Derek Pollard)never caught'
    )
  })
})

describe('the day-end screen', () => {
  it('shows nothing while the day runs', () => {
    const { container } = renderWithRoom(<DaySummary />, game(), A)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the recap and only this player’s take, and sends ready', () => {
    let s = game()
    s = { ...s, bank: { ...s.bank, wallets: { [A]: 7_777, [B]: 4_321 } } }
    s = closeDay(s)
    const dispatch = vi.fn()
    renderWithRoom(<DaySummary />, s, B, dispatch)
    expect(screen.getByRole('heading', { name: 'Monday is over' })).toBeTruthy()
    expect(screen.getByText('Short of quota')).toBeTruthy()
    expect(screen.getByText('$4,321')).toBeTruthy()
    expect(screen.queryByText('$7,777')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ready for Tuesday' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'dayReady' })
  })

  it('counts down once the partner is ready, and can be put away', () => {
    const s = tick(ready(closeDay(game()), A), 15_000)
    renderWithRoom(<DaySummary />, s, B)
    expect(screen.getByText('Jacob is ready to go.')).toBeTruthy()
    expect(screen.getByTestId('ds-autostart')).toHaveTextContent('Tuesday starts on its own in 45s')
    fireEvent.click(screen.getByRole('button', { name: 'Back to my desk' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Summary and tomorrow' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})

describe('the office is closed between days', () => {
  it('refuses replies, claims, outreach, file sales and persona logins; the rest still works', () => {
    let s = runTo(game(), 7 * 60_000) // the buyer's offer is in
    s = closeDay(s)
    const refused: GameAction[] = [
      { type: 'claimThread', jobId: 'derek' },
      { type: 'sendReply', jobId: 'derek', templateId: 'opener.hook', tone: 'funny', fills: {} },
      { type: 'sellFile', tipId: 'derek-offer' },
      { type: 'instabragSwitch', personaId: 'mila' },
      {
        type: 'outreachSend',
        personId: 'derek',
        bank: 'x',
        story: 'bounced',
        amount: 100,
        nonce: 'o',
      } as unknown as GameAction,
    ]
    for (const action of refused) expect(act(s, action, A), action.type).toBe(s)
    s = { ...s, bank: { ...s.bank, wallets: { [A]: 1_000, [B]: 0 } } }
    expect(act(s, { type: 'deposit', amount: 400, nonce: 'night' }, A)).not.toBe(s)
    expect(act(s, { type: 'fileFact', factId: 'derek.petName' }, A)).not.toBe(s)
    expect(act(s, { type: 'peek', tool: 'bank', jobId: 'derek', used: 0 }, A)).not.toBe(s)
    expect(act(s, { type: 'instabragSwitch', personaId: null }, B)).not.toBe(s)
  })

  it('what happens overnight counts in the next day’s recap, once', () => {
    let s = closeDay(game())
    s = { ...s, bank: { ...s.bank, wallets: { [A]: 1_000, [B]: 0 } } }
    s = act(s, { type: 'deposit', amount: 400, nonce: 'night' }, A)
    s = act(s, { type: 'peek', tool: 'bank', jobId: 'derek', used: 0 }, A)
    expect(s.day.recaps[0]!.deposits[A]).toBe(0)
    s = closeDay(ready(ready(s, A), B))
    expect(s.day.recaps[1]).toMatchObject({ deposits: { [A]: 400 }, peeks: 1 })
    expect(s.day.mine[A]![1]).toMatchObject({ deposited: 400 })
    expect(s.day.recaps[0]!.peeks).toBe(0)
  })

  it('shows the closed notice where the reply button was', () => {
    let s = startJobWithLead(runTo(game(), DAY_LENGTH_MS - 30_000), 'support-doreen', 'q1')
    s = closeDay(tick(s, 5_000))
    window.location.hash = '#/instabrag/dm/derek'
    renderWithRoom(<InstaBrag site={findSite('instabrag')!} />, s, B)
    expect(screen.getByText(/The office is closed until morning/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Reply as/ })).toBeNull()
    window.location.hash = ''
  })
})

describe('debug "End the day now"', () => {
  it('fast-forwards with real ticks, so timers fire on the way instead of the next morning', () => {
    let s = act(startedGame(), { type: 'setDebug', on: true }, A)
    s = act(s, { type: 'debugCloseBooks' }, A)
    expect(s.day.status).toBe('closed')
    expect(s.work.now).toBe(DAY_LENGTH_MS)
    // The 12-minute billing joke and the day's leads came in on the way.
    expect(s.creepcheck.inbox.some((m) => m.id === 'renewal')).toBe(true)
    expect(s.leads.count).toBeGreaterThan(5)
  })
})

describe('the morning', () => {
  it('leads come quickly again, at the ramp pace', () => {
    let s = ready(ready(closeDay(startedGame()), A), B)
    const before = s.leads.count
    const start = s.work.now
    s = runTo(s, start + LEAD_TUNING.firstAtMs)
    expect(s.leads.count).toBe(before + 1)
    // The next one is due at the ramp pace, not the usual 25–45 seconds.
    expect(s.leads.rampTo).toBe(before + LEAD_TUNING.rampLeads)
    expect(s.leads.nextAt - (start + LEAD_TUNING.firstAtMs)).toBeLessThanOrEqual(
      LEAD_TUNING.rampGapMs[1]
    )
  })
})

describe('the day-end screen, more', () => {
  it('counts threads, naming each mark once', () => {
    let s = runTo(game(), DAY_LENGTH_MS - 30_000)
    s = startJobWithLead(s, 'support-doreen', 'q1')
    s = startJobWithLead(s, 'support-doreen', 'q2')
    s = closeDay(tick(s, 5_000))
    renderWithRoom(<DaySummary />, s, A)
    expect(screen.getByText('Went cold').parentElement).toHaveTextContent(
      '2 threads (Doreen Baxter)'
    )
  })

  it('the put-away bar shows who’s ready and the countdown', () => {
    const s = tick(ready(closeDay(game()), A), 10_000)
    renderWithRoom(<DaySummary />, s, B)
    fireEvent.click(screen.getByRole('button', { name: 'Back to my desk' }))
    expect(screen.getByTestId('ds-bar-ready')).toHaveTextContent(
      'Jacob is ready · Tuesday starts in 50s'
    )
  })
})

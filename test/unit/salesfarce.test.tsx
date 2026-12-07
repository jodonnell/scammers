// Chunk 4.2: SalesFarce, built only from what each player's view already shares.
import { fireEvent, screen, within } from '@testing-library/react'
import { CLOSE_OF_BUSINESS_MS, DAILY_QUOTA } from '../../src/game/bank'
import { type Fills, type Tone } from '../../src/game/jobs'
import { QUICK_TUNING } from '../../src/game/jobs/quick/tuning'
import { reduceGame, startJobWithLead, viewGame, type GameState } from '../../src/game/state'
import { href, salesFarceLeaderboardRoute, salesFarcePipelineRoute } from '../../src/sites/links'
import { findSite } from '../../src/sites/registry'
import {
  groupPipeline,
  myTake,
  opportunities,
  repStats,
  stageOf,
  teamStats,
} from '../../src/sites/salesfarce/pipeline'
import { SalesFarce } from '../../src/sites/salesfarce/SalesFarce'
import { A, B, renderWithRoom, startedGame } from '../gameRoom'

const site = findSite('salesfarce')!

/** Started, with the random lead pipeline off so each test controls its leads. */
function game(): GameState {
  const s = startedGame()
  return { ...s, leads: { ...s.leads, nextAt: 1e12 } }
}

const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, '')
const send = (
  s: GameState,
  jobId: string,
  templateId: string,
  fills: Fills = {},
  by = A,
  tone: Tone = 'sweet'
) => reduceGame(s, { type: 'sendReply', jobId, templateId, tone, fills }, by)

/**
 * Doreen's scam, worked by both: B answers with the grandson's name, A sends the winning ask
 * for $300 (A collects). Stops right after the ask, before her "sent it" line lands.
 */
function doreenAsked(): GameState {
  let s = startJobWithLead(game(), 'support-doreen', 'q1')
  s = reduceGame(s, { type: 'fileFact', factId: 'doreen.grandson' }, B)
  const entry = s.work.dossiers.doreen!.find((e) => e.factId === 'doreen.grandson')!.id
  s = send(s, 'q1', 'answer.grandson', { grandson: entry }, B)
  s = tick(s, QUICK_TUNING.replyDelayMs * 2)
  return send(s, 'q1', 'ask.removal', { amount: 300, method: 'giftCards' }, A)
}

/** Doreen paid A $300 (landed), and A moved $120 of it to Operation, naming the payment. */
function doreenPaid(): GameState {
  let s = tick(doreenAsked(), QUICK_TUNING.replyDelayMs * 2)
  const ref = s.bank.transactions.find((t) => t.kind === 'payment')!.id
  s = reduceGame(s, { type: 'deposit', amount: 120, memo: 'Doreen, all of it', ref, nonce: 'n' }, A)
  return s
}

afterEach(() => {
  window.location.hash = ''
})

describe('SalesFarce pipeline logic', () => {
  it('puts a closed job in Closed Won only once the mark’s last line lands', () => {
    const asked = doreenAsked()
    // The host already knows she paid and the job is done…
    expect(asked.work.jobs.q1!.status).toBe('done')
    // …but nobody's seen her answer yet.
    const before = viewGame(asked, B).work.jobs.q1!
    expect(stageOf(before)).toBe('waiting')
    const after = viewGame(tick(asked, QUICK_TUNING.replyDelayMs * 2), B).work.jobs.q1!
    expect(stageOf(after)).toBe('won')
  })

  it('a dead end and a real lead show the same wait, from the thread alone', () => {
    let s = startJobWithLead(game(), 'support-doreen', 'real')
    s = startJobWithLead(s, 'pension-reginald', 'dead')
    let at = 0
    for (const t of [30_000, 100_000, 170_000, 250_000]) {
      for (; at < t; at += 10_000) s = tick(s, 10_000)
      const view = viewGame(s, A)
      const opp = (id: string) => {
        const o = opportunities(view).find((x) => x.job.id === id)!
        return { stage: o.stage, waitingFrom: o.waitingFrom }
      }
      expect(opp('dead'), `at ${t}`).toEqual(opp('real'))
      if (t === 100_000) expect(opp('real')).toEqual({ stage: 'newLead', waitingFrom: 90_000 })
      if (t === 250_000) expect(opp('real').stage).toBe('cold')
      // The host's own patience clock never goes out in a view.
      expect(view.work.jobs.real).not.toHaveProperty('waitingSince')
    }
  })

  it('sorts open jobs into new lead, your move, in progress and waiting', () => {
    let s = startJobWithLead(game(), 'support-doreen', 'q1')
    s = startJobWithLead(s, 'invoice-glenda', 'q2')
    s = startJobWithLead(s, 'support-doreen', 'q3')
    const stages = () =>
      Object.fromEntries(
        Object.values(viewGame(s, A).work.jobs).map((j) => [j.id, stageOf(j)])
      ) as Record<string, string>
    // Derek's lead and the fresh email leads: nobody has written yet.
    expect(stages()).toMatchObject({ derek: 'newLead', q1: 'newLead', q2: 'newLead' })
    s = send(s, 'q2', 'answer.vague')
    expect(stages().q2).toBe('waiting')
    s = tick(s, 10_000)
    expect(stages().q2).toBe('yourMove')
    s = reduceGame(s, { type: 'claimThread', jobId: 'q2' }, B)
    expect(stages().q2).toBe('inProgress')
  })

  it('counts replies by who sent them, and credits Closed Won to the winning ask', () => {
    const s = doreenPaid()
    for (const viewer of [A, B]) {
      const view = viewGame(s, viewer)
      expect(repStats(view, [A, B])).toEqual([
        {
          playerId: A,
          replies: 1,
          won: 1,
          deposited: 120,
          deposits: 1,
          complaintsWon: 0,
          complaintsLost: 0,
        },
        {
          playerId: B,
          replies: 1,
          won: 0,
          deposited: 0,
          deposits: 0,
          complaintsWon: 0,
          complaintsLost: 0,
        },
      ])
      const team = teamStats(view)
      expect(team.won).toBe(1)
      expect(team.winRate).toBe(1)
      expect(team.avgCloseMs).toBeGreaterThan(0)
      const q1 = opportunities(view).find((o) => o.job.id === 'q1')!
      expect(q1.deposited).toBe(120)
    }
  })

  it('“your take” is only ever your own money', () => {
    const s = doreenPaid()
    expect(myTake(viewGame(s, A), A)).toEqual({
      collected: 300,
      deposited: 120,
      shares: 0,
      balance: 180,
    })
    expect(myTake(viewGame(s, B), B)).toEqual({
      collected: 0,
      deposited: 0,
      shares: 0,
      balance: 0,
    })
  })

  it('B’s view carries A’s deposits but not A’s balance or collections', () => {
    const view = viewGame(doreenPaid(), B)
    expect(view.bank.deposits.byPlayer).toEqual({ [A]: { total: 120, count: 1 } })
    expect(view.bank.deposits.byJob).toEqual({ q1: 120 })
    expect(view.work.jobs.q1!.myPayments).toEqual([])
    // $180 is what A kept. The thread itself names the $300 (Doreen says it), so that can show.
    expect(JSON.stringify(view)).not.toMatch(/\b180\b/)
  })

  it('stays readable with lots of closed jobs: closed stages show the newest few', () => {
    let s = game()
    for (let i = 1; i <= 16; i++) s = startJobWithLead(s, 'support-doreen', `c${i}`)
    // Nobody answers: they all go cold.
    for (let i = 0; i < 10; i++) s = tick(s, 60_000)
    const groups = groupPipeline(opportunities(viewGame(s, A)))
    expect(groups.cold.length).toBe(16)
    window.location.hash = href(salesFarcePipelineRoute())
    renderWithRoom(<SalesFarce site={site} />, s, A)
    const cold = screen.getByRole('region', { name: 'Went Cold' })
    expect(within(cold).getAllByRole('row')).toHaveLength(1 + 5)
    fireEvent.click(within(cold).getByText('Show all 16'))
    expect(within(cold).getAllByRole('row')).toHaveLength(1 + 16)
  })
})

describe('SalesFarce pages', () => {
  it('home shows the quota, time to close and your own take', () => {
    renderWithRoom(<SalesFarce site={site} />, doreenPaid(), A)
    expect(screen.getByTestId('sf-pot').textContent).toBe('$120')
    expect(
      screen.getByText(new RegExp(`of \\$${DAILY_QUOTA.toLocaleString('en-US')}`))
    ).toBeTruthy()
    expect(screen.getByTestId('sf-closes-in').textContent).toMatch(/^7h \d\dm$/) // office time: 20 real minutes is 9 to 5
    expect(screen.getByTestId('sf-collected').textContent).toBe('$300')
    expect(screen.getByTestId('sf-balance').textContent).toBe('$180')
  })

  it('never shows the partner’s collections or balance, on any page', () => {
    const s = doreenPaid()
    for (const route of [[], salesFarcePipelineRoute(), salesFarceLeaderboardRoute()]) {
      window.location.hash = route.length ? href(route) : ''
      const { container, unmount } = renderWithRoom(<SalesFarce site={site} />, s, B)
      expect(container.textContent).not.toMatch(/\$180|\$300/)
      unmount()
    }
    // B's own take is empty.
    window.location.hash = ''
    renderWithRoom(<SalesFarce site={site} />, s, B)
    expect(screen.getByTestId('sf-collected').textContent).toBe('$0')
    expect(screen.getByTestId('sf-balance').textContent).toBe('$0')
  })

  it('the leaderboard shows deposits, replies and wins by rep', () => {
    window.location.hash = href(salesFarceLeaderboardRoute())
    renderWithRoom(<SalesFarce site={site} />, doreenPaid(), B)
    const jacob = screen.getByTestId(`sf-rep-${A}`)
    expect(jacob.textContent).toMatch(/Jacob/)
    expect(jacob.textContent).toMatch(/\$120/)
    expect(screen.getByTestId(`sf-rep-${B}`).textContent).toMatch(/^You/)
  })

  it('the pipeline hides the outcome until the last line lands, and links the thread', () => {
    window.location.hash = href(salesFarcePipelineRoute())
    const { unmount } = renderWithRoom(<SalesFarce site={site} />, doreenAsked(), B)
    const row = screen.getByTestId('sf-opp-q1')
    expect(row.textContent).toMatch(/Doreen\b.*typing/)
    expect(row.textContent).not.toMatch(/Won/)
    expect(within(row).getByText('Thread in GeeMale').getAttribute('href')).toBe('#/geemale/t/q1')
    unmount()
    renderWithRoom(<SalesFarce site={site} />, tick(doreenAsked(), 10_000), B)
    const won = screen.getByRole('region', { name: 'Closed Won' })
    expect(within(won).getByTestId('sf-opp-q1').textContent).toMatch(/Won by Jacob/)
  })

  it('shows the books as closed after close of business', () => {
    const s = tick(doreenPaid(), 0)
    const closed = { ...s, work: { ...s.work, now: CLOSE_OF_BUSINESS_MS - 1 } }
    const done = tick(closed, 1_000)
    expect(done.bank.settlements).toHaveLength(1)
    renderWithRoom(<SalesFarce site={site} />, done, A)
    expect(screen.getByText(/books are closed/)).toBeTruthy()
    expect(screen.getByText(/Day 1 closed/).textContent).toMatch(/short/)
  })
})

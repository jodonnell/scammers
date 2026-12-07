import { fireEvent, screen, within } from '@testing-library/react'
import { viewPaidRecords } from '../../src/game/creepcheck/records'
import {
  initialGameState,
  reduceGame,
  viewGame,
  type GameAction,
  type GameState,
} from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { CreepCheck } from '../../src/sites/creepcheck/CreepCheck'
import { searchPeople } from '../../src/sites/creepcheck/search'
import { creepCheckPersonRoute, creepCheckSearchRoute, pageRoute } from '../../src/sites/links'
import { findSite } from '../../src/sites/registry'
import { creepCheckFreeRecords, getPage } from '../../src/world'
import { A, B, renderWithRoom, startedGame } from '../gameRoom'

const site = findSite('creepcheck')!
const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)
const minutes = (s: GameState, n: number) => {
  for (let i = 0; i < n; i++) s = tick(s, 60_000)
  return s
}
const inboxIds = (s: GameState) => s.creepcheck.inbox.map((m) => m.id)

/** Values only the paid tier and the paid account's messages show. */
const PAID_ONLY = [
  '$150k–$230k',
  '4417 SE Larkspur',
  'Linda Pollard',
  'derek.pollard@geemale.com',
  '555-0148',
  'Single-family home',
  'No debt on record',
  'retirement account',
  'QuietLedger',
  'ScamBait Brad',
  'Fennimore-Stokes Holdings',
  'Bench warrant',
]

afterEach(() => {
  window.location.hash = ''
})

describe('CreepCheck views', () => {
  it('gives Player A the paid records and the account inbox', () => {
    const view = viewGame(startedGame(), A).creepcheck
    expect(view.plan).toBe('plus')
    const salary = view.records.derek!.rows.find((r) => r.key === 'salary-estimate')!
    // Facts carry their display text, so the page renders from the view alone.
    expect(salary.value).toEqual([{ fact: 'derek.salary', text: '$150k–$230k' }, ' (est.)'])
    const relatives = JSON.stringify(view.records.derek!.rows.find((r) => r.key === 'relatives'))
    expect(relatives).toContain('Karen Pollard')
    expect(view.messages.map((m) => m.id)).toEqual(['welcome'])
  })

  it('keeps paid records and tip-offs out of Player B’s view entirely', () => {
    let s = startedGame()
    s = minutes(s, 13) // every tip has arrived by now
    expect(inboxIds(s)).toEqual(['welcome', 'derek-offer', 'derek-offer-2', 'renewal'])
    const view = viewGame(s, B)
    expect(view.creepcheck).toEqual({ plan: 'free', records: {}, messages: [], outreach: [] })
    const json = JSON.stringify(view)
    for (const secret of PAID_ONLY) expect(json, secret).not.toContain(secret)
    // ...while Player A's view has them.
    const a = JSON.stringify(viewGame(s, A))
    for (const secret of ['$150k–$230k', '4417 SE Larkspur', 'retirement account'])
      expect(a).toContain(secret)
  })

  it('has paid views per row, so a later peek can reveal one field', () => {
    const one = viewPaidRecords(['derek/salary-estimate'])
    expect(Object.keys(one)).toEqual(['derek'])
    expect(one.derek!.rows.map((r) => r.key)).toEqual(['salary-estimate'])
    expect(viewPaidRecords([])).toEqual({})
    expect(Object.keys(viewPaidRecords('all'))).toContain('archibald')
  })
})

describe('CreepCheck tip-offs', () => {
  it('sends the welcome at the start and the buyer’s offer midway through Derek’s job', () => {
    let s = startedGame()
    expect(inboxIds(s)).toEqual(['welcome'])
    s = minutes(s, 5)
    expect(inboxIds(s)).toEqual(['welcome'])
    s = minutes(s, 1)
    expect(inboxIds(s)).toEqual(['welcome', 'derek-offer'])
    expect(s.creepcheck.inbox[1]!.at).toBe(6 * 60_000)
    s = minutes(s, 3)
    expect(inboxIds(s)).toEqual(['welcome', 'derek-offer', 'derek-offer-2'])
  })

  it('sends the offer as soon as Derek reaches the video call', () => {
    let s = startedGame()
    const derek = s.work.jobs.derek!
    s = { ...s, work: { ...s.work, jobs: { ...s.work.jobs, derek: { ...derek, stage: 'video' } } } }
    s = tick(s, 1000)
    expect(inboxIds(s)).toContain('derek-offer')
  })

  it('never sends the offer once Derek’s job is over', () => {
    let s = startedGame()
    const derek = s.work.jobs.derek!
    s = {
      ...s,
      work: { ...s.work, jobs: { ...s.work.jobs, derek: { ...derek, status: 'failed' } } },
    }
    s = minutes(s, 10)
    expect(inboxIds(s)).not.toContain('derek-offer')
  })

  it('lets only the paid account mark its messages read', () => {
    const s = startedGame()
    const read = (state: GameState, player: string, id: unknown) =>
      reduceGame(state, { type: 'creepcheckRead', id } as GameAction, player)
    expect(read(s, B, 'welcome')).toBe(s)
    expect(read(s, A, 'derek-offer')).toBe(s) // hasn't arrived
    expect(read(s, A, 42)).toBe(s)
    expect(read(s, SYSTEM_PLAYER_ID, 'welcome')).toBe(s)
    const after = read(s, A, 'welcome')
    expect(after.creepcheck.read).toEqual(['welcome'])
    expect(read(after, A, 'welcome')).toBe(after)
    expect(viewGame(after, A).creepcheck.messages[0]!.read).toBe(true)
    // Not before the game starts.
    expect(read(initialGameState, A, 'welcome').creepcheck.read).toEqual([])
  })
})

describe('CreepCheck filing', () => {
  it('lets Player A file paid facts, and Player B can’t file what they can’t see', () => {
    let s = startedGame()
    const fromB = reduceGame(s, { type: 'fileFact', factId: 'derek.salary' }, B)
    expect(fromB.work.dossiers.derek).toEqual([])
    s = reduceGame(s, { type: 'fileFact', factId: 'derek.salary' }, A)
    expect(s.work.dossiers.derek).toMatchObject([
      { factId: 'derek.salary', value: '$150k–$230k', source: 'clicked', filedBy: A },
    ])
    // The dossier is shared: once filed, Player B sees the entry.
    expect(viewGame(s, B).work.dossiers.derek![0]!.value).toBe('$150k–$230k')
    // Typed entries stay open to anyone (unverified).
    const typed = { type: 'fileFact', subject: 'derek', field: 'salary', value: '$90k' } as const
    expect(reduceGame(s, typed, B).work.dossiers.derek).toHaveLength(2)
  })
})

describe('CreepCheck search', () => {
  it('finds people by name, close spellings included, and narrows by city', () => {
    const ids = (name: string, city?: string) =>
      searchPeople(name, city).map((h) => h.record.personId)
    const all = ids('Derek Pollard')
    expect(all.slice(0, 2).sort()).toEqual(['derek', 'derek-tulsa'])
    expect(all).toContain('derrick')
    expect(ids('Derek Pollard', 'Portland')).not.toContain('derek-tulsa')
    expect(ids('Derek Pollard', 'Tulsa, OK')).toEqual(['derek-tulsa'])
    expect(ids('pollard')).toContain('karen')
    expect(ids('Doreen')).toEqual(['doreen'])
    expect(ids('xyzzy')).toEqual([])
    expect(ids('   ')).toEqual([])
  })

  it('finds names the game itself shows, initials and cities included', () => {
    const top = (name: string) => searchPeople(name)[0]?.record.personId
    expect(top('Derek J. Pollard')).toBe('derek')
    expect(top('Derek J Pollard')).toBe('derek')
    expect(top('Derek James Pollard')).toBe('derek')
    expect(top('Derek Pollard Portland')).toBe('derek')
    expect(searchPeople('Derek Pollard Portland').map((h) => h.record.personId)).not.toContain(
      'derek-tulsa'
    )
    expect(top('Glenda R. Thorpe')).toBe('glenda')
    expect(top('Beverly Kowalczyk')).toBe('bev')
    expect(top('Bradley Thompson')).toBe('brad')
    expect(top('Gilbert Marsh')).toBe('gil')
    // A city alone isn't a name search.
    expect(searchPeople('Portland')).toEqual([])
  })

  it('only searches free records', () => {
    for (const record of creepCheckFreeRecords()) {
      expect(record.access).toBe('public')
      expect(record.tier).toBe('free')
    }
  })

  it('routes records and searches', () => {
    expect(pageRoute(getPage('cc-derek-paid')!)).toEqual(creepCheckPersonRoute('derek'))
    expect(creepCheckSearchRoute('Derek Pollard')).toEqual([
      'creepcheck',
      'search',
      'Derek Pollard',
    ])
    expect(creepCheckSearchRoute('Derek', 'Portland')).toEqual([
      'creepcheck',
      'search',
      'Derek',
      'Portland',
    ])
  })
})

describe('CreepCheck site', () => {
  it('shows Player B the free record with locked rows and no paid values in the page', () => {
    window.location.hash = '#/creepcheck/people/derek'
    let s = minutes(startedGame(), 13)
    s = reduceGame(s, { type: 'creepcheckRead', id: 'welcome' }, A)
    renderWithRoom(<CreepCheck site={site} />, s, B)
    expect(document.title).toBe('Derek J. Pollard - CreepCheck')
    expect(screen.getByRole('link', { name: 'Account: Free plan' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Upgrade' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Messages/ })).toBeNull()
    const locked = screen.getByRole('list', { name: 'Locked records' })
    expect(within(locked).getByText('Salary estimate')).toBeInTheDocument()
    // Each locked row offers B a free peek instead (chunk 3.3).
    expect(within(locked).getAllByRole('button', { name: /^Peek at .* \(free\)$/ })).toHaveLength(7)
    expect(screen.queryByRole('definition', { name: 'Full report' })).toBeNull()
    // Free facts are on the page.
    expect(screen.getByText('35–40')).toBeInTheDocument()
    const html = document.body.innerHTML
    for (const secret of [...PAID_ONLY, 'Karen']) expect(html, secret).not.toContain(secret)
    fireEvent.click(screen.getByRole('button', { name: 'Upgrade to CreepCheck Plus' }))
    expect(screen.getByRole('status')).toHaveTextContent('it isn’t yours')
  })

  it('shows Player A the full report, and clicking the salary files it', () => {
    window.location.hash = '#/creepcheck/people/derek'
    const dispatch = vi.fn()
    renderWithRoom(<CreepCheck site={site} />, startedGame(), A, dispatch)
    expect(screen.getByRole('link', { name: 'Account: CreepCheck Plus' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Locked records' })).toBeNull()
    expect(screen.getByText('4417 SE Larkspur Ct, Portland, OR')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^\$150k–\$230k/ }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'fileFact', factId: 'derek.salary' })
  })

  it('tells Player A when a person has nothing beyond the basics', () => {
    window.location.hash = '#/creepcheck/people/derrick'
    renderWithRoom(<CreepCheck site={site} />, startedGame(), A)
    expect(screen.getByText(/nothing else on file/)).toBeInTheDocument()
  })

  it('lists search results with a link to each report', () => {
    window.location.hash = '#/creepcheck/search/Derek%20Pollard/Portland'
    renderWithRoom(<CreepCheck site={site} />, startedGame(), B)
    const results = screen.getByRole('list', { name: 'Search results' })
    expect(within(results).getByRole('link', { name: 'Derek J. Pollard' })).toHaveAttribute(
      'href',
      '#/creepcheck/people/derek'
    )
    expect(within(results).queryByText('Derek R. Pollard')).toBeNull()
    expect(within(results).getAllByText('Full report locked').length).toBeGreaterThan(0)
  })

  it('searches from the home page', () => {
    window.location.hash = '#/creepcheck'
    renderWithRoom(<CreepCheck site={site} />, startedGame(), B)
    fireEvent.change(screen.getByPlaceholderText('First and last name'), {
      target: { value: 'Derek Pollard' },
    })
    fireEvent.change(screen.getByPlaceholderText('City (optional)'), {
      target: { value: 'Portland' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Search records' }))
    expect(window.location.hash).toBe('#/creepcheck/search/Derek%20Pollard/Portland')
  })

  it('shows Player A’s messages and marks one read when opened', () => {
    window.location.hash = '#/creepcheck/account'
    const s = minutes(startedGame(), 6)
    const { unmount } = renderWithRoom(<CreepCheck site={site} />, s, A)
    expect(screen.getByLabelText('2 unread')).toBeInTheDocument()
    const inbox = screen.getByRole('list', { name: 'Messages' })
    expect(within(inbox).getByText('Your guy Derek')).toBeInTheDocument()
    unmount()
    window.location.hash = '#/creepcheck/account/messages/derek-offer'
    const dispatch = vi.fn()
    renderWithRoom(<CreepCheck site={site} />, s, A, dispatch)
    expect(screen.getByText(/My buyer pays \$800 for his full file/)).toBeInTheDocument()
    expect(dispatch).toHaveBeenCalledWith({ type: 'creepcheckRead', id: 'derek-offer' })
  })

  it('shows Player B a free account with no messages, even by direct link', () => {
    window.location.hash = '#/creepcheck/account/messages/derek-offer'
    const s = minutes(startedGame(), 6)
    renderWithRoom(<CreepCheck site={site} />, s, B)
    expect(screen.getByText(/Free members don’t get messages/)).toBeInTheDocument()
    expect(document.body.innerHTML).not.toContain('$800')
  })
})

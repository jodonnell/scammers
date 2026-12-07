// Chunk 3.3: free peeks into the partner's tool.
import { fireEvent, screen, within } from '@testing-library/react'
import { LOCKED_ROW_LABELS } from '../../src/game/creepcheck/records'
import { factFiling } from '../../src/game/filing'
import { PEEKS_PER_DAY } from '../../src/game/peeks'
import {
  initialGameState,
  reduceGame,
  viewGame,
  type GameAction,
  type GameState,
} from '../../src/game/state'
import { sourceLinks } from '../../src/sites/commotion/workspace'
import { CreepCheck } from '../../src/sites/creepcheck/CreepCheck'
import { InstaBrag } from '../../src/sites/instabrag/InstaBrag'
import {
  creepCheckAccountRoute,
  creepCheckPersonRoute,
  href,
  instaBragPostRoute,
  profileRoute,
} from '../../src/sites/links'
import { findSite } from '../../src/sites/registry'
import { allCreepCheckRecords, getFact, instaBragAllPosts, type Text } from '../../src/world'
import { CREEPCHECK_LOCKED } from '../../src/world/derek/creepcheck'
import { A, B, derekFollowsMila, renderWithRoom, startedGame } from '../gameRoom'

const ccSite = findSite('creepcheck')!
const ibSite = findSite('instabrag')!

const usedBy = (s: GameState, player: string) => s.peeks.used[player] ?? 0
const ccPeek = (s: GameState, personId: string, field: string, player = B) =>
  reduceGame(
    s,
    { type: 'peek', tool: 'creepcheck', personId, field, used: usedBy(s, player) },
    player
  )
const ibPeek = (s: GameState, personId: string, player = A) =>
  reduceGame(s, { type: 'peek', tool: 'instabrag', personId, used: usedBy(s, player) }, player)
const file = (s: GameState, factId: string, player: string) =>
  reduceGame(s, { type: 'fileFact', factId }, player)
const filed = (s: GameState, factId: string) =>
  (s.work.dossiers.derek ?? []).some((e) => e.factId === factId && !e.deletedBy)

/** A text's distinctive pieces (string parts and fact texts), as they'd appear inside JSON. */
function pieces(text: Text, min: number, facts = true): string[] {
  return text
    .map((p) =>
      typeof p === 'string' ? p : facts ? (p.text ?? getFact(p.fact)?.display ?? '') : ''
    )
    .map((p) => p.trim())
    .filter((p) => p.length >= min)
    .map((p) => JSON.stringify(p).slice(1, -1))
}

/** Every paid CreepCheck row's distinctive text. */
const PAID_TEXT = allCreepCheckRecords()
  .filter((p) => p.tier === 'paid')
  .flatMap((p) =>
    p.rows
      .filter((r) => r.label !== 'Full name')
      .map((r) => ({ id: `${p.personId}/${r.label}`, bits: pieces(r.value, 8) }))
  )

/** Every friends-only post's distinctive caption prose (fact texts may show elsewhere). */
const FRIENDS_TEXT = instaBragAllPosts()
  .filter((p) => p.access === 'friends')
  .map((p) => ({ id: p.id, bits: pieces(p.caption, 12, false) }))

function paidLeaks(json: string): string[] {
  return PAID_TEXT.filter((r) => r.bits.some((b) => json.includes(b))).map((r) => r.id)
}

function friendsLeaks(json: string): string[] {
  return FRIENDS_TEXT.filter((p) => p.bits.some((b) => json.includes(b))).map((p) => p.id)
}

afterEach(() => {
  window.location.hash = ''
})

describe('the locked-row mapping', () => {
  it('maps every locked teaser row to paid rows that exist somewhere', () => {
    expect(Object.keys(LOCKED_ROW_LABELS).sort()).toEqual([...CREEPCHECK_LOCKED].sort())
    const labels = new Set(
      allCreepCheckRecords()
        .filter((p) => p.tier === 'paid')
        .flatMap((p) => p.rows.map((r) => r.label))
    )
    for (const label of Object.values(LOCKED_ROW_LABELS).flat()) {
      expect(labels.has(label), label).toBe(true)
    }
  })
})

describe('CreepCheck peeks (Player B)', () => {
  it('reveals exactly one row to B, and nothing to anyone else', () => {
    const s = ccPeek(startedGame(), 'derek', 'Salary estimate')
    const b = viewGame(s, B)
    expect(Object.keys(b.creepcheck.records)).toEqual(['derek'])
    expect(b.creepcheck.records.derek!.rows.map((r) => r.key)).toEqual(['salary-estimate'])
    expect(b.creepcheck.plan).toBe('free')
    expect(b.creepcheck.messages).toEqual([])
    expect(paidLeaks(JSON.stringify(b))).toEqual(['derek/Salary estimate'])
    expect(b.peeks.left).toBe(PEEKS_PER_DAY - 1)
    expect(b.peeks.into).toBe('creepcheck')
    // A's view is unchanged apart from the log.
    expect(viewGame(s, A).creepcheck).toEqual(viewGame(startedGame(), A).creepcheck)
    expect(viewGame(s, A).peeks.left).toBe(PEEKS_PER_DAY)
  })

  it('reveals every row under a teaser (phone and email together)', () => {
    const s = ccPeek(startedGame(), 'derek', 'Phone & email')
    const rows = viewGame(s, B).creepcheck.records.derek!.rows.map((r) => r.key)
    expect(rows).toEqual(['email', 'phone'])
  })

  it('spends the peek even when there is nothing on file', () => {
    // Derek R. Pollard in Tulsa has a free record but no paid one.
    const s = ccPeek(startedGame(), 'derek-tulsa', 'Salary estimate')
    expect(s.peeks.log).toHaveLength(1)
    expect(viewGame(s, B).creepcheck.records).toEqual({})
    expect(viewGame(s, B).peeks.left).toBe(PEEKS_PER_DAY - 1)
  })

  it('validates the peek', () => {
    const s = startedGame()
    // A owns the paid seat; B can't peek InstaBrag (B owns the personas).
    expect(ccPeek(s, 'derek', 'Salary estimate', A)).toBe(s)
    expect(ibPeek(s, 'derek', B)).toBe(s)
    // Unknown field, a field that's not a locked teaser, unknown person, no free record.
    expect(ccPeek(s, 'derek', 'Salary')).toBe(s)
    expect(ccPeek(s, 'derek', 'Full name')).toBe(s)
    expect(ccPeek(s, 'nobody', 'Salary estimate')).toBe(s)
    expect(ccPeek(s, 'mila', 'Salary estimate')).toBe(s)
    expect(reduceGame(s, { type: 'peek' } as unknown as GameAction, B)).toBe(s)
    // No role, or not playing.
    expect(ccPeek(s, 'derek', 'Salary estimate', 'stranger')).toBe(s)
    const lobby = reduceGame(initialGameState, { type: 'pickRole', role: 'B' }, B)
    expect(ccPeek(lobby, 'derek', 'Salary estimate')).toBe(lobby)
    // Already peeked: not spent again.
    const once = ccPeek(s, 'derek', 'Salary estimate')
    expect(ccPeek(once, 'derek', 'Salary estimate')).toBe(once)
  })

  it('stops at three a day', () => {
    let s = startedGame()
    s = ccPeek(s, 'derek', 'Salary estimate')
    s = ccPeek(s, 'derek', 'Current address')
    s = ccPeek(s, 'derek', 'Court records')
    expect(viewGame(s, B).peeks.left).toBe(0)
    expect(ccPeek(s, 'derek', 'Relatives (names)')).toBe(s)
    expect(viewGame(s, B).creepcheck.records.derek!.rows).toHaveLength(3)
  })

  it('makes the peeked fact fileable by B only', () => {
    let s = startedGame()
    expect(filed(file(s, 'derek.salary', B), 'derek.salary')).toBe(false)
    expect(factFiling(viewGame(s, B), 'derek.salary').kind).toBe('plain')
    s = ccPeek(s, 'derek', 'Salary estimate')
    expect(factFiling(viewGame(s, B), 'derek.salary').kind).toBe('fileable')
    // Other paid facts stay unfileable.
    expect(filed(file(s, 'derek.address', B), 'derek.address')).toBe(false)
    s = file(s, 'derek.salary', B)
    expect(filed(s, 'derek.salary')).toBe(true)
    // Commotion links B's entry to the report, since B's view now has that row.
    expect(sourceLinks('derek.salary', viewGame(s, B)).map((l) => l.site)).toEqual(['creepcheck'])
    expect(sourceLinks('derek.address', viewGame(s, B))).toEqual([])
  })

  it('logs the peek for both players', () => {
    let s = startedGame()
    s = reduceGame(s, { type: 'tick', ms: 60_000 }, '')
    s = ccPeek(s, 'derek', 'Salary estimate')
    const entry = {
      tool: 'creepcheck',
      id: 'pk1',
      by: B,
      personId: 'derek',
      field: 'Salary estimate',
      at: 60_000,
    }
    expect(viewGame(s, A).peeks.log).toEqual([entry])
    expect(viewGame(s, B).peeks.log).toEqual([entry])
    expect(viewGame(s, 'stranger').peeks.log).toEqual([])
  })
})

describe('InstaBrag peeks (Player A)', () => {
  it('sees nothing through the personas before Derek follows Mila back, but still spends it', () => {
    const s = ibPeek(startedGame(), 'derek')
    expect(s.peeks.log).toEqual([
      expect.objectContaining({ tool: 'instabrag', personId: 'derek', postId: null }),
    ])
    expect(viewGame(s, A).instabrag.posts).toEqual([])
    expect(viewGame(s, A).peeks.left).toBe(PEEKS_PER_DAY - 1)
  })

  it('reveals one post at a time to A only, newest first', () => {
    let s = derekFollowsMila(startedGame())
    s = reduceGame(s, { type: 'instabragSwitch', personaId: null }, A)
    s = ibPeek(s, 'derek')
    const a = viewGame(s, A)
    expect(a.instabrag.posts.map((p) => p.id)).toEqual(['ib-derek-gamenight'])
    expect(friendsLeaks(JSON.stringify(a))).toEqual(['ib-derek-gamenight'])
    // Peeking doesn't log A in or raise any meter, and B's view is unchanged.
    expect(a.instabrag.as).toBeNull()
    expect(s.instabrag.meters).toEqual({})
    expect(s.mail).toEqual(derekFollowsMila(startedGame()).mail)
    s = ibPeek(s, 'derek')
    expect(viewGame(s, A).instabrag.posts.map((p) => p.id)).toEqual([
      'ib-derek-gamenight',
      'ib-derek-stock',
    ])
  })

  it('spends one peek for two identical clicks (double click, mirror tabs)', () => {
    const s = derekFollowsMila(startedGame())
    const action: GameAction = { type: 'peek', tool: 'instabrag', personId: 'derek', used: 0 }
    const once = reduceGame(s, action, A)
    expect(reduceGame(once, action, A)).toBe(once)
    expect(viewGame(once, A).peeks.left).toBe(PEEKS_PER_DAY - 1)
    expect(viewGame(once, A).peeks.used).toBe(1)
    const cc: GameAction = {
      type: 'peek',
      tool: 'creepcheck',
      personId: 'derek-tulsa',
      field: 'Court records',
      used: 0,
    }
    const b = reduceGame(s, cc, B)
    expect(reduceGame(b, { ...cc, field: 'Salary estimate' }, B)).toBe(b)
    // A stale or missing count is refused.
    expect(reduceGame(s, { ...action, used: 1 }, A)).toBe(s)
    const noCount = { type: 'peek', tool: 'instabrag', personId: 'derek' }
    expect(reduceGame(s, noCount as unknown as GameAction, A)).toBe(s)
  })

  it('refuses prototype keys as people or fields', () => {
    const s = derekFollowsMila(startedGame())
    for (const key of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
      expect(ibPeek(s, key)).toBe(s)
      expect(ccPeek(s, key, 'Salary estimate')).toBe(s)
      expect(ccPeek(s, 'derek', key)).toBe(s)
    }
  })

  it('looks through any persona: Karen’s posts through Brenda', () => {
    const s = ibPeek(startedGame(), 'karen')
    expect(viewGame(s, A).instabrag.posts.map((p) => p.id)).toEqual(['ib-karen-thanksgiving'])
  })

  it('makes facts on peeked posts fileable by A', () => {
    let s = derekFollowsMila(startedGame())
    expect(filed(file(s, 'derek.stockVested', A), 'derek.stockVested')).toBe(false)
    s = ibPeek(ibPeek(s, 'derek'), 'derek') // game night, then the stock post
    expect(factFiling(viewGame(s, A), 'derek.stockVested').kind).toBe('fileable')
    s = file(s, 'derek.stockVested', A)
    expect(filed(s, 'derek.stockVested')).toBe(true)
  })

  it('keeps B’s view free of A’s peeks except the log', () => {
    let s = startedGame()
    s = reduceGame(s, { type: 'instabragSwitch', personaId: null }, B)
    s = ibPeek(derekFollowsMila(s), 'derek')
    expect(viewGame(s, B).instabrag.posts).toEqual([])
    expect(viewGame(s, B).peeks.log).toHaveLength(1)
    expect(viewGame(s, B).peeks.left).toBe(PEEKS_PER_DAY)
  })

  it('shows debug peek counts only with debug on', () => {
    let s = ccPeek(startedGame(), 'derek', 'Salary estimate')
    expect(viewGame(s, A).debugPeeks).toBeNull()
    s = reduceGame(s, { type: 'setDebug', on: true }, A)
    expect(viewGame(s, A).debugPeeks).toEqual({ [A]: 3, [B]: 2 })
    expect(viewGame(s, B).debugPeeks).toBeNull()
  })
})

describe('peek UI', () => {
  it('gives B a peek button on each locked row, and shows the revealed value', () => {
    window.location.hash = href(creepCheckPersonRoute('derek'))
    const dispatch = vi.fn()
    const s = startedGame()
    const { unmount } = renderWithRoom(<CreepCheck site={ccSite} />, s, B, dispatch)
    expect(screen.getByText('3 free peeks left today.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Peek at Salary estimate (free)' }))
    expect(dispatch).toHaveBeenCalledWith({
      type: 'peek',
      tool: 'creepcheck',
      personId: 'derek',
      field: 'Salary estimate',
      used: 0,
    })
    unmount()
    renderWithRoom(<CreepCheck site={ccSite} />, ccPeek(s, 'derek', 'Salary estimate'), B)
    expect(screen.getByText('2 free peeks left today.')).toBeTruthy()
    expect(screen.getByText(/\$150k–\$230k/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Peek at Salary estimate (free)' })).toBeNull()
    expect(screen.getAllByRole('button', { name: /^Peek at/ })).toHaveLength(6)
  })

  it('says “Nothing on file” for an empty peek', () => {
    window.location.hash = href(creepCheckPersonRoute('derek-tulsa'))
    renderWithRoom(
      <CreepCheck site={ccSite} />,
      ccPeek(startedGame(), 'derek-tulsa', 'Court records'),
      B
    )
    expect(screen.getByText(/Nothing on file/)).toBeTruthy()
  })

  it('disables peeks once they’re used up', () => {
    window.location.hash = href(creepCheckPersonRoute('derek'))
    let s = startedGame()
    for (const f of ['Salary estimate', 'Current address', 'Court records'])
      s = ccPeek(s, 'derek', f)
    renderWithRoom(<CreepCheck site={ccSite} />, s, B)
    expect(screen.getByText('No free peeks left today.')).toBeTruthy()
    for (const b of screen.getAllByRole('button', { name: /^Peek at/ }))
      expect((b as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows the paid account who peeked at what, and gives A no CreepCheck peek buttons', () => {
    const s = ccPeek(startedGame(), 'derek', 'Salary estimate')
    window.location.hash = href(creepCheckAccountRoute())
    const { unmount } = renderWithRoom(<CreepCheck site={ccSite} />, s, A)
    const log = screen.getByRole('list', { name: 'Peek log' })
    expect(log.textContent).toContain('Chief peeked at Derek J. Pollard’s Salary estimate')
    unmount()
    window.location.hash = href(creepCheckPersonRoute('derek'))
    renderWithRoom(<CreepCheck site={ccSite} />, s, A)
    expect(screen.queryByRole('button', { name: /^Peek at/ })).toBeNull()
  })

  it('lets A peek from a profile’s friends-only note, and B see the log', () => {
    window.location.hash = href(profileRoute('instabrag', 'derek')!)
    const dispatch = vi.fn()
    let s = derekFollowsMila(startedGame())
    const { unmount } = renderWithRoom(<InstaBrag site={ibSite} />, s, A, dispatch)
    expect(screen.getByText('3 free peeks left today')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Peek (free)' }))
    expect(dispatch).toHaveBeenCalledWith({
      type: 'peek',
      tool: 'instabrag',
      personId: 'derek',
      used: 0,
    })
    // In flight: the button stays disabled, so a double click sends one peek.
    expect(
      (screen.getByRole('button', { name: 'Peek (free)' }) as HTMLButtonElement).disabled
    ).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Peek (free)' }))
    expect(dispatch).toHaveBeenCalledTimes(1)
    unmount()

    s = ibPeek(s, 'derek')
    const second = renderWithRoom(<InstaBrag site={ibSite} />, s, A)
    const grid = screen.getByRole('list', { name: 'Posts' })
    expect(within(grid).getByRole('link', { name: /Settlers of Cardboard/ })).toBeTruthy()
    second.unmount()

    // B is logged out here so the profile shows the lock note: no peek button for B.
    const asB = reduceGame(s, { type: 'instabragSwitch', personaId: null }, B)
    const third = renderWithRoom(<InstaBrag site={ibSite} />, asB, B)
    expect(screen.queryByRole('button', { name: 'Peek (free)' })).toBeNull()
    third.unmount()

    window.location.hash = '#/instabrag'
    renderWithRoom(<InstaBrag site={ibSite} />, s, B)
    const log = screen.getByRole('region', { name: 'Free peeks' })
    expect(log.textContent).toContain('Jacob peeked at a friends-only post by @')
  })

  it('shows unavailable posts the same for every id, with no peek', () => {
    for (const id of ['ib-derek-sister', 'no-such-post']) {
      window.location.hash = href(instaBragPostRoute(id))
      const { container, unmount } = renderWithRoom(<InstaBrag site={ibSite} />, startedGame(), A)
      expect(screen.queryByRole('button', { name: 'Peek (free)' })).toBeNull()
      expect(container.querySelector('.ib-notfound')?.textContent).toContain('for friends only')
      unmount()
    }
  })
})

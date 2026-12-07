import {
  PAGES,
  PUBLIC_ACCESS,
  THREDDIT_PAGE_SIZE,
  canSeePage,
  getPage,
  paginate,
  personByHandle,
  thredditBoardThreads,
  thredditHandle,
  thredditThreadsBy,
  thredditThreadsByHandle,
  visiblePages,
} from '../../src/world'

describe('world visibility helper', () => {
  it('shows a page only to access levels that include it', () => {
    const paid = getPage('cc-derek-paid')!
    expect(canSeePage(paid, PUBLIC_ACCESS)).toBe(false)
    expect(canSeePage(paid, ['public', 'paid'])).toBe(true)
    expect(canSeePage(paid, ['public', 'friends'])).toBe(false)
  })

  it('filters lists in order, so public sites never get paid or friends-only pages', () => {
    const shown = visiblePages(PAGES, PUBLIC_ACCESS)
    expect(shown.length).toBeGreaterThan(0)
    expect(shown.every((p) => p.access === 'public')).toBe(true)
    expect(shown.map((p) => p.id)).toEqual(
      PAGES.filter((p) => p.access === 'public').map((p) => p.id)
    )
    expect(PAGES.some((p) => p.access !== 'public')).toBe(true)
  })
})

describe('handles', () => {
  it('finds people by site username, ignoring case', () => {
    expect(personByHandle('threddit', 'thock_and_awe')?.id).toBe('derek')
    expect(personByHandle('workedup', 'Derek-Pollard')?.id).toBe('derek')
    expect(personByHandle('workedup', 'mila-reyes-ux')?.id).toBe('mila')
    expect(personByHandle('threddit', 'nobody')).toBeUndefined()
  })

  it('lists threads by a world user or a noise poster', () => {
    expect(thredditThreadsByHandle('thock_and_awe')).toEqual(thredditThreadsBy('derek'))
    const noise = thredditThreadsByHandle('hodl_and_cry')
    expect(noise.length).toBe(2)
    expect(noise.every((t) => thredditHandle(t.author) === 'hodl_and_cry')).toBe(true)
    expect(thredditThreadsByHandle('nobody')).toEqual([])
  })
})

describe('Threddit pagination', () => {
  it("buries the crypto post on page 3 of Derek's history, newest first", () => {
    const history = visiblePages(thredditThreadsBy('derek'), PUBLIC_ACCESS)
    const page = (n: number) => paginate(history, n, THREDDIT_PAGE_SIZE)
    expect(page(1).items.map((t) => t.id)).not.toContain('td-derek-crypto')
    expect(page(2).items.map((t) => t.id)).not.toContain('td-derek-crypto')
    expect(page(3).items.map((t) => t.id)).toContain('td-derek-crypto')
    expect(page(1).items[0]!.id).toBe('td-derek-endgame')
    expect(page(1).pageCount).toBe(3)
  })

  it('keeps the crypto post off page 1 of its board', () => {
    const board = visiblePages(thredditBoardThreads('gotrugged'), PUBLIC_ACCESS)
    const first = paginate(board, 1, THREDDIT_PAGE_SIZE)
    expect(first.items.map((t) => t.id)).not.toContain('td-derek-crypto')
    expect(paginate(board, 2, THREDDIT_PAGE_SIZE).items.map((t) => t.id)).toContain(
      'td-derek-crypto'
    )
  })

  it('clamps out-of-range pages', () => {
    const items = [1, 2, 3, 4, 5, 6, 7]
    expect(paginate(items, 99, 5)).toEqual({ items: [6, 7], page: 2, pageCount: 2 })
    expect(paginate(items, 0, 5).page).toBe(1)
    expect(paginate([], 1, 5)).toEqual({ items: [], page: 1, pageCount: 1 })
  })
})

describe('Threddit users', () => {
  it('knows posters, commenters and world people, not strangers', async () => {
    const { thredditUserExists } = await import('../../src/world')
    expect(thredditUserExists('thock_and_awe')).toBe(true)
    expect(thredditUserExists('hodl_and_cry')).toBe(true)
    expect(thredditUserExists('keycap_karl')).toBe(true)
    expect(thredditUserExists('nobody_here')).toBe(false)
  })
})

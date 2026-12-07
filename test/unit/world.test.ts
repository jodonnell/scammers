import {
  FACTS,
  FACT_DEFS,
  FIELDS,
  JOBS,
  PAGES,
  PEOPLE,
  PHOTO_NAMES,
  THREDDIT_BOARDS,
  THREDDIT_PAGE_SIZE,
  canSeeFact,
  allCreepCheckRecords,
  factIdsIn,
  factIdsOnPage,
  factsAbout,
  getFact,
  getPage,
  getPerson,
  instaBragPosts,
  instaBragProfile,
  pageTexts,
  paginate,
  textToString,
  thredditBoardThreads,
  thredditThreadsBy,
  workedUpProfile,
  type Access,
  type Page,
  type ThredditThreadPage,
} from '../../src/world'
import { f, plainText, txt } from '../../src/world/text'

// The clue table from scams/01-catfish-derek.md: each row's fact ids and who can see them.
const CLUE_TABLE: { row: string; facts: string[]; access: Access[]; sites: string[] }[] = [
  {
    row: 'Works at Quillbyte, senior backend engineer',
    facts: ['derek.employer', 'derek.jobTitle'],
    access: ['public'],
    sites: ['workedup'],
  },
  {
    row: 'Lives in Portland, age 35–40',
    facts: ['derek.city', 'derek.age'],
    access: ['public'],
    sites: ['creepcheck'],
  },
  {
    row: 'Posts in a mechanical keyboard forum',
    facts: ['derek.keyboards'],
    access: ['public'],
    sites: ['threddit', 'snoogle'],
  },
  {
    row: 'Has a cat named Segfault',
    facts: ['derek.petName'],
    access: ['public'],
    sites: ['instabrag'],
  },
  {
    row: '"2 relatives found"',
    facts: ['derek.relativesCount'],
    access: ['public'],
    sites: ['creepcheck'],
  },
  {
    row: 'Sister: Karen Pollard',
    facts: ['derek.sister'],
    access: ['paid', 'friends'],
    sites: ['creepcheck', 'instabrag'],
  },
  {
    row: '...very protective',
    facts: ['derek.sisterProtective'],
    access: ['friends'],
    sites: ['instabrag'],
  },
  {
    row: 'Salary ~$190k, house in 2025, no debt',
    facts: ['derek.salary', 'derek.house', 'derek.debt'],
    access: ['paid'],
    sites: ['creepcheck'],
  },
  {
    row: 'Ex-girlfriend moved out last spring',
    facts: ['derek.ex'],
    access: ['friends'],
    sites: ['instabrag'],
  },
  {
    row: 'Stock finally vested',
    facts: ['derek.stockVested'],
    access: ['friends'],
    sites: ['instabrag'],
  },
  {
    row: 'Hates small talk about sports; loves board games',
    facts: ['derek.dislikesSports', 'derek.boardGames'],
    access: ['public', 'friends'],
    sites: ['threddit', 'instabrag'],
  },
  {
    row: 'Got burned by a crypto rug-pull in 2022',
    facts: ['derek.cryptoBurned'],
    access: ['public'],
    sites: ['threddit'],
  },
]

const sorted = (xs: readonly string[]) => [...xs].sort()

describe('world data: the Derek job', () => {
  it('has every fact from the clue table with the right access level', () => {
    for (const { row, facts, access, sites } of CLUE_TABLE) {
      for (const id of facts) {
        const fact = getFact(id)
        expect(fact, `${row}: ${id}`).toBeDefined()
        expect(sorted(fact!.access), `${row}: ${id}`).toEqual(sorted(access))
        const factSites = new Set(fact!.pages.map((p) => getPage(p)!.site))
        // Shown on at least the sites the table names (Snoogle snippets and others may repeat it).
        for (const site of sites) expect([...factSites], `${row}: ${id}`).toContain(site)
      }
    }
  })

  it('shows every fact on at least one page', () => {
    for (const fact of FACTS) {
      expect(fact.pages.length, fact.id).toBeGreaterThan(0)
      expect(fact.access.length, fact.id).toBeGreaterThan(0)
    }
  })

  it('has unique ids for people, facts, pages, boards and jobs', () => {
    for (const ids of [
      PEOPLE.map((x) => x.id),
      FACT_DEFS.map((x) => x.id),
      PAGES.map((x) => x.id),
      THREDDIT_BOARDS.map((x) => x.id),
      JOBS.map((x) => x.id),
    ]) {
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('only references things that exist', () => {
    const personIds = new Set(PEOPLE.map((p) => p.id))
    const factIds = new Set(FACT_DEFS.map((x) => x.id))
    const boardIds = new Set(THREDDIT_BOARDS.map((b) => b.id))
    const photoNames = new Set<string>(PHOTO_NAMES)

    for (const fact of FACTS) {
      expect(personIds.has(fact.subject), fact.id).toBe(true)
      expect(Object.keys(FIELDS), fact.id).toContain(fact.field)
    }
    for (const person of PEOPLE) {
      for (const friend of person.friends ?? []) expect(personIds.has(friend), person.id).toBe(true)
      if (person.photo) expect(photoNames.has(person.photo)).toBe(true)
    }
    for (const page of PAGES) {
      for (const id of factIdsOnPage(page)) expect(factIds.has(id), `${page.id} → ${id}`).toBe(true)
      for (const id of referencedPeople(page))
        expect(personIds.has(id), `${page.id} → ${id}`).toBe(true)
      if ('photo' in page && page.photo) expect(photoNames.has(page.photo), page.id).toBe(true)
      if (page.kind === 'threddit') expect(boardIds.has(page.board), page.id).toBe(true)
      if (page.kind === 'snoogle' && page.target.kind === 'page') {
        expect(getPage(page.target.pageId), page.id).toBeDefined()
      }
      if (page.kind === 'snoogle' && page.target.kind === 'profile') {
        const { site, personId } = page.target
        if (site === 'instabrag') expect(instaBragProfile(personId), page.id).toBeDefined()
        if (site === 'workedup') expect(workedUpProfile(personId), page.id).toBeDefined()
        if (site === 'threddit')
          expect(thredditThreadsBy(personId).length, page.id).toBeGreaterThan(0)
      }
    }
    for (const job of JOBS) {
      expect(getPerson(job.markId)?.kind).toBe('mark')
      expect(getPerson(job.personaId)?.kind).toBe('persona')
    }
  })

  it('gives every InstaBrag handle a profile page', () => {
    for (const person of PEOPLE) {
      if (person.handles.instabrag) {
        expect(instaBragProfile(person.id)?.handle, person.id).toBe(person.handles.instabrag)
      }
    }
  })

  it('keeps paid facts on paid CreepCheck pages and friends facts on friends-only posts', () => {
    for (const page of PAGES) {
      if (page.access === 'paid') expect(page.kind, page.id).toBe('creepcheck')
      if (page.access === 'friends') {
        expect(['instabragPost', 'fakebookPost'], page.id).toContain(page.kind)
      }
      if (page.kind === 'creepcheck')
        expect(page.access).toBe(page.tier === 'paid' ? 'paid' : 'public')
    }
    const salary = getFact('derek.salary')!
    expect(canSeeFact(salary, ['public'])).toBe(false)
    expect(canSeeFact(salary, ['public', 'paid'])).toBe(true)
    expect(canSeeFact(getFact('derek.sister')!, ['public', 'friends'])).toBe(true)
  })

  it('stores true values alongside displayed ranges', () => {
    const salary = getFact('derek.salary')!
    expect(salary.value).toBe(190000)
    expect(salary.range).toEqual({ min: 150000, max: 230000 })
    expect(salary.display).toBe('$150k–$230k')
    const age = getFact('derek.age')!
    expect(age.value).toBe(38)
    expect(age.range!.min).toBeLessThanOrEqual(38)
    expect(age.range!.max).toBeGreaterThanOrEqual(38)
    expect(getFact('derek.petName')!.value).toBe('Segfault')
  })

  it("starts Mila's persona sheet with her age, job, dog and hobbies", () => {
    const sheet = factsAbout('mila')
    const byField = (field: string) => sheet.filter((x) => x.field === field).map((x) => x.value)
    expect(byField('age')).toEqual([31])
    expect(byField('jobTitle')).toEqual(['freelance UX designer'])
    expect(byField('dogName')).toEqual(['Biscuit'])
    expect(byField('interests')).toEqual(expect.arrayContaining(['hiking', 'Studio Nibbli films']))
    // Her city is left blank on purpose: players make it up and must keep it straight.
    expect(byField('city')).toEqual([])
    for (const fact of sheet) expect(fact.access, fact.id).toEqual(['public'])
  })

  it('buries the crypto post on page 3 of Derek’s Threddit history', () => {
    const threads = thredditThreadsBy('derek')
    const crypto = threads.findIndex((t) => factIdsOnPage(t).includes('derek.cryptoBurned'))
    expect(Math.floor(crypto / THREDDIT_PAGE_SIZE) + 1).toBe(3)
    const page3 = paginate(threads, 3, THREDDIT_PAGE_SIZE)
    expect(page3.items.map((t) => t.id)).toContain('td-derek-crypto')
    // Nothing on the first two pages gives it away.
    for (const page of [1, 2]) {
      for (const t of paginate(threads, page, THREDDIT_PAGE_SIZE).items) {
        expect(factIdsOnPage(t)).not.toContain('derek.cryptoBurned')
      }
    }
    // And no Snoogle result links straight to it.
    for (const page of PAGES) {
      if (page.kind === 'snoogle' && page.target.kind === 'page') {
        expect(page.target.pageId).not.toBe('td-derek-crypto')
      }
    }
    // Browsing its board doesn't turn it up on page 1 either.
    const cryptoPost = getPage('td-derek-crypto') as ThredditThreadPage
    const boardPage1 = paginate(thredditBoardThreads(cryptoPost.board), 1, THREDDIT_PAGE_SIZE)
    expect(boardPage1.pageCount).toBeGreaterThan(1)
    expect(boardPage1.items.map((t) => t.id)).not.toContain('td-derek-crypto')
  })

  it("keeps Karen's public footprint unlinked to Derek and her protectiveness private", () => {
    const telltale = /derek|scam|fraud|too good to be true|report|protect|brother/i
    for (const page of PAGES) {
      if (page.access !== 'public') continue
      const people = referencedPeople(page)
      const text = pageTexts(page).map(textToString).join(' ')
      if (people.includes('derek')) expect(people, page.id).not.toContain('karen')
      if (people.includes('karen') || /karen/i.test(text + ('title' in page ? page.title : ''))) {
        // Her public pages may carry her own surname (CreepCheck name rows, Snoogle titles) but
        // nothing that ties her to Derek or shows she's scam-wary.
        const body = page.kind === 'creepcheck' ? '' : text
        expect(body, page.id).not.toMatch(telltale)
        if (page.kind === 'snoogle') expect(page.keywords, page.id).not.toContain('derek')
        expect(factIdsOnPage(page), page.id).toEqual([])
      }
    }
    expect(instaBragPosts('karen').filter((p) => p.access === 'public')).toEqual([])
  })

  it('has keyboard threads and noise for search', () => {
    expect(thredditBoardThreads('clackheads').length).toBeGreaterThan(THREDDIT_PAGE_SIZE)
    expect(PEOPLE.filter((p) => p.kind === 'noise').length).toBeGreaterThanOrEqual(3)
    const dereks = PAGES.filter(
      (p) => p.kind === 'snoogle' && /derek|derrick/i.test(p.title + p.keywords.join(' '))
    )
    expect(dereks.length).toBeGreaterThan(5)
  })

  it('has CreepCheck free and paid records for Derek', () => {
    const records = allCreepCheckRecords().filter((r) => r.personId === 'derek')
    expect(records.map((r) => r.tier).sort()).toEqual(['free', 'paid'])
    expect(records.find((r) => r.tier === 'free')!.locked!.length).toBeGreaterThan(0)
  })

  it('lists InstaBrag posts newest first, friends-only included', () => {
    const posts = instaBragPosts('derek')
    const dates = posts.map((p) => p.date)
    expect(dates).toEqual([...dates].sort().reverse())
    expect(posts.some((p) => p.access === 'friends')).toBe(true)
    expect(posts.some((p) => p.access === 'public')).toBe(true)
  })

  it('renders page text with facts filled in', () => {
    const profile = instaBragProfile('mila')!
    expect(textToString(profile.bio)).toContain('Freelance UX designer')
    expect(textToString(profile.bio)).toContain('Biscuit')
    const free = allCreepCheckRecords()
      .filter((r) => r.personId === 'derek')
      .find((r) => r.tier === 'free')!
    expect(free.rows.map((r) => textToString(r.value))).toContain('35–40')
  })
})

describe('world text helpers', () => {
  it('builds text from templates and keeps fact refs', () => {
    const t = txt`My cat ${f('derek.petName')} says ${f('derek.city', 'hi')}.`
    expect(t).toEqual([
      'My cat ',
      { fact: 'derek.petName' },
      ' says ',
      { fact: 'derek.city', text: 'hi' },
      '.',
    ])
    expect(factIdsIn(t)).toEqual(['derek.petName', 'derek.city'])
    expect(plainText(t, (id) => id.toUpperCase())).toBe('My cat DEREK.PETNAME says hi.')
  })

  it('paginates and clamps the page number', () => {
    const items = [1, 2, 3, 4, 5, 6, 7]
    expect(paginate(items, 1, 3)).toEqual({ items: [1, 2, 3], page: 1, pageCount: 3 })
    expect(paginate(items, 3, 3)).toEqual({ items: [7], page: 3, pageCount: 3 })
    expect(paginate(items, 9, 3).page).toBe(3)
    expect(paginate(items, 0, 3).page).toBe(1)
    expect(paginate([], 1, 3)).toEqual({ items: [], page: 1, pageCount: 1 })
  })

  it('collects text from every part of a page', () => {
    for (const page of PAGES) expect(pageTexts(page).length, page.id).toBeGreaterThan(0)
  })
})

function referencedPeople(page: Page): string[] {
  const ids: string[] = []
  const add = (a: string | { handle: string }) => {
    if (typeof a === 'string') ids.push(a)
  }
  switch (page.kind) {
    case 'workedupProfile':
    case 'instabragProfile':
    case 'creepcheck':
      ids.push(page.personId)
      break
    case 'instabragPost':
      ids.push(page.authorId)
      page.comments.forEach((c) => add(c.author))
      break
    case 'threddit':
      add(page.author)
      page.comments.forEach((c) => add(c.author))
      break
    case 'snoogle':
      if (page.target.kind === 'profile') ids.push(page.target.personId)
      break
  }
  return ids
}

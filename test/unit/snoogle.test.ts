import { search, searchTerms, searchableDocs } from '../../src/sites/snoogle/search'
import { snoogleDocs, txt, visiblePages, type SnoogleDocPage } from '../../src/world'

const ids = (query: string) => search(query).map((r) => r.doc.id)

describe('Snoogle search', () => {
  it('splits queries into terms, keeping handles and dropping possessives and stop words', () => {
    expect(searchTerms("Derek's cat, in PORTLAND")).toEqual(['derek', 'cat', 'portland'])
    expect(searchTerms('u/thock_and_awe')).toEqual(['u', 'thock_and_awe'])
    expect(searchTerms('derek.pollard@geemale.com.')).toEqual(['derek.pollard@geemale.com'])
    expect(searchTerms('  the of  ')).toEqual([])
  })

  it('finds the right Derek and the wrong ones for a name search', () => {
    const found = ids('Derek Pollard')
    expect(found).toContain('sn-derek-workedup')
    expect(found).toContain('sn-derek-meetup')
    expect(found).toContain('sn-tulsa-dentist')
    expect(found).toContain('sn-derrick-workedup')
    // Exact title matches rank above keyword-only matches.
    expect(found.indexOf('sn-derek-workedup')).toBeLessThan(found.indexOf('sn-derek-blog'))
    // Unrelated people don't show up.
    expect(found).not.toContain('sn-mila-instabrag')
    expect(found).not.toContain('sn-theo-instabrag')
  })

  it('ranks documents matching more terms first', () => {
    const found = ids('derek pollard tulsa')
    expect(found.slice(0, 2).sort()).toEqual(['sn-tulsa-creepcheck', 'sn-tulsa-dentist'])
  })

  it('matches word prefixes, usernames and keywords', () => {
    expect(ids('keyboard')).toContain('sn-derek-threddit-user')
    expect(ids('thock_and_awe')[0]).toBe('sn-derek-threddit-user')
    expect(ids('quillbyte')).toContain('sn-quillbyte')
    expect(ids('Segfault')).toEqual(['sn-derek-instabrag'])
  })

  it('returns nothing for empty or unknown queries', () => {
    expect(search('')).toEqual([])
    expect(search('the')).toEqual([])
    expect(search('xyzzy plugh')).toEqual([])
  })

  it('only ever indexes public documents', () => {
    expect(searchableDocs()).toEqual(snoogleDocs())
    const secret = {
      ...snoogleDocs()[0]!,
      id: 'sn-secret',
      title: 'Derek Pollard secret salary',
      access: 'paid',
      snippet: txt`secret`,
    } as unknown as SnoogleDocPage
    const docs = visiblePages([...snoogleDocs(), secret], ['public'])
    expect(search('secret salary', docs).map((r) => r.doc.id)).not.toContain('sn-secret')
    expect(search('secret salary', [secret]).length).toBe(1)
  })
})

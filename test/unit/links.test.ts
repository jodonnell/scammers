import { pageFromRoute, pageRoute, profileRoute, snoogleTargetRoute } from '../../src/sites/links'
import { getPage, snoogleDocs } from '../../src/world'

describe('site links', () => {
  it('routes every Snoogle result somewhere', () => {
    for (const doc of snoogleDocs()) {
      expect(snoogleTargetRoute(doc.target, doc.id), doc.id).not.toBeNull()
    }
  })

  it('uses the agreed route shapes', () => {
    expect(profileRoute('workedup', 'derek')).toEqual(['workedup', 'in', 'derek-pollard'])
    expect(profileRoute('threddit', 'derek')).toEqual(['threddit', 'u', 'thock_and_awe'])
    expect(profileRoute('instabrag', 'derek')).toEqual(['instabrag', 'u', 'dpollard_pdx'])
    expect(profileRoute('threddit', 'mila')).toBeNull()
    expect(pageRoute(getPage('td-derek-crypto')!)).toEqual([
      'threddit',
      't',
      'gotrugged',
      'comments',
      'td-derek-crypto',
    ])
    expect(pageRoute(getPage('cc-derek-free')!)).toEqual(['creepcheck', 'people', 'derek'])
    const blog = getPage('sn-derek-blog')!
    expect(pageRoute(blog)).toEqual(['snoogle', 'away', 'sn-derek-blog'])
  })

  it('reads page numbers from route tails', () => {
    expect(pageFromRoute([])).toBe(1)
    expect(pageFromRoute(['page', '3'])).toBe(3)
    expect(pageFromRoute(['page', '-2'])).toBe(1)
    expect(pageFromRoute(['page', 'abc'])).toBe(1)
    expect(pageFromRoute(['comments', '3'])).toBe(1)
  })
})

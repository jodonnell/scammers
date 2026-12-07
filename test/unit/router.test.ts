import { parseRoute, routeHref } from '../../src/router'
import { SITES, findSite } from '../../src/sites/registry'

describe('routing', () => {
  it('parses hash routes into segments', () => {
    expect(parseRoute('')).toEqual([])
    expect(parseRoute('#/')).toEqual([])
    expect(parseRoute('#/instabrag/u/derek')).toEqual(['instabrag', 'u', 'derek'])
  })

  it('keeps malformed escapes as typed instead of throwing', () => {
    expect(parseRoute('#/snoogle/search/100%')).toEqual(['snoogle', 'search', '100%'])
    expect(parseRoute('#/threddit/u/%E0')).toEqual(['threddit', 'u', '%E0'])
    expect(parseRoute('#/snoogle/search/a%20b/%zz')).toEqual(['snoogle', 'search', 'a b', '%zz'])
  })

  it('round-trips hrefs', () => {
    const href = routeHref('snoogle', 'derek pollard')
    expect(parseRoute(href)).toEqual(['snoogle', 'derek pollard'])
  })

  it('has a unique id for every site', () => {
    const ids = SITES.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(findSite('geemale')?.name).toBe('GeeMale')
    expect(findSite('nope')).toBeUndefined()
  })
})

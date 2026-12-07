import { fireEvent, screen, within } from '@testing-library/react'
import { findSite } from '../../src/sites/registry'
import { Snoogle } from '../../src/sites/snoogle/Snoogle'
import { Threddit } from '../../src/sites/threddit/Threddit'
import { WorkedUp } from '../../src/sites/workedup/WorkedUp'
import { A, B, renderWithRoom, startedGame } from '../gameRoom'

afterEach(() => {
  window.location.hash = ''
})

describe('Snoogle', () => {
  it('searches from the home page', () => {
    window.location.hash = '#/snoogle'
    renderWithRoom(<Snoogle site={findSite('snoogle')!} />, startedGame())
    expect(document.title).toBe('Snoogle')
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), {
      target: { value: 'Derek Pollard' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Snoogle Search' }))
    expect(window.location.hash).toBe('#/snoogle/search/Derek%20Pollard')
  })

  it('lists results that link to other sites in a new tab, with clickable snippets', () => {
    window.location.hash = '#/snoogle/search/Derek%20Pollard'
    renderWithRoom(<Snoogle site={findSite('snoogle')!} />, startedGame(), B)
    expect(document.title).toBe('Derek Pollard - Snoogle')
    const results = screen.getByRole('list', { name: 'Search results' })
    const workedUp = within(results).getByRole('link', {
      name: 'Derek Pollard – Senior Backend Engineer – Quillbyte | WorkedUP',
    })
    expect(workedUp).toHaveAttribute('href', '#/workedup/in/derek-pollard')
    expect(workedUp).toHaveAttribute('target', '_blank')
    expect(within(results).getByRole('link', { name: /winter group buy meetup/ })).toHaveAttribute(
      'href',
      '#/threddit/t/clackheads/comments/td-derek-meetup'
    )
    // Off-world results stay inside Snoogle.
    const blog = within(results).getByRole('link', { name: /Quillbyte Engineering Blog/ })
    expect(blog).toHaveAttribute('href', '#/snoogle/away/sn-derek-blog')
    expect(blog).not.toHaveAttribute('target')
    expect(within(results).getAllByRole('button', { name: /Quillbyte/ }).length).toBeGreaterThan(0)
  })

  it('says so when nothing matches', () => {
    window.location.hash = '#/snoogle/search/xyzzy'
    renderWithRoom(<Snoogle site={findSite('snoogle')!} />, startedGame())
    expect(screen.getByText(/did not match any documents/)).toBeInTheDocument()
  })
})

describe('WorkedUP', () => {
  it("shows Derek's profile with fileable facts", () => {
    window.location.hash = '#/workedup/in/derek-pollard'
    const dispatch = vi.fn()
    renderWithRoom(<WorkedUp site={findSite('workedup')!} />, startedGame(), A, dispatch)
    expect(document.title).toBe('Derek Pollard - WorkedUP')
    expect(screen.getByRole('heading', { name: 'Derek Pollard' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Experience' })).toBeInTheDocument()
    expect(screen.getByText('Saying “it depends”')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /^Quillbyte/ })[0]!)
    expect(dispatch).toHaveBeenCalledWith({ type: 'fileFact', factId: 'derek.employer' })
    // Other profiles in the sidebar.
    expect(screen.getByRole('link', { name: 'Mila Reyes' })).toHaveAttribute(
      'href',
      '#/workedup/in/mila-reyes-ux'
    )
  })

  it('handles unknown profiles', () => {
    window.location.hash = '#/workedup/in/nobody'
    renderWithRoom(<WorkedUp site={findSite('workedup')!} />, startedGame())
    expect(screen.getByText('This profile is not available')).toBeInTheDocument()
  })
})

describe('Threddit', () => {
  const site = findSite('threddit')!
  const titles = () =>
    within(screen.getByRole('list', { name: 'Threads' }))
      .getAllByRole('link')
      .filter((l) => l.className === 'td-post-title')
      .map((l) => l.textContent)

  it("pages through Derek's history to the crypto post on page 3", () => {
    window.location.hash = '#/threddit/u/thock_and_awe'
    const { unmount } = renderWithRoom(<Threddit site={site} />, startedGame())
    expect(titles()).toHaveLength(5)
    expect(titles()[0]).toMatch(/endgame build/)
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'next ›' })).toHaveAttribute(
      'href',
      '#/threddit/u/thock_and_awe/page/2'
    )
    unmount()

    window.location.hash = '#/threddit/u/thock_and_awe/page/3'
    renderWithRoom(<Threddit site={site} />, startedGame())
    expect(titles().some((t) => t?.includes('MoonPaws'))).toBe(true)
    expect(screen.getByRole('button', { name: /Never touching crypto again/ })).toHaveAttribute(
      'data-fact',
      'derek.cryptoBurned'
    )
  })

  it('keeps the crypto post off page 1 of its board', () => {
    window.location.hash = '#/threddit/t/gotrugged'
    renderWithRoom(<Threddit site={site} />, startedGame())
    expect(document.title).toBe('t/GotRugged - Threddit')
    expect(titles().some((t) => t?.includes('MoonPaws'))).toBe(false)
  })

  it('shows a thread with its comments', () => {
    window.location.hash = '#/threddit/t/clackheads/comments/td-derek-catlube'
    renderWithRoom(<Threddit site={site} />, startedGame())
    expect(
      screen.getByRole('heading', { name: 'PSA: do not lube switches with a cat in the room' })
    ).toBeInTheDocument()
    const comments = screen.getByRole('region', { name: 'Comments' })
    expect(comments).toHaveTextContent('he is a chaos agent')
    expect(within(comments).getAllByText('OP')).toHaveLength(1)
  })

  it("doesn't show a thread under the wrong board", () => {
    window.location.hash = '#/threddit/t/clackheads/comments/td-derek-crypto'
    renderWithRoom(<Threddit site={site} />, startedGame())
    expect(screen.getByText(/This thread was deleted/)).toBeInTheDocument()
  })
})

describe('Threddit edge cases', () => {
  const site = findSite('threddit')!

  it('gives comment-only users an empty history instead of a dead link', () => {
    window.location.hash = '#/threddit/u/keycap_karl'
    renderWithRoom(<Threddit site={site} />, startedGame())
    expect(screen.getByRole('heading', { level: 1, name: 'u/keycap_karl' })).toBeInTheDocument()
    expect(screen.getByText(/hasn’t posted anything/)).toBeInTheDocument()
  })

  it('still says nobody for unknown users', () => {
    window.location.hash = '#/threddit/u/definitely_nobody'
    renderWithRoom(<Threddit site={site} />, startedGame())
    expect(screen.getByText(/nobody on Threddit goes by/)).toBeInTheDocument()
  })

  it('matches thread board names case-insensitively, like board pages', () => {
    window.location.hash = '#/threddit/t/GotRugged/comments/td-derek-crypto'
    renderWithRoom(<Threddit site={site} />, startedGame())
    expect(screen.getByRole('heading', { name: /MoonPaws/ })).toBeInTheDocument()
  })
})

describe('other edge cases', () => {
  it('titles a missing WorkedUP profile as not found', () => {
    window.location.hash = '#/workedup/in/nobody'
    renderWithRoom(<WorkedUp site={findSite('workedup')!} />, startedGame())
    expect(document.title).toBe('Profile not found - WorkedUP')
  })

  it("shows Snoogle's error page only for public docs", () => {
    window.location.hash = '#/snoogle/away/sn-derek-blog'
    const { unmount } = renderWithRoom(<Snoogle site={findSite('snoogle')!} />, startedGame())
    expect(screen.getByText('quillbyte.dev')).toBeInTheDocument()
    unmount()
    window.location.hash = '#/snoogle/away/cc-derek-paid'
    renderWithRoom(<Snoogle site={findSite('snoogle')!} />, startedGame())
    expect(screen.getByText('that site')).toBeInTheDocument()
  })
})

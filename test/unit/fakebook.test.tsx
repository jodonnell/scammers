// Chunk 5.2: Fakebook. Same access rules as InstaBrag on Fakebook's own friend graph: per-player
// sessions, the shared suspicious-login meter, friend requests accepted in play, peeks, filing.
import { act as rtlAct, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { SessionBar } from '../../src/components/SessionBar'
import { fakebookPersonas } from '../../src/game/fakebook'
import { LOGIN_TUNING } from '../../src/game/instabrag'
import { GameRoomContext } from '../../src/game/room'
import { endDay, reduceGame, viewGame, type GameAction, type GameState } from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { sourceLinks } from '../../src/sites/commotion/workspace'
import { Fakebook } from '../../src/sites/fakebook/Fakebook'
import { fakebookPostRoute, href, snoogleTargetRoute } from '../../src/sites/links'
import { findSite } from '../../src/sites/registry'
import { search } from '../../src/sites/snoogle/search'
import {
  PAGES,
  fakebookAllPosts,
  factIdsOnPage,
  getFact,
  pageTexts,
  textToString,
  type FakebookPostPage,
} from '../../src/world'
import { A, B, fakeRoom, renderWithRoom, startedGame } from '../gameRoom'

const site = findSite('fakebook')!
const MIN = 60_000

const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)
const fb = (s: GameState, personaId: string | null, player = A) =>
  reduceGame(s, { type: 'fakebookSwitch', personaId }, player)
const ib = (s: GameState, personaId: string | null, player = A) =>
  reduceGame(s, { type: 'instabragSwitch', personaId }, player)
const file = (s: GameState, factId: string, player = A) =>
  reduceGame(s, { type: 'fileFact', factId }, player)
const peek = (s: GameState, personId: string, player = A) =>
  reduceGame(
    s,
    { type: 'peek', tool: 'fakebook', personId, used: s.peeks.used[player] ?? 0 },
    player
  )
const securityMail = (s: GameState) => s.mail.emails.filter((e) => e.kind === 'security')
const ids = (posts: readonly FakebookPostPage[]) => posts.map((p) => p.id)

const FRIENDS_POSTS = fakebookAllPosts().filter((p) => p.access === 'friends')
/** Every friends-only Fakebook text, as plain text: none may reach a view without access. */
const FRIENDS_TEXT = FRIENDS_POSTS.flatMap((p) => [p.text, ...p.comments.map((c) => c.text)])
  .map(textToString)
  .filter((t) => t.length > 12)
const leaks = (json: string) => FRIENDS_TEXT.filter((t) => json.includes(t.slice(0, 40)))

/** Derek writes back to Mila: his first DM lands, so he accepts her friend request. */
function derekReplied(): GameState {
  let s = startedGame()
  s = file(s, 'derek.petName')
  const hook = `e${s.work.seq}`
  s = reduceGame(
    s,
    {
      type: 'sendReply',
      jobId: 'derek',
      templateId: 'opener.hook',
      tone: 'funny',
      fills: { hook },
    },
    B
  )
  for (let i = 0; i < 20 && s.work.jobs.derek!.thread.pending.length; i++) s = tick(s, 1000)
  return s
}

const goto = (route: string[]) => (window.location.hash = href(route))
afterEach(() => (window.location.hash = ''))

describe('Fakebook world data', () => {
  it('keeps the sister trap private: no public Fakebook page shows family facts', () => {
    const family = ['derek.sister', 'derek.sisterProtective', 'derek.mother', 'derek.ex']
    for (const page of PAGES) {
      if (page.site !== 'fakebook' || page.access !== 'public') continue
      for (const id of family) expect(factIdsOnPage(page), page.id).not.toContain(id)
    }
    // Fakebook friends-only is the friends tier: more sources, same access levels.
    expect(getFact('derek.sisterProtective')!.access).toEqual(['friends'])
    expect(getFact('derek.sister')!.access).toEqual(['paid', 'friends'])
    expect(getFact('derek.mother')!.access).toEqual(['paid', 'friends'])
    const fbPages = (id: string) => getFact(id)!.pages.filter((p) => p.startsWith('fb-'))
    expect(fbPages('derek.sisterProtective').length).toBeGreaterThan(1)
    expect(fbPages('derek.city')).toContain('fb-profile-derek')
  })

  it('never ties Karen to Derek or Linda on any public page', () => {
    const NAMES: Record<string, RegExp> = {
      karen: /\bKaren\b/,
      linda: /\bLinda\b/,
      derek: /\bDerek\b/,
    }
    for (const page of PAGES) {
      if (page.access !== 'public') continue
      const who = new Set<string>()
      const add = (id: unknown) => typeof id === 'string' && who.add(id)
      if ('personId' in page) add(page.personId)
      if ('authorId' in page) add(page.authorId)
      if ('wallId' in page) add(page.wallId)
      if ('author' in page) add(page.author)
      if ('comments' in page) for (const c of page.comments) add(c.author)
      if (page.kind === 'snoogle' && page.target.kind === 'profile') add(page.target.personId)
      const text = pageTexts(page).map(textToString).join(' ')
      const title = 'title' in page ? page.title : ''
      for (const [id, re] of Object.entries(NAMES)) if (re.test(`${title} ${text}`)) who.add(id)
      if (!who.has('karen')) continue
      expect(who.has('linda'), page.id).toBe(false)
      expect(who.has('derek'), page.id).toBe(false)
    }
  })

  it('lets Snoogle find Derek’s and Karen’s public Fakebook pages', () => {
    const top = (q: string) =>
      search(q).map((r) => snoogleTargetRoute(r.doc.target, r.doc.id)?.join('/'))
    expect(top('derek pollard fakebook')[0]).toBe('fakebook/u/derek.pollard.395')
    expect(top('karen pollard')).toContain('fakebook/u/karen.pollard.pta')
  })
})

describe('switch account (reducer)', () => {
  it('starts B logged into Mila on Fakebook and A logged out', () => {
    const s = startedGame()
    expect(fakebookPersonas().map((p) => p.id)).toEqual(['mila', 'brenda'])
    expect(viewGame(s, B).fakebook).toMatchObject({ as: 'mila', unrecognized: false })
    expect(viewGame(s, A).fakebook).toMatchObject({ as: null, unrecognized: true, posts: [] })
  })

  it('validates every switch, and keeps it separate from InstaBrag', () => {
    const s = startedGame()
    const brenda = fb(s, 'brenda', B)
    expect(brenda.fakebook.sessions[B]).toBe('brenda')
    expect(brenda.instabrag.sessions[B]).toBe('mila')
    expect(fb(s, null, B).fakebook.sessions[B]).toBeUndefined()
    for (const bad of ['derek', 'linda', 'karen', 'nope', 42, undefined, { id: 'mila' }]) {
      expect(fb(s, bad as string, B)).toBe(s)
    }
    expect(fb(s, 'mila', B)).toBe(s) // already
    expect(fb(s, null, A)).toBe(s) // already logged out
    expect(fb(s, 'mila', 'stranger')).toBe(s)
    expect(fb({ ...s, phase: 'lobby' }, 'mila', A)).toEqual({ ...s, phase: 'lobby' })
  })

  it('refuses persona logins while the office is closed, but not logging out', () => {
    const s = endDay(startedGame())
    expect(s.day.status).toBe('closed')
    expect(fb(s, 'brenda', B)).toBe(s)
    expect(fb(s, 'mila', A)).toBe(s)
    expect(fb(s, null, B).fakebook.sessions[B]).toBeUndefined()
  })

  it("B's logins are free; A's raise the persona's one meter, shared with InstaBrag", () => {
    let s = startedGame()
    for (let i = 0; i < 4; i++) s = fb(fb(s, 'brenda', B), 'mila', B)
    expect(s.instabrag.meters.mila ?? 0).toBe(0)
    expect(securityMail(s)).toHaveLength(0)

    s = fb(s, 'mila')
    expect(s.instabrag.meters.mila).toBe(LOGIN_TUNING.perLogin)
    expect(securityMail(s).map((e) => [e.from.name, e.subject])).toEqual([
      ['Fakebook Account Safety', 'Did you just log into Fakebook, Mila?'],
    ])
    expect(viewGame(s, A).fakebook.warning).toBe('newDevice')
    expect(viewGame(s, B).mail.emails.some((e) => e.kind === 'security')).toBe(true)
    // An InstaBrag login adds to the same meter; the third login, on either site, locks her.
    s = ib(s, 'mila')
    expect(s.instabrag.meters.mila).toBe(2 * LOGIN_TUNING.perLogin)
    expect(viewGame(s, A).fakebook.warning).toBe('unusual')
    s = fb(s, null)
    s = fb(s, 'mila')
    expect(s.instabrag.locked).toEqual(['mila'])
    expect(securityMail(s).at(-1)!.subject).toBe('Mila Reyes’s Fakebook account has been locked')
    // Locked on both sites: everyone's logged out of her and nobody gets back in.
    expect(s.fakebook.sessions[A]).toBeUndefined()
    expect(s.fakebook.sessions[B]).toBeUndefined()
    expect(s.instabrag.sessions[A]).toBeUndefined()
    expect(fb(s, 'mila', B)).toBe(s)
    expect(ib(s, 'mila', B)).toBe(s)
  })

  it('keeps climbing while A stays logged in, and logs out a disconnected A', () => {
    let s = fb(startedGame(), 'brenda')
    s = tick(s, MIN)
    expect(s.instabrag.meters.brenda).toBeCloseTo(
      LOGIN_TUNING.perLogin + LOGIN_TUNING.perMinuteLoggedIn
    )
    s = reduceGame(s, { type: 'tick', ms: 1000, online: [B] }, SYSTEM_PLAYER_ID)
    expect(s.fakebook.sessions[A]).toBeUndefined()
    expect(s.fakebook.sessions[B]).toBe('mila')
  })
})

describe('friends-only posts', () => {
  it("shows Karen's and Linda's private posts to Brenda, not Derek's", () => {
    const s = fb(startedGame(), 'brenda', B)
    expect(ids(viewGame(s, B).fakebook.posts)).toEqual([
      'fb-karen-psa',
      'fb-karen-lemonbars',
      'fb-karen-meme',
      'fb-linda-brunch',
    ])
    const view = viewGame(s, B).fakebook
    // Fact references carry their text: the page never looks them up in the world data.
    expect(view.posts[0]!.text).toContainEqual({ fact: 'derek.sister', text: 'Karen' })
    expect(view.friendLists.karen).toEqual(['derek', 'brenda', 'linda'])
    expect(view.friendLists.derek).toBeUndefined()
  })

  it('Derek accepts Mila’s friend request when his first DM lands, then Mila sees his timeline', () => {
    const before = startedGame()
    expect(viewGame(before, B).fakebook.posts).toEqual([])
    const s = derekReplied()
    expect(s.fakebook.friends).toEqual([
      expect.objectContaining({ personaId: 'mila', markId: 'derek' }),
    ])
    const accepted = (st: GameState) => st.mail.emails.filter((e) => e.from.name === 'Fakebook')
    expect(accepted(s).map((e) => e.subject)).toEqual([
      'Derek Pollard accepted Mila Reyes’s friend request on Fakebook',
    ])
    expect(accepted(tick(s, MIN))).toHaveLength(1)
    expect(ids(viewGame(s, B).fakebook.posts)).toEqual([
      'fb-derek-webinar',
      'fb-derek-birthday',
      'fb-derek-single',
    ])
    expect(viewGame(s, B).fakebook.friendLists.derek).toEqual(['mila', 'karen', 'theo', 'linda'])
  })

  it("never puts friends-only Fakebook text in A's view unless A logs in or peeks", () => {
    const s = fb(derekReplied(), 'brenda', B)
    expect(leaks(JSON.stringify(viewGame(s, A)))).toEqual([])
    expect(leaks(JSON.stringify(viewGame(fb(s, null, B), B)))).toEqual([])
    // A who switches in sees what Brenda sees.
    expect(JSON.stringify(viewGame(fb(s, 'brenda'), A))).toContain('Lemon Bar Ladies')
  })

  it('accepts filing only for facts the player’s own Fakebook session or peeks show', () => {
    let s = startedGame()
    expect(file(s, 'derek.sisterProtective', B)).toBe(s) // Mila sees nothing yet
    expect(file(s, 'derek.sisterProtective', A)).toBe(s)
    s = fb(s, 'brenda', B)
    expect(file(s, 'derek.sisterProtective', A)).toBe(s) // B's session isn't A's
    const filed = file(s, 'derek.sisterProtective', B)
    expect(filed.work.dossiers.derek).toEqual([
      expect.objectContaining({ factId: 'derek.sisterProtective', filedBy: B }),
    ])
    expect(file(s, 'derek.mother', B).work.dossiers.derek).toHaveLength(1)
    // Derek's own timeline needs Mila and his acceptance.
    expect(file(s, 'derek.ex', B)).toBe(s)
  })
})

describe('free peeks on Fakebook', () => {
  it("A peeks a timeline's newest post the personas can see; spent even when there's none", () => {
    let s = startedGame()
    s = peek(s, 'derek') // Derek hasn't accepted Mila yet: nothing
    expect(s.peeks.log.at(-1)).toMatchObject({ tool: 'fakebook', personId: 'derek', postId: null })
    expect(s.peeks.used[A]).toBe(1)
    s = peek(s, 'karen')
    expect(s.peeks.log.at(-1)).toMatchObject({ postId: 'fb-karen-psa' })
    expect(ids(viewGame(s, A).fakebook.posts)).toEqual(['fb-karen-psa'])
    // Peeked facts are fileable; the next peek on Karen finds the next post.
    expect(file(s, 'derek.sisterProtective', A).work.dossiers.derek).toHaveLength(1)
    s = peek(s, 'karen')
    expect(s.peeks.log.at(-1)).toMatchObject({ postId: 'fb-karen-lemonbars' })
    expect(peek(s, 'karen')).toBe(s) // out of peeks for today
    // B's view never carries A's peeks.
    expect(ids(viewGame(s, B).fakebook.posts)).toEqual([])
  })

  it('refuses peeks from the burner phone and at people with no Fakebook', () => {
    const s = startedGame()
    expect(peek(s, 'karen', B)).toBe(s)
    expect(peek(s, 'pollack')).toBe(s)
    expect(peek(s, 'nobody')).toBe(s)
  })
})

// ---- The page ----

function LiveRoom({ initial, self }: { initial: GameState; self: string }) {
  const [state, setState] = useState(initial)
  const dispatch = (action: GameAction) => setState((s) => reduceGame(s, action, self))
  return (
    <GameRoomContext.Provider value={fakeRoom(state, self, vi.fn(dispatch))}>
      <Fakebook site={site} />
    </GameRoomContext.Provider>
  )
}

describe('Fakebook pages', () => {
  it('shows A the lock and peek on Karen’s timeline, and no friends-only text', () => {
    const s = fb(derekReplied(), 'brenda', B)
    goto(['fakebook', 'u', 'karen.pollard.pta'])
    const { container, unmount } = renderWithRoom(<Fakebook site={site} />, s, A)
    expect(screen.getByRole('note')).toHaveTextContent(
      'Karen shares some posts and the friend list with friends only. Switch account'
    )
    expect(screen.getByRole('button', { name: 'Peek (free)' })).toBeEnabled()
    expect(screen.getByText(/BAKE SALE SATURDAY/)).toBeInTheDocument()
    expect(leaks(container.innerHTML)).toEqual([])
    unmount()
    for (const post of FRIENDS_POSTS) {
      goto(fakebookPostRoute(post.id))
      const view = renderWithRoom(<Fakebook site={site} />, s, A)
      expect(screen.getByText('This content isn’t available right now')).toBeInTheDocument()
      expect(leaks(view.container.innerHTML)).toEqual([])
      view.unmount()
    }
  })

  it("shows B as Brenda Karen's private posts, friend list and fileable facts", () => {
    const s = fb(startedGame(), 'brenda', B)
    goto(['fakebook', 'u', 'karen.pollard.pta'])
    const dispatch = vi.fn()
    renderWithRoom(<Fakebook site={site} />, s, B, dispatch)
    const friends = screen.getByRole('region', { name: 'Karen’s friends' })
    expect(within(friends).getByText('Linda Pollard')).toBeInTheDocument()
    expect(screen.getAllByText('Friends').length).toBeGreaterThanOrEqual(3)
    expect(screen.queryByRole('note')).toBeNull()
    const protective = screen.getByText('Nobody talks to my brother without going through me.')
    expect(protective).toHaveAttribute('data-fact', 'derek.sisterProtective')
    fireEvent.click(protective)
    expect(dispatch).toHaveBeenCalledWith({ type: 'fileFact', factId: 'derek.sisterProtective' })
  })

  it('links the filed fact back to Fakebook in Commotion, only for whoever can open it', () => {
    const s = fb(startedGame(), 'brenda', B)
    expect(sourceLinks('derek.sisterProtective', viewGame(s, B))).toEqual([
      { site: 'fakebook', route: fakebookPostRoute('fb-karen-psa') },
    ])
    expect(sourceLinks('derek.sisterProtective', viewGame(s, A))).toEqual([])
  })

  it('switch account warns A, then shows what the persona sees; the session bar follows', () => {
    goto(['fakebook'])
    const view = render(<LiveRoom initial={startedGame()} self={A} />)
    fireEvent.click(screen.getByRole('button', { name: /Switch account \(now logged out\)/ }))
    const menu = screen.getByRole('menu', { name: 'Switch account' })
    expect(menu).toHaveTextContent('This computer isn’t the burner phone')
    const items = within(menu).getAllByRole('menuitemradio')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Mila Reyesfakebook.com/mila.reyes.designs')
    expect(items[1]).toHaveTextContent('Brenda Kowalskifakebook.com/brenda.kowalski.cruises')
    expect(items[2]).toHaveTextContent('PublicLogged out')
    rtlAct(() => fireEvent.click(items[1]!))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'New login to Brenda Kowalski’s account from an unrecognized device.'
    )
    expect(screen.getByText(/Lemon Bar Ladies/)).toBeInTheDocument()
    view.unmount()

    const dispatch = vi.fn()
    renderWithRoom(<SessionBar />, fb(startedGame(), 'brenda'), A, dispatch)
    const bar = screen.getByRole('status', { name: 'Fakebook session' })
    expect(bar).toHaveTextContent('Logged into Fakebook as Brenda Kowalski from this computer')
    fireEvent.click(within(bar).getByRole('button', { name: 'Log out' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'fakebookSwitch', personaId: null })
  })

  it("B's switch has no warning and no alert", () => {
    goto(['fakebook'])
    render(<LiveRoom initial={startedGame()} self={B} />)
    fireEvent.click(screen.getByRole('button', { name: /Switch account \(now Mila Reyes\)/ }))
    expect(screen.getByRole('menu')).not.toHaveTextContent('burner phone')
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Brenda/ }))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

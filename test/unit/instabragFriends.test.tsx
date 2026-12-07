// Chunk 3.2: InstaBrag friends-only posts, switch user and the suspicious-login meter.
import { act as rtlAct, fireEvent, screen, within, render } from '@testing-library/react'
import { useState } from 'react'
import { LOGIN_TUNING, switchablePersonas } from '../../src/game/instabrag'
import { GameRoomContext } from '../../src/game/room'
import { reduceGame, viewGame, type GameAction, type GameState } from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { SessionBar } from '../../src/components/SessionBar'
import { InstaBrag } from '../../src/sites/instabrag/InstaBrag'
import { href, instaBragPostRoute } from '../../src/sites/links'
import { findSite } from '../../src/sites/registry'
import { instaBragAllPosts, textToString } from '../../src/world'
import { A, B, derekFollowsMila, fakeRoom, renderWithRoom, startedGame } from '../gameRoom'

const site = findSite('instabrag')!
const MIN = 60_000

const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)
const sw = (s: GameState, personaId: string | null, player = A) =>
  reduceGame(s, { type: 'instabragSwitch', personaId }, player)
const file = (s: GameState, factId: string, player = A) =>
  reduceGame(s, { type: 'fileFact', factId }, player)
const securityMail = (s: GameState) => s.mail.emails.filter((e) => e.kind === 'security')

/** Every friends-only caption and comment, as plain text: none may reach a view without access. */
const FRIENDS_TEXT = instaBragAllPosts()
  .filter((p) => p.access === 'friends')
  .flatMap((p) => [p.caption, ...p.comments.map((c) => c.text)])
  .map(textToString)
const DEREK_PRIVATE = ['stock finally vested', 'Tasha moved out', 'scam factories', 'Settlers']

function leaks(json: string): string[] {
  return FRIENDS_TEXT.filter((t) => json.includes(t.slice(0, 40)))
}

/** Plays the opener and waits for Derek's first reply to land. */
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

describe('switch user (reducer)', () => {
  it('starts B logged in as Mila and A logged out', () => {
    const s = startedGame()
    expect(viewGame(s, B).instabrag.as).toBe('mila')
    expect(viewGame(s, A).instabrag.as).toBeNull()
    expect(viewGame(s, B).instabrag.unrecognized).toBe(false)
    expect(viewGame(s, A).instabrag.unrecognized).toBe(true)
  })

  it('lists only personas with an InstaBrag account, never the email aliases', () => {
    expect(switchablePersonas().map((p) => p.id)).toEqual(['mila', 'brenda'])
  })

  it('validates every switch', () => {
    const s = startedGame()
    expect(sw(s, 'brenda', B).instabrag.sessions[B]).toBe('brenda')
    expect(sw(s, null, B).instabrag.sessions[B]).toBeUndefined()
    // Not a persona, an email alias, nonsense, the current one, a stranger, the lobby.
    for (const bad of ['derek', 'karen', 'nope', 42, undefined, { id: 'mila' }]) {
      expect(sw(s, bad as string, B)).toBe(s)
    }
    expect(sw(s, 'mila', B)).toBe(s)
    expect(sw(s, null, A)).toBe(s) // already logged out
    expect(sw(s, 'mila', 'stranger')).toBe(s)
    expect(sw({ ...s, phase: 'lobby' }, 'mila', A)).toEqual({ ...s, phase: 'lobby' })
  })

  it("never raises the meter for B's logins (the burner phone)", () => {
    let s = startedGame()
    for (let i = 0; i < 5; i++) s = sw(sw(s, 'brenda', B), 'mila', B)
    s = tick(s, 30 * 1000)
    expect(s.instabrag.meters.mila ?? 0).toBe(0)
    expect(securityMail(s)).toHaveLength(0)
  })
})

describe('friends-only posts', () => {
  it('Derek follows Mila back once his first DM lands, with an email to the shared inbox', () => {
    const before = startedGame()
    expect(before.instabrag.follows).toEqual([])
    const s = derekReplied()
    expect(s.instabrag.follows).toEqual([
      expect.objectContaining({ personaId: 'mila', markId: 'derek' }),
    ])
    const follows = (st: GameState) =>
      st.mail.emails.filter((e) => e.kind === 'social' && e.from.name === 'InstaBrag')
    expect(follows(s)).toHaveLength(1)
    expect(follows(s)[0]!.subject).toBe('Derek Pollard accepted Mila Reyes’s follow request')
    // Only once.
    expect(follows(tick(s, MIN))).toHaveLength(1)
  })

  it("shows Derek's private posts to B as Mila only after the follow-back", () => {
    const s = startedGame()
    expect(viewGame(s, B).instabrag.posts).toEqual([])
    const view = viewGame(derekFollowsMila(s), B).instabrag
    expect(view.posts.map((p) => p.id)).toEqual([
      'ib-derek-gamenight',
      'ib-derek-stock',
      'ib-derek-sister',
      'ib-derek-ex',
    ])
    // Fact references carry their text: the page never looks them up in the world data.
    const sister = view.posts.find((p) => p.id === 'ib-derek-sister')!
    expect(sister.caption).toContainEqual({ fact: 'derek.sister', text: 'Karen' })
    expect(view.friendLists.derek).toEqual(['mila', 'karen', 'theo'])
    expect(view.friendLists.karen).toBeUndefined()
  })

  it("shows Karen's private posts only as Brenda", () => {
    const s = sw(derekFollowsMila(startedGame()), 'brenda', B)
    const ids = viewGame(s, B).instabrag.posts.map((p) => p.id)
    expect(ids).toEqual(['ib-karen-thanksgiving', 'ib-karen-psa'])
    expect(file(s, 'derek.sister', B).work.dossiers.derek).toHaveLength(1)
    expect(file(s, 'derek.stockVested', B)).toBe(s)
  })

  it("never puts friends-only text in A's view unless A is logged into a persona", () => {
    const s = derekFollowsMila(startedGame())
    const json = JSON.stringify(viewGame(s, A))
    expect(leaks(json)).toEqual([])
    for (const t of DEREK_PRIVATE) expect(json).not.toContain(t)
    // B logged out sees none either.
    expect(leaks(JSON.stringify(viewGame(sw(s, null, B), B)))).toEqual([])
    // A who switches in sees what Mila sees.
    expect(JSON.stringify(viewGame(sw(s, 'mila'), A))).toContain('stock finally vested')
  })

  it('rejects crafted filing of friends-only facts without a session that shows them', () => {
    let s = startedGame()
    expect(file(s, 'derek.stockVested', B)).toBe(s) // Derek hasn't followed back yet
    s = derekFollowsMila(s)
    expect(file(s, 'derek.stockVested', A)).toBe(s)
    expect(file(s, 'derek.ex', A)).toBe(s)
    expect(file(s, 'derek.stockVested', B)).not.toBe(s)
    // A as Mila can file what Mila sees.
    const asMila = sw(s, 'mila')
    expect(file(asMila, 'derek.stockVested', A).work.dossiers.derek).toHaveLength(1)
  })
})

describe('suspicious-login meter', () => {
  it('keeps meters out of every view', () => {
    const s = tick(sw(startedGame(), 'mila'), MIN)
    expect(s.instabrag.meters.mila).toBeGreaterThan(0)
    for (const p of [A, B]) {
      const view = viewGame(s, p)
      expect(view.debugLogins).toBeNull()
      expect(JSON.stringify(view)).not.toMatch(/meters|"warned"/)
      expect(JSON.stringify(view.instabrag)).not.toContain(String(s.instabrag.meters.mila))
    }
  })

  it('every login by A emails the shared inbox; lingering makes it unusual', () => {
    let s = sw(startedGame(), 'mila')
    expect(s.instabrag.meters.mila).toBe(LOGIN_TUNING.perLogin)
    expect(securityMail(s).map((e) => e.subject)).toEqual([
      'New login to @mila.makes.things from an unrecognized device',
    ])
    expect(viewGame(s, A).instabrag.warning).toBe('newDevice')
    // The shared inbox: B sees it too.
    expect(viewGame(s, B).mail.emails.some((e) => e.kind === 'security')).toBe(true)
    for (let i = 0; i < 7; i++) s = tick(s, MIN)
    expect(securityMail(s).at(-1)!.subject).toBe('Unusual activity on @mila.makes.things')
    expect(viewGame(s, A).instabrag.warning).toBe('unusual')
    // Logging out stops the climb; it drains slowly.
    s = sw(s, null)
    const high = s.instabrag.meters.mila!
    s = tick(s, MIN)
    expect(s.instabrag.meters.mila).toBeCloseTo(high - LOGIN_TUNING.decayPerMinute)
    expect(viewGame(s, A).instabrag.warning).toBeNull()
  })

  it('the third login locks the persona: sessions end, her job fails, both get told', () => {
    let s = derekReplied()
    expect(s.work.jobs.derek!.status).toBe('active')
    s = sw(sw(s, 'mila'), null)
    s = sw(sw(s, 'mila'), null)
    expect(securityMail(s).map((e) => e.subject)).toEqual([
      'New login to @mila.makes.things from an unrecognized device',
      'New login to @mila.makes.things from an unrecognized device',
      'Unusual activity on @mila.makes.things',
    ])
    s = sw(s, 'mila')
    expect(s.instabrag.locked).toEqual(['mila'])
    expect(s.instabrag.sessions[A]).toBeUndefined()
    expect(s.instabrag.sessions[B]).toBeUndefined()
    expect(securityMail(s).at(-1)!.subject).toBe(
      '@mila.makes.things has been locked for suspicious activity'
    )
    const job = s.work.jobs.derek!
    expect(job.status).toBe('failed')
    expect(job.outcome).toEqual({ kind: 'locked', at: s.work.now })
    expect(job.thread.pending).toEqual([])
    expect(s.work.burnedPersonas).toContain('mila')
    // Nobody gets back in, and her friends-only view is gone for both.
    expect(sw(s, 'mila', B)).toBe(s)
    expect(sw(s, 'mila', A)).toBe(s)
    expect(viewGame(s, B).instabrag.posts).toEqual([])
    expect(viewGame(s, A).instabrag.locked).toEqual(['mila'])
    // No replies either.
    const replied = reduceGame(
      s,
      { type: 'sendReply', jobId: 'derek', templateId: 'answer.vague', tone: 'sweet', fills: {} },
      B
    )
    expect(replied).toBe(s)
  })

  it('delivers what the mark was still typing when the lock lands (a "Sent $X" line)', () => {
    let s = derekReplied()
    s = sw(sw(s, 'mila'), null)
    s = sw(sw(s, 'mila'), null)
    const job = s.work.jobs.derek!
    const typing = { text: 'Sent $10,000 ❤️ let me know it landed', deliverAt: s.work.now + 4000 }
    s = {
      ...s,
      work: {
        ...s.work,
        jobs: { derek: { ...job, turn: 'mark', thread: { ...job.thread, pending: [typing] } } },
      },
    }
    s = sw(s, 'mila')
    const after = s.work.jobs.derek!
    expect(after.outcome?.kind).toBe('locked')
    expect(after.thread.pending).toEqual([])
    expect(after.thread.messages.at(-1)).toMatchObject({ from: 'mark', text: typing.text })
    const note = s.mail.emails.filter((e) => e.kind === 'notification').at(-1)!
    expect(textToString(note.body)).toContain('Sent $10,000')
  })

  it('logs a disconnected player out (but never the burner phone)', () => {
    let s = sw(startedGame(), 'brenda')
    s = reduceGame(s, { type: 'tick', ms: 1000, online: [A, B] }, SYSTEM_PLAYER_ID)
    expect(s.instabrag.sessions[A]).toBe('brenda')
    // A bad list is ignored.
    const bad = reduceGame(s, { type: 'tick', ms: 1000, online: [42] as never }, SYSTEM_PLAYER_ID)
    expect(bad.instabrag.sessions[A]).toBe('brenda')
    s = reduceGame(s, { type: 'tick', ms: 1000, online: [] }, SYSTEM_PLAYER_ID)
    expect(s.instabrag.sessions[A]).toBeUndefined()
    expect(s.instabrag.sessions[B]).toBe('mila')
    // A player can't send a tick themselves.
    const sneaky = reduceGame(s, { type: 'tick', ms: 1000, online: [] }, A)
    expect(sneaky).toBe(s)
  })

  it('locks a persona A just stays logged into', () => {
    let s = sw(startedGame(), 'brenda')
    for (let i = 0; i < 12; i++) s = tick(s, MIN)
    expect(s.instabrag.locked).toEqual([])
    expect(viewGame(s, A).instabrag.warning).toBe('unusual')
    for (let i = 0; i < 2; i++) s = tick(s, MIN)
    expect(s.instabrag.locked).toEqual(['brenda'])
    expect(securityMail(s)).toHaveLength(3)
  })

  it('shows the meters in the debug panel only', () => {
    let s = sw(startedGame(), 'mila')
    s = reduceGame(s, { type: 'setDebug', on: true }, B)
    expect(viewGame(s, B).debugLogins).toEqual({ mila: LOGIN_TUNING.perLogin })
    expect(viewGame(s, A).debugLogins).toBeNull()
  })
})

// ---- The page ----

function LiveRoom({ initial, self }: { initial: GameState; self: string }) {
  const [state, setState] = useState(initial)
  const dispatch = (action: GameAction) => setState((s) => reduceGame(s, action, self))
  return (
    <GameRoomContext.Provider value={fakeRoom(state, self, vi.fn(dispatch))}>
      <InstaBrag site={site} />
    </GameRoomContext.Provider>
  )
}

describe('session bar', () => {
  it('reminds A on every site while logged into a persona, with a log-out button', () => {
    const dispatch = vi.fn()
    const s = sw(startedGame(), 'mila')
    renderWithRoom(<SessionBar />, s, A, dispatch)
    const bar = screen.getByRole('status', { name: 'InstaBrag session' })
    expect(bar).toHaveTextContent('Logged into InstaBrag as @mila.makes.things from this computer')
    fireEvent.click(within(bar).getByRole('button', { name: 'Log out' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'instabragSwitch', personaId: null })
  })

  it("never shows for B's burner phone or a logged-out A", () => {
    const s = startedGame()
    const b = renderWithRoom(<SessionBar />, s, B)
    expect(b.container).toBeEmptyDOMElement()
    b.unmount()
    expect(renderWithRoom(<SessionBar />, s, A).container).toBeEmptyDOMElement()
  })
})

describe('InstaBrag friends-only pages', () => {
  it("shows B as Mila Derek's private posts, friend list and clickable facts", () => {
    goto(['instabrag', 'u', 'dpollard_pdx'])
    const s = derekFollowsMila(startedGame())
    const { container } = renderWithRoom(<InstaBrag site={site} />, s, B)
    const grid = screen.getByRole('list', { name: 'Posts' })
    expect(within(grid).getAllByRole('link')).toHaveLength(7)
    expect(within(grid).getAllByText('Friends only')).toHaveLength(4)
    const friends = screen.getByRole('region', { name: 'Derek’s friends' })
    expect(within(friends).getByText('karenp_bakes')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/may be for friends only/)
  })

  it('shows A the lock, and no private text anywhere in the page', () => {
    const s = derekFollowsMila(startedGame())
    goto(['instabrag', 'u', 'dpollard_pdx'])
    const { container, unmount } = renderWithRoom(<InstaBrag site={site} />, s, A)
    expect(screen.getByRole('note')).toHaveTextContent(
      'Some of Derek’s posts may be for friends only. Switch user'
    )
    expect(container.innerHTML).not.toMatch(/Friends only/)
    for (const t of DEREK_PRIVATE) expect(container.innerHTML).not.toContain(t)
    unmount()
    for (const post of instaBragAllPosts().filter((p) => p.access === 'friends')) {
      goto(instaBragPostRoute(post.id))
      const view = renderWithRoom(<InstaBrag site={site} />, s, A)
      expect(screen.getByText('Sorry, this page isn’t available.')).toBeInTheDocument()
      expect(leaks(view.container.innerHTML)).toEqual([])
      view.unmount()
    }
  })

  it('renders a friends-only post page for B, with the sister fileable', () => {
    const s = derekFollowsMila(startedGame())
    goto(instaBragPostRoute('ib-derek-sister'))
    const dispatch = vi.fn()
    renderWithRoom(<InstaBrag site={site} />, s, B, dispatch)
    expect(screen.getByText('Friends only')).toBeInTheDocument()
    const sister = screen.getAllByText('Karen')[0]!
    expect(sister).toHaveAttribute('data-fact', 'derek.sister')
    fireEvent.click(sister)
    expect(dispatch).toHaveBeenCalledWith({ type: 'fileFact', factId: 'derek.sister' })
  })

  it('switch user lists the personas and Public; A gets warned before and after', () => {
    goto(['instabrag', 'u', 'dpollard_pdx'])
    render(<LiveRoom initial={derekFollowsMila(startedGame())} self={A} />)
    fireEvent.click(screen.getByRole('button', { name: /Switch user \(now logged out\)/ }))
    const menu = screen.getByRole('menu', { name: 'Switch user' })
    const items = within(menu).getAllByRole('menuitemradio')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('mila.makes.thingsMila Reyes')
    expect(items[1]).toHaveTextContent('brenda.sails.againBrenda Kowalski')
    expect(items[2]).toHaveTextContent('PublicLogged out')
    expect(menu).toHaveTextContent('This computer isn’t the burner phone')
    expect(screen.queryByRole('alert')).toBeNull()
    rtlAct(() => fireEvent.click(items[0]!))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'New login to @mila.makes.things from an unrecognized device.'
    )
    // Now A sees what Mila sees.
    expect(screen.getAllByText('Friends only').length).toBeGreaterThan(0)
  })

  it("B's menu has no warning, and B sees no alert when switching", () => {
    goto(['instabrag'])
    render(<LiveRoom initial={startedGame()} self={B} />)
    fireEvent.click(screen.getByRole('button', { name: /Switch user \(now @mila/ }))
    expect(screen.getByRole('menu')).not.toHaveTextContent('burner phone')
    fireEvent.click(screen.getByRole('menuitemradio', { name: /brenda/ }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: /Switch user \(now @brenda/ })).toBeInTheDocument()
  })

  it('shows a locked persona as locked: profile notice, menu and the DM thread', () => {
    let s = derekReplied()
    for (let i = 0; i < 3; i++) s = sw(sw(s, 'mila'), null)
    expect(s.instabrag.locked).toEqual(['mila'])
    goto(['instabrag', 'u', 'mila.makes.things'])
    const profile = renderWithRoom(<InstaBrag site={site} />, s, B)
    expect(screen.getByRole('status')).toHaveTextContent('locked for suspicious activity')
    fireEvent.click(screen.getByRole('button', { name: /Switch user/ }))
    expect(screen.getByRole('menuitemradio', { name: /mila/ })).toBeDisabled()
    profile.unmount()
    goto(['instabrag', 'dm', 'derek'])
    renderWithRoom(<InstaBrag site={site} />, s, B)
    expect(screen.getByText(/InstaBrag locked @mila.makes.things/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reply as Mila/ })).toBeNull()
  })
})

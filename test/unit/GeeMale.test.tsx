import { act, fireEvent, render, screen } from '@testing-library/react'
import { GameRoomContext, type GameRoom } from '../../src/game/room'
import { initialGameState, reduceGame, viewGame, type GameState } from '../../src/game/state'
import { GeeMale } from '../../src/sites/geemale/GeeMale'
import { findSite } from '../../src/sites/registry'

const A = 'player-a'
const B = 'player-b'
const site = findSite('geemale')!

function started(): GameState {
  let s = reduceGame(initialGameState, { type: 'pickRole', role: 'A' }, A)
  s = reduceGame(s, { type: 'pickRole', role: 'B' }, B)
  return reduceGame(s, { type: 'start' }, A)
}

function fakeRoom(state: GameState, self: string, dispatch = vi.fn()): GameRoom {
  return {
    status: 'connected',
    role: self === A ? 'host' : 'guest',
    roomCode: 'ABCD',
    selfId: self,
    players: [
      { id: A, name: 'Jacob', isHost: true },
      { id: B, name: 'Chief', isHost: false },
    ],
    state: viewGame(state, self),
    error: null,
    host: vi.fn(),
    join: vi.fn(),
    leave: vi.fn(),
    dispatch,
    dispatchSystem: vi.fn(),
    isMainTab: true,
  } as unknown as GameRoom
}

function show(state: GameState, self = A, dispatch = vi.fn()) {
  return render(
    <GameRoomContext.Provider value={fakeRoom(state, self, dispatch)}>
      <GeeMale site={site} />
    </GameRoomContext.Provider>
  )
}

describe('GeeMale', () => {
  afterEach(() => {
    window.location.hash = ''
  })

  it("lists the Broker's lead as unread and counts it in the tab title", () => {
    window.location.hash = '#/geemale'
    show(started())
    const inbox = screen.getByRole('list', { name: 'Inbox' })
    expect(inbox).toHaveTextContent('The Broker')
    expect(inbox).toHaveTextContent('New lead: Derek P.')
    expect(inbox).toHaveTextContent('9:00 AM')
    expect(inbox.querySelector('.gm-row.unread')).not.toBeNull()
    expect(document.title).toBe('Inbox (1) - GeeMale')
  })

  it('opening an email reads it for everyone, and shows who opened it', () => {
    const s = started()
    const id = s.mail.emails[0]!.id
    window.location.hash = `#/geemale/m/${id}`
    const dispatch = vi.fn()
    const { unmount } = show(s, B, dispatch)
    expect(dispatch).toHaveBeenCalledWith({ type: 'openEmail', emailId: id })
    expect(screen.getByRole('heading', { name: 'New lead: Derek P.' })).toBeInTheDocument()
    const body = document.querySelector('.gm-message-body')!
    expect(body).toHaveTextContent(/software guy in Portland/)
    // Facts stay marked up for click-to-file.
    expect(body.querySelector('[data-fact="derek.city"]')).toHaveTextContent('Portland')
    unmount()

    // Chief opened it; Jacob sees it read, and who got there first.
    const opened = reduceGame(s, { type: 'openEmail', emailId: id }, B)
    const jacobDispatch = vi.fn()
    show(opened, A, jacobDispatch)
    expect(jacobDispatch).not.toHaveBeenCalled()
    expect(screen.getByText(/Opened by Chief/)).toBeInTheDocument()
    expect(document.title).toBe('Inbox - GeeMale')
  })

  it('archives and deletes from the email view', () => {
    const s = started()
    const id = s.mail.emails[0]!.id
    window.location.hash = `#/geemale/m/${id}`
    const dispatch = vi.fn()
    show(s, A, dispatch)
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'archiveEmail', emailId: id, archived: true })
    expect(window.location.hash).toBe('#/geemale')
    act(() => {
      window.location.hash = `#/geemale/m/${id}`
    })
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'deleteEmail', emailId: id })
  })

  it('shows archived mail in the Archive folder', () => {
    const s = started()
    const id = s.mail.emails[0]!.id
    const archived = reduceGame(s, { type: 'archiveEmail', emailId: id, archived: true }, A)
    window.location.hash = '#/geemale/archive'
    show(archived)
    expect(screen.getByRole('list', { name: 'Archive' })).toHaveTextContent('New lead: Derek P.')
    expect(document.title).toBe('Archive - GeeMale')
  })

  it('says so when an email is gone', () => {
    window.location.hash = '#/geemale/m/mail999'
    show(started())
    expect(screen.getByText(/has been deleted, or never existed/)).toBeInTheDocument()
  })
})

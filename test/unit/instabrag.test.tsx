import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { dmRoute } from '../../src/game/mail'
import { GameRoomContext } from '../../src/game/room'
import { reduceGame, type GameAction, type GameState } from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { clearDrafts } from '../../src/components/composer/draftStore'
import { InstaBrag } from '../../src/sites/instabrag/InstaBrag'
import { IDLE_MS } from '../../src/components/composer/useThreadClaim'
import { href, instaBragPostRoute, pageRoute } from '../../src/sites/links'
import { findSite } from '../../src/sites/registry'
import { instaBragAllPosts, getPage } from '../../src/world'
import { A, B, fakeRoom, renderWithRoom, startedGame } from '../gameRoom'

const site = findSite('instabrag')!
const FRIENDS_ONLY = instaBragAllPosts().filter((p) => p.access === 'friends')

afterEach(() => {
  window.location.hash = ''
  clearDrafts()
})

const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)
const file = (s: GameState, factId: string, player = A) =>
  reduceGame(s, { type: 'fileFact', factId }, player)

function goto(route: string[]) {
  window.location.hash = href(route)
}

/**
 * A room whose dispatch runs the real reducer, so a test can drive the UI end to end. `log`
 * collects every action sent.
 */
function LiveRoom({
  initial,
  self,
  log,
  onState,
}: {
  initial: GameState
  self: string
  log: GameAction[]
  onState?: (s: GameState) => void
}) {
  const [state, setState] = useState(initial)
  const dispatch = (action: GameAction) => {
    log.push(action)
    setState((s) => {
      const next = reduceGame(s, action, self)
      onState?.(next)
      return next
    })
  }
  return (
    <GameRoomContext.Provider value={fakeRoom(state, self, vi.fn(dispatch))}>
      <InstaBrag site={site} />
    </GameRoomContext.Provider>
  )
}

describe('InstaBrag routes', () => {
  it('uses the agreed shapes', () => {
    expect(instaBragPostRoute('ib-derek-segfault')).toEqual(['instabrag', 'p', 'ib-derek-segfault'])
    expect(pageRoute(getPage('ib-derek-segfault')!)).toEqual([
      'instabrag',
      'p',
      'ib-derek-segfault',
    ])
    expect(dmRoute('derek')).toEqual(['instabrag', 'dm', 'derek'])
  })
})

describe('InstaBrag public side', () => {
  it("shows Derek's profile with only his public posts, for either role", () => {
    for (const self of [A, B]) {
      goto(['instabrag', 'u', 'dpollard_pdx'])
      const { unmount } = renderWithRoom(<InstaBrag site={site} />, startedGame(), self)
      expect(document.title).toBe('@dpollard_pdx - InstaBrag')
      expect(screen.getByRole('heading', { name: 'dpollard_pdx' })).toBeInTheDocument()
      expect(screen.getByText('143')).toBeInTheDocument()
      const grid = screen.getByRole('list', { name: 'Posts' })
      const links = within(grid)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href'))
      expect(links).toEqual([
        '#/instabrag/p/ib-derek-segfault',
        '#/instabrag/p/ib-derek-keyboard',
        '#/instabrag/p/ib-derek-vet',
      ])
      expect(screen.getByRole('link', { name: 'Message' })).toHaveAttribute(
        'href',
        '#/instabrag/dm/derek'
      )
      unmount()
    }
  })

  it('never renders or routes friends-only posts, even for Player B', () => {
    expect(FRIENDS_ONLY.length).toBeGreaterThan(0)
    for (const self of [A, B]) {
      goto(['instabrag'])
      const { unmount, container } = renderWithRoom(<InstaBrag site={site} />, startedGame(), self)
      for (const post of FRIENDS_ONLY) {
        expect(container.querySelector(`a[href="${href(instaBragPostRoute(post.id))}"]`)).toBeNull()
      }
      expect(container.textContent).not.toMatch(/stock finally vested|Tasha moved out/)
      unmount()
      for (const post of FRIENDS_ONLY) {
        goto(instaBragPostRoute(post.id))
        const view = renderWithRoom(<InstaBrag site={site} />, startedGame(), self)
        expect(screen.getByText('Sorry, this page isn’t available.')).toBeInTheDocument()
        expect(view.container.querySelector('[data-fact]')).toBeNull()
        view.unmount()
      }
    }
    // Karen only posts for friends: her profile shows, her posts don't.
    goto(['instabrag', 'u', 'karenp_bakes'])
    renderWithRoom(<InstaBrag site={site} />, startedGame(), B)
    expect(screen.queryByRole('list', { name: 'Posts' })).toBeNull()
    expect(screen.getByText(/No posts yet/)).toBeInTheDocument()
  })

  it('files facts from captions and comments', () => {
    goto(['instabrag', 'p', 'ib-derek-segfault'])
    const dispatch = vi.fn()
    renderWithRoom(<InstaBrag site={site} />, startedGame(), A, dispatch)
    expect(screen.getByText('he has filed several')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Segfault/ }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'fileFact', factId: 'derek.petName' })
    expect(screen.getByRole('link', { name: 'theo.rolls.dice' })).toHaveAttribute(
      'href',
      '#/instabrag/u/theo.rolls.dice'
    )
  })

  it('handles unknown profiles and posts', () => {
    goto(['instabrag', 'u', 'nobody_here'])
    const { unmount } = renderWithRoom(<InstaBrag site={site} />, startedGame())
    expect(screen.getByText('Sorry, this page isn’t available.')).toBeInTheDocument()
    unmount()
    goto(['instabrag', 'p', 'td-derek-crypto'])
    renderWithRoom(<InstaBrag site={site} />, startedGame())
    expect(screen.getByText('Sorry, this page isn’t available.')).toBeInTheDocument()
  })
})

describe('InstaBrag DMs', () => {
  it("GeeMale's notification link lands on the thread, listed in the inbox", () => {
    goto(dmRoute('derek'))
    renderWithRoom(<InstaBrag site={site} />, startedGame(), B)
    expect(document.title).toBe('Derek Pollard · Messages - InstaBrag')
    expect(screen.getByRole('heading', { name: 'Derek Pollard' })).toBeInTheDocument()
    const inbox = screen.getByRole('complementary', { name: 'Conversations' })
    expect(within(inbox).getByRole('link', { name: /Derek Pollard/ })).toHaveAttribute(
      'href',
      '#/instabrag/dm/derek'
    )
    expect(within(inbox).getByText('Your move')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reply as Mila' })).toBeInTheDocument()
  })

  it('says so for an unknown thread', () => {
    goto(['instabrag', 'dm', 'nope'])
    renderWithRoom(<InstaBrag site={site} />, startedGame())
    expect(screen.getByText('This conversation isn’t available')).toBeInTheDocument()
  })

  it('composes the opener from a filed fact and sends a valid reply', () => {
    const s = file(startedGame(), 'derek.petName', A)
    const entryId = s.work.dossiers.derek![0]!.id
    goto(dmRoute('derek'))
    const log: GameAction[] = []
    let latest = s
    render(<LiveRoom initial={s} self={B} log={log} onState={(n) => (latest = n)} />)

    fireEvent.click(screen.getByRole('button', { name: 'Reply as Mila' }))
    expect(log[0]).toEqual({ type: 'claimThread', jobId: 'derek' })
    expect(latest.work.jobs.derek!.thread.claim?.playerId).toBe(B)

    const form = screen.getByRole('form', { name: 'Reply as Mila' })
    // Only the opener is on offer at the start.
    expect(within(form).getByRole('radio', { name: 'Open' })).toBeChecked()
    expect(within(form).queryByRole('radio', { name: 'Ask for money' })).toBeNull()
    expect(within(form).getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(within(form).getByText('Pick a reply first.')).toBeInTheDocument()

    fireEvent.click(within(form).getByRole('radio', { name: /\[Something about him\]/ }))
    // One dossier entry: picked by default, showing who filed it.
    const entry = within(form).getByRole('radio', { name: /Segfault/ })
    expect(entry).toBeChecked()
    expect(within(form).getByText(/Pet’s name · clicked by Jacob/)).toBeInTheDocument()
    fireEvent.click(within(form).getByRole('radio', { name: 'Funny' }))
    expect(screen.getByTestId('reply-preview')).toHaveTextContent(
      'Hi, stranger. Important question, no pressure: tell me everything about Segfault.'
    )
    expect(within(form).getByText('Exactly what Derek will see')).toBeInTheDocument()

    fireEvent.click(within(form).getByRole('button', { name: 'Send' }))
    const sent = log.find((a) => a.type === 'sendReply')
    expect(sent).toEqual({
      type: 'sendReply',
      jobId: 'derek',
      templateId: 'opener.hook',
      tone: 'funny',
      fills: { hook: entryId },
    })
    // The reducer took it: the message is in the thread and Derek is typing.
    const job = latest.work.jobs.derek!
    expect(job.thread.messages).toHaveLength(1)
    expect(job.thread.messages[0]!.sentBy).toBe(B)
    expect(job.thread.claim).toBeNull()
    expect(screen.queryByRole('form')).toBeNull()
    expect(screen.getByLabelText('Derek is typing')).toBeInTheDocument()
    expect(screen.getByText(/sent by you/)).toBeInTheDocument()
  })

  it('explains an empty dossier instead of offering nothing', () => {
    goto(dmRoute('derek'))
    render(<LiveRoom initial={startedGame()} self={A} log={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reply as Mila' }))
    fireEvent.click(screen.getByRole('radio', { name: /\[Something about him\]/ }))
    expect(
      screen.getAllByText(
        'No dossier entries for Pet’s name, Interests or Dislikes yet. Find something on Snoogle or their profiles.'
      ).length
    ).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    // The generic opener needs nothing.
    fireEvent.click(screen.getByRole('radio', { name: /hey cutie|You seem nice/ }))
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()
  })

  it('shows the partner typing, with a take-over, and labels who sent each message', () => {
    let s = file(startedGame(), 'derek.petName', A)
    const entryId = s.work.dossiers.derek![0]!.id
    s = reduceGame(
      s,
      {
        type: 'sendReply',
        jobId: 'derek',
        templateId: 'opener.hook',
        tone: 'funny',
        fills: { hook: entryId },
      },
      A
    )
    s = tick(s, 5000)
    s = tick(s, 5000)
    s = reduceGame(s, { type: 'claimThread', jobId: 'derek' }, A)
    goto(dmRoute('derek'))
    const dispatch = vi.fn()
    const { unmount } = renderWithRoom(<InstaBrag site={site} />, s, B, dispatch)
    expect(screen.getByText(/sent by Jacob/)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Messages' }).textContent).toMatch(/Segfault/)
    const footer = screen.getByRole('status')
    expect(footer).toHaveTextContent('Jacob is typing…')
    expect(screen.queryByRole('button', { name: 'Reply as Mila' })).toBeNull()
    fireEvent.click(within(footer).getByRole('button', { name: 'Take over' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'claimThread', jobId: 'derek', force: true })
    unmount()

    // The claimer sees their own claim as theirs, not as a partner typing.
    renderWithRoom(<InstaBrag site={site} />, s, A)
    expect(screen.getByText('You’re replying')).toBeInTheDocument()
    expect(screen.queryByText(/is typing…/)).toBeNull()
  })

  it('refreshes the claim while drafting (not every tick, hidden or not, until idle), releases it on close', () => {
    const base = startedGame()
    goto(dmRoute('derek'))
    const dispatch = vi.fn()
    const withClaim = (now: number, at: number): GameState => {
      const job = base.work.jobs.derek!
      return {
        ...base,
        work: {
          ...base.work,
          now,
          jobs: { derek: { ...job, thread: { ...job.thread, claim: { playerId: B, at } } } },
        },
      }
    }
    const ui = (s: GameState) => (
      <GameRoomContext.Provider value={fakeRoom(s, B, dispatch)}>
        <InstaBrag site={site} />
      </GameRoomContext.Provider>
    )
    const view = render(ui(base))
    fireEvent.click(screen.getByRole('button', { name: 'Reply as Mila' }))
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'claimThread', jobId: 'derek' })

    // Claimed at 0: no refresh for a while...
    view.rerender(ui(withClaim(5_000, 0)))
    view.rerender(ui(withClaim(10_000, 0)))
    expect(dispatch).toHaveBeenCalledTimes(1)
    // ...then one, 15s of game time in (held back if the last request was under 5s ago).
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 60_000)
    view.rerender(ui(withClaim(15_000, 0)))
    expect(dispatch).toHaveBeenCalledTimes(2)
    view.rerender(ui(withClaim(16_000, 0)))
    expect(dispatch).toHaveBeenCalledTimes(2)
    vi.restoreAllMocks()

    // A hidden tab keeps refreshing: drafting means looking things up in other tabs.
    const start = performance.now()
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    vi.spyOn(performance, 'now').mockReturnValue(start + 120_000)
    view.rerender(ui(withClaim(40_000, 15_000)))
    expect(dispatch).toHaveBeenCalledTimes(3)
    hidden.mockRestore()
    vi.restoreAllMocks()

    // Minutes without touching the composer: the claim is left to lapse.
    vi.spyOn(performance, 'now').mockReturnValue(start + IDLE_MS + 60_000)
    view.rerender(ui(withClaim(60_000, 40_000)))
    expect(dispatch).toHaveBeenCalledTimes(3)
    vi.restoreAllMocks()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'releaseThread', jobId: 'derek' })
  })

  it('closes the composer with a notice when the partner sends mid-draft, and lets go', () => {
    const s = startedGame()
    goto(dmRoute('derek'))
    const dispatch = vi.fn()
    const ui = (st: GameState) => (
      <GameRoomContext.Provider value={fakeRoom(st, B, dispatch)}>
        <InstaBrag site={site} />
      </GameRoomContext.Provider>
    )
    const view = render(ui(s))
    fireEvent.click(screen.getByRole('button', { name: 'Reply as Mila' }))
    const claimed = reduceGame(s, { type: 'claimThread', jobId: 'derek' }, B)
    view.rerender(ui(claimed))
    expect(screen.getByRole('form', { name: 'Reply as Mila' })).toBeInTheDocument()

    // Jacob takes over and sends.
    let after = reduceGame(claimed, { type: 'claimThread', jobId: 'derek', force: true }, A)
    after = reduceGame(
      after,
      { type: 'sendReply', jobId: 'derek', templateId: 'opener.generic', tone: 'sweet', fills: {} },
      A
    )
    view.rerender(ui(after))
    expect(screen.queryByRole('form')).toBeNull()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Jacob sent a reply first. Your draft was discarded.'
    )
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'releaseThread', jobId: 'derek' })
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps Send waiting for the host, and brings it back if the reply was refused', () => {
    vi.useFakeTimers()
    try {
      goto(dmRoute('derek'))
      const dispatch = vi.fn()
      renderWithRoom(<InstaBrag site={site} />, startedGame(), B, dispatch)
      fireEvent.click(screen.getByRole('button', { name: 'Reply as Mila' }))
      fireEvent.click(screen.getByRole('radio', { name: /hey cutie|You seem nice/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Send' }))
      expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'sendReply' }))
      // The state never changes (the host refused it): the composer stays, busy.
      expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled()
      act(() => {
        vi.advanceTimersByTime(2000)
      })
      expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()
      expect(screen.getByRole('alert')).toHaveTextContent(/didn’t go through/)
      expect(screen.getByRole('radio', { name: /hey cutie|You seem nice/ })).toBeChecked()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps a draft when you leave the thread and come back', () => {
    const s = file(startedGame(), 'derek.petName', A)
    goto(dmRoute('derek'))
    const first = renderWithRoom(<InstaBrag site={site} />, s, B)
    fireEvent.click(screen.getByRole('button', { name: 'Reply as Mila' }))
    fireEvent.click(screen.getByRole('radio', { name: /\[Something about him\]/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Flirty' }))
    first.unmount()

    renderWithRoom(<InstaBrag site={site} />, s, B)
    fireEvent.click(screen.getByRole('button', { name: 'Resume draft' }))
    expect(screen.getByRole('radio', { name: /\[Something about him\]/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Flirty' })).toBeChecked()
    expect(screen.getByRole('link', { name: '@dpollard_pdx' })).toHaveAttribute('target', '_blank')
  })

  it('shows a block clearly once his last message lands', () => {
    const s = startedGame()
    const job = s.work.jobs.derek!
    const blocked: GameState = {
      ...s,
      work: {
        ...s.work,
        burnedPersonas: ['mila'],
        jobs: {
          derek: {
            ...job,
            status: 'failed',
            turn: 'done',
            outcome: { kind: 'blocked', at: 0 },
            thread: {
              ...job.thread,
              messages: [{ id: 'm1', from: 'mark', text: 'Bye. Reported.', at: 0 }],
            },
          },
        },
      },
    }
    goto(dmRoute('derek'))
    renderWithRoom(<InstaBrag site={site} />, blocked, B)
    expect(screen.getByText(/Derek blocked @mila.makes.things/)).toBeInTheDocument()
    expect(screen.getByText(/This job has failed/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reply as/ })).toBeNull()
    expect(screen.getByText('Derek blocked you')).toBeInTheDocument()
  })

  it('a burned persona’s profile says it’s locked, as the block banner promised', () => {
    const s = startedGame()
    goto(['instabrag', 'u', 'mila.makes.things'])
    const { unmount } = renderWithRoom(<InstaBrag site={site} />, s, B)
    expect(screen.queryByText(/This account is locked/)).toBeNull()
    unmount()
    // Burned on the host, but Derek's last message hasn't landed yet: no spoiler.
    const job = s.work.jobs.derek!
    const typing: GameState = {
      ...s,
      work: {
        ...s.work,
        burnedPersonas: ['mila'],
        jobs: {
          derek: {
            ...job,
            status: 'failed',
            turn: 'done',
            outcome: { kind: 'blocked', at: 0 },
            thread: { ...job.thread, pending: [{ text: 'Blocked.', deliverAt: 4000 }] },
          },
        },
      },
    }
    const second = renderWithRoom(<InstaBrag site={site} />, typing, A)
    expect(screen.queryByText(/This account is locked/)).toBeNull()
    second.unmount()
    // Once it lands, the profile says so.
    const landed = tick(typing, 5000)
    renderWithRoom(<InstaBrag site={site} />, landed, A)
    expect(screen.getByRole('status')).toHaveTextContent(/This account is locked/)
  })
})

import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createRef, useImperativeHandle, useState, type ReactNode, type Ref } from 'react'
import { clearDrafts } from '../../src/components/composer/draftStore'
import { GameRoomContext } from '../../src/game/room'
import { reduceGame, startJobWithLead, type GameAction, type GameState } from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { GeeMale } from '../../src/sites/geemale/GeeMale'
import { InstaBrag } from '../../src/sites/instabrag/InstaBrag'
import { findSite } from '../../src/sites/registry'
import { A, B, fakeRoom, startedGame } from '../gameRoom'

const geemale = findSite('geemale')!
const instabrag = findSite('instabrag')!

afterEach(() => {
  window.location.hash = ''
  clearDrafts()
})

/** Started, lead pipeline off, plus one quick scam (Doreen) as job q1. */
function withDoreen(): GameState {
  const s = startedGame()
  return startJobWithLead({ ...s, leads: { ...s.leads, nextAt: 1e12 } }, 'support-doreen', 'q1')
}

const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)

interface Controls {
  tick: (ms: number) => void
  state: () => GameState
}

/** A room whose dispatch runs the real reducer. `controls` advances the clock like the host. */
function LiveRoom({
  initial,
  self,
  children,
  log = [],
  controls,
}: {
  initial: GameState
  self: string
  children: ReactNode
  log?: GameAction[]
  controls?: Ref<Controls>
}) {
  const [state, setState] = useState(initial)
  useImperativeHandle(
    controls,
    () => ({ tick: (ms) => setState((s) => tick(s, ms)), state: () => state }),
    [state]
  )
  const dispatch = (action: GameAction) => {
    log.push(action)
    setState((s) => reduceGame(s, action, self))
  }
  return (
    <GameRoomContext.Provider value={fakeRoom(state, self, vi.fn(dispatch))}>
      {children}
    </GameRoomContext.Provider>
  )
}

describe('GeeMale email threads', () => {
  it('lists a quick scam as one thread from the mark, linking to the conversation', () => {
    window.location.hash = '#/geemale'
    const log: GameAction[] = []
    render(
      <LiveRoom initial={withDoreen()} self={A} log={log}>
        <GeeMale site={geemale} />
      </LiveRoom>
    )
    const inbox = screen.getByRole('list', { name: 'Inbox' })
    const row = within(inbox).getByText('Doreen Baxter').closest('a')!
    expect(row).toHaveAttribute('href', '#/geemale/t/q1')
    expect(row).toHaveTextContent('Your move')
    expect(row).toHaveTextContent('WARNING: Your computer has (3) VIRUSES')
    expect(screen.getByText(/1 thread is waiting on you/)).toBeInTheDocument()
  })

  it('runs a whole quick scam from GeeMale: open, reply with the composer, ask, get paid', () => {
    window.location.hash = '#/geemale/t/q1'
    const log: GameAction[] = []
    const room = createRef<Controls>()
    let s = withDoreen()
    s = reduceGame(s, { type: 'fileFact', factId: 'doreen.grandson' }, B)
    render(
      <LiveRoom initial={s} self={A} log={log} controls={room}>
        <GeeMale site={geemale} />
      </LiveRoom>
    )
    // Opening the thread reads it for both players; the lead's text is there.
    expect(log).toContainEqual({ type: 'openEmail', emailId: expect.any(String) })
    expect(screen.getByText(/Is it the one called the Trojan/)).toBeInTheDocument()
    expect(document.title).toBe('Re: WARNING: Your computer has (3) VIRUSES detected - GeeMale')

    // Reply as the alias with the shared composer.
    fireEvent.click(screen.getByRole('button', { name: 'Reply as MicroHelp Security' }))
    expect(log).toContainEqual({ type: 'claimThread', jobId: 'q1' })
    const form = screen.getByRole('form', { name: 'Reply as MicroHelp Security' })
    expect(form).toHaveClass('rc-composer')
    fireEvent.click(within(form).getByRole('radio', { name: /registered this computer/ }))
    fireEvent.click(within(form).getByRole('radio', { name: /Tyler/ }))
    expect(within(form).getByTestId('reply-preview')).toHaveTextContent(
      'Tyler registered this computer with us'
    )
    fireEvent.click(within(form).getByRole('button', { name: 'Send' }))
    expect(log).toContainEqual(
      expect.objectContaining({ type: 'sendReply', jobId: 'q1', templateId: 'answer.grandson' })
    )
    // Our email shows in the thread, from the alias, with who sent it.
    expect(screen.getByText(/to Doreen Baxter · sent by you/)).toBeInTheDocument()

    // Doreen writes back (the thread bumps), then the ask.
    act(() => room.current!.tick(6_000))
    expect(screen.getByText(/Is there a charge\?/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reply as MicroHelp Security' }))
    const ask = screen.getByRole('form', { name: 'Reply as MicroHelp Security' })
    fireEvent.click(within(ask).getByRole('radio', { name: 'Ask for money' }))
    fireEvent.change(within(ask).getByLabelText('How much'), { target: { value: '300' } })
    fireEvent.click(within(ask).getByRole('radio', { name: 'Gift cards' }))
    fireEvent.click(within(ask).getByRole('button', { name: 'Send' }))
    act(() => room.current!.tick(6_000))
    expect(room.current!.state().work.jobs.q1!.payments).toEqual([
      expect.objectContaining({ amount: 300, collector: A }),
    ])
    expect(screen.getByRole('status')).toHaveTextContent('Doreen Baxter paid up')
    expect(screen.queryByRole('button', { name: /Reply as/ })).toBeNull()
  })

  it('shows the partner typing in a thread, with take over', () => {
    window.location.hash = '#/geemale/t/q1'
    const s = reduceGame(withDoreen(), { type: 'claimThread', jobId: 'q1' }, B)
    const log: GameAction[] = []
    render(
      <LiveRoom initial={s} self={A} log={log}>
        <GeeMale site={geemale} />
      </LiveRoom>
    )
    expect(screen.getByRole('status')).toHaveTextContent('Chief is replying…')
    fireEvent.click(screen.getByRole('button', { name: 'Take over' }))
    expect(log).toContainEqual({ type: 'claimThread', jobId: 'q1', force: true })
  })

  it('says when a lead has gone cold', () => {
    window.location.hash = '#/geemale/t/q1'
    let s = withDoreen()
    for (let i = 0; i < 7; i++) s = tick(s, 30_000)
    expect(s.work.jobs.q1!.status).toBe('ghosted')
    const log: GameAction[] = []
    render(
      <LiveRoom initial={s} self={A} log={log}>
        <GeeMale site={geemale} />
      </LiveRoom>
    )
    expect(screen.getByRole('status')).toHaveTextContent('gave up waiting')
  })

  it('folds away the history of a thread that closed long ago', () => {
    window.location.hash = '#/geemale/t/q1'
    let s = withDoreen()
    for (let i = 0; i < 7 + 12; i++) s = tick(s, 30_000)
    render(
      <LiveRoom initial={s} self={A}>
        <GeeMale site={geemale} />
      </LiveRoom>
    )
    expect(screen.getByText(/1 earlier email is folded away/)).toBeInTheDocument()
    expect(screen.getByText(/Never mind/)).toBeInTheDocument() // how it ended
    expect(screen.getByText(/Is it the one called the Trojan/)).toBeInTheDocument() // the lead
    expect(screen.getByRole('status')).toHaveTextContent('gave up waiting')
  })

  it('words made-up details as the alias’s cover story, not a person’s', () => {
    window.location.hash = '#/geemale/t/q1'
    render(
      <LiveRoom initial={withDoreen()} self={A}>
        <GeeMale site={geemale} />
      </LiveRoom>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Reply as MicroHelp Security' }))
    const form = screen.getByRole('form', { name: 'Reply as MicroHelp Security' })
    fireEvent.click(within(form).getByRole('radio', { name: /my name is/ }))
    expect(within(form).getByLabelText('Your name')).toHaveAttribute(
      'placeholder',
      'Make something up (it goes on the sheet)'
    )
    expect(form).toHaveTextContent('becomes your cover story')
    expect(form).not.toHaveTextContent('about MicroHelp Security')
    expect(form).not.toHaveTextContent('MicroHelp Security’s story')
  })

  it('keeps facts in the lead clickable', () => {
    window.location.hash = '#/geemale/t/q2'
    const s = startJobWithLead(withDoreen(), 'invoice-glenda', 'q2')
    render(
      <LiveRoom initial={s} self={B}>
        <GeeMale site={geemale} />
      </LiveRoom>
    )
    expect(document.querySelector('[data-fact="glenda.business"]')?.tagName).toBe('BUTTON')
  })
})

describe('the shared reply composer', () => {
  it('is the same component on InstaBrag DMs and GeeMale threads', () => {
    const forms: HTMLElement[] = []
    for (const [route, ui, name] of [
      ['#/instabrag/dm/derek', <InstaBrag key="ib" site={instabrag} />, 'Reply as Mila'],
      ['#/geemale/t/q1', <GeeMale key="gm" site={geemale} />, 'Reply as MicroHelp Security'],
    ] as const) {
      window.location.hash = route
      const { unmount } = render(
        <LiveRoom initial={withDoreen()} self={A}>
          {ui}
        </LiveRoom>
      )
      fireEvent.click(screen.getByRole('button', { name }))
      const form = screen.getByRole('form', { name })
      forms.push(form)
      expect(form).toHaveClass('rc-composer')
      for (const group of ['Reply type', 'Tone']) {
        expect(within(form).getByRole('radiogroup', { name: group })).toBeInTheDocument()
      }
      expect(within(form).getByTestId('reply-preview')).toBeInTheDocument()
      unmount()
    }
    expect(forms).toHaveLength(2)
  })
})

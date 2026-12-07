import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { MAX_ENTRIES_PER_MARK, MAX_TYPED_LENGTH, type Fills, type Tone } from '../../src/game/jobs'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { GameRoomContext } from '../../src/game/room'
import {
  reduceGame,
  startJobWithLead,
  viewGame,
  type GameAction,
  type GameState,
} from '../../src/game/state'
import { Commotion } from '../../src/sites/commotion/Commotion'
import { InstaBrag } from '../../src/sites/instabrag/InstaBrag'
import { COMMIT_TIMEOUT_MS } from '../../src/sites/commotion/useCommit'
import {
  MARK_SECTIONS,
  PERSONA_ONLY_FIELDS,
  addProblem,
  editProblem,
  markIds,
  personaIds,
  sourceLinks,
  unsaidPersonaFields,
  visibleOutcome,
} from '../../src/sites/commotion/workspace'
import { visiblyBurned } from '../../src/game/jobs'
import {
  commotionHomeRoute,
  commotionMarkRoute,
  commotionPersonaRoute,
  href,
  instaBragDmRoute,
} from '../../src/sites/links'
import { findSite } from '../../src/sites/registry'
import { FIELDS, type FieldKey } from '../../src/world'
import { A, B, derekFollowsMila, fakeRoom, renderWithRoom, startedGame } from '../gameRoom'

const site = findSite('commotion')!

afterEach(() => {
  window.location.hash = ''
  vi.useRealTimers()
})

const file = (s: GameState, factId: string, player = A) =>
  reduceGame(s, { type: 'fileFact', factId }, player)
const type = (s: GameState, field: FieldKey, value: string, player = A) =>
  reduceGame(s, { type: 'fileFact', subject: 'derek', field, value }, player)
const dossier = (s: GameState) => s.work.dossiers.derek ?? []
const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)
const lastId = (s: GameState) => `e${s.work.seq}`
function waitForDerek(s: GameState): GameState {
  for (let i = 0; i < 20 && s.work.jobs.derek!.thread.pending.length > 0; i++) s = tick(s, 1000)
  return s
}
function reply(s: GameState, templateId: string, tone: Tone, fills: Fills, player = B) {
  const next = reduceGame(s, { type: 'sendReply', jobId: 'derek', templateId, tone, fills }, player)
  expect(next, templateId).not.toBe(s)
  return next
}

function goto(route: string[]) {
  window.location.hash = href(route)
}

/** A room whose dispatch runs the real reducer. `log` collects every action sent. */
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
      <Commotion site={site} />
    </GameRoomContext.Provider>
  )
}

function field(key: FieldKey): HTMLElement {
  return document.querySelector<HTMLElement>(`[data-field="${key}"]`)!
}

describe('Commotion logic', () => {
  it('has one page per mark and per persona', () => {
    const view = viewGame(startedGame(), A).work
    expect(markIds(view)).toEqual(['derek'])
    expect(personaIds(view)).toEqual(['mila'])
  })

  it('lays out every field exactly once across marks and personas', () => {
    const laidOut = [...MARK_SECTIONS.flatMap((s) => s.fields), ...PERSONA_ONLY_FIELDS]
    expect([...laidOut].sort()).toEqual(Object.keys(FIELDS).sort())
  })

  it('accepts a typed value exactly when the reducer does', () => {
    const s = startedGame()
    const values = ['Biscuit', '', '   ', 'x'.repeat(MAX_TYPED_LENGTH), 'x'.repeat(121), '  a  b ']
    for (const value of values) {
      const accepted = type(s, 'petName', value) !== s
      expect(addProblem(dossier(s), value) === null, JSON.stringify(value)).toBe(accepted)
    }
  })

  it('accepts an edit exactly when the reducer does (except deletes, which have a button)', () => {
    let s = type(startedGame(), 'petName', 'Biscuit')
    const entry = dossier(s)[0]!
    const values = ['Segfault', 'Biscuit', ' Biscuit ', 'x'.repeat(121), 'x'.repeat(120)]
    for (const value of values) {
      const next = reduceGame(s, { type: 'editFact', entryId: entry.id, value }, B)
      expect(editProblem(entry, value) === null, value).toBe(next !== s)
    }
    expect(editProblem(entry, '  ')).not.toBeNull()
    s = reduceGame(s, { type: 'editFact', entryId: entry.id, value: '' }, B)
    const gone = dossier(s)[0]!
    expect(gone.deletedBy).toBe(B)
    expect(editProblem(gone, 'Again')).not.toBeNull()
    expect(reduceGame(s, { type: 'editFact', entryId: gone.id, value: 'Again' }, A)).toBe(s)
  })

  it('refuses adds once the dossier is full, deleted entries included', () => {
    let s = startedGame()
    for (let i = 0; i < MAX_ENTRIES_PER_MARK; i++) s = type(s, 'interests', `hobby ${i}`)
    expect(addProblem(dossier(s), 'one more')).toMatch(/full/)
    expect(type(s, 'interests', 'one more')).toBe(s)
  })

  it('only links source pages the player can open', () => {
    const s = startedGame()
    const a = viewGame(s, A)
    const b = viewGame(s, B)
    expect(sourceLinks('derek.salary', a).map((l) => l.site)).toEqual(['creepcheck'])
    expect(sourceLinks('derek.salary', b)).toEqual([])
    const pet = sourceLinks('derek.petName', b)
    expect(pet[0]!.site).toBe('instabrag')
    expect(pet.at(-1)!.site).toBe('snoogle')
    expect(sourceLinks(undefined, a)).toEqual([])
  })

  it('links friends-only posts only while the session shows them', () => {
    const s = startedGame()
    // Before Derek follows Mila back, the sister post would be a dead link.
    expect(sourceLinks('derek.stockVested', viewGame(s, B))).toEqual([])
    const friends = derekFollowsMila(s)
    expect(sourceLinks('derek.stockVested', viewGame(friends, B))).toEqual([
      { site: 'instabrag', route: ['instabrag', 'p', 'ib-derek-stock'] },
    ])
    // As Brenda, only Karen's posts show: the link goes there, not to Derek's.
    const brenda = reduceGame(friends, { type: 'instabragSwitch', personaId: 'brenda' }, B)
    expect(sourceLinks('derek.sister', viewGame(brenda, B))).toEqual([
      { site: 'instabrag', route: ['instabrag', 'p', 'ib-karen-thanksgiving'] },
    ])
    expect(sourceLinks('derek.stockVested', viewGame(friends, A))).toEqual([])
  })

  it('lists only persona fields the replies on offer right now ask about', () => {
    let s = startedGame()
    // The opener asks nothing about Mila, and later stages' fields never show early.
    expect(unsaidPersonaFields(viewGame(s, A).work, 'mila')).toEqual([])
    s = file(s, 'derek.petName')
    s = reply(s, 'opener.hook', 'funny', { hook: lastId(s) })
    // Derek is still typing his reply: nothing yet.
    expect(unsaidPersonaFields(viewGame(s, A).work, 'mila')).toEqual([])
    s = waitForDerek(s)
    const fields = unsaidPersonaFields(viewGame(s, A).work, 'mila')
    expect(fields).toContain('trail')
    expect(fields).not.toContain('camera')
    expect(fields).not.toContain('getaway')
  })

  it('hides the outcome and the burned persona until his last message lands', () => {
    const s = startedGame()
    const blocked: GameState = {
      ...s,
      work: {
        ...s.work,
        jobs: {
          derek: {
            ...s.work.jobs.derek!,
            status: 'failed',
            turn: 'done',
            outcome: { kind: 'blocked', at: 0 },
            thread: {
              ...s.work.jobs.derek!.thread,
              pending: [{ text: 'Blocked.', deliverAt: 4000 }],
            },
          },
        },
        burnedPersonas: ['mila'],
      },
    }
    const typing = viewGame(blocked, A).work
    expect(visibleOutcome(typing.jobs.derek!)).toBeNull()
    expect(visiblyBurned(typing, 'mila')).toBe(false)
    const landed = viewGame(tick(blocked, 5000), A).work
    expect(visibleOutcome(landed.jobs.derek!)).toBe('blocked')
    expect(visiblyBurned(landed, 'mila')).toBe(true)

    goto(commotionMarkRoute('derek'))
    const { unmount } = renderWithRoom(<Commotion site={site} />, blocked)
    expect(screen.getByRole('main')).toHaveTextContent('Active')
    expect(screen.queryByText('Blocked')).toBeNull()
    expect(screen.queryByText('burned')).toBeNull()
    unmount()
    goto(commotionPersonaRoute('mila'))
    renderWithRoom(<Commotion site={site} />, blocked)
    expect(screen.queryByText('Burned')).toBeNull()
    expect(screen.getByText('In use')).toBeInTheDocument()
  })

  it('never shows the job stage', () => {
    let s = startedGame()
    s = file(s, 'derek.petName')
    s = waitForDerek(reply(s, 'opener.hook', 'funny', { hook: lastId(s) }))
    goto(commotionMarkRoute('derek'))
    renderWithRoom(<Commotion site={site} />, s)
    expect(screen.getByRole('main')).not.toHaveTextContent(/opener|rapport/i)
  })
})

describe('Commotion dossier page', () => {
  it('sets the tab title and lists marks and personas in the sidebar', () => {
    goto(commotionMarkRoute('derek'))
    renderWithRoom(<Commotion site={site} />, startedGame())
    expect(document.title).toBe('Derek Pollard - Commotion')
    const side = screen.getByRole('complementary', { name: 'Workspace' })
    expect(within(side).getByRole('link', { name: /Derek Pollard/ })).toHaveAttribute(
      'aria-current',
      'page'
    )
    expect(within(side).getByRole('link', { name: /Mila Reyes/ })).toHaveAttribute(
      'href',
      href(commotionPersonaRoute('mila'))
    )
  })

  it('says a page does not exist for someone who is not a mark, or a malformed route', () => {
    for (const route of [
      commotionMarkRoute('karen'),
      ['commotion', 'mark'],
      ['commotion', 'whatever'],
      ['commotion', 'persona', 'mila', 'extra'],
    ]) {
      goto(route)
      const { unmount } = renderWithRoom(<Commotion site={site} />, startedGame())
      expect(
        screen.getByRole('heading', { name: 'This page doesn’t exist' }),
        route.join('/')
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Home/ })).not.toHaveClass('active')
      unmount()
    }
  })

  it('lists only fields with entries, so an empty dossier gives nothing away', () => {
    goto(commotionMarkRoute('derek'))
    renderWithRoom(<Commotion site={site} />, file(startedGame(), 'derek.petName'))
    const main = screen.getByRole('main')
    expect(field('petName')).toBeTruthy()
    expect(document.querySelectorAll('[data-field]')).toHaveLength(1)
    expect(main).not.toHaveTextContent(/crypto|sister/i)
    fireEvent.click(within(main).getByRole('button', { name: 'Add property' }))
    const options = within(main)
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(options).toContain('Family notes')
    expect(options).toContain('Money history')
    expect(options).not.toContain('Pet’s name') // already on the page
    expect(main).not.toHaveTextContent(/crypto|sister/i)
  })

  it('home lists the pages', () => {
    goto(commotionHomeRoute())
    renderWithRoom(<Commotion site={site} />, file(startedGame(), 'derek.petName'))
    const card = screen.getAllByRole('link', { name: /Derek Pollard/ }).at(-1)!
    expect(card).toHaveTextContent('Dossier · 1 entry')
    expect(card).toHaveAttribute('href', href(commotionMarkRoute('derek')))
  })

  it('labels clicked and typed entries with who filed them', () => {
    let s = file(startedGame(), 'derek.petName', B)
    s = type(s, 'employer', 'Definitely Not A Bank', A)
    goto(commotionMarkRoute('derek'))
    renderWithRoom(<Commotion site={site} />, s, A)

    const pet = field('petName')
    expect(within(pet).getByText('Segfault')).toBeInTheDocument()
    expect(pet).toHaveTextContent('clicked by Chief · 9:00 AM')
    expect(within(pet).queryByText('unverified')).toBeNull()
    expect(within(pet).getByRole('link', { name: 'InstaBrag' })).toHaveAttribute('target', '_blank')

    const employer = field('employer')
    expect(employer).toHaveTextContent('typed by you · 9:00 AM')
    expect(within(employer).getByText('unverified')).toBeInTheDocument()
  })

  it('shows the partner the same entries with the author named', () => {
    const s = type(startedGame(), 'employer', 'Definitely Not A Bank', A)
    goto(commotionMarkRoute('derek'))
    renderWithRoom(<Commotion site={site} />, s, B)
    expect(field('employer')).toHaveTextContent('typed by Jacob')
  })

  it('adds a typed entry, dispatching what the reducer accepts', () => {
    const log: GameAction[] = []
    let latest = startedGame()
    goto(commotionMarkRoute('derek'))
    render(<LiveRoom initial={latest} self={A} log={log} onState={(s) => (latest = s)} />)

    expect(document.querySelector('[data-field]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add property' }))
    const form = screen.getByRole('form', { name: 'Add property' })
    const submit = within(form).getByRole('button', { name: 'Add' })
    expect(submit).toBeDisabled()
    fireEvent.change(within(form).getByRole('combobox', { name: 'Property' }), {
      target: { value: 'petName' },
    })
    expect(submit).toBeDisabled()
    fireEvent.change(within(form).getByRole('textbox'), { target: { value: '  Mr.  Whiskers ' } })
    fireEvent.click(submit)

    expect(log).toEqual([
      { type: 'fileFact', subject: 'derek', field: 'petName', value: '  Mr.  Whiskers ' },
    ])
    expect(dossier(latest)).toHaveLength(1)
    expect(screen.queryByRole('form')).toBeNull()
    const pet = field('petName')
    expect(within(pet).getByText('Mr. Whiskers')).toBeInTheDocument()
    expect(pet).toHaveTextContent('typed by you')
    // A single-value field with a value offers "another value", not a plain add.
    expect(within(pet).getByRole('button', { name: 'Add another Pet’s name' })).toBeInTheDocument()
  })

  it('adds another value to a field that is already on the page', () => {
    const log: GameAction[] = []
    goto(commotionMarkRoute('derek'))
    render(<LiveRoom initial={type(startedGame(), 'interests', 'Golf')} self={A} log={log} />)
    const interests = field('interests')
    fireEvent.click(within(interests).getByRole('button', { name: 'Add Interests' }))
    fireEvent.change(within(interests).getByRole('textbox'), { target: { value: 'Keyboards' } })
    fireEvent.click(within(interests).getByRole('button', { name: 'Add' }))
    expect(log).toEqual([
      { type: 'fileFact', subject: 'derek', field: 'interests', value: 'Keyboards' },
    ])
    expect(within(interests).queryByRole('form')).toBeNull()
    expect(within(interests).getByText('Keyboards')).toBeInTheDocument()
  })

  it('a partner’s entry landing meanwhile doesn’t count as my add', () => {
    vi.useFakeTimers()
    let s = type(startedGame(), 'interests', 'Golf')
    const dispatch = vi.fn() // my add never reaches the host
    goto(commotionMarkRoute('derek'))
    const ui = (state: GameState) => (
      <GameRoomContext.Provider value={fakeRoom(state, A, dispatch)}>
        <Commotion site={site} />
      </GameRoomContext.Provider>
    )
    const { rerender } = render(ui(s))
    const interests = () => field('interests')
    fireEvent.click(within(interests()).getByRole('button', { name: 'Add Interests' }))
    fireEvent.change(within(interests()).getByRole('textbox'), { target: { value: 'Keyboards' } })
    fireEvent.click(within(interests()).getByRole('button', { name: 'Add' }))
    s = type(s, 'interests', 'Board games', B)
    rerender(ui(s))
    expect(within(interests()).getByRole('button', { name: 'Saving…' })).toBeDisabled()
    act(() => vi.advanceTimersByTime(COMMIT_TIMEOUT_MS))
    expect(within(interests()).getByRole('alert')).toHaveTextContent('Didn’t save')
  })

  it('edits a clicked entry into a typed one', () => {
    const log: GameAction[] = []
    const s = file(startedGame(), 'derek.petName', B)
    const entry = dossier(s)[0]!
    goto(commotionMarkRoute('derek'))
    render(<LiveRoom initial={s} self={A} log={log} />)

    const pet = field('petName')
    fireEvent.click(within(pet).getByRole('button', { name: 'Edit' }))
    expect(pet).toHaveTextContent('Editing a clicked fact makes it typed')
    const input = within(pet).getByRole('textbox', { name: 'New value' })
    expect(within(pet).getByRole('button', { name: 'Save' })).toBeDisabled() // unchanged
    fireEvent.change(input, { target: { value: 'Segfault the Great' } })
    fireEvent.click(within(pet).getByRole('button', { name: 'Save' }))

    expect(log).toEqual([{ type: 'editFact', entryId: entry.id, value: 'Segfault the Great' }])
    expect(within(pet).getByText('Segfault the Great')).toBeInTheDocument()
    expect(pet).toHaveTextContent('edited by you')
    expect(pet).toHaveTextContent('first filed by Chief')
    expect(within(pet).getByText('unverified')).toBeInTheDocument()
  })

  it('stays closed after a save when the partner edits the same entry later', () => {
    vi.useFakeTimers()
    let s = file(startedGame(), 'derek.petName', B)
    const id = dossier(s)[0]!.id
    const dispatch = vi.fn((action: GameAction) => {
      s = reduceGame(s, action, A)
    })
    goto(commotionMarkRoute('derek'))
    const ui = () => (
      <GameRoomContext.Provider value={fakeRoom(s, A, dispatch)}>
        <Commotion site={site} />
      </GameRoomContext.Provider>
    )
    const { rerender } = render(ui())
    const pet = () => field('petName')
    fireEvent.click(within(pet()).getByRole('button', { name: 'Edit' }))
    fireEvent.change(within(pet()).getByRole('textbox'), { target: { value: 'Mine' } })
    fireEvent.click(within(pet()).getByRole('button', { name: 'Save' }))
    rerender(ui()) // the host's state arrives
    expect(within(pet()).queryByRole('textbox')).toBeNull()
    expect(within(pet()).getByText('Mine')).toBeInTheDocument()
    // Later, the partner changes it.
    s = reduceGame(s, { type: 'editFact', entryId: id, value: 'Theirs' }, B)
    rerender(ui())
    act(() => vi.advanceTimersByTime(COMMIT_TIMEOUT_MS * 2))
    expect(within(pet()).queryByRole('textbox')).toBeNull()
    expect(within(pet()).queryByRole('alert')).toBeNull()
    expect(pet()).toHaveTextContent('edited by Chief')
  })

  it('deletes into a visible tombstone', () => {
    const log: GameAction[] = []
    const s = file(startedGame(), 'derek.petName', B)
    const entry = dossier(s)[0]!
    goto(commotionMarkRoute('derek'))
    render(<LiveRoom initial={s} self={A} log={log} />)

    const pet = field('petName')
    fireEvent.click(within(pet).getByRole('button', { name: 'Delete' }))
    expect(log).toEqual([{ type: 'editFact', entryId: entry.id, value: '' }])
    expect(within(pet).getByText('Empty')).toBeInTheDocument()
    expect(within(pet).getByText('1 deleted entry')).toBeInTheDocument()
    const tomb = within(pet).getByRole('list', { name: 'Deleted Pet’s name' })
    expect(tomb).toHaveTextContent('deleted by you at 9:00 AM')
    expect(tomb.querySelector('s')).toHaveTextContent('Segfault')
  })

  it('shows the partner who deleted what', () => {
    let s = file(startedGame(), 'derek.petName', B)
    s = reduceGame(s, { type: 'editFact', entryId: dossier(s)[0]!.id, value: '' }, A)
    goto(commotionMarkRoute('derek'))
    renderWithRoom(<Commotion site={site} />, s, B)
    expect(field('petName')).toHaveTextContent('deleted by Jacob at 9:00 AM')
  })

  it('never shows a save the host did not take', () => {
    vi.useFakeTimers()
    const dispatch = vi.fn() // a host that never answers
    goto(commotionMarkRoute('derek'))
    renderWithRoom(<Commotion site={site} />, startedGame(), A, dispatch)
    fireEvent.click(screen.getByRole('button', { name: 'Add property' }))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'petName' } })
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Biscuit' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    expect(screen.queryByText('Biscuit')).toBeNull()
    act(() => vi.advanceTimersByTime(COMMIT_TIMEOUT_MS))
    expect(screen.getByRole('alert')).toHaveTextContent('Didn’t save')
  })

  it('disables adding when the page is full', () => {
    let s = startedGame()
    for (let i = 0; i < MAX_ENTRIES_PER_MARK; i++) s = type(s, 'interests', `hobby ${i}`)
    goto(commotionMarkRoute('derek'))
    renderWithRoom(<Commotion site={site} />, s)
    expect(screen.getByRole('status')).toHaveTextContent('This page is full')
    expect(screen.getByRole('button', { name: 'Add property' })).toBeDisabled()
    expect(within(field('interests')).getByRole('button', { name: 'Add Interests' })).toBeDisabled()
    expect(within(field('interests')).getAllByRole('button', { name: 'Edit' })[0]).toBeEnabled()
  })

  it('flags a single-value field holding different values', () => {
    let s = type(startedGame(), 'petName', 'Biscuit')
    s = type(s, 'petName', 'Segfault', B)
    goto(commotionMarkRoute('derek'))
    renderWithRoom(<Commotion site={site} />, s)
    expect(field('petName')).toHaveTextContent('Somebody’s wrong')
  })
})

describe('Commotion persona sheet', () => {
  function withSaid(): GameState {
    const s = startedGame()
    const job = s.work.jobs.derek!
    const message = {
      id: 'derek:m99',
      from: 'persona' as const,
      text: 'I basically live on the Larch Ridge loop.',
      at: 65_000,
      sentBy: B,
    }
    return {
      ...s,
      work: {
        ...s.work,
        jobs: {
          ...s.work.jobs,
          derek: { ...job, thread: { ...job.thread, messages: [message] } },
        },
        personaSheets: {
          mila: [
            ...s.work.personaSheets.mila!,
            {
              id: 'p99',
              persona: 'mila',
              field: 'trail',
              value: 'Larch Ridge loop',
              source: 'reply',
              addedBy: B,
              messageId: message.id,
              jobId: 'derek',
              at: 65_000,
            },
          ],
        },
      },
    }
  }

  it('is read-only and says how it fills in', () => {
    goto(commotionPersonaRoute('mila'))
    renderWithRoom(<Commotion site={site} />, startedGame())
    expect(document.title).toBe('Mila Reyes - Commotion')
    expect(screen.getByText(/Mila’s sheet fills in as she talks/)).toBeInTheDocument()
    const main = screen.getByRole('main')
    expect(within(main).queryAllByRole('button')).toEqual([])
    expect(within(main).queryByRole('textbox')).toBeNull()
    expect(main).toHaveTextContent('cover story')
    // The opener asks nothing about her: no hints at later stages' questions.
    expect(document.querySelector('[data-field="trail"]')).toBeNull()
    expect(document.querySelector('[data-field="camera"]')).toBeNull()
  })

  it('shows who said each fact and the message it came from', () => {
    goto(commotionPersonaRoute('mila'))
    renderWithRoom(<Commotion site={site} />, withSaid(), A)
    const trail = field('trail')
    expect(trail).toHaveTextContent('Larch Ridge loop')
    expect(trail).toHaveTextContent('said by Chief · 9:26 AM · to Derek Pollard')
    expect(trail).toHaveTextContent('“I basically live on the Larch Ridge loop.”')
  })
})

describe('links into Commotion', () => {
  it('InstaBrag’s DM thread links to the mark’s dossier in a new tab', () => {
    goto(instaBragDmRoute('derek'))
    renderWithRoom(<InstaBrag site={findSite('instabrag')!} />, startedGame())
    const link = screen.getByRole('link', { name: 'Derek’s dossier' })
    expect(link).toHaveAttribute('href', href(commotionMarkRoute('derek')))
    expect(link).toHaveAttribute('target', '_blank')
  })
})

describe('Commotion with many leads', () => {
  it('groups marks into active and closed, and hides empty email aliases', () => {
    let s = startedGame()
    s = { ...s, leads: { ...s.leads, nextAt: 1e12 } }
    s = startJobWithLead(s, 'support-doreen', 'q1')
    s = startJobWithLead(s, 'prize-marvin', 'q2')
    // Marvin is ignored until he goes cold; Doreen is still waiting (a reply resets her clock).
    for (let i = 0; i < 5; i++) {
      s = reduceGame(s, { type: 'tick', ms: 30_000 }, SYSTEM_PLAYER_ID)
    }
    s = reduceGame(
      s,
      {
        type: 'sendReply',
        jobId: 'q1',
        templateId: 'answer.agent',
        tone: 'sweet',
        fills: { agent: 'Kevin' },
      },
      A
    )
    for (let i = 0; i < 2; i++) s = reduceGame(s, { type: 'tick', ms: 30_000 }, SYSTEM_PLAYER_ID)
    expect(s.work.jobs.q2!.status).toBe('ghosted')
    window.location.hash = href(commotionHomeRoute())
    renderWithRoom(<Commotion site={site} />, s)
    const side = screen.getByRole('complementary', { name: 'Workspace' })
    expect(side).toHaveTextContent('Marks · 2 active')
    expect(within(side).getByText('Closed · 1').closest('details')).not.toHaveAttribute('open')
    // Doreen's alias has a sheet entry (the name Kevin), Marvin's has nothing: only one listed.
    expect(side).toHaveTextContent('MicroHelp Security')
    expect(side).not.toHaveTextContent('MegaSweeps Prize Desk')
    expect(side).toHaveTextContent('Mila Reyes')
    // Closed marks show how it ended.
    expect(screen.getByRole('main')).toHaveTextContent('Went cold')
  })
})

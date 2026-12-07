import { fireEvent, screen } from '@testing-library/react'
import { FactText } from '../../src/components/FactText'
import { Toaster } from '../../src/components/Toaster'
import { factFiling } from '../../src/game/filing'
import { reduceGame, viewGame } from '../../src/game/state'
import { MAX_ENTRIES_PER_MARK } from '../../src/game/jobs'
import { FACTS, f, txt } from '../../src/world'
import { A, B, derekFollowsMila, renderWithRoom, startedGame } from '../gameRoom'

describe('factFiling', () => {
  it('lets each role file only the facts it can see', () => {
    const s = derekFollowsMila(startedGame())
    const a = viewGame(s, A)
    const b = viewGame(s, B)
    expect(factFiling(a, 'derek.petName').kind).toBe('fileable')
    expect(factFiling(b, 'derek.petName').kind).toBe('fileable')
    // Paid CreepCheck: A only. Friends-only InstaBrag: B only.
    expect(factFiling(a, 'derek.salary').kind).toBe('fileable')
    expect(factFiling(b, 'derek.salary').kind).toBe('plain')
    expect(factFiling(a, 'derek.stockVested').kind).toBe('plain')
    expect(factFiling(b, 'derek.stockVested').kind).toBe('fileable')
    // Facts on both sides.
    expect(factFiling(a, 'derek.sister').kind).toBe('fileable')
    expect(factFiling(b, 'derek.sister').kind).toBe('fileable')
  })

  it("offers friends-only facts only on posts B's session shows", () => {
    const s = startedGame()
    // Logged in as Mila, but Derek hasn't followed her back yet.
    expect(factFiling(viewGame(s, B), 'derek.stockVested').kind).toBe('plain')
    const friends = derekFollowsMila(s)
    expect(factFiling(viewGame(friends, B), 'derek.stockVested').kind).toBe('fileable')
    // Logged out: back to the public side.
    const out = reduceGame(friends, { type: 'instabragSwitch', personaId: null }, B)
    expect(factFiling(viewGame(out, B), 'derek.stockVested').kind).toBe('plain')
  })

  it("doesn't offer facts that aren't about a mark, or before the game starts", () => {
    const s = startedGame()
    expect(factFiling(viewGame(s, A), 'mila.job').kind).toBe('plain')
    expect(factFiling(viewGame(s, A), 'nope').kind).toBe('plain')
    expect(factFiling(viewGame({ ...s, phase: 'lobby' }, A), 'derek.petName').kind).toBe('plain')
    expect(factFiling(viewGame(s, 'stranger'), 'derek.petName').kind).toBe('plain')
  })

  it('agrees with the reducer for every fact, role and dossier state', () => {
    const fresh = startedGame()
    const filedPet = reduceGame(fresh, { type: 'fileFact', factId: 'derek.petName' }, A)
    const petEntry = filedPet.work.dossiers.derek!.find((e) => e.factId === 'derek.petName')!
    const tombstoned = reduceGame(
      filedPet,
      { type: 'editFact', entryId: petEntry.id, value: '' },
      B
    )
    let full = fresh
    for (let i = 0; i < MAX_ENTRIES_PER_MARK; i++) {
      full = reduceGame(
        full,
        { type: 'fileFact', subject: 'derek', field: 'interests', value: `thing ${i}` },
        A
      )
    }
    expect(full.work.dossiers.derek).toHaveLength(MAX_ENTRIES_PER_MARK)

    const followed = derekFollowsMila(fresh)
    const aAsMila = reduceGame(followed, { type: 'instabragSwitch', personaId: 'mila' }, A)
    const bAsBrenda = reduceGame(followed, { type: 'instabragSwitch', personaId: 'brenda' }, B)
    const states = { fresh, filedPet, tombstoned, full, followed, aAsMila, bAsBrenda }
    for (const [name, s] of Object.entries(states)) {
      for (const player of [A, B, 'stranger']) {
        for (const fact of FACTS) {
          const filing = factFiling(viewGame(s, player), fact.id)
          const after = reduceGame(s, { type: 'fileFact', factId: fact.id }, player)
          expect(after !== s, `${name} ${player} ${fact.id} (${filing.kind})`).toBe(
            filing.kind === 'fileable'
          )
        }
      }
    }
    expect(factFiling(viewGame(filedPet, B), 'derek.petName').kind).toBe('filed')
    expect(factFiling(viewGame(tombstoned, B), 'derek.petName').kind).toBe('fileable')
    expect(factFiling(viewGame(full, A), 'derek.petName').kind).toBe('full')
  })

  it('shows filed facts as filed, with who filed them', () => {
    const s = reduceGame(startedGame(), { type: 'fileFact', factId: 'derek.petName' }, B)
    const filing = factFiling(viewGame(s, A), 'derek.petName')
    expect(filing.kind).toBe('filed')
    expect(filing.kind === 'filed' && filing.entry.filedBy).toBe(B)
  })
})

describe('FactText', () => {
  const text = txt`Cat: ${f('derek.petName')}. Pay: ${f('derek.salary', 'about $190k')}. Mila: ${f('mila.job')}.`

  it('renders text with fileable facts as buttons, by role', () => {
    const s = startedGame()
    const { unmount } = renderWithRoom(<FactText as="p" text={text} />, s, A)
    expect(screen.getByRole('paragraph')).toHaveTextContent(
      'Cat: Segfault. Pay: about $190k. Mila: Freelance UX designer.'
    )
    expect(screen.getByRole('button', { name: /Segfault/ })).toHaveAttribute(
      'data-fact',
      'derek.petName'
    )
    expect(screen.getByRole('button', { name: /about \$190k/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /UX designer/ })).toBeNull()
    unmount()

    renderWithRoom(<FactText text={text} />, s, B)
    expect(screen.getByRole('button', { name: /Segfault/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /about \$190k/ })).toBeNull()
    expect(document.querySelector('[data-fact="derek.salary"]')).toHaveTextContent('about $190k')
  })

  it('files a fact on click and says so', () => {
    const dispatch = vi.fn()
    renderWithRoom(
      <>
        <FactText text={text} />
        <Toaster />
      </>,
      startedGame(),
      A,
      dispatch
    )
    fireEvent.click(screen.getByRole('button', { name: /Segfault/ }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'fileFact', factId: 'derek.petName' })
    expect(screen.getByRole('status')).toHaveTextContent('Filed to Derek’s dossier')
  })

  it("shows a partner's filing and doesn't file twice", () => {
    const s = reduceGame(startedGame(), { type: 'fileFact', factId: 'derek.petName' }, B)
    const dispatch = vi.fn()
    renderWithRoom(
      <>
        <FactText text={text} />
        <Toaster />
      </>,
      s,
      A,
      dispatch
    )
    const filed = screen.getByRole('button', { name: /Segfault/ })
    expect(filed).toHaveClass('fact-filed')
    expect(filed).toHaveAccessibleName(/filed by Chief/)
    fireEvent.click(filed)
    expect(dispatch).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Already in Derek’s dossier · filed by Chief'
    )
  })
})

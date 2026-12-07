// Chunk 4.4 pages: "Use as evidence" on other sites, the SalesFarce HR complaint form, the case
// history both players see, and the leaderboard's complaint columns.
import { act, fireEvent, screen, within } from '@testing-library/react'
import { GameRoomContext } from '../../src/game/room'
import { reduceGame, type GameAction, type GameState } from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { GeeMale } from '../../src/sites/geemale/GeeMale'
import { findSite } from '../../src/sites/registry'
import { SalesFarce } from '../../src/sites/salesfarce/SalesFarce'
import { A, B, fakeRoom, renderWithRoom, startedGame } from '../gameRoom'

const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)

afterEach(() => {
  window.location.hash = ''
  localStorage.clear()
})

/** Both players have $1,000 of their own (the filing bond is $500). */
const funded = (s: GameState): GameState => ({
  ...s,
  bank: { ...s.bank, wallets: { ...s.bank.wallets, [A]: 1_000, [B]: 1_000 } },
})

/** A started game, a second in: the Broker's lead is in the inbox. */
function withNotice(): GameState {
  return funded(tick(startedGame(), 1000))
}

const draftKey = (s: GameState, self = A) => `scammers:hr-evidence:${s.gameId}:${self}`

describe('Use as evidence', () => {
  it('sets an email aside for the complaint, and SalesFarce HR picks it up', () => {
    const s = withNotice()
    const lead = s.mail.emails[0]!
    window.location.hash = `#/geemale/m/${lead.id}`
    const { unmount } = renderWithRoom(<GeeMale site={findSite('geemale')!} />, s, A)
    fireEvent.click(screen.getByRole('button', { name: '⚖ Use as evidence' }))
    expect(screen.getByRole('button', { name: '⚖ In your complaint' })).toBeInTheDocument()
    unmount()

    window.location.hash = '#/salesfarce/hr'
    const dispatch = vi.fn()
    renderWithRoom(<SalesFarce site={findSite('salesfarce')!} />, s, A, dispatch)
    const form = screen.getByRole('region', { name: 'File a complaint' })
    expect(form).toHaveTextContent(lead.subject)
    const file = within(form).getByRole('button', { name: /File complaint against Chief/ })
    expect(file).toBeDisabled() // no charge yet
    fireEvent.click(within(form).getByRole('radio', { name: /Side payment/ }))
    expect(file).toBeEnabled()
    fireEvent.click(file)
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'accuse',
        charge: 'side',
        jobId: 'derek',
        evidence: [{ kind: 'email', id: lead.id }],
      })
    )
  })

  it('a skimming charge says why it has to wait for the books to close', () => {
    const s = withNotice()
    localStorage.setItem(draftKey(s), JSON.stringify([{ kind: 'email', id: s.mail.emails[0]!.id }]))
    window.location.hash = '#/salesfarce/hr'
    renderWithRoom(<SalesFarce site={findSite('salesfarce')!} />, s, A)
    const form = screen.getByRole('region', { name: 'File a complaint' })
    fireEvent.click(within(form).getByRole('radio', { name: /Skimming/ }))
    expect(within(form).getByRole('button', { name: /File complaint/ })).toBeDisabled()
    expect(form).toHaveTextContent('Those books aren’t closed yet')
  })

  it('the evidence locker lists what the player can cite for the job', () => {
    const s = reduceGame(withNotice(), { type: 'fileFact', factId: 'derek.petName' }, B)
    window.location.hash = '#/salesfarce/hr'
    renderWithRoom(<SalesFarce site={findSite('salesfarce')!} />, s, A)
    fireEvent.click(screen.getByRole('button', { name: 'Pick evidence for this job…' }))
    const locker = screen.getByText(/Dossier entries/).closest('details')!
    expect(locker).toHaveTextContent('Segfault')
    fireEvent.click(within(locker).getByRole('button', { name: 'Attach' }))
    expect(JSON.parse(localStorage.getItem(draftKey(s))!)).toEqual([
      { kind: 'entry', id: s.work.dossiers.derek![0]!.id },
    ])
  })
})

describe('the complaint form', () => {
  it('drafts are per game: an old game’s draft is thrown away, and evidence that’s gone is dropped', () => {
    const s = withNotice()
    localStorage.setItem(
      `scammers:hr-evidence:gOLD:${A}`,
      JSON.stringify([{ kind: 'email', id: 'mail1' }])
    )
    localStorage.setItem(
      draftKey(s),
      JSON.stringify([
        { kind: 'email', id: s.mail.emails[0]!.id },
        { kind: 'email', id: 'mail999' },
      ])
    )
    window.location.hash = '#/salesfarce/hr'
    renderWithRoom(<SalesFarce site={findSite('salesfarce')!} />, s, A)
    expect(localStorage.getItem(`scammers:hr-evidence:gOLD:${A}`)).toBeNull()
    expect(JSON.parse(localStorage.getItem(draftKey(s))!)).toEqual([
      { kind: 'email', id: s.mail.emails[0]!.id },
    ])
    expect(screen.getByRole('region', { name: 'File a complaint' })).not.toHaveTextContent(
      'can’t see any more'
    )
  })

  it('shows the filing bond from the player’s own balance', () => {
    let s = withNotice()
    s = { ...s, bank: { ...s.bank, wallets: { ...s.bank.wallets, [A]: 499 } } }
    localStorage.setItem(draftKey(s), JSON.stringify([{ kind: 'email', id: s.mail.emails[0]!.id }]))
    window.location.hash = '#/salesfarce/hr'
    renderWithRoom(<SalesFarce site={findSite('salesfarce')!} />, s, A)
    const form = screen.getByRole('region', { name: 'File a complaint' })
    fireEvent.click(within(form).getByRole('radio', { name: /Side payment/ }))
    expect(within(form).getByRole('button', { name: /File complaint/ })).toBeDisabled()
    expect(form).toHaveTextContent('Filing costs a $500 bond')
  })

  it('flags evidence about a different job than the one picked', () => {
    let s = withNotice()
    const derek = s.work.jobs.derek!
    s = { ...s, work: { ...s.work, jobs: { ...s.work.jobs, other: { ...derek, id: 'other' } } } }
    localStorage.setItem(draftKey(s), JSON.stringify([{ kind: 'email', id: s.mail.emails[0]!.id }]))
    window.location.hash = '#/salesfarce/hr'
    renderWithRoom(<SalesFarce site={findSite('salesfarce')!} />, s, A)
    const form = screen.getByRole('region', { name: 'File a complaint' })
    expect(form).not.toHaveTextContent('not the job you picked')
    fireEvent.change(within(form).getByLabelText('Job'), { target: { value: 'other' } })
    expect(form).toHaveTextContent('not the job you picked')
  })

  it('says why the host refused a complaint', () => {
    const s = withNotice()
    localStorage.setItem(draftKey(s), JSON.stringify([{ kind: 'email', id: s.mail.emails[0]!.id }]))
    window.location.hash = '#/salesfarce/hr'
    const dispatch = vi.fn()
    const ui = <SalesFarce site={findSite('salesfarce')!} />
    const { rerender } = renderWithRoom(ui, s, A, dispatch)
    const form = screen.getByRole('region', { name: 'File a complaint' })
    fireEvent.click(within(form).getByRole('radio', { name: /Side payment/ }))
    fireEvent.click(within(form).getByRole('button', { name: /File complaint/ }))
    // Meanwhile A spent their money: the host refuses for the bond.
    const broke = { ...s, bank: { ...s.bank, wallets: { ...s.bank.wallets, [A]: 0 } } }
    const after = reduceGame(broke, dispatch.mock.calls[0]![0] as GameAction, A)
    expect(after.hr.cases).toEqual([])
    act(() => {
      rerender(
        <GameRoomContext.Provider value={fakeRoom(after, A, dispatch)}>
          {ui}
        </GameRoomContext.Provider>
      )
    })
    expect(screen.getByRole('alert')).toHaveTextContent(/HR refused it: Filing costs a \$500 bond/)
    expect(form).not.toHaveTextContent('Try again.')
  })
})

describe('the case history', () => {
  it('both players see the ruling; the leaderboard counts it', () => {
    let s = withNotice()
    const opener = s.mail.emails[0]!.id
    s = reduceGame(
      s,
      {
        type: 'accuse',
        charge: 'fraud',
        jobId: 'derek',
        evidence: [{ kind: 'email', id: opener }],
        nonce: 'x',
      } as GameAction,
      B
    )
    expect(s.hr.cases[0]!.verdict).toBe('dismissed')
    // HR's email names the players as each reader knows them.
    window.location.hash = '#/geemale'
    const inbox = renderWithRoom(<GeeMale site={findSite('geemale')!} />, s, A)
    expect(screen.getByText('Case HR1: complaint against you dismissed')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/\{accused|Player [AB]/)
    inbox.unmount()
    for (const [self, who] of [
      [A, 'Chief vs. you'],
      [B, 'You vs. Jacob'],
    ] as const) {
      window.location.hash = '#/salesfarce/hr'
      const { unmount } = renderWithRoom(<SalesFarce site={findSite('salesfarce')!} />, s, self)
      const c = screen.getByTestId('sf-case-hr1')
      expect(c).toHaveTextContent(who)
      expect(c).toHaveTextContent('Dismissed')
      expect(c).toHaveTextContent('Not supported by the evidence')
      unmount()
    }
    window.location.hash = '#/salesfarce/leaderboard'
    renderWithRoom(<SalesFarce site={findSite('salesfarce')!} />, s, A)
    const row = screen.getByTestId(`sf-rep-${B}`)
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent)
    ).toEqual(expect.arrayContaining(['0', '1']))
    expect(screen.getByRole('columnheader', { name: 'HR complaints lost' })).toBeInTheDocument()
  })

  it('the accused’s immunity shows on the HR page', () => {
    let s = withNotice()
    s = reduceGame(
      s,
      {
        type: 'accuse',
        charge: 'sale',
        jobId: 'derek',
        evidence: [{ kind: 'email', id: s.mail.emails[0]!.id }],
        nonce: 'y',
      } as GameAction,
      A
    )
    window.location.hash = '#/salesfarce/hr'
    renderWithRoom(<SalesFarce site={findSite('salesfarce')!} />, s, B)
    expect(screen.getByRole('status')).toHaveTextContent(/You are immune until/)
  })
})

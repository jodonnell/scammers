// Chunk 4.3 pages: the gap a deleted email leaves in GeeMale, the offer's Accept button and
// Outreach in CreepCheck, and the partner peek in Wells Fargone.
import { fireEvent, screen } from '@testing-library/react'
import { reduceGame, type GameAction, type GameState } from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { CreepCheck } from '../../src/sites/creepcheck/CreepCheck'
import { GeeMale } from '../../src/sites/geemale/GeeMale'
import { findSite } from '../../src/sites/registry'
import { WellsFargone } from '../../src/sites/wellsfargone/WellsFargone'
import { A, B, renderWithRoom, startedGame } from '../gameRoom'

const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)

afterEach(() => {
  window.location.hash = ''
})

describe('GeeMale gaps', () => {
  it('a deleted email leaves a gap saying who deleted it, and nothing else', () => {
    let s = tick(startedGame(), 1000)
    const id = s.mail.emails[0]!.id
    s = reduceGame(s, { type: 'deleteEmail', emailId: id } as GameAction, B)
    window.location.hash = '#/geemale'
    renderWithRoom(<GeeMale site={findSite('geemale')!} />, s, A)
    const gap = screen.getByTestId('gm-gap')
    expect(gap).toHaveTextContent('Deleted by Chief')
    expect(screen.getByRole('list', { name: 'Inbox' })).not.toHaveTextContent('Broker')
  })
})

describe('GeeMale archive', () => {
  it('an archived email says who archived it, in the list and when opened', () => {
    let s = tick(startedGame(), 1000)
    const id = s.mail.emails[0]!.id
    s = reduceGame(s, { type: 'archiveEmail', emailId: id, archived: true } as GameAction, B)
    window.location.hash = '#/geemale/archive'
    const { unmount } = renderWithRoom(<GeeMale site={findSite('geemale')!} />, s, A)
    expect(screen.getByRole('list', { name: 'Archive' })).toHaveTextContent('Archived by Chief')
    unmount()
    window.location.hash = `#/geemale/m/${id}`
    renderWithRoom(<GeeMale site={findSite('geemale')!} />, s, A)
    expect(screen.getByText(/Archived by Chief/)).toBeInTheDocument()
  })
})

describe('CreepCheck offer and Outreach', () => {
  /** Derek at the video stage, so the buyer's offer has arrived. */
  function withOffer(): GameState {
    const s = startedGame()
    const derek = { ...s.work.jobs.derek!, stage: 'video' }
    return tick({ ...s, work: { ...s.work, jobs: { derek } } }, 1000)
  }

  it('the offer has an Accept button for the paid seat', () => {
    const s = withOffer()
    const dispatch = vi.fn()
    window.location.hash = '#/creepcheck/account/messages/derek-offer'
    renderWithRoom(<CreepCheck site={findSite('creepcheck')!} />, s, A, dispatch)
    fireEvent.click(screen.getByRole('button', { name: 'Accept: sell the file' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'sellFile', tipId: 'derek-offer' })
  })

  it('shows the sale as accepted afterwards', () => {
    const s = reduceGame(withOffer(), { type: 'sellFile', tipId: 'derek-offer' }, A)
    window.location.hash = '#/creepcheck/account/messages/derek-offer'
    renderWithRoom(<CreepCheck site={findSite('creepcheck')!} />, s, A)
    expect(screen.getByRole('status')).toHaveTextContent('Accepted')
  })

  it('Outreach sends a fake alert to Derek, posing as a bank', () => {
    const dispatch = vi.fn()
    window.location.hash = '#/creepcheck/outreach'
    renderWithRoom(<CreepCheck site={findSite('creepcheck')!} />, startedGame(), A, dispatch)
    expect(screen.getByLabelText('To')).toHaveTextContent('derek.pollard@geemale.com')
    // No bank chosen by default, and his real one isn't first in the list.
    const bank = screen.getByLabelText('Pose as') as HTMLSelectElement
    expect(bank.value).toBe('')
    expect(bank.options[0]!.textContent).toBe('Choose a bank…')
    expect(bank.options[1]!.value).not.toBe('Wells Fargone')
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '5,000' } })
    expect(screen.getByLabelText('Preview')).toHaveTextContent('resend $5,000')
    fireEvent.submit(screen.getByRole('button', { name: 'Send' }).closest('form')!)
    expect(dispatch).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a bank')
    fireEvent.change(bank, { target: { value: 'Wells Fargone' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'outreachSend',
        personId: 'derek',
        bank: 'Wells Fargone',
        story: 'bounced',
        amount: 5000,
      })
    )
  })

  it('Outreach is nothing but an upsell on the free plan', () => {
    window.location.hash = '#/creepcheck/outreach'
    renderWithRoom(<CreepCheck site={findSite('creepcheck')!} />, startedGame(), B)
    expect(screen.getByText(/Outreach is a CreepCheck Plus feature/)).toBeInTheDocument()
    expect(screen.queryByLabelText('To')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Outreach' })).toBeNull()
  })
})

describe('Wells Fargone partner peek', () => {
  it('spends a peek on the partner’s account for one job', () => {
    const dispatch = vi.fn()
    window.location.hash = '#/wellsfargone'
    renderWithRoom(<WellsFargone site={findSite('wellsfargone')!} />, startedGame(), B, dispatch)
    expect(screen.getByText(/Peek at Jacob’s account/)).toBeInTheDocument()
    expect(screen.getByText(/Everyday Personal Checking \.\.\.7730/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Peek' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'peek', tool: 'bank', jobId: 'derek', used: 0 })
  })
})

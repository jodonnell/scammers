// Chunk 4.1: the Wells Fargone pages render each player's own bank view.
import { fireEvent, screen } from '@testing-library/react'
import { reduceGame, type GameState } from '../../src/game/state'
import { href, wellsFargoneAccountRoute, wellsFargoneTransferRoute } from '../../src/sites/links'
import { findSite } from '../../src/sites/registry'
import { parseDollars } from '../../src/sites/wellsfargone/money'
import { WellsFargone } from '../../src/sites/wellsfargone/WellsFargone'
import { A, B, renderWithRoom, startedGame } from '../gameRoom'

const site = findSite('wellsfargone')!

/** A collected $1,234 from Derek (a wire) and moved $500 to Operation. */
function paidGame(): GameState {
  let s = startedGame()
  const derek = s.work.jobs.derek!
  const payment = {
    id: 'pay1',
    asked: 1_234,
    amount: 1_234,
    method: 'wire',
    story: 'client',
    collector: A,
    messageId: 'm',
    at: 0,
  }
  s = {
    ...s,
    work: { ...s.work, jobs: { ...s.work.jobs, derek: { ...derek, payments: [payment] } } },
  }
  s = reduceGame(s, { type: 'tick', ms: 5_000 }, '')
  const ref = s.bank.transactions[0]!.id
  const memo = 'Derek, part one'
  return reduceGame(s, { type: 'deposit', amount: 500, memo, ref, nonce: 'x' }, A)
}

afterEach(() => {
  window.location.hash = ''
})

describe('Wells Fargone', () => {
  it('shows the collector their balance and the payment waiting to move', () => {
    renderWithRoom(<WellsFargone site={site} />, paidGame(), A)
    expect(screen.getByTestId('wf-wallet').textContent).toBe('$734')
    expect(screen.getByTestId('wf-pot').textContent).toBe('$500')
    expect(screen.getByText('Incoming wire from DEREK POLLARD')).toBeTruthy()
    expect(screen.getByText(/\$500 moved so far/)).toBeTruthy()
  })

  it('never shows the partner’s balance or incoming payments', () => {
    window.location.hash = href(wellsFargoneAccountRoute('operation'))
    const { container } = renderWithRoom(<WellsFargone site={site} />, paidGame(), B)
    expect(screen.getByTestId('wf-balance').textContent).toBe('$500')
    expect(screen.getByText(/Transfer from Jacob’s personal account/)).toBeTruthy()
    expect(screen.getByText(/Memo: Derek, part one/)).toBeTruthy()
    expect(container.textContent).not.toMatch(/734|1,234|DEREK POLLARD/)
  })

  it('transfers to Operation from the form, for a picked payment', () => {
    const s = paidGame()
    const ref = s.bank.transactions[0]!.id
    window.location.hash = href(wellsFargoneTransferRoute(ref))
    const dispatch = vi.fn()
    renderWithRoom(<WellsFargone site={site} />, s, A, dispatch)
    // Prefilled with what's left of that payment.
    const amount = screen.getByLabelText('Amount') as HTMLInputElement
    expect(amount.value).toBe('734')
    fireEvent.change(amount, { target: { value: '$9,999' } })
    fireEvent.click(screen.getByText('Transfer now'))
    expect(screen.getByRole('alert').textContent).toMatch(/only have \$734/)
    expect(dispatch).not.toHaveBeenCalled()
    fireEvent.change(amount, { target: { value: '700' } })
    fireEvent.change(screen.getByLabelText('Memo'), { target: { value: 'rest of Derek' } })
    fireEvent.click(screen.getByText('Transfer now'))
    expect(dispatch).toHaveBeenCalledWith({
      type: 'deposit',
      amount: 700,
      memo: 'rest of Derek',
      ref,
      nonce: expect.any(String),
    })
  })

  it('stops offering to move a payment once the account is empty', () => {
    const s = reduceGame(paidGame(), { type: 'deposit', amount: 734, nonce: 'y' }, A)
    renderWithRoom(<WellsFargone site={site} />, s, A)
    expect(screen.queryByText('Move to Operation')).toBeNull()
    expect(screen.getByText(/Nothing waiting/)).toBeTruthy()
  })

  it('parses dollar amounts', () => {
    expect(parseDollars('$1,200')).toBe(1_200)
    expect(parseDollars(' 40 ')).toBe(40)
    expect(parseDollars('12.50')).toBeNull()
    expect(parseDollars('-3')).toBeNull()
    expect(parseDollars('')).toBeNull()
  })
})

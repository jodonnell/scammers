import { screen } from '@testing-library/react'
import { Home } from '../../src/screens/Home'
import { keepOpenLine } from '../../src/screens/keepOpen'
import { A, B, renderWithRoom, startedGame } from '../gameRoom'

describe('How to play (home screen)', () => {
  it('explains the loop and the clock to the host', () => {
    renderWithRoom(<Home />, startedGame(), A)
    const section = screen.getByRole('region', { name: 'How to play' })
    for (const step of ['GeeMale', 'Snoogle', 'Commotion', 'Reply as Mila', 'Get paid']) {
      expect(section).toHaveTextContent(step)
    }
    expect(section).toHaveTextContent('voice chat')
    expect(section).toHaveTextContent("Keep this tab open: you're the host")
    expect(section).toHaveTextContent('CreepCheck')
    // Nothing about tools that aren't built yet.
    expect(section).not.toHaveTextContent(/friends-only|peek/i)
  })

  it('tells the guest it’s their line to the host, with no clock duty', () => {
    renderWithRoom(<Home />, startedGame(), B)
    const section = screen.getByRole('region', { name: 'How to play' })
    expect(section).not.toHaveTextContent('game clock')
    expect(section).toHaveTextContent('your line to the host')
  })

  it('only the host’s main tab says it runs the clock', () => {
    expect(keepOpenLine(true, true)).toMatch(/^Keep this tab open.*game clock/)
    expect(keepOpenLine(true, false)).toMatch(/first tab.*game clock/)
    expect(keepOpenLine(false, true)).not.toMatch(/clock/)
    expect(keepOpenLine(false, false)).toMatch(/first tab/)
  })
})

import { render, screen } from '@testing-library/react'
import App from '../../src/App'

describe('App', () => {
  afterEach(() => {
    window.location.hash = ''
  })

  it('shows the lobby with host and join options', () => {
    render(<App />)
    expect(screen.getByRole('button', { name: 'Host Game' })).toBeInTheDocument()
    expect(screen.getByLabelText('Room code')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Join' })).toBeDisabled()
  })

  it('asks you to join a game before opening a site', () => {
    window.location.hash = '#/geemale'
    render(<App />)
    expect(screen.getByText(/GeeMale opens once you're in a game/)).toBeInTheDocument()
  })
})

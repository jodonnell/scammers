import { render, screen } from '@testing-library/react'
import App from '../../src/App'

describe('App', () => {
  it('shows the lobby with host and join options', () => {
    render(<App />)
    expect(screen.getByRole('button', { name: 'Host Game' })).toBeInTheDocument()
    expect(screen.getByLabelText('Room code')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Join' })).toBeDisabled()
  })
})

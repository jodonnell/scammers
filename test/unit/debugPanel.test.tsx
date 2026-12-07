import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import DebugPanel, { SKIP_ACK_MS } from '../../src/debug/DebugPanel'
import { debugRequested, skipTicks } from '../../src/debug/flag'
import { MAX_TICK_MS } from '../../src/game/jobs'
import { GameRoomContext } from '../../src/game/room'
import { reduceGame } from '../../src/game/state'
import { A, B, fakeRoom, startedGame } from '../gameRoom'

describe('debug flag', () => {
  it('needs ?debug in the query string', () => {
    expect(debugRequested('?debug')).toBe(true)
    expect(debugRequested('?seat=2&debug')).toBe(true)
    expect(debugRequested('?debug=1')).toBe(true)
    expect(debugRequested('')).toBe(false)
    expect(debugRequested('?seat=debug')).toBe(false)
  })

  it('splits a fast-forward into ticks the reducer accepts', () => {
    expect(skipTicks(10_000, MAX_TICK_MS)).toEqual([10_000])
    expect(skipTicks(150_000, 60_000)).toEqual([60_000, 60_000, 30_000])
    expect(skipTicks(0, 60_000)).toEqual([])
    expect(skipTicks(Number.NaN, 60_000)).toEqual([])
  })
})

describe('DebugPanel', () => {
  beforeEach(() => localStorage.clear())

  function renderPanel(self: string, debugOn: boolean, isMainTab = true) {
    let state = startedGame()
    if (debugOn) state = reduceGame(state, { type: 'setDebug', on: true }, self)
    const room = { ...fakeRoom(state, self), isMainTab }
    render(
      <GameRoomContext.Provider value={room}>
        <DebugPanel />
      </GameRoomContext.Provider>
    )
    return room
  }

  it('asks the host for this player’s hidden meters', () => {
    const room = renderPanel(B, false)
    expect(room.dispatch).toHaveBeenCalledWith({ type: 'setDebug', on: true })
  })

  it('shows each job’s meters, stage and prompt, plus the game time', () => {
    const room = renderPanel(B, true)
    expect(room.dispatch).not.toHaveBeenCalled()
    const panel = screen.getByRole('complementary', { name: 'Debug panel' })
    expect(panel).toHaveTextContent('Derek Pollard')
    expect(panel).toHaveTextContent('Mon 9:00 AM (0s)')
    expect(panel).toHaveTextContent('Day 1/3 · working')
    expect(panel).toHaveTextContent('Trust10')
    expect(panel).toHaveTextContent('Suspicion10')
    expect(panel).toHaveTextContent('opener (0 replies)')
    expect(panel).toHaveTextContent('opener.first')
    expect(panel).toHaveTextContent('$30,000')
  })

  it('collapses', () => {
    renderPanel(B, true)
    fireEvent.click(screen.getByRole('button', { name: /DEBUG/ }))
    expect(screen.queryByText('opener.first')).not.toBeInTheDocument()
  })

  it('fast-forwards through the host’s system ticks, in chunks the reducer accepts', () => {
    const room = renderPanel(A, true)
    fireEvent.click(screen.getByRole('button', { name: '+5m' }))
    expect(room.dispatchSystem).toHaveBeenCalledTimes(5)
    expect(room.dispatchSystem).toHaveBeenCalledWith({ type: 'tick', ms: MAX_TICK_MS })
    expect(room.dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'tick' }))
  })

  it('a host tab that isn’t the main tab asks the main tab, which ticks and confirms', async () => {
    const main = renderPanel(A, true, true)
    const other = renderPanel(A, true, false)
    fireEvent.click(screen.getAllByRole('button', { name: '+1m' })[1]!)
    expect(other.dispatchSystem).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(main.dispatchSystem).toHaveBeenCalledWith({ type: 'tick', ms: 60_000 })
    )
    await new Promise((r) => setTimeout(r, SKIP_ACK_MS + 100))
    expect(screen.queryByText(/needs \?debug on the host’s main tab/)).toBeNull()
  })

  it('says so when the main tab never confirms (opened without ?debug)', async () => {
    renderPanel(A, true, false)
    fireEvent.click(screen.getByRole('button', { name: '+1m' }))
    expect(
      await screen.findByText(/needs \?debug on the host’s main tab/, {}, { timeout: 2000 })
    ).toBeInTheDocument()
  })

  it('guests get no fast-forward', () => {
    renderPanel(B, true)
    expect(screen.queryByRole('button', { name: '+1m' })).not.toBeInTheDocument()
  })
})

describe('DebugPanel with many jobs', () => {
  it('lists every job as one compact line, active first', () => {
    let state = startedGame()
    for (let i = 0; i < 6; i++) state = reduceGame(state, { type: 'tick', ms: 60_000 }, '')
    state = reduceGame(state, { type: 'setDebug', on: true }, B)
    render(
      <GameRoomContext.Provider value={fakeRoom(state, B)}>
        <DebugPanel />
      </GameRoomContext.Provider>
    )
    const jobs = Object.keys(state.work.jobs)
    expect(jobs.length).toBeGreaterThan(6)
    const panel = screen.getByRole('complementary', { name: 'Debug panel' })
    const rows = panel.querySelectorAll('details.debug-job')
    expect(rows).toHaveLength(jobs.length)
    // Collapsed by default: one summary line each.
    expect([...rows].every((r) => !(r as HTMLDetailsElement).open)).toBe(true)
    const active = Object.values(state.work.jobs).filter((j) => j.status === 'active').length
    expect(panel).toHaveTextContent(`${active} active · ${jobs.length} jobs`)
    expect(rows[rows.length - 1]).toHaveClass(active < jobs.length ? 'debug-job-over' : 'debug-job')
  })
})

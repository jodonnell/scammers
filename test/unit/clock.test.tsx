import { render } from '@testing-library/react'
import { TICK_INTERVAL_MS, formatGameTime, useHostClock } from '../../src/game/clock'

describe('formatGameTime', () => {
  it('starts the workday at 9:00 AM', () => {
    expect(formatGameTime(0)).toBe('9:00 AM')
    expect(formatGameTime(0, true)).toBe('9:00:00 AM')
  })

  it('runs at real speed', () => {
    expect(formatGameTime(59_999)).toBe('9:00 AM')
    expect(formatGameTime(4 * 60_000 + 12_000, true)).toBe('9:04:12 AM')
    expect(formatGameTime(3 * 3_600_000)).toBe('12:00 PM')
    expect(formatGameTime(4 * 3_600_000 + 5 * 60_000)).toBe('1:05 PM')
  })
})

function Ticker(props: Parameters<typeof useHostClock>[0]) {
  useHostClock(props)
  return null
}

describe('useHostClock', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('ticks about once a second with the real time that passed', () => {
    let t = 1000
    const tick = vi.fn()
    const now = () => t
    render(<Ticker enabled tick={tick} now={now} />)
    t += 1000
    vi.advanceTimersByTime(TICK_INTERVAL_MS)
    // A throttled tab fires late: the tick carries the real gap, not the interval.
    t += 2500
    vi.advanceTimersByTime(TICK_INTERVAL_MS)
    expect(tick.mock.calls).toEqual([[1000], [2500]])
  })

  it('does nothing when disabled (guests and mirror tabs)', () => {
    const tick = vi.fn()
    render(<Ticker enabled={false} tick={tick} />)
    vi.advanceTimersByTime(TICK_INTERVAL_MS * 5)
    expect(tick).not.toHaveBeenCalled()
  })

  it('stops when disabled or unmounted', () => {
    let t = 0
    const tick = vi.fn()
    const now = () => t
    const { rerender, unmount } = render(<Ticker enabled tick={tick} now={now} />)
    t += 1000
    vi.advanceTimersByTime(TICK_INTERVAL_MS)
    rerender(<Ticker enabled={false} tick={tick} now={now} />)
    t += 5000
    vi.advanceTimersByTime(TICK_INTERVAL_MS * 5)
    expect(tick).toHaveBeenCalledTimes(1)
    rerender(<Ticker enabled tick={tick} now={now} />)
    unmount()
    vi.advanceTimersByTime(TICK_INTERVAL_MS * 5)
    expect(tick).toHaveBeenCalledTimes(1)
  })
})

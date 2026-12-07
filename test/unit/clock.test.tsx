import { render } from '@testing-library/react'
import {
  TICK_INTERVAL_MS,
  dayEndMs,
  dayName,
  dayOf,
  formatDayTime,
  formatGameStamp,
  formatGameTime,
  formatOfficeDuration,
  formatOfficeSpan,
  officeMs,
  useHostClock,
} from '../../src/game/clock'
import { DAY_LENGTH_MS } from '../../src/game/day'

describe('formatGameTime', () => {
  it('starts the workday at 9:00 AM', () => {
    expect(formatGameTime(0)).toBe('9:00 AM')
    expect(formatGameTime(0, true)).toBe('9:00:00 AM')
  })

  it('runs 9 to 5 over one compressed workday', () => {
    // 20 real minutes a day: one real second is 24 office seconds.
    expect(DAY_LENGTH_MS).toBe(20 * 60_000)
    expect(formatGameTime(2_499)).toBe('9:00 AM')
    expect(formatGameTime(2_500)).toBe('9:01 AM')
    expect(formatGameTime(10_000, true)).toBe('9:04:00 AM')
    expect(formatGameTime(DAY_LENGTH_MS / 8)).toBe('10:00 AM')
    expect(formatGameTime((DAY_LENGTH_MS * 3) / 8)).toBe('12:00 PM')
    expect(formatGameTime(DAY_LENGTH_MS - 2_500)).toBe('4:59 PM')
  })

  it('closes each day at 5:00 PM and opens the next at 9:00 AM', () => {
    expect(dayOf(0)).toBe(1)
    expect(dayOf(DAY_LENGTH_MS)).toBe(1)
    expect(formatGameTime(DAY_LENGTH_MS)).toBe('5:00 PM')
    expect(dayOf(DAY_LENGTH_MS + 1)).toBe(2)
    expect(formatGameTime(DAY_LENGTH_MS + 1)).toBe('9:00 AM')
    expect(formatGameTime(DAY_LENGTH_MS + DAY_LENGTH_MS / 2)).toBe('1:00 PM')
    expect(dayEndMs(2)).toBe(2 * DAY_LENGTH_MS)
    expect(officeMs(DAY_LENGTH_MS * 2)).toBe(8 * 3_600_000)
  })

  it('names the day for timestamps from an earlier day', () => {
    expect(dayName(1)).toBe('Monday')
    expect(dayName(3)).toBe('Wednesday')
    const lateMonday = DAY_LENGTH_MS - 50_000 // 4:40 PM
    expect(formatGameStamp(lateMonday, lateMonday + 1_000)).toBe('4:40 PM')
    expect(formatGameStamp(lateMonday, DAY_LENGTH_MS + 5_000)).toBe('Mon 4:40 PM')
    expect(formatDayTime(DAY_LENGTH_MS + 1)).toBe('Tue 9:00 AM')
  })

  it('tells durations in office time', () => {
    expect(formatOfficeDuration(1_000)).toBe('<1m')
    expect(formatOfficeDuration(60_000)).toBe('24m')
    expect(formatOfficeDuration(5 * 60_000)).toBe('2h 00m')
    expect(formatOfficeSpan(5 * 60_000)).toBe('2 hours')
    expect(formatOfficeSpan(3 * 60_000)).toBe('1 hour 12 minutes')
    expect(formatOfficeSpan(2_500)).toBe('1 minute')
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

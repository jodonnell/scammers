// The game clock as players see it: game time 0 is 9:00 AM on the first workday, and game time
// runs at real speed (one game second per real second while the host's main tab is open).

import { useEffect } from 'react'

export const WORKDAY_START_HOUR = 9

/** "9:04 AM", or "9:04:12 AM" with seconds. */
export function formatGameTime(ms: number, withSeconds = false): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutesOfDay = WORKDAY_START_HOUR * 60 + Math.floor(totalSeconds / 60)
  const h24 = Math.floor(minutesOfDay / 60) % 24
  const m = minutesOfDay % 60
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  const pad = (n: number) => String(n).padStart(2, '0')
  const secs = withSeconds ? `:${pad(totalSeconds % 60)}` : ''
  return `${h12}:${pad(m)}${secs} ${h24 < 12 ? 'AM' : 'PM'}`
}

/** How often the host's main tab advances the clock. */
export const TICK_INTERVAL_MS = 1000

export interface HostClockOptions {
  /** True only in the host's main tab while the game is playing. */
  enabled: boolean
  /** Sends a system tick (room.dispatchSystem). */
  tick: (ms: number) => void
  /** Clock source, for tests. Default: performance.now. */
  now?: () => number
}

/**
 * Advances game time from real elapsed time, about once a second. Mount it once (in App); it
 * does nothing unless `enabled`, so guests and mirror tabs never tick.
 */
export function useHostClock({ enabled, tick, now = defaultNow }: HostClockOptions) {
  useEffect(() => {
    if (!enabled) return
    let last = now()
    const id = setInterval(() => {
      const t = now()
      const ms = t - last
      last = t
      if (ms > 0) tick(ms)
    }, TICK_INTERVAL_MS)
    return () => clearInterval(id)
  }, [enabled, tick, now])
}

const defaultNow = () => performance.now()

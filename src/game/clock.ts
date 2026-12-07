// The game clock. Two clocks, one source:
//
// - Game time (`work.now`, milliseconds) moves at real speed, one game second per real second,
//   and only while the host's main tab is open and a workday is running. Every mechanic runs on
//   it: a mark's reply delay, patience, claims, lead arrivals, immunity, cooldowns.
// - The office clock is what players see on the wall: each workday runs from 9:00 AM to 5:00 PM
//   over DAY_LENGTH_MS of game time (20 real minutes, so one real second is 24 office seconds).
//   Days are back to back in game time: day d is the game times ((d-1)·L, d·L], so a time of day
//   is a pure function of a game timestamp. The day's books close at exactly d·L (5:00 PM), and
//   the next morning starts one millisecond later (9:00 AM), after the pause between days.
//
// Every time of day and every duration a player sees is office time; mechanics never read it.

import { useEffect } from 'react'
import { DAY_LENGTH_MS, DAY_NAMES } from './day/tuning'

export const WORKDAY_START_HOUR = 9
export const WORKDAY_HOURS = 8
/** The office day, 9 to 5, in office milliseconds. */
export const OFFICE_DAY_MS = WORKDAY_HOURS * 3_600_000
/** Office milliseconds per game millisecond (24 with a 20-minute day). */
export const OFFICE_SPEED = OFFICE_DAY_MS / DAY_LENGTH_MS

/** The workday (1, 2, …) a game time falls in. Its closing instant still belongs to it. */
export function dayOf(ms: number): number {
  return ms <= 0 ? 1 : Math.ceil(ms / DAY_LENGTH_MS)
}

/** Game time when day `day` starts (9:00 AM). */
export function dayStartMs(day: number): number {
  return (day - 1) * DAY_LENGTH_MS
}

/** Game time when day `day`'s books close (5:00 PM). */
export function dayEndMs(day: number): number {
  return day * DAY_LENGTH_MS
}

/** Office milliseconds since 9:00 AM on the day of game time `ms` (0 to OFFICE_DAY_MS). */
export function officeMs(ms: number): number {
  return Math.max(0, ms - dayStartMs(dayOf(ms))) * OFFICE_SPEED
}

/** "Monday", "Tuesday"… (day 6 is a Monday again). */
export function dayName(day: number): string {
  return DAY_NAMES[(Math.max(1, day) - 1) % DAY_NAMES.length]!
}

/** "Mon", "Tue"… */
export function shortDayName(day: number): string {
  return dayName(day).slice(0, 3)
}

/** The office clock at game time `ms`: "9:04 AM", or "9:04:12 AM" with seconds. */
export function formatGameTime(ms: number, withSeconds = false): string {
  const totalSeconds = Math.floor(officeMs(ms) / 1000)
  const minutesOfDay = WORKDAY_START_HOUR * 60 + Math.floor(totalSeconds / 60)
  const h24 = Math.floor(minutesOfDay / 60) % 24
  const m = minutesOfDay % 60
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  const pad = (n: number) => String(n).padStart(2, '0')
  const secs = withSeconds ? `:${pad(totalSeconds % 60)}` : ''
  return `${h12}:${pad(m)}${secs} ${h24 < 12 ? 'AM' : 'PM'}`
}

/**
 * A timestamp as a list shows it: just the time for today, with the weekday in front for an
 * earlier day ("Mon 4:40 PM"). `now` is the current game time.
 */
export function formatGameStamp(ms: number, now: number, withSeconds = false): string {
  const time = formatGameTime(ms, withSeconds)
  return dayOf(ms) === dayOf(now) ? time : `${shortDayName(dayOf(ms))} ${time}`
}

/** The day and time: "Tue 9:04 AM". */
export function formatDayTime(ms: number): string {
  return `${shortDayName(dayOf(ms))} ${formatGameTime(ms)}`
}

/** A span of game time in office time, short: "2h 05m", "24m", "<1m". */
export function formatOfficeDuration(gameMs: number): string {
  const minutes = Math.floor((Math.max(0, gameMs) * OFFICE_SPEED) / 60_000)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`
  return m ? `${m}m` : '<1m'
}

/** A span of game time in office time, in words: "2 hours", "1 hour 12 minutes", "24 minutes". */
export function formatOfficeSpan(gameMs: number): string {
  const minutes = Math.round((Math.max(0, gameMs) * OFFICE_SPEED) / 60_000)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
  if (!h) return unit(m, 'minute')
  return m ? `${unit(h, 'hour')} ${unit(m, 'minute')}` : unit(h, 'hour')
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

// Day-end copy that isn't a component (chunk 5.1), kept apart so it can be tested on its own.

import type { DayRecap } from '../game/day'

/** Who moved the most into Operation today: a plaque nobody asked for. */
export function employeeOfTheDay(recap: DayRecap, name: (id: string) => string): string {
  const entries = Object.entries(recap.deposits).sort((a, b) => b[1] - a[1])
  const [top, second] = entries
  if (!top || top[1] <= 0) {
    return 'Employee of the day: the fern by the window. It moved more money than either of you.'
  }
  if (second && second[1] === top[1]) {
    return 'Employee of the day: a tie. HR finds ties suspicious, and so should you.'
  }
  const who = name(top[0])
  return who === 'you'
    ? 'Employee of the day: you. Moved the most into Operation. Your plaque is in the mail. There is no plaque.'
    : `Employee of the day: ${who}. Moved the most into Operation. Or wants you to think so.`
}

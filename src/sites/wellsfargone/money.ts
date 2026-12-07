/** "$1,200" → 1200. Null unless it's a whole number of dollars. */
export function parseDollars(input: string): number | null {
  const s = input.replace(/[$,\s]/g, '')
  if (!/^\d+$/.test(s)) return null
  const n = Number(s)
  return Number.isSafeInteger(n) ? n : null
}

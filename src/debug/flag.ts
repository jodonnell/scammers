// The dev-only debug panel is asked for with `?debug` in the query string (before the hash).
// App only reads this behind `import.meta.env.DEV`, so production builds never load the panel.

export function debugRequested(search: string): boolean {
  return new URLSearchParams(search).has('debug')
}

/** Split a fast-forward into ticks the reducer accepts (it clamps each tick to `maxTick`). */
export function skipTicks(ms: number, maxTick: number): number[] {
  if (!Number.isFinite(ms) || ms <= 0 || maxTick <= 0) return []
  const ticks: number[] = []
  for (let left = ms; left > 0; left -= maxTick) ticks.push(Math.min(left, maxTick))
  return ticks
}

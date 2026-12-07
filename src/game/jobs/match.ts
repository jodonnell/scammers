// Forgiving matching for typed facts: case, spacing, punctuation and small typos don't matter.

import type { Fact } from '../../world'

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^the /, '')
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)
      )
    }
    prev = cur
  }
  return prev[b.length]!
}

/** Typos allowed for a word of this length. */
function allowance(len: number): number {
  return len <= 4 ? 0 : len <= 8 ? 1 : 2
}

function close(a: string, b: string): boolean {
  return editDistance(a, b) <= allowance(Math.min(a.length, b.length))
}

/** True if every word of `needle` appears (allowing typos) in `hay`, in order. */
function containsWords(hay: string, needle: string): boolean {
  const h = hay.split(' ')
  const n = needle.split(' ')
  if (!n[0]) return false
  for (let start = 0; start + n.length <= h.length; start++) {
    if (n.every((w, i) => close(h[start + i]!, w))) return true
  }
  return false
}

/** Does a typed value match one of these? Whole-value typos, or the value inside a phrase. */
export function looseMatch(typed: string, candidates: readonly string[]): boolean {
  const t = normalize(typed)
  if (!t) return false
  return candidates.some((c) => {
    const n = normalize(c)
    return !!n && (close(t, n) || containsWords(t, n))
  })
}

/** Two persona values that mean the same thing (either way round). */
export function sameValue(a: string, b: string): boolean {
  return looseMatch(a, [b]) || looseMatch(b, [a])
}

/** Numbers in some text: "$190k" → 190000, "35–40" → [35, 40], "190,000" → 190000. */
export function parseNumbers(s: string): number[] {
  const out: number[] = []
  for (const m of s.toLowerCase().matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k|m)?/g)) {
    let n = Number(m[1]!.replace(/,/g, ''))
    if (m[2] === 'k') n *= 1000
    if (m[2] === 'm') n *= 1_000_000
    if (Number.isFinite(n)) out.push(n)
  }
  return out
}

/** Everything a fact can be called. */
export function factNames(fact: Fact): string[] {
  return [String(fact.value), fact.display, ...(fact.aliases ?? [])]
}

/** Does a typed value match a world fact? Numbers match within its range (or ±10%). */
export function matchesFact(typed: string, fact: Fact): boolean {
  if (typeof fact.value === 'number') {
    if (normalize(typed) === normalize(fact.display)) return true
    const truth = fact.value
    const lo = fact.range?.min ?? truth * 0.9
    const hi = fact.range?.max ?? truth * 1.1
    const nums = parseNumbers(typed)
    return nums.length > 0 && nums.every((n) => n >= lo && n <= hi)
  }
  return looseMatch(typed, factNames(fact))
}

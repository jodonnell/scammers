// CreepCheck search: names (first, last, or both) over the free records, optionally narrowed to
// a city. Like the real thing, close spellings come back too ("Derek" finds a Derrick), so
// players have to pick the right one.

import {
  creepCheckFreeRecords,
  getPerson,
  textToString,
  type CreepCheckRecordPage,
} from '../../world'

export interface CreepCheckHit {
  record: CreepCheckRecordPage
  /** Higher is closer. */
  score: number
}

function words(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[\s,.\-'’]+/)
    .filter(Boolean)
}

/** Edit distance, for "did you mean" matches on longer names. */
export function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        prev[j]! + 1,
        row[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)
      )
    }
    prev = row
  }
  return prev[b.length]!
}

const SOUNDEX_CODES: Record<string, string> = {
  b: '1',
  f: '1',
  p: '1',
  v: '1',
  c: '2',
  g: '2',
  j: '2',
  k: '2',
  q: '2',
  s: '2',
  x: '2',
  z: '2',
  d: '3',
  t: '3',
  l: '4',
  m: '5',
  n: '5',
  r: '6',
}

/** American Soundex: names that sound alike ("Derek", "Derrick") share a code. */
export function soundex(word: string): string {
  const letters = word.toLowerCase().replace(/[^a-z]/g, '')
  if (!letters) return ''
  let code = letters[0]!.toUpperCase()
  let last = SOUNDEX_CODES[letters[0]!] ?? ''
  for (const ch of letters.slice(1)) {
    const digit = SOUNDEX_CODES[ch] ?? ''
    if (digit && digit !== last) code += digit
    // h and w don't separate letters with the same code; vowels do.
    if (ch !== 'h' && ch !== 'w') last = digit
  }
  return (code + '000').slice(0, 4)
}

/** How well one query term matches a name's words (initials kept separately). 0: no match. */
function termScore(term: string, nameWords: string[], initials: string[]): number {
  if (nameWords.includes(term)) return 3
  if (nameWords.some((w) => w.startsWith(term))) return 2
  if (term.length >= 4) {
    const sounds = soundex(term)
    if (nameWords.some((w) => soundex(w) === sounds)) return 1
    if (term.length >= 5 && nameWords.some((w) => editDistance(term, w) <= 2)) return 1
  }
  // A full middle name against the record's middle initial ("James" for "Derek J. Pollard").
  // Scores below 1: it never makes a match on its own.
  if (initials.includes(term[0]!)) return 0.5
  return 0
}

/**
 * Records whose person matches every name term, best first. Names come from the person and the
 * record's own Name row ("Beverly A. Kowalczyk"). One-letter initials in the query are ignored;
 * a term naming the person's city counts as a match but isn't required. `city` narrows results.
 */
export function searchPeople(name: string, city = ''): CreepCheckHit[] {
  const terms = words(name).filter((t) => t.length > 1)
  if (!terms.length) return []
  const cityTerm = city.split(',')[0]!.trim().toLowerCase()
  const hits: CreepCheckHit[] = []
  for (const record of creepCheckFreeRecords()) {
    const person = getPerson(record.personId)
    if (!person) continue
    if (cityTerm && !person.city.toLowerCase().startsWith(cityTerm)) continue
    const nameRow = record.rows.find((r) => r.label === 'Name')
    const all = [...words(person.name), ...(nameRow ? words(textToString(nameRow.value)) : [])]
    const nameWords = [...new Set(all.filter((w) => w.length > 1))]
    const initials = all.filter((w) => w.length === 1)
    const cityWords = words(person.city)
    let score = 0
    let nameMatches = 0
    let ok = true
    for (const term of terms) {
      const s = termScore(term, nameWords, initials)
      if (s > 0) {
        score += s
        if (s >= 1) nameMatches++
      } else if (cityWords.some((w) => w.startsWith(term))) score += 1
      else ok = false
    }
    if (!ok || nameMatches === 0) continue
    hits.push({ record, score })
  }
  return hits.sort(
    (a, b) =>
      b.score - a.score ||
      (getPerson(a.record.personId)?.name ?? '').localeCompare(
        getPerson(b.record.personId)?.name ?? ''
      ) ||
      a.record.id.localeCompare(b.record.id)
  )
}

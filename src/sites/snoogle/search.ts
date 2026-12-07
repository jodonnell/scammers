// Snoogle's search engine: keyword matching over world documents. Only public documents are
// ever searchable (through the shared visibility helper), whoever is searching.

import {
  PUBLIC_ACCESS,
  snoogleDocs,
  textToString,
  visiblePages,
  type SnoogleDocPage,
} from '../../world'

/** Words that don't count as search terms. */
const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'at',
  'for',
  'in',
  'is',
  'of',
  'on',
  'or',
  'the',
  'to',
  'who',
  'what',
  'where',
])

/**
 * Lowercase search terms. Keeps handle and email characters (_ . @) inside words, drops
 * possessives ("Derek's" → "derek") and stop words.
 */
export function searchTerms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/['’]/g, '')
    .split(/[^a-z0-9_@.]+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ''))
    .filter((w) => w && !STOP_WORDS.has(w))
}

interface DocIndex {
  doc: SnoogleDocPage
  title: string[]
  keywords: string[]
  body: string[]
}

const WEIGHTS = { title: 3, keywords: 2, body: 1 }

function indexDoc(doc: SnoogleDocPage): DocIndex {
  return {
    doc,
    title: searchTerms(doc.title),
    keywords: doc.keywords.flatMap(searchTerms),
    body: searchTerms(`${doc.url} ${textToString(doc.snippet)}`),
  }
}

/** A term matches a word exactly, or as a prefix once it's 3+ letters ("keyboard" → "keyboards"). */
function matches(term: string, words: readonly string[]): boolean {
  return words.some((w) => w === term || (term.length >= 3 && w.startsWith(term)))
}

export interface SearchResult {
  doc: SnoogleDocPage
  /** Distinct query terms the document matched. */
  matched: number
  score: number
}

/**
 * Ranks documents for a query: most distinct terms matched first, then by where they matched
 * (title beats keywords beats snippet), then world order. A document has to match at least
 * half the terms, so "derek pollard portland" still finds the Tulsa dentist, but "derek" alone
 * doesn't bring up Quillbyte's homepage.
 */
export function search(
  query: string,
  docs: readonly SnoogleDocPage[] = searchableDocs()
): SearchResult[] {
  const terms = [...new Set(searchTerms(query))]
  if (!terms.length) return []
  const needed = Math.ceil(terms.length / 2)
  const results: (SearchResult & { order: number })[] = []
  docs.map(indexDoc).forEach((ix, order) => {
    let matched = 0
    let score = 0
    for (const term of terms) {
      let best = 0
      if (matches(term, ix.title)) best = Math.max(best, WEIGHTS.title)
      if (matches(term, ix.keywords)) best = Math.max(best, WEIGHTS.keywords)
      if (matches(term, ix.body)) best = Math.max(best, WEIGHTS.body)
      if (best) {
        matched++
        score += best
      }
    }
    if (matched >= needed) results.push({ doc: ix.doc, matched, score, order })
  })
  return results
    .sort((a, b) => b.matched - a.matched || b.score - a.score || a.order - b.order)
    .map(({ doc, matched, score }) => ({ doc, matched, score }))
}

/** What Snoogle can index: public documents only. */
export function searchableDocs(): SnoogleDocPage[] {
  return visiblePages(snoogleDocs(), PUBLIC_ACCESS)
}

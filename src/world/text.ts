import type { FactId, FactRef, Text } from './types'

/** A fact reference for use inside `txt`. */
export function f(fact: FactId, text?: string): FactRef {
  return text === undefined ? { fact } : { fact, text }
}

/**
 * Builds page text from a template: txt`My cat ${f('derek.petName')} is asleep.`
 * Interpolated strings are kept as plain text; FactRefs stay clickable.
 */
export function txt(strings: TemplateStringsArray, ...parts: (FactRef | string)[]): Text {
  const out: (FactRef | string)[] = []
  strings.forEach((s, i) => {
    if (s) out.push(s)
    if (i < parts.length) out.push(parts[i]!)
  })
  return out
}

/** Fact ids referenced in some text, in order (may repeat). */
export function factIdsIn(text: Text): FactId[] {
  return text.flatMap((p) => (typeof p === 'string' ? [] : [p.fact]))
}

/** Text as a plain string. `display` gives a fact's text when the ref doesn't override it. */
export function plainText(text: Text, display: (id: FactId) => string): string {
  return text.map((p) => (typeof p === 'string' ? p : (p.text ?? display(p.fact)))).join('')
}

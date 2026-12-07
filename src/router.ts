import { useSyncExternalStore } from 'react'

// Hash routing (#/geemale/inbox) so every site works from a static GitHub Pages subpath
// and can be opened in its own tab.

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

const getHash = () => window.location.hash

/** The current route as path segments: "#/instabrag/u/derek" → ["instabrag", "u", "derek"]. */
export function useRoute(): string[] {
  const hash = useSyncExternalStore(subscribe, getHash)
  return parseRoute(hash)
}

export function parseRoute(hash: string): string[] {
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeSegment)
}

/** A malformed escape (e.g. a typed "100%") stays as typed instead of crashing the app. */
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

export function routeHref(...segments: string[]): string {
  return '#/' + segments.map((s) => encodeURIComponent(s)).join('/')
}

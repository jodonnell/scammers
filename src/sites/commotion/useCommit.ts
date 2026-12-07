import { useCallback, useEffect, useState } from 'react'

/** How long to wait for the host's state before saying a save didn't go through. */
export const COMMIT_TIMEOUT_MS = 4000

/**
 * Tracks a change sent to the host until its state shows it. Nothing is shown as saved until
 * `landed(token)` (checked against the host's state on every render) says so; then the commit
 * latches: `onLanded` runs once and the pending token and timer are cleared, so later changes
 * by anyone can't bring the old commit back. If it takes too long, `failed` turns on.
 */
export function useCommit<T>(landed: (token: T) => boolean, onLanded: () => void) {
  const [pending, setPending] = useState<T | null>(null)
  const [timedOut, setTimedOut] = useState(false)

  // Latch during render (React's "adjust state when props change" pattern): the host's state
  // arrives as new props, so this is where we first see it.
  if (pending !== null && landed(pending)) {
    setPending(null)
    setTimedOut(false)
    onLanded()
  }

  useEffect(() => {
    if (pending === null) return
    const timer = setTimeout(() => setTimedOut(true), COMMIT_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [pending])

  const start = useCallback((token: T) => {
    setPending(token)
    setTimedOut(false)
  }, [])

  const reset = useCallback(() => {
    setPending(null)
    setTimedOut(false)
  }, [])

  const failed = pending !== null && timedOut
  return { pending, busy: pending !== null && !timedOut, failed, start, reset }
}

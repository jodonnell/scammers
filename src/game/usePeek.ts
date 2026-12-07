// Sending a free peek from the UI. The action echoes the player's spent count, so the host spends
// at most one peek per click even if it arrives twice; the button also stays disabled until the
// host's answer changes the count (or a few seconds pass, if the host turned it down).

import { useEffect, useState } from 'react'
import type { PersonId } from '../world'
import { useGameRoom } from './room'

type PeekTarget =
  | { tool: 'creepcheck'; personId: PersonId; field: string }
  | { tool: 'instabrag'; personId: PersonId }
  | { tool: 'fakebook'; personId: PersonId }
  | { tool: 'bank'; jobId: string }

const RETRY_MS = 4000

export function usePeek(): { peek: (target: PeekTarget) => void; busy: boolean } {
  const { state, dispatch } = useGameRoom()
  const { used } = state.peeks
  const [pending, setPending] = useState<number | null>(null)
  useEffect(() => {
    if (pending === null) return
    const timer = setTimeout(() => setPending(null), RETRY_MS)
    return () => clearTimeout(timer)
  }, [pending])
  const busy = pending === used
  const peek = (target: PeekTarget) => {
    if (busy) return
    setPending(used)
    dispatch({ ...target, type: 'peek', used })
  }
  return { peek, busy }
}

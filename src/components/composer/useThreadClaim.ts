// Holding a DM thread while drafting, so the partner sees "X is typing…" and can't send over
// you. Claims lapse after 45s of game time (CLAIM_TTL_MS), so while the composer is open the
// claim is refreshed every CLAIM_REFRESH_MS of game time, and let go on send, close or leaving.
//
// Refreshing doesn't depend on this tab being visible: drafting usually means flipping to
// Snoogle or Threddit in another tab to look something up. It stops after IDLE_MS without any
// input in the composer instead, so an abandoned draft frees the thread (the 45s lapse covers a
// closed or crashed tab, and the partner can always take over).

import { useEffect, useEffectEvent, useRef, type RefObject } from 'react'
import type { JobView } from '../../game/jobs'
import type { GameAction } from '../../game/state'
import { claimRefreshDue } from './draft'

/** Real time between two claim requests, whatever the game clock says (no spamming the host). */
const MIN_RESEND_MS = 5_000
/** Real time without composer input after which the claim is left to lapse. */
export const IDLE_MS = 3 * 60_000

export function useThreadClaim({
  job,
  selfId,
  now,
  drafting,
  lastInput,
  dispatch,
}: {
  job: JobView
  selfId: string | null
  /** Game time. */
  now: number
  /** The composer is open in this tab. */
  drafting: boolean
  /** performance.now() of the last input in the composer (or of opening it). */
  lastInput: RefObject<number>
  dispatch: (action: GameAction) => void
}) {
  const lastSent = useRef(-Infinity)
  const jobId = job.id
  const due = drafting && claimRefreshDue(job, selfId, now)
  // Effects below shouldn't re-run (and release the claim) just because dispatch changed.
  const send = useEffectEvent((action: GameAction) => dispatch(action))

  // Opening the composer claims straight away; afterwards, refresh when due.
  useEffect(() => {
    if (!drafting) lastSent.current = -Infinity
  }, [drafting])

  useEffect(() => {
    if (!due) return
    const t = performance.now()
    if (t - lastInput.current > IDLE_MS) return
    if (t - lastSent.current < MIN_RESEND_MS) return
    lastSent.current = t
    send({ type: 'claimThread', jobId })
    // `now` re-runs this each tick while a refresh is due but held back (resend gap, idle).
  }, [due, now, jobId, lastInput])

  // Let go on close, on switching threads and on unmount. The host ignores a release from a
  // player who doesn't hold the claim (say, after the partner took over or a send cleared it).
  useEffect(() => {
    if (!drafting) return
    return () => send({ type: 'releaseThread', jobId })
  }, [drafting, jobId])
}

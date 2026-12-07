// The reply flow around the composer, shared by InstaBrag DMs and GeeMale threads: opening the
// composer claims the thread (refreshed while drafting), sending or closing lets it go, a
// partner can be taken over, and a reply the partner sent first is reported rather than
// silently swallowing your draft. The composer belongs to one turn: once anyone sends (a new
// persona message), it closes.

import { useEffect, useRef, useState } from 'react'
import type { JobView } from '../../game/jobs'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import { partnerClaim } from './draft'
import { dropOldDrafts, hasDraft } from './draftStore'
import { useThreadClaim } from './useThreadClaim'

export function useReplySession(job: JobView, burned: boolean) {
  const { state, dispatch, players, selfId } = useGameRoom()
  const personaMessages = job.messages.filter((m) => m.from === 'persona')
  const turn = personaMessages.length
  const [openedAt, setOpenedAt] = useState<number | null>(null)
  const drafting = openedAt === turn && job.status === 'active' && job.turn === 'persona' && !burned
  const lastInput = useRef(0)
  useThreadClaim({ job, selfId, now: state.work.now, drafting, lastInput, dispatch })
  useEffect(() => dropOldDrafts(job.id, turn), [job.id, turn])

  // The partner sent while this player had the composer open: say so, don't just vanish.
  const lastSentBy = personaMessages[turn - 1]?.sentBy
  const discardedBy =
    openedAt !== null && turn === openedAt + 1 && lastSentBy && lastSentBy !== selfId
      ? playerName(players, selfId, lastSentBy)
      : null

  const partner = partnerClaim(job, selfId)
  const partnerName = partner ? playerName(players, selfId, partner.playerId) : 'Your partner'
  const touch = () => {
    lastInput.current = performance.now()
  }

  return {
    /** Persona messages sent so far: the composer and its saved draft belong to this turn. */
    turn,
    drafting,
    /** The partner holds the thread (their claim hasn't lapsed). */
    partner,
    partnerName,
    discardedBy,
    hasDraft: hasDraft(job.id, turn),
    /** Any input in the composer: keeps the claim alive. */
    touch,
    open: () => {
      touch()
      setOpenedAt(turn)
    },
    close: () => setOpenedAt(null),
    takeOver: () => {
      touch()
      dispatch({ type: 'claimThread', jobId: job.id, force: true })
      setOpenedAt(turn)
    },
  }
}

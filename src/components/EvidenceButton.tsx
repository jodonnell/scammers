// "Use as evidence" (chunk 4.4): sets something the player can see aside for an HR complaint
// against their partner, filed on SalesFarce. The draft lives in this browser only
// (src/sites/salesfarce/grievance.ts), so the partner never sees a complaint until it's filed.

import { MAX_EVIDENCE, type EvidenceRef } from '../game/accusations'
import { useGameRoom } from '../game/room'
import {
  addEvidence,
  draftOwner,
  inDraft,
  removeEvidence,
  useEvidenceDraft,
} from '../sites/salesfarce/grievance'
import { showToast } from './toast'
import './evidence.css'

export function EvidenceButton({
  evidence,
  className = '',
}: {
  evidence: EvidenceRef
  className?: string
}) {
  const { state, selfId } = useGameRoom()
  const owner = draftOwner(state.gameId, selfId)
  const draft = useEvidenceDraft(owner)
  if (!owner || state.phase !== 'playing' || !state.myRole) return null
  const added = inDraft(draft, evidence)
  const toggle = () => {
    if (added) {
      removeEvidence(owner, evidence)
      showToast('Taken out of your HR complaint.', 'info')
      return
    }
    if (!addEvidence(owner, evidence)) {
      showToast(`Your HR complaint already has ${MAX_EVIDENCE} pieces of evidence.`, 'info')
      return
    }
    showToast(
      `Added to your HR complaint (${draft.length + 1} of ${MAX_EVIDENCE}). File it in SalesFarce → HR.`
    )
  }
  return (
    <button
      type="button"
      className={`evidence-btn ${added ? 'evidence-btn-on' : ''} ${className}`}
      onClick={toggle}
      aria-pressed={added}
      title={
        added
          ? 'In your HR complaint. Click to take it out.'
          : 'Set this aside as evidence for an HR complaint against your partner (SalesFarce → HR)'
      }
    >
      {added ? '⚖ In your complaint' : '⚖ Use as evidence'}
    </button>
  )
}

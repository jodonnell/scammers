// Unsent drafts, kept per thread and turn for as long as this tab is open, so leaving a thread
// (another thread, a profile) and coming back restores what you'd picked. A turn is the number of
// persona messages already sent: once anyone sends, older drafts are useless and get dropped.

import type { ReplyTypeId, Tone } from '../../game/jobs'
import type { Draft } from './draft'

export interface SavedDraft {
  type: ReplyTypeId | undefined
  templateId: string | null
  draft: Draft
  tone: Tone
}

const drafts = new Map<string, SavedDraft>()
const key = (jobId: string, turn: number) => `${jobId}:${turn}`

export function loadDraft(jobId: string, turn: number): SavedDraft | undefined {
  return drafts.get(key(jobId, turn))
}

export function hasDraft(jobId: string, turn: number): boolean {
  return drafts.has(key(jobId, turn))
}

export function saveDraft(jobId: string, turn: number, saved: SavedDraft) {
  drafts.set(key(jobId, turn), saved)
}

/** Forget a thread's drafts for turns before this one (someone sent since). */
export function dropOldDrafts(jobId: string, turn: number) {
  for (const k of [...drafts.keys()]) {
    const [id, t] = [k.slice(0, k.lastIndexOf(':')), Number(k.slice(k.lastIndexOf(':') + 1))]
    if (id === jobId && t < turn) drafts.delete(k)
  }
}

/** Tests only. */
export function clearDrafts() {
  drafts.clear()
}

// Click-to-file, as the UI sees it: whether a fact on a page can be filed into a dossier by
// this player, or already has been. Mirrors the reducer's checks (fileClicked in jobs/work.ts and
// canFileFact in state.ts): the fact must be about a mark the players are working, and visible to
// the player: through their role's tiers, on a friends-only post their InstaBrag or Fakebook view carries
// (their session's, or one they peeked), or on a paid CreepCheck row their view carries (a peek).

import { canSeeFact, getFact, getPerson, type FactId, type PersonId } from '../world'
import { factsOnFakebookPosts } from './fakebook'
import { factsOnPosts } from './instabrag'
import { MAX_ENTRIES_PER_MARK, type DossierEntry } from './jobs'
import { accessForRole, type GameView } from './state'

export type FactFiling =
  /** Not fileable: unknown fact, not about a mark, or the player's role can't see it. */
  | { kind: 'plain' }
  /** Clicking files it into the mark's dossier. */
  | { kind: 'fileable'; subject: PersonId; subjectName: string }
  /** Would be fileable, but the mark's dossier is at its entry cap (the reducer ignores it). */
  | { kind: 'full'; subject: PersonId; subjectName: string }
  /** Already in the dossier (clicked by someone, not deleted). */
  | { kind: 'filed'; subject: PersonId; subjectName: string; entry: DossierEntry }

export function factFiling(view: GameView, factId: FactId): FactFiling {
  const fact = getFact(factId)
  if (!fact || view.phase !== 'playing' || !view.myRole) return { kind: 'plain' }
  const isMark = Object.values(view.work.jobs).some((job) => job.markId === fact.subject)
  if (!isMark || !canSeeNow(view, factId)) return { kind: 'plain' }
  const subjectName = getPerson(fact.subject)?.name.split(' ')[0] ?? 'the mark'
  const list = view.work.dossiers[fact.subject] ?? []
  const entry = list.find((e) => e.factId === factId && !e.deletedBy)
  if (entry) return { kind: 'filed', subject: fact.subject, subjectName, entry }
  // Deleted entries count towards the cap too (see addEntry in jobs/work.ts).
  if (list.length >= MAX_ENTRIES_PER_MARK)
    return { kind: 'full', subject: fact.subject, subjectName }
  return { kind: 'fileable', subject: fact.subject, subjectName }
}

function canSeeNow(view: GameView, factId: FactId): boolean {
  const fact = getFact(factId)
  if (!fact) return false
  const tiers = accessForRole(view.myRole).filter((a) => a !== 'friends')
  if (canSeeFact(fact, tiers) || factsOnPosts(view.instabrag.posts).has(factId)) return true
  if (factsOnFakebookPosts(view.fakebook.posts).has(factId)) return true
  return Object.values(view.creepcheck.records).some((r) =>
    r.rows.some((row) => row.value.some((p) => typeof p !== 'string' && p.fact === factId))
  )
}

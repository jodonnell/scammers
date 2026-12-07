// The HR complaint a player is putting together (chunk 4.4), and what each piece of evidence
// looks like on the page. The draft is the player's own, in this browser only (localStorage, so
// a "Use as evidence" click in a GeeMale tab shows up in the SalesFarce tab): the host only ever
// sees the finished complaint, and checks it all again. Drafts are kept per game and player
// (draftOwner); a draft from an earlier game is thrown away when a new one is opened.
//
// Everything here reads the player's view: the evidence on offer is exactly what they can see.

import { useEffect, useSyncExternalStore } from 'react'
import { MAX_EVIDENCE, type EvidenceRef } from '../../game/accusations'
import { formatGameStamp } from '../../game/clock'
import { formatAmount } from '../../game/jobs'
import { personalize } from '../../game/mail'
import type { PeekEntry } from '../../game/peeks'
import type { GameView } from '../../game/state'
import { fieldLabel, getPage, getPerson } from '../../world'

// ---- The draft ----

const KEY = 'scammers:hr-evidence:'

/** Whose draft: this game's id and the player's. */
export function draftOwner(gameId: string, selfId: string | null): string | null {
  return gameId && selfId ? `${gameId}:${selfId}` : null
}

/** Throws away drafts left over from other games. */
function pruneDrafts(gameId: string) {
  try {
    const stale: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(KEY) && !key.startsWith(`${KEY}${gameId}:`)) stale.push(key)
    }
    for (const key of stale) localStorage.removeItem(key)
  } catch {
    // No storage: nothing to prune.
  }
}
const listeners = new Set<() => void>()
const cache = new Map<string, { raw: string | null; refs: EvidenceRef[] }>()

function read(owner: string): EvidenceRef[] {
  let raw: string | null
  try {
    raw = localStorage.getItem(KEY + owner)
  } catch {
    raw = null
  }
  const hit = cache.get(owner)
  if (hit && hit.raw === raw) return hit.refs
  let refs: EvidenceRef[] = []
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) {
      refs = parsed.filter(
        (r): r is EvidenceRef =>
          !!r && typeof r === 'object' && typeof r.kind === 'string' && typeof r.id === 'string'
      )
    }
  } catch {
    refs = []
  }
  cache.set(owner, { raw, refs })
  return refs
}

function write(owner: string, refs: EvidenceRef[]) {
  try {
    localStorage.setItem(KEY + owner, JSON.stringify(refs))
  } catch {
    // Private mode or full storage: the draft just won't survive a reload.
  }
  for (const l of listeners) l()
}

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  // Other tabs of this browser (a "Use as evidence" click in GeeMale, say).
  window.addEventListener('storage', onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}

const sameRef = (a: EvidenceRef, b: EvidenceRef) => a.kind === b.kind && a.id === b.id

/** The evidence this player has set aside for a complaint in this game (owner: draftOwner). */
export function useEvidenceDraft(owner: string | null): EvidenceRef[] {
  const gameId = owner?.split(':')[0] ?? ''
  useEffect(() => {
    if (gameId) pruneDrafts(gameId)
  }, [gameId])
  return useSyncExternalStore(subscribe, () => (owner ? read(owner) : NONE))
}
const NONE: EvidenceRef[] = []

export function inDraft(refs: readonly EvidenceRef[], ref: EvidenceRef): boolean {
  return refs.some((r) => sameRef(r, ref))
}

/** Adds a piece of evidence (false if it's full or already there). */
export function addEvidence(owner: string, ref: EvidenceRef): boolean {
  const refs = read(owner)
  if (inDraft(refs, ref) || refs.length >= MAX_EVIDENCE) return false
  write(owner, [...refs, ref])
  return true
}

export function removeEvidence(owner: string, ref: EvidenceRef) {
  write(
    owner,
    read(owner).filter((r) => !sameRef(r, ref))
  )
}

export function clearEvidence(owner: string) {
  write(owner, [])
}

// ---- What evidence looks like ----

export interface EvidenceItem {
  ref: EvidenceRef
  /** "Email", "Message", "Deposit", "Peek", "Dossier entry". */
  kind: string
  /** One line saying what it is. */
  text: string
  /** The job it's about, if it says. */
  jobId?: string
}

type Name = (playerId: string) => string

function clip(s: string, max = 90): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

/** Describes a piece of evidence from the viewer's own view, or null if they can't see it. */
export function describeEvidence(
  view: GameView,
  ref: EvidenceRef,
  name: Name
): EvidenceItem | null {
  switch (ref.kind) {
    case 'email': {
      const found = view.mail.emails.find((x) => x.id === ref.id)
      const e = found && personalize(found, name)
      if (e) {
        return {
          ref,
          kind: 'Email',
          text: `“${clip(e.subject, 70)}” from ${e.from.name}, ${formatGameStamp(e.at, view.work.now)}`,
          ...(e.jobId ? { jobId: e.jobId } : {}),
        }
      }
      const gap = view.mail.deleted.find((d) => d.id === ref.id)
      if (!gap) return null
      return {
        ref,
        kind: 'Deleted email',
        text: `An email from ${formatGameStamp(gap.at, view.work.now)}, deleted by ${name(gap.deletedBy)} at ${formatGameStamp(gap.deletedAt, view.work.now)}`,
      }
    }
    case 'message': {
      for (const job of Object.values(view.work.jobs)) {
        const m = job.messages.find((x) => x.id === ref.id)
        if (!m) continue
        const who =
          m.from === 'mark'
            ? (getPerson(job.markId)?.name ?? 'The mark')
            : `${getPerson(job.personaId)?.name ?? 'Us'} (sent by ${name(m.sentBy ?? '')})`
        return {
          ref,
          kind: 'Message',
          text: `${who}, ${formatGameStamp(m.at, view.work.now)}: “${clip(m.text)}”`,
          jobId: job.id,
        }
      }
      // A message the view no longer carries in full (an old email thread): still on record.
      const jobId = ref.id.split(':')[0] ?? ''
      const job = view.work.jobs[jobId]
      if (!job) return null
      return {
        ref,
        kind: 'Message',
        text: `An older message in the ${getPerson(job.markId)?.name ?? 'mark'} thread`,
        jobId,
      }
    }
    case 'tx': {
      const t = view.bank.transactions.find((x) => x.id === ref.id)
      if (!t || t.kind !== 'deposit' || !t.by) return null
      const job = t.jobId ? view.work.jobs[t.jobId] : undefined
      const forWho = job ? `, for ${getPerson(job.markId)?.name ?? 'a mark'}` : ''
      return {
        ref,
        kind: 'Deposit',
        text: `${name(t.by)} moved ${formatAmount(t.amount)} to Operation at ${formatGameStamp(t.at, view.work.now)}${forWho}${t.memo ? ` (“${clip(t.memo, 40)}”)` : ''}`,
        ...(t.jobId ? { jobId: t.jobId } : {}),
      }
    }
    case 'peek': {
      const p = view.peeks.log.find((x) => x.id === ref.id)
      return p
        ? { ref, kind: 'Free peek', text: peekText(view, p, name), ...peekJob(view, p) }
        : null
    }
    case 'entry': {
      for (const [subject, list] of Object.entries(view.work.dossiers)) {
        const e = list.find((x) => x.id === ref.id)
        if (!e) continue
        const how = e.deletedBy
          ? `deleted by ${name(e.deletedBy)}`
          : e.editedBy
            ? `edited by ${name(e.editedBy)}`
            : `${e.source} by ${name(e.filedBy)}`
        const job = Object.values(view.work.jobs).find((j) => j.markId === subject)
        return {
          ref,
          kind: 'Dossier entry',
          text: `${getPerson(subject)?.name ?? subject}, ${fieldLabel(e.field)}: “${clip(e.value, 50)}” (${how})`,
          ...(job ? { jobId: job.id } : {}),
        }
      }
      return null
    }
  }
}

function peekJob(view: GameView, p: PeekEntry): { jobId?: string } {
  if (p.tool === 'bank') return { jobId: p.jobId }
  const job = Object.values(view.work.jobs).find((j) => j.markId === p.personId)
  return job ? { jobId: job.id } : {}
}

function peekText(view: GameView, p: PeekEntry, name: Name): string {
  const when = formatGameStamp(p.at, view.work.now)
  switch (p.tool) {
    case 'bank': {
      const job = view.work.jobs[p.jobId]
      const mark = job ? (getPerson(job.markId)?.name ?? 'a mark') : 'a closed file'
      const found = p.found
        ? p.found.length
          ? `: ${p.found.map((f) => formatAmount(f.amount)).join(' + ')}`
          : ': nothing'
        : ''
      return `${name(p.by)} looked at what ${mark} paid ${name(p.target)}, ${when}${found}`
    }
    case 'creepcheck':
      return `${name(p.by)} looked at ${getPerson(p.personId)?.name ?? 'someone'}’s ${p.field} on CreepCheck, ${when}`
    case 'instabrag': {
      const post = p.postId ? getPage(p.postId) : undefined
      const who = getPerson(p.personId)?.name ?? 'someone'
      return post
        ? `${name(p.by)} looked at a friends-only post of ${who}’s, ${when}`
        : `${name(p.by)} looked at ${who}’s friends-only posts and saw nothing new, ${when}`
    }
    case 'fakebook': {
      const who = getPerson(p.personId)?.name ?? 'someone'
      return p.postId
        ? `${name(p.by)} looked at a friends-only Fakebook post on ${who}’s timeline, ${when}`
        : `${name(p.by)} looked at ${who}’s friends-only Fakebook posts and saw nothing new, ${when}`
    }
  }
}

/**
 * Everything the player could cite about a job, from their own view, newest first per kind:
 * the job's thread, emails about it (and every deletion gap), the partner's deposits for it, the
 * player's own peeks, and the mark's dossier.
 */
export function evidenceFor(
  view: GameView,
  jobId: string,
  selfId: string,
  partnerId: string | null,
  name: Name
): { title: string; items: EvidenceItem[] }[] {
  const job = view.work.jobs[jobId]
  if (!job) return []
  const describe = (ref: EvidenceRef) => describeEvidence(view, ref, name)
  const some = (items: (EvidenceItem | null)[]) =>
    items.filter((x): x is EvidenceItem => !!x).reverse()
  const groups = [
    {
      title: 'Messages in the thread',
      items: some(job.messages.map((m) => describe({ kind: 'message', id: m.id }))),
    },
    {
      title: 'Emails',
      items: some([
        ...view.mail.emails
          .filter((e) => e.kind !== 'lead' && e.kind !== 'hr' && (e.jobId === jobId || !e.jobId))
          .map((e) => describe({ kind: 'email', id: e.id })),
        ...view.mail.deleted.map((d) => describe({ kind: 'email', id: d.id })),
      ]),
    },
    {
      title: 'Deposits into Operation',
      items: some(
        view.bank.transactions
          .filter((t) => t.kind === 'deposit' && t.by === partnerId)
          .map((t) => describe({ kind: 'tx', id: t.id }))
      ),
    },
    {
      title: 'Your free peeks',
      items: some(
        view.peeks.log
          .slice()
          .reverse()
          .filter((p) => p.by === selfId && p.id)
          .map((p) => describe({ kind: 'peek', id: p.id! }))
      ),
    },
    {
      title: 'Dossier entries',
      items: some(
        (view.work.dossiers[job.markId] ?? []).map((e) => describe({ kind: 'entry', id: e.id }))
      ),
    },
  ]
  return groups.filter((g) => g.items.length)
}

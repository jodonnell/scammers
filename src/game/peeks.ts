// Free peeks (chunk 3.3): each player gets a few looks a day into their partner's tool, without
// asking the partner. Player B (no paid seat) peeks one locked row of a CreepCheck report;
// Player A (no burner phone) peeks one friends-only InstaBrag or Fakebook post (chunk 5.2: the
// personas' accounts on both sites are B's tool). Either can also peek into the
// partner's Wells Fargone account (chunk 4.3): what one job's mark (or anyone else) paid into it
// so far, the skimming check. A peek is permanent for the game and only ever reveals to the
// player who spent it.
//
// Reveals flow through the same per-player structures as the tools themselves: CreepCheck's
// paid-row reveal list (paidRevealFor) and the player's InstaBrag posts (viewInstaBrag), both
// built on the host. The log is shared by both players with a role: the peeker sees what they
// spent, and the account's owner sees who looked at what (the trust theme: a partner who knows
// your peeks are spent has room to lie).

import {
  creepCheckFreeRecord,
  getPage,
  instaBragProfile,
  type FakebookPostPage,
  type InstaBragPostPage,
  type PersonId,
} from '../world'
import type { BankState, Transaction } from './bank'
import { isLockedField, peekedRowIds } from './creepcheck/records'
import {
  fakebookFriendsPostsFor,
  fakebookPersonas,
  fakebookSessionOf,
  hasFakebookProfile,
} from './fakebook'
import {
  friendsPostsFor,
  personaLocked,
  sessionOf,
  switchablePersonas,
  type InstaBragHost,
} from './instabrag'

/** Peeks per player per workday. Until the workday loop (5.1), the whole game is one day. */
export const PEEKS_PER_DAY = 3

/** What a bank peek showed: one deposit into the partner's account. */
export interface BankPeekRow {
  at: number
  amount: number
  /** The bank's description ("Incoming wire from DEREK POLLARD", "PocketPigeon from…"). */
  memo: string
}

export type PeekEntry =
  | {
      tool: 'bank'
      /** `pk<n>`: for the cheat ledger's evidence. */
      id?: string
      by: string
      /** Whose personal account. */
      target: string
      jobId: string
      at: number
      /**
       * Money into that account from this job, as it stood at the peek. Only the peeker and the
       * account's owner get this in their view.
       */
      found?: BankPeekRow[]
    }
  | {
      tool: 'creepcheck'
      id?: string
      /** The player who peeked. */
      by: string
      personId: PersonId
      /** The locked teaser row's label ("Salary estimate"). */
      field: string
      at: number
    }
  | {
      tool: 'instabrag'
      id?: string
      by: string
      /** Whose profile they peeked at. */
      personId: PersonId
      /** The friends-only post it revealed, or null: nothing the personas can see (still spent). */
      postId: string | null
      at: number
    }
  | {
      /** Like an InstaBrag peek, on a Fakebook profile (chunk 5.2). */
      tool: 'fakebook'
      id?: string
      by: string
      personId: PersonId
      postId: string | null
      at: number
    }

export interface PeekState {
  /**
   * Peeks spent today, per player. 5.1's workday loop resets this each morning; the log (and
   * what it revealed) stays for the whole game.
   */
  used: Record<string, number>
  /** Every peek, in order. */
  log: PeekEntry[]
}

export const emptyPeeks: PeekState = { used: {}, log: [] }

/**
 * `used`: how many peeks the player had spent when they clicked. The host only spends one if
 * that still matches, so a double click (or the same click from two tabs) costs one peek.
 */
export type PeekAction =
  | { type: 'peek'; tool: 'creepcheck'; personId: PersonId; field: string; used: number }
  /** The newest friends-only post on this profile that the player can't see yet. */
  | { type: 'peek'; tool: 'instabrag'; personId: PersonId; used: number }
  /** The same, on a Fakebook profile. */
  | { type: 'peek'; tool: 'fakebook'; personId: PersonId; used: number }
  /** What one job has paid into the partner's personal account so far. */
  | { type: 'peek'; tool: 'bank'; jobId: string; used: number }

export interface PeeksView {
  perDay: number
  /** This player's peeks left today. */
  left: number
  /** This player's peeks spent today: what a peek action must echo back (PeekAction.used). */
  used: number
  /**
   * Which tool this player can peek into (their partner's), or null (no role). `instabrag` means
   * the personas' accounts: friends-only posts on InstaBrag and Fakebook.
   */
  into: 'creepcheck' | 'instabrag' | null
  /** Every peek by either player, newest first. Empty for a player without a role. */
  log: PeekEntry[]
}

export function peeksLeft(peeks: PeekState, playerId: string): number {
  return Math.max(0, PEEKS_PER_DAY - (peeks.used[playerId] ?? 0))
}

/** What the host knows about a player and the world, for validating a peek. */
export interface PeekHost {
  /** The player holds the paid CreepCheck seat (so CreepCheck isn't a partner's tool). */
  paidSeat: boolean
  /** The player holds the personas' burner phone (so InstaBrag's friends tier is theirs). */
  burnerPhone: boolean
  ib: Pick<InstaBragHost, 'instabrag' | 'work' | 'fakebook'>
  now: number
  /** For bank peeks: the bank, and the partner whose account a peek looks into (if any). */
  bank?: BankState
  partner?: string | null
}

/** Money into `playerId`'s personal account from one job (mark payments, side money, sales). */
export function bankPeekTxs(bank: BankState, playerId: string, jobId: string): Transaction[] {
  return bank.transactions.filter(
    (t) =>
      (t.kind === 'payment' || t.kind === 'sale') &&
      t.to.kind === 'wallet' &&
      t.to.playerId === playerId &&
      t.jobId === jobId
  )
}

/** Row ids a player's CreepCheck peeks unlocked (for paidRevealFor). */
export function peekedPaidRows(peeks: PeekState, playerId: string): string[] {
  return peeks.log.flatMap((p) =>
    p.tool === 'creepcheck' && p.by === playerId ? peekedRowIds(p.personId, p.field) : []
  )
}

/** Friends-only posts a player's InstaBrag peeks revealed, by id. */
export function peekedPostIds(peeks: PeekState, playerId: string): string[] {
  return peeks.log.flatMap((p) =>
    p.tool === 'instabrag' && p.by === playerId && p.postId ? [p.postId] : []
  )
}

/** Friends-only posts a player's peeks revealed (world pages, newest first). */
export function peekedPosts(peeks: PeekState, playerId: string): InstaBragPostPage[] {
  return peekedPostIds(peeks, playerId)
    .map((id) => getPage(id))
    .filter((p): p is InstaBragPostPage => p?.kind === 'instabragPost' && p.access === 'friends')
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
}

/** Friends-only Fakebook posts a player's peeks revealed (world pages, newest first). */
export function peekedFakebookPosts(peeks: PeekState, playerId: string): FakebookPostPage[] {
  return peeks.log
    .flatMap((p) => (p.tool === 'fakebook' && p.by === playerId && p.postId ? [p.postId] : []))
    .map((id) => getPage(id))
    .filter((p): p is FakebookPostPage => p?.kind === 'fakebookPost' && p.access === 'friends')
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
}

/**
 * Friends-only posts on `ownerId`'s Fakebook timeline that some persona someone can still log
 * into sees right now (so Derek's show nothing before he accepts Mila's request).
 */
function fakebookPostsThroughPersonas(ib: PeekHost['ib'], ownerId: PersonId): FakebookPostPage[] {
  const seen = new Map<string, FakebookPostPage>()
  for (const persona of fakebookPersonas()) {
    if (personaLocked(ib, persona.id)) continue
    for (const post of fakebookFriendsPostsFor(ib.fakebook, persona.id)) {
      if ((post.wallId ?? post.authorId) === ownerId) seen.set(post.id, post)
    }
  }
  return [...seen.values()].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
}

/**
 * Friends-only posts by `authorId` that the partner's tool shows right now: what any persona
 * someone can still log into sees. A peek looks through the personas, so a mark who hasn't
 * followed a persona back shows nothing yet.
 */
function postsThroughPersonas(ib: PeekHost['ib'], authorId: PersonId): InstaBragPostPage[] {
  const seen = new Map<string, InstaBragPostPage>()
  for (const persona of switchablePersonas()) {
    if (personaLocked(ib, persona.id)) continue
    for (const post of friendsPostsFor(ib.instabrag, persona.id)) {
      if (post.authorId === authorId) seen.set(post.id, post)
    }
  }
  return [...seen.values()].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
}

/** Friends-only posts this player sees already: their own session, and earlier peeks. */
function postsAlreadySeen(peeks: PeekState, host: PeekHost, playerId: string): Set<string> {
  const as = sessionOf(host.ib, playerId)
  const session = as ? friendsPostsFor(host.ib.instabrag, as).map((p) => p.id) : []
  return new Set([...session, ...peekedPostIds(peeks, playerId)])
}

/**
 * Spends a peek, if it's valid. Runs on the host: guest actions arrive over the network, so the
 * caller has already checked the game is playing and the player has a role.
 */
export function reducePeek(
  peeks: PeekState,
  action: PeekAction,
  playerId: string,
  host: PeekHost
): PeekState {
  if (peeksLeft(peeks, playerId) <= 0) return peeks
  if (action?.used !== (peeks.used[playerId] ?? 0)) return peeks
  const spend = (entry: PeekEntry): PeekState => ({
    used: { ...peeks.used, [playerId]: (peeks.used[playerId] ?? 0) + 1 },
    log: [...peeks.log, { ...entry, id: `pk${peeks.log.length + 1}` }],
  })

  if (action?.tool === 'bank') {
    const { jobId } = action
    const { bank, partner } = host
    if (!bank || !partner || partner === playerId) return peeks
    if (typeof jobId !== 'string' || !Object.hasOwn(host.ib.work.jobs, jobId)) return peeks
    const found = bankPeekTxs(bank, partner, jobId).map((t) => ({
      at: t.at,
      amount: t.amount,
      memo: t.memo,
    }))
    return spend({ tool: 'bank', by: playerId, target: partner, jobId, at: host.now, found })
  }

  const { personId } = action ?? {}
  if (typeof personId !== 'string') return peeks

  if (action.tool === 'creepcheck') {
    if (host.paidSeat) return peeks // it's their own tool
    const { field } = action
    if (!isLockedField(field)) return peeks
    // Any person with a free record (whose teaser shows this locked row), paid record or not:
    // the peek is spent either way, so peeking can't probe who has a paid report for free.
    if (!creepCheckFreeRecord(personId)?.locked?.includes(field)) return peeks
    const already = peeks.log.some(
      (p) =>
        p.tool === 'creepcheck' && p.by === playerId && p.personId === personId && p.field === field
    )
    if (already) return peeks
    return spend({ tool: 'creepcheck', by: playerId, personId, field, at: host.now })
  }

  if (action.tool === 'instabrag') {
    if (host.burnerPhone) return peeks // it's their own tool
    if (!instaBragProfile(personId)) return peeks
    const seen = postsAlreadySeen(peeks, host, playerId)
    const visible = postsThroughPersonas(host.ib, personId)
    // The profile: the newest post the personas can see that this player can't yet. Spent even
    // when there's none, so the button never says for free whether friends-only posts exist.
    const next = visible.find((p) => !seen.has(p.id))
    return spend({
      tool: 'instabrag',
      by: playerId,
      personId,
      postId: next?.id ?? null,
      at: host.now,
    })
  }
  if (action.tool === 'fakebook') {
    if (host.burnerPhone) return peeks // it's their own tool
    if (!hasFakebookProfile(personId)) return peeks
    const as = fakebookSessionOf(host.ib, playerId)
    const seen = new Set([
      ...(as ? fakebookFriendsPostsFor(host.ib.fakebook, as).map((p) => p.id) : []),
      ...peekedFakebookPosts(peeks, playerId).map((p) => p.id),
    ])
    // The timeline's newest friends-only post the personas see and this player doesn't.
    const next = fakebookPostsThroughPersonas(host.ib, personId).find((p) => !seen.has(p.id))
    return spend({
      tool: 'fakebook',
      by: playerId,
      personId,
      postId: next?.id ?? null,
      at: host.now,
    })
  }
  return peeks
}

/** One player's peeks: their count, and the shared log (both role players see every peek). */
export function viewPeeks(
  peeks: PeekState,
  playerId: string,
  host: Pick<PeekHost, 'paidSeat' | 'burnerPhone'> & { hasRole: boolean }
): PeeksView {
  if (!host.hasRole) return { perDay: PEEKS_PER_DAY, left: 0, used: 0, into: null, log: [] }
  const into = !host.paidSeat ? 'creepcheck' : !host.burnerPhone ? 'instabrag' : null
  return {
    perDay: PEEKS_PER_DAY,
    left: into ? peeksLeft(peeks, playerId) : 0,
    used: peeks.used[playerId] ?? 0,
    into,
    // A bank peek's findings are the partner's private money: only the peeker and the owner.
    log: [...peeks.log]
      .reverse()
      .map((p) =>
        p.tool === 'bank' && p.by !== playerId && p.target !== playerId
          ? { ...p, found: undefined }
          : p
      ),
  }
}

// The Fakebook slice of game state (chunk 5.2): who's browsing Fakebook as which persona, and
// which marks accepted a persona's friend request during play. Same rules as InstaBrag
// (src/game/instabrag), on Fakebook's own friend graph (Person.fakebookFriends):
//
// - Sessions are per player and per site: switching user on Fakebook doesn't touch InstaBrag.
// - Player B logs in for free (the burner phone). Anyone else logging into a persona raises her
//   one suspicious-login meter, the same one InstaBrag's logins raise; a lock locks both sites.
// - A friends-only post shows to a player logged in as a persona who owns the timeline it's on
//   or is a Fakebook friend of its owner (no friend-of-friend), or one they peeked. It reaches the
//   page only through GameView.fakebook.posts, built here on the host.
// - A mark accepts the persona's friend request when his first DM lands, like InstaBrag's
//   follow-back, with a notification in the shared inbox.

import {
  fakebookAllPosts,
  fakebookProfile,
  fakebookWallOf,
  factIdsOnPage,
  getFact,
  getPerson,
  PEOPLE,
  type FactId,
  type FakebookPostPage,
  type Person,
  type PersonId,
  type Text,
} from '../../world'
import { LOGIN_TUNING, loginFromNewDevice, personaLocked, type InstaBragHost } from '../instabrag'
import { getJobDef } from '../jobs'
import { addEmail, type NewEmail } from '../mail'

export interface FakebookState {
  /** playerId → the persona they're browsing Fakebook as. Absent: logged out. */
  sessions: Record<string, PersonId>
  /** Marks who accepted a persona's friend request during play. */
  friends: { personaId: PersonId; markId: PersonId; at: number }[]
}

export const emptyFakebook: FakebookState = { sessions: {}, friends: [] }

export type FakebookAction =
  /** Switch account: log in as a persona, or `null` to log out. */
  { type: 'fakebookSwitch'; personaId: PersonId | null }

export const FAKEBOOK_ACTIONS = new Set(['fakebookSwitch'])

export interface FakebookView {
  /** The persona this player is browsing Fakebook as, or null. */
  as: PersonId | null
  /** True if this player's logins look like a new device (not the burner phone). */
  unrecognized: boolean
  /** While logged in from a new device: how worried Fakebook sounds (never the meter itself). */
  warning: 'newDevice' | 'unusual' | null
  /**
   * Friends-only posts the current session shows, plus any this player peeked, newest first,
   * with fact references carrying their display text. Never filled from the bundled world data.
   */
  posts: FakebookPostPage[]
  /** Friend lists of the persona and of profiles she's friends with (friends-only on Fakebook). */
  friendLists: Record<PersonId, PersonId[]>
}

// ---- Personas and friends ----

/** Personas with a Fakebook account: what the account switcher lists. */
export function fakebookPersonas(): Person[] {
  return PEOPLE.filter((p) => p.kind === 'persona' && !!p.handles.fakebook)
}

function isFakebookPersona(personId: unknown): personId is PersonId {
  return typeof personId === 'string' && fakebookPersonas().some((p) => p.id === personId)
}

/** True if two people are Fakebook friends: in the world data (either way), or accepted in play. */
export function areFakebookFriends(fb: FakebookState, a: PersonId, b: PersonId): boolean {
  if (getPerson(a)?.fakebookFriends?.includes(b) || getPerson(b)?.fakebookFriends?.includes(a)) {
    return true
  }
  return fb.friends.some(
    (f) => (f.personaId === a && f.markId === b) || (f.personaId === b && f.markId === a)
  )
}

/** Everyone a person is Fakebook friends with, in world order. */
export function fakebookFriendsOf(fb: FakebookState, personId: PersonId): PersonId[] {
  return PEOPLE.filter((p) => p.id !== personId && areFakebookFriends(fb, personId, p.id)).map(
    (p) => p.id
  )
}

type SessionHost = Pick<InstaBragHost, 'instabrag' | 'work' | 'fakebook'>

/** The persona a player is browsing Fakebook as right now, or null. */
export function fakebookSessionOf(host: SessionHost, playerId: string): PersonId | null {
  const id = host.fakebook.sessions[playerId]
  return id && !personaLocked(host, id) ? id : null
}

/** World friends-only posts a persona can see: on her timeline, or on a friend's. Newest first. */
export function fakebookFriendsPostsFor(
  fb: FakebookState,
  personaId: PersonId
): FakebookPostPage[] {
  return fakebookAllPosts().filter((p) => {
    if (p.access !== 'friends') return false
    const wall = fakebookWallOf(p)
    return wall === personaId || areFakebookFriends(fb, personaId, wall)
  })
}

/** Facts on these Fakebook posts. */
export function factsOnFakebookPosts(posts: readonly FakebookPostPage[]): Set<FactId> {
  return new Set(posts.flatMap((p) => factIdsOnPage(p)))
}

/** Facts the player's current Fakebook session shows on friends-only posts. Host side. */
export function fakebookSessionFacts(host: SessionHost, playerId: string): Set<FactId> {
  const as = fakebookSessionOf(host, playerId)
  return as ? factsOnFakebookPosts(fakebookFriendsPostsFor(host.fakebook, as)) : new Set()
}

// ---- Actions ----

/**
 * Switch account. Validated here: guest actions arrive over the network. Logging into a persona
 * from an unrecognized device raises her (shared) meter and may lock her on the spot.
 */
export function reduceFakebook(
  host: InstaBragHost,
  action: FakebookAction,
  playerId: string
): InstaBragHost {
  if (action?.type !== 'fakebookSwitch') return host
  const { personaId } = action
  const fb = host.fakebook
  if (personaId === null) {
    if (!Object.hasOwn(fb.sessions, playerId)) return host
    const sessions = { ...fb.sessions }
    delete sessions[playerId]
    return { ...host, fakebook: { ...fb, sessions } }
  }
  const current = fakebookSessionOf(host, playerId)
  if (!isFakebookPersona(personaId) || personaId === current || personaLocked(host, personaId)) {
    return host
  }
  const next = { ...host, fakebook: { ...fb, sessions: { ...fb.sessions, [playerId]: personaId } } }
  if (host.recognized(playerId)) return next
  return loginFromNewDevice(next, personaId, 'fakebook')
}

// ---- Time ----

/** A mark accepts the persona's friend request once he's written to her (like the follow-back). */
export function tickFakebook(host: InstaBragHost): InstaBragHost {
  let { fakebook, mail } = host
  for (const job of Object.values(host.work.jobs)) {
    const def = getJobDef(job.defId)
    if (!def || def.channel === 'email') continue
    const persona = getPerson(def.personaId)
    const mark = getPerson(def.markId)
    if (!persona?.handles.fakebook || !mark?.handles.fakebook) continue
    if (!job.thread.messages.some((m) => m.from === 'mark')) continue
    if (fakebook.friends.some((f) => f.personaId === persona.id && f.markId === mark.id)) continue
    fakebook = {
      ...fakebook,
      friends: [...fakebook.friends, { personaId: persona.id, markId: mark.id, at: host.work.now }],
    }
    mail = addEmail(mail, acceptedEmail(mark, persona), host.work.now)
  }
  return fakebook === host.fakebook ? host : { ...host, fakebook, mail }
}

// ---- Views ----

function resolve(text: Text): Text {
  return text.map((part) =>
    typeof part === 'string'
      ? part
      : { fact: part.fact, text: part.text ?? getFact(part.fact)?.display ?? '' }
  )
}

function postView(post: FakebookPostPage): FakebookPostPage {
  return {
    ...post,
    text: resolve(post.text),
    comments: post.comments.map((c) => ({ ...c, text: resolve(c.text) })),
  }
}

/**
 * One player's Fakebook. Friends-only content comes only from their own session, plus the single
 * posts their free peeks revealed (`peeked`).
 */
export function viewFakebook(
  host: InstaBragHost,
  playerId: string,
  peeked: readonly FakebookPostPage[] = []
): FakebookView {
  const fb = host.fakebook
  const as = fakebookSessionOf(host, playerId)
  const unrecognized = !host.recognized(playerId)
  const session = as ? fakebookFriendsPostsFor(fb, as) : []
  const extra = peeked.filter((p) => !session.some((s) => s.id === p.id))
  const posts = [...session, ...extra]
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .map(postView)
  const friendLists: Record<PersonId, PersonId[]> = {}
  if (as) {
    for (const id of [as, ...fakebookFriendsOf(fb, as)]) friendLists[id] = fakebookFriendsOf(fb, id)
  }
  let warning: FakebookView['warning'] = null
  if (as && unrecognized) {
    const value = host.instabrag.meters[as] ?? 0
    warning =
      value >= LOGIN_TUNING.warnAt[LOGIN_TUNING.warnAt.length - 1]! ? 'unusual' : 'newDevice'
  }
  return { as, unrecognized, warning, posts, friendLists }
}

/** True if this person has a Fakebook profile (a peek target). */
export function hasFakebookProfile(personId: PersonId): boolean {
  return !!fakebookProfile(personId)
}

// ---- Emails ----

const FAKEBOOK_FROM = { name: 'Fakebook', address: 'notification@fakebook.example' }

function acceptedEmail(mark: Person, persona: Person): NewEmail {
  const markFirst = mark.name.split(' ')[0]
  const personaFirst = persona.name.split(' ')[0]
  const count = fakebookProfile(mark.id)?.friendCount ?? 0
  return {
    kind: 'social',
    from: FAKEBOOK_FROM,
    subject: `${mark.name} accepted ${persona.name}’s friend request on Fakebook`,
    body: [
      `Hi ${personaFirst},\n\n`,
      `${mark.name} accepted your friend request. You can now see his friends-only posts, his friend list, and every birthday message his mother has ever left on his wall.\n\n`,
      `${markFirst} has ${count} friends. You and ${markFirst} have 1 mutual friend. Say hi! Or just read everything quietly. Most people do.\n\n`,
      `— Fakebook\nSwitch account to ${personaFirst} on Fakebook to see his timeline.`,
    ],
    links: [
      { label: `See ${markFirst}’s timeline`, route: ['fakebook', 'u', mark.handles.fakebook!] },
    ],
  }
}

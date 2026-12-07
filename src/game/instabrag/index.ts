// The InstaBrag slice of game state (chunk 3.2): who's browsing as which persona ("switch
// user"), which marks have followed a persona back, and the per-persona suspicious-login meter.
//
// Friends-only posts reach a player only through their view (GameView.instabrag.posts), built
// here on the host from the player's current session, like CreepCheck's paid records. A
// friends-only post shows to a player logged in as a persona who is friends with its author:
// friends in the world data (Person.friends), or a mark who followed the persona back during
// play. Player B logs in for free (the burner phone); anyone else raises the persona's meter, and
// at the top the persona is locked for good, ending her jobs. The meter never leaves the host.

import {
  factIdsOnPage,
  getFact,
  getPerson,
  instaBragAllPosts,
  PEOPLE,
  type FactId,
  type InstaBragPostPage,
  type Person,
  type PersonId,
  type Text,
} from '../../world'
import { getJobDef, lockPersonaJobs, type WorkState } from '../jobs'
import { addEmail, type MailState, type NewEmail } from '../mail'
import { LOGIN_TUNING } from './tuning'

export { LOGIN_TUNING } from './tuning'

export interface InstaBragState {
  /** playerId → the persona they're browsing as. Absent: logged out (the public side). */
  sessions: Record<string, PersonId>
  /** Suspicious-login meter per persona, 0..LOGIN_TUNING.max. Host only, never in a view. */
  meters: Record<PersonId, number>
  /** How many security warnings each persona has had emailed (re-armed as the meter drains). */
  warned: Record<PersonId, number>
  /** Personas locked for suspicious logins. Public: both players see the locked notice. */
  locked: PersonId[]
  /** Marks who followed a persona back during play (friends from then on). */
  follows: { personaId: PersonId; markId: PersonId; at: number }[]
}

export const emptyInstaBrag: InstaBragState = {
  sessions: {},
  meters: {},
  warned: {},
  locked: [],
  follows: [],
}

export type InstaBragAction =
  /** Switch user: log in as a persona, or `null` to log out (the public side). */
  { type: 'instabragSwitch'; personaId: PersonId | null }

export const INSTABRAG_ACTIONS = new Set(['instabragSwitch'])

/** What one player sees of InstaBrag beyond the public pages. */
export interface InstaBragView {
  /** The persona this player is browsing as, or null (logged out, or she got locked). */
  as: PersonId | null
  /**
   * True if this player's logins come from an unrecognized device (not the burner phone), so
   * switching into a persona raises its suspicious-login meter.
   */
  unrecognized: boolean
  /**
   * While logged in from an unrecognized device: how worried InstaBrag sounds. Vague on purpose:
   * the meter itself never leaves the host.
   */
  warning: 'newDevice' | 'unusual' | null
  /** Personas locked for suspicious logins. */
  locked: PersonId[]
  /**
   * Friends-only posts the current session shows, plus any this player peeked, newest first,
   * with fact references carrying their display text. Never filled from the bundled world data.
   */
  posts: InstaBragPostPage[]
  /** Friend lists (friends-only profile bits) of profiles the current session is friends with. */
  friendLists: Record<PersonId, PersonId[]>
}

/** The state InstaBrag's host logic reads and writes: a slice of GameState. */
export interface InstaBragHost {
  /** playerId → whether their logins are recognized (they hold the personas' burner phone). */
  recognized: (playerId: string) => boolean
  instabrag: InstaBragState
  work: WorkState
  mail: MailState
}

// ---- Personas and friends ----

/** Personas with an InstaBrag account: what switch user lists. Email-only aliases have none. */
export function switchablePersonas(): Person[] {
  return PEOPLE.filter((p) => p.kind === 'persona' && !!p.handles.instabrag)
}

function isSwitchable(personId: unknown): personId is PersonId {
  return typeof personId === 'string' && switchablePersonas().some((p) => p.id === personId)
}

/** True if two people are InstaBrag friends: in the world data (either way), or by a follow-back. */
export function areFriends(ib: InstaBragState, a: PersonId, b: PersonId): boolean {
  if (getPerson(a)?.friends?.includes(b) || getPerson(b)?.friends?.includes(a)) return true
  return ib.follows.some(
    (f) => (f.personaId === a && f.markId === b) || (f.personaId === b && f.markId === a)
  )
}

/** Everyone a person is friends with, in world order. */
export function friendsOf(ib: InstaBragState, personId: PersonId): PersonId[] {
  return PEOPLE.filter((p) => p.id !== personId && areFriends(ib, personId, p.id)).map((p) => p.id)
}

/**
 * A persona nobody can log into: locked for suspicious logins, or burned by a block once the
 * block has landed in the thread (like visiblyBurned, so a session can't give it away early).
 */
export function personaLocked(host: Pick<InstaBragHost, 'instabrag' | 'work'>, id: PersonId) {
  if (host.instabrag.locked.includes(id)) return true
  if (!host.work.burnedPersonas.includes(id)) return false
  return !Object.values(host.work.jobs).some(
    (j) =>
      getJobDef(j.defId)?.personaId === id &&
      j.outcome?.kind === 'blocked' &&
      j.thread.pending.length > 0
  )
}

/** The persona a player is browsing as right now, or null. */
export function sessionOf(
  host: Pick<InstaBragHost, 'instabrag' | 'work'>,
  playerId: string
): PersonId | null {
  const id = host.instabrag.sessions[playerId]
  return id && !personaLocked(host, id) ? id : null
}

/** World friends-only posts a persona can see: her own, and her friends'. Newest first. */
export function friendsPostsFor(ib: InstaBragState, personaId: PersonId): InstaBragPostPage[] {
  return instaBragAllPosts().filter(
    (p) =>
      p.access === 'friends' && (p.authorId === personaId || areFriends(ib, personaId, p.authorId))
  )
}

/** Facts on these friends-only posts: what a session makes fileable on top of the role's tiers. */
export function factsOnPosts(posts: readonly InstaBragPostPage[]): Set<FactId> {
  return new Set(posts.flatMap((p) => factIdsOnPage(p)))
}

/** Facts the player's current session shows on friends-only posts. Host side. */
export function sessionFacts(
  host: Pick<InstaBragHost, 'instabrag' | 'work'>,
  playerId: string
): Set<FactId> {
  const as = sessionOf(host, playerId)
  return as ? factsOnPosts(friendsPostsFor(host.instabrag, as)) : new Set()
}

// ---- Actions ----

/**
 * Switch user. Validated here: guest actions arrive over the network. Logging into a persona
 * from an unrecognized device raises her meter (and may lock her on the spot).
 */
export function reduceInstaBrag(
  host: InstaBragHost,
  action: InstaBragAction,
  playerId: string
): InstaBragHost {
  if (action?.type !== 'instabragSwitch') return host
  const { personaId } = action
  const ib = host.instabrag
  const current = sessionOf(host, playerId)
  if (personaId === null) {
    if (!Object.hasOwn(ib.sessions, playerId)) return host
    const sessions = { ...ib.sessions }
    delete sessions[playerId]
    return { ...host, instabrag: { ...ib, sessions } }
  }
  if (!isSwitchable(personaId) || personaId === current || personaLocked(host, personaId)) {
    return host
  }
  const sessions = { ...ib.sessions, [playerId]: personaId }
  const next = { ...host, instabrag: { ...ib, sessions } }
  if (host.recognized(playerId)) return next
  // Every login from a strange device lands in the shared inbox, then the meter takes the hit.
  const told = {
    ...next,
    mail: addEmail(next.mail, securityEmail(personaId, 'login'), host.work.now),
  }
  return setMeter(told, personaId, (ib.meters[personaId] ?? 0) + LOGIN_TUNING.perLogin)
}

// ---- Time ----

/**
 * After the clock moved from `before` to host.work.now: meters rise for personas someone is
 * logged into from an unrecognized device and drain for the rest; marks who have written to a
 * persona follow her back.
 */
export function tickInstaBrag(
  host: InstaBragHost,
  before: number,
  /** Connected player ids, if the host's clock knows them: anyone else is logged out. */
  online?: readonly string[]
): InstaBragHost {
  const elapsed = host.work.now - before
  let next = followBacks(online ? logOutLeavers(host, online) : host)
  if (elapsed <= 0) return next
  const minutes = elapsed / LOGIN_TUNING.minuteMs
  for (const persona of switchablePersonas()) {
    const id = persona.id
    if (next.instabrag.locked.includes(id)) continue
    const value = next.instabrag.meters[id] ?? 0
    const intruded = Object.keys(next.instabrag.sessions).some(
      (playerId) => !next.recognized(playerId) && sessionOf(next, playerId) === id
    )
    if (intruded) next = setMeter(next, id, value + LOGIN_TUNING.perMinuteLoggedIn * minutes)
    else if (value > 0) next = setMeter(next, id, value - LOGIN_TUNING.decayPerMinute * minutes)
  }
  return next
}

/**
 * A player who disconnected is logged out of InstaBrag, so a forgotten session can't keep
 * raising a persona's meter. The burner phone (Player B) stays logged in: its logins are free.
 */
function logOutLeavers(host: InstaBragHost, online: readonly string[]): InstaBragHost {
  const ib = host.instabrag
  const gone = Object.keys(ib.sessions).filter((p) => !online.includes(p) && !host.recognized(p))
  if (!gone.length) return host
  const sessions = { ...ib.sessions }
  for (const p of gone) delete sessions[p]
  return { ...host, instabrag: { ...ib, sessions } }
}

/** A mark follows the persona back (and she sees his friends-only posts) once he's written to her. */
function followBacks(host: InstaBragHost): InstaBragHost {
  let { instabrag, mail } = host
  for (const job of Object.values(host.work.jobs)) {
    const def = getJobDef(job.defId)
    if (!def || def.channel === 'email') continue
    const persona = getPerson(def.personaId)
    const mark = getPerson(def.markId)
    if (!persona?.handles.instabrag || !mark?.handles.instabrag) continue
    if (!job.thread.messages.some((m) => m.from === 'mark')) continue
    if (instabrag.follows.some((f) => f.personaId === persona.id && f.markId === mark.id)) continue
    instabrag = {
      ...instabrag,
      follows: [
        ...instabrag.follows,
        { personaId: persona.id, markId: mark.id, at: host.work.now },
      ],
    }
    mail = addEmail(mail, followBackEmail(mark, persona), host.work.now)
  }
  return instabrag === host.instabrag ? host : { ...host, instabrag, mail }
}

// ---- The meter ----

function setMeter(host: InstaBragHost, id: PersonId, raw: number): InstaBragHost {
  const value = Math.min(LOGIN_TUNING.max, Math.max(0, raw))
  const ib = host.instabrag
  if (value >= LOGIN_TUNING.max) return lock(host, id)
  const tier = LOGIN_TUNING.warnAt.filter((t) => value >= t).length
  const warned = ib.warned[id] ?? 0
  const meters = { ...ib.meters, [id]: value }
  if (tier > warned) {
    const instabrag = { ...ib, meters, warned: { ...ib.warned, [id]: tier } }
    let mail = host.mail
    for (let t = warned + 1; t <= tier; t++)
      mail = addEmail(mail, securityEmail(id, 'unusual'), host.work.now)
    return { ...host, instabrag, mail }
  }
  // Drained below a warning: it can be sent again.
  const rearmed = tier < warned ? { ...ib.warned, [id]: tier } : ib.warned
  return { ...host, instabrag: { ...ib, meters, warned: rearmed } }
}

/** Locked for good: everyone's logged out of her, her jobs end, and both players get the email. */
function lock(host: InstaBragHost, id: PersonId): InstaBragHost {
  const ib = host.instabrag
  const sessions: Record<string, PersonId> = {}
  for (const [playerId, persona] of Object.entries(ib.sessions)) {
    if (persona !== id) sessions[playerId] = persona
  }
  return {
    ...host,
    instabrag: {
      ...ib,
      sessions,
      meters: { ...ib.meters, [id]: LOGIN_TUNING.max },
      locked: [...ib.locked, id],
    },
    work: lockPersonaJobs(host.work, id),
    mail: addEmail(host.mail, securityEmail(id, 'locked'), host.work.now),
  }
}

// ---- Views ----

function resolve(text: Text): Text {
  return text.map((part) =>
    typeof part === 'string'
      ? part
      : { fact: part.fact, text: part.text ?? getFact(part.fact)?.display ?? '' }
  )
}

function postView(post: InstaBragPostPage): InstaBragPostPage {
  return {
    ...post,
    caption: resolve(post.caption),
    comments: post.comments.map((c) => ({ ...c, text: resolve(c.text) })),
  }
}

/**
 * One player's InstaBrag. Friends-only content comes only from their own session, plus the
 * single posts their free peeks revealed (`peeked`, chunk 3.3).
 */
export function viewInstaBrag(
  host: InstaBragHost,
  playerId: string,
  peeked: readonly InstaBragPostPage[] = []
): InstaBragView {
  const ib = host.instabrag
  const as = sessionOf(host, playerId)
  const unrecognized = !host.recognized(playerId)
  const session = as ? friendsPostsFor(ib, as) : []
  const extra = peeked.filter((p) => !session.some((s) => s.id === p.id))
  const posts = [...session, ...extra]
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .map(postView)
  const friendLists: Record<PersonId, PersonId[]> = {}
  if (as) {
    for (const id of [as, ...friendsOf(ib, as)]) friendLists[id] = friendsOf(ib, id)
  }
  let warning: InstaBragView['warning'] = null
  if (as && unrecognized) {
    const value = ib.meters[as] ?? 0
    warning =
      value >= LOGIN_TUNING.warnAt[LOGIN_TUNING.warnAt.length - 1]! ? 'unusual' : 'newDevice'
  }
  return { as, unrecognized, warning, locked: ib.locked, posts, friendLists }
}

// ---- Emails ----

const SECURITY_FROM = { name: 'InstaBrag Security', address: 'security@instabrag.example' }
const SOCIAL_FROM = { name: 'InstaBrag', address: 'no-reply@instabrag.example' }

function followBackEmail(mark: Person, persona: Person): NewEmail {
  const markFirst = mark.name.split(' ')[0]
  const personaFirst = persona.name.split(' ')[0]
  return {
    kind: 'social',
    from: SOCIAL_FROM,
    subject: `${mark.name} accepted ${persona.name}’s follow request`,
    body: [
      `Hi ${personaFirst},\n\n`,
      `${mark.name} (@${mark.handles.instabrag}) accepted your follow request. You can now see his friends-only posts, his friend list, and the parts of his life he only shows people he trusts.\n\n`,
      `${markFirst} trusts you now. That’s nice. We’re sure you’ll be gentle with it.\n\n`,
      `— The InstaBrag Team\nSwitch user to ${personaFirst} to see what’s new.`,
    ],
    links: [
      { label: `See ${markFirst}’s profile`, route: ['instabrag', 'u', mark.handles.instabrag!] },
    ],
  }
}

/** Each login from a strange device, the meter's warning, and the lock. */
function securityEmail(id: PersonId, kind: 'login' | 'unusual' | 'locked'): NewEmail {
  const persona = getPerson(id)
  const name = persona?.name.split(' ')[0] ?? 'there'
  const handle = `@${persona?.handles.instabrag ?? id}`
  const route = ['instabrag', 'u', persona?.handles.instabrag ?? id]
  const sign =
    '\n\n— InstaBrag Security\nWe take your security seriously. Not personally, but seriously.'
  if (kind === 'login') {
    return {
      kind: 'security',
      from: SECURITY_FROM,
      subject: `New login to ${handle} from an unrecognized device`,
      body: [
        `Hi ${name},\n\n`,
        `Someone just logged into ${handle} from a device we don’t recognize.\n\n`,
        `Device: a desktop computer, not your phone\nLocation: your city. Possibly your building. Possibly about nine feet from where you usually sit.\n\n`,
        `If this was you, ignore this email. If this wasn’t you, it might be worth asking the people nine feet away.`,
        sign,
      ],
      links: [{ label: 'Review account', route }],
    }
  }
  if (kind === 'unusual') {
    return {
      kind: 'security',
      from: SECURITY_FROM,
      subject: `Unusual activity on ${handle}`,
      body: [
        `Hi ${name},\n\n`,
        `We keep seeing logins to ${handle} from a device that isn’t yours. Our systems are now “concerned”, which is one step below “locking your account”.\n\n`,
        `Please only log in from your usual phone. You know the one. The one with the 2FA codes and the cracked screen protector.`,
        sign,
      ],
      links: [{ label: 'Review account', route }],
    }
  }
  return {
    kind: 'security',
    from: SECURITY_FROM,
    subject: `${handle} has been locked for suspicious activity`,
    body: [
      `Hi ${name},\n\n`,
      `We’ve locked ${handle} after repeated logins from an unrecognized device. All conversations have been closed. Your posts stay up, like a museum of someone who used to exist.\n\n`,
      `To appeal, please send a photo of yourself holding a government ID, a handwritten note with today’s date, and your original face.`,
      sign,
    ],
    links: [{ label: 'View account', route }],
  }
}

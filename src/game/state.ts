// Game state. The host holds the full GameState; each player receives a GameView built by
// viewGame, so anything private to one player must be left out of the other's view.

import { SYSTEM_PLAYER_ID } from '../net/protocol'
import { canSeeFact, getPerson, type Access, type Fact, type PersonId } from '../world'
import {
  CREEPCHECK_ACTIONS,
  arriveTips,
  emptyCreepCheck,
  reduceCreepCheck,
  viewCreepCheck,
  type CreepCheckAction,
  type CreepCheckState,
  type CreepCheckView,
  type PaidReveal,
} from './creepcheck'
import { factsOnPaidRows } from './creepcheck/records'
import {
  INSTABRAG_ACTIONS,
  emptyInstaBrag,
  factsOnPosts,
  reduceInstaBrag,
  sessionFacts,
  switchablePersonas,
  tickInstaBrag,
  viewInstaBrag,
  type InstaBragAction,
  type InstaBragHost,
  type InstaBragState,
  type InstaBragView,
} from './instabrag'
import {
  FAKEBOOK_ACTIONS,
  emptyFakebook,
  factsOnFakebookPosts,
  fakebookPersonas,
  fakebookSessionFacts,
  reduceFakebook,
  tickFakebook,
  viewFakebook,
  type FakebookAction,
  type FakebookState,
  type FakebookView,
} from './fakebook'
import {
  emptyPeeks,
  peekedFakebookPosts,
  peekedPaidRows,
  peekedPosts,
  peeksLeft,
  reducePeek,
  viewPeeks,
  type PeekAction,
  type PeekState,
  type PeeksView,
} from './peeks'
import {
  BANK_ACTIONS,
  DAILY_QUOTA,
  creditPayments,
  debugBank,
  emptyBank,
  nextDay,
  reduceBank,
  settleDay,
  viewBank,
  type BankAction,
  type BankDebug,
  type BankState,
  type BankView,
} from './bank'
import { incomingEmails, morningEmail, settlementEmail } from './bank/emails'
import { dayEndMs, dayName } from './clock'
import {
  GAME_DAYS,
  buildRecap,
  closedForTheNight,
  closedStatus,
  emptyDay,
  finalReveal,
  markReady,
  morningDue,
  overnight,
  viewDay,
  waitBetweenDays,
  type DayAction,
  type DayState,
  type DayView,
} from './day'
import { ACCOUNT_DIGITS } from './bank/tuning'
import { emptyCheats, judgeSkims, syncCheats, type CheatRecord, type CheatState } from './cheats'
import { sendOutreach, type CheatHost, type OutreachAction } from './cheats/fraud'
import { sellFile, type SaleAction } from './cheats/sale'
import {
  emptyHr,
  caughtRecords,
  fileAccusation,
  garnish,
  viewHr,
  type AccuseAction,
  type HrState,
  type HrView,
} from './accusations'
import { arriveLeads, initialLeads, morningLeads, validSeed, type LeadsState } from './leads'
import {
  MAIL_ACTIONS,
  addEmail,
  bumpThread,
  emptyMail,
  leadEmail,
  notifyMarkMessages,
  reduceMail,
  viewMail,
  type MailAction,
  type MailState,
  type MailView,
} from './mail'
import {
  STARTING_JOBS,
  MAX_TICK_MS,
  getJobDef,
  WORK_ACTIONS,
  debugWork,
  emptyWork,
  reduceWork,
  startJob,
  viewWork,
  type JobDebug,
  type WorkAction,
  type WorkState,
  type WorkView,
} from './jobs'

export type Role = 'A' | 'B'

export const ROLE_INFO: Record<Role, { title: string; perk: string; youPerk: string }> = {
  A: {
    title: 'Player A',
    perk: 'Has the paid CreepCheck account',
    youPerk:
      'You have the paid CreepCheck account: full reports with addresses, relatives and salaries. Private messages to the account land in its Messages. You can log into the personas on InstaBrag and Fakebook too, but from this computer it looks like a strange device.',
  },
  B: {
    title: 'Player B',
    perk: 'Runs the fake social media profiles',
    youPerk:
      'You run the fake social media profiles. Your burner phone is logged into them: on InstaBrag and Fakebook, switch user to a persona to see her friends’ private posts.',
  },
}

/** The full, authoritative state. Lives only in the host's browser. */
export interface GameState {
  phase: 'lobby' | 'playing'
  /**
   * Names this game (set at start, from the seed through a lossy hash), so per-game browser
   * storage like an HR complaint draft doesn't carry into the next game. '' in the lobby.
   */
  gameId: string
  /** playerId → role */
  roles: Record<string, Role>
  /** Jobs, dossiers, persona sheets and the game clock. */
  work: WorkState
  /** The shared GeeMale inbox. */
  mail: MailState
  /** The lead pipeline: when the next lead is due, and the seeded PRNG that picks it. Host only. */
  leads: LeadsState
  /** The paid CreepCheck account's private inbox. Only Player A's view carries it. */
  creepcheck: CreepCheckState
  /** InstaBrag sessions (switch user), follow-backs and the hidden suspicious-login meters. */
  instabrag: InstaBragState
  /** Fakebook sessions and friend requests accepted in play (the meter is InstaBrag's, shared). */
  fakebook: FakebookState
  /** Free peeks into the partner's tool: per-player counts and the log of every peek. */
  peeks: PeekState
  /** Wells Fargone: the shared pot, each player's personal account, every transaction. */
  bank: BankState
  /** Every cheat and its evidence, for checking accusations (4.4). Never in a view (debug only). */
  cheats: CheatState
  /** HR complaints (accusations, chunk 4.4): every case and its ruling. */
  hr: HrState
  /** The workday loop (chunk 5.1): which day it is, whether it's over, each closed day's recap. */
  day: DayState
  /** Dev builds only: players whose views include hidden meters (the debug panel). */
  debugPlayers: string[]
}

/** What one player sees. */
export interface GameView {
  phase: GameState['phase']
  gameId: string
  roles: Record<string, Role>
  myRole: Role | null
  work: WorkView
  /** The shared inbox: the same for both players. */
  mail: MailView
  /** This player's CreepCheck: their plan, the paid records they may see, the account's inbox. */
  creepcheck: CreepCheckView
  /** Who this player is browsing InstaBrag as, and the friends-only posts that session shows. */
  instabrag: InstaBragView
  /** Who this player is browsing Fakebook as, and the friends-only posts that session shows. */
  fakebook: FakebookView
  /** This player's free peeks left today, and the log of every peek (both players see it). */
  peeks: PeeksView
  /** The pot (shared), this player's own account balance, and the transactions they may see. */
  bank: BankView
  /** Every HR complaint and ruling (both players see them all), and this player's cooldown. */
  hr: HrView
  /** The day, its recaps (shared) and this player's own take from each. */
  day: DayView
  /** Hidden meters per job. Null unless this player turned debug on (dev builds only). */
  debug: Record<string, JobDebug> | null
  /** Hidden suspicious-login meters per persona. Null unless debug is on (dev builds only). */
  debugLogins: Record<PersonId, number> | null
  /** Free peeks left per player id. Null unless debug is on (dev builds only). */
  debugPeeks: Record<string, number> | null
  /** Both players' balances and the pot. Null unless debug is on (dev builds only). */
  debugBank: BankDebug | null
  /** The cheat ledger, with the case that caught each. Null unless debug is on (dev builds only). */
  debugCheats: (CheatRecord & { caughtIn?: string })[] | null
}

export type GameAction =
  | { type: 'pickRole'; role: Role | null }
  /** `seed` (optional, 32-bit unsigned) seeds the lead pipeline; the host picks one at random. */
  | { type: 'start'; seed?: number }
  | { type: 'setDebug'; on: boolean }
  /** Dev builds only, debug players only: fast-forward (real ticks) to today's 5:00 PM close. */
  | { type: 'debugCloseBooks' }
  /** Between days: this player is ready for tomorrow. */
  | DayAction
  | WorkAction
  | MailAction
  | CreepCheckAction
  | InstaBragAction
  | FakebookAction
  | PeekAction
  | BankAction
  /** Player A only: a fake fraud alert from CreepCheck Outreach. */
  | OutreachAction
  /** Player A only: accept a CreepCheck tip-off's offer to buy a mark's file. */
  | SaleAction
  /** File an HR complaint against your partner (accusation). */
  | AccuseAction

export const initialGameState: GameState = {
  phase: 'lobby',
  gameId: '',
  roles: {},
  work: emptyWork,
  mail: emptyMail,
  leads: initialLeads(),
  creepcheck: emptyCreepCheck,
  instabrag: emptyInstaBrag,
  fakebook: emptyFakebook,
  peeks: emptyPeeks,
  bank: emptyBank,
  cheats: emptyCheats,
  hr: emptyHr,
  day: emptyDay,
  debugPlayers: [],
}

/**
 * The tools a role owns, before peeks: `paid` is the CreepCheck seat, `friends` the personas'
 * burner phone (logging into personas for free). Friends-only posts themselves show per post,
 * through the player's InstaBrag session (canFileFact, src/game/instabrag).
 */
export function accessForRole(role: Role | null): Access[] {
  if (role === 'A') return ['public', 'paid']
  if (role === 'B') return ['public', 'friends']
  return ['public']
}

/** True if this role holds the paid CreepCheck seat (its full reports and private inbox). */
export function hasPaidAccount(role: Role | null | undefined): boolean {
  return accessForRole(role ?? null).includes('paid')
}

/**
 * Which paid CreepCheck rows a player may see. The paid account sees every row; anyone else only
 * the rows their free peeks unlocked (chunk 3.3).
 */
export function paidRevealFor(
  state: Pick<GameState, 'roles' | 'peeks'>,
  playerId: string
): PaidReveal {
  return hasPaidAccount(state.roles[playerId]) ? 'all' : peekedPaidRows(state.peeks, playerId)
}

/** True if this role holds the personas' burner phone: its InstaBrag logins look normal. */
export function hasBurnerPhone(role: Role | null | undefined): boolean {
  return accessForRole(role ?? null).includes('friends')
}

/**
 * True if the player can see this fact on a page right now: through their role's tiers (public,
 * the paid seat), on a friends-only post their current InstaBrag session shows, or on a paid row
 * or friends-only post one of their free peeks revealed.
 */
export function canFileFact(state: GameState, playerId: string, fact: Fact): boolean {
  const tiers = accessForRole(state.roles[playerId] ?? null).filter((a) => a !== 'friends')
  if (canSeeFact(fact, tiers) || sessionFacts(state, playerId).has(fact.id)) return true
  if (fakebookSessionFacts(state, playerId).has(fact.id)) return true
  return (
    factsOnPaidRows(paidRevealFor(state, playerId)).has(fact.id) ||
    factsOnPosts(peekedPosts(state.peeks, playerId)).has(fact.id) ||
    factsOnFakebookPosts(peekedFakebookPosts(state.peeks, playerId)).has(fact.id)
  )
}

function instaBragHost(state: GameState): InstaBragHost {
  return {
    recognized: (playerId) => hasBurnerPhone(state.roles[playerId]),
    instabrag: state.instabrag,
    fakebook: state.fakebook,
    work: state.work,
    mail: state.mail,
  }
}

function withInstaBrag(state: GameState, host: InstaBragHost): GameState {
  if (
    host.instabrag === state.instabrag &&
    host.fakebook === state.fakebook &&
    host.work === state.work &&
    host.mail === state.mail
  ) {
    return state
  }
  // A lock delivers what the mark was still typing: those lines get their notification too.
  const mail =
    host.work === state.work ? host.mail : notifyNewMessages(state.work, host.work, host.mail)
  return { ...state, instabrag: host.instabrag, fakebook: host.fakebook, work: host.work, mail }
}

export function bothRolesTaken(roles: Record<string, Role>): boolean {
  const taken = Object.values(roles)
  return taken.includes('A') && taken.includes('B')
}

/** Debug views are a dev tool: production builds ignore setDebug. */
const DEBUG_ALLOWED = import.meta.env.DEV

/**
 * Runs on the host only. Guest actions arrive over the network, so validate their shape.
 * `playerId` is SYSTEM_PLAYER_ID for the host's own system actions (RoomClient.dispatchSystem):
 * only those may tick the clock. The host's UI is responsible for sending system ticks from
 * real elapsed time (useHostClock in App); players can't, so nobody can speed the game up.
 */
export function reduceGame(state: GameState, action: GameAction, playerId: string): GameState {
  if ((playerId === SYSTEM_PLAYER_ID) !== (action?.type === 'tick')) return state
  // After the last day's close the game is over: nothing changes any more.
  if (state.phase === 'playing' && state.day.status === 'over' && action?.type !== 'setDebug') {
    return state
  }
  // Between days the office is closed: no replies, claims, outreach, sales or persona logins.
  if (state.phase === 'playing' && state.day.status === 'closed' && closedForTheNight(action)) {
    return state
  }
  switch (action?.type) {
    case 'pickRole': {
      if (state.phase !== 'lobby') return state
      if (action.role !== null && action.role !== 'A' && action.role !== 'B') return state
      // Picking a role takes it from whoever had it, so a player who left can't block it.
      const roles: Record<string, Role> = {}
      for (const [id, role] of Object.entries(state.roles)) {
        if (id !== playerId && role !== action.role) roles[id] = role
      }
      if (action.role) roles[playerId] = action.role
      return { ...state, roles }
    }
    case 'start': {
      if (state.phase !== 'lobby' || !bothRolesTaken(state.roles)) return state
      // The Broker's big lead arrives as soon as the game starts; the rest trickle in on ticks.
      const leads = initialLeads(validSeed(action.seed) ?? undefined)
      const seeded = { ...state, leads }
      const started = seedJobs(
        STARTING_JOBS.reduce((s, def) => startJobWithLead(s, def.id, def.id), seeded),
        leads.rng
      )
      const creepcheck = arriveTips(started.creepcheck, started.work)
      // Player B's burner phone starts logged into the first persona, on both sites.
      const sessions: Record<string, PersonId> = {}
      const fbSessions: Record<string, PersonId> = {}
      const first = switchablePersonas()[0]
      const fbFirst = fakebookPersonas()[0]
      for (const [id, role] of Object.entries(started.roles)) {
        if (first && hasBurnerPhone(role)) sessions[id] = first.id
        if (fbFirst && hasBurnerPhone(role)) fbSessions[id] = fbFirst.id
      }
      const instabrag = { ...started.instabrag, sessions }
      const fakebook = { ...started.fakebook, sessions: fbSessions }
      const gameId = gameIdFor(leads.rng)
      return {
        ...started,
        creepcheck,
        instabrag,
        fakebook,
        gameId,
        day: emptyDay,
        phase: 'playing',
      }
    }
    case 'setDebug': {
      if (!DEBUG_ALLOWED || typeof action.on !== 'boolean') return state
      const has = state.debugPlayers.includes(playerId)
      if (action.on === has) return state
      const debugPlayers = action.on
        ? [...state.debugPlayers, playerId]
        : state.debugPlayers.filter((id) => id !== playerId)
      return { ...state, debugPlayers }
    }
    case 'debugCloseBooks': {
      if (!DEBUG_ALLOWED || state.phase !== 'playing') return state
      if (!state.debugPlayers.includes(playerId) || state.day.status !== 'working') return state
      // Real ticks all the way to 5:00 PM, so every timer runs on the way (a fast-forward).
      let s = state
      for (let i = 0; i < 1000 && s.day.status === 'working'; i++) {
        s = reduceGame(s, { type: 'tick', ms: MAX_TICK_MS }, SYSTEM_PLAYER_ID)
      }
      return s
    }
    case 'dayReady': {
      if (state.phase !== 'playing' || !state.roles[playerId]) return state
      const day = markReady(state.day, playerId)
      if (day === state.day) return state
      const next = { ...state, day }
      return morningDue(day, Object.keys(state.roles)) ? startDay(next) : next
    }
    case 'tick': {
      if (state.phase !== 'playing') return state
      if (state.day.status !== 'working') {
        // Between days game time stands still; the host's ticks only count down the auto-start.
        const ms = action.ms
        if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return state
        const day = waitBetweenDays(state.day, Math.min(ms, MAX_TICK_MS))
        if (day === state.day) return state
        const next = { ...state, day }
        return morningDue(day, Object.keys(state.roles)) ? startDay(next) : next
      }
      // A tick never runs past 5:00 PM: the books close at exactly the day's end.
      const left = dayEndMs(state.day.number) - state.work.now
      if (left <= 0) return endDay(state)
      const ms = typeof action.ms === 'number' ? Math.min(action.ms, left) : action.ms
      const work = reduceWork(state.work, { ...action, ms }, playerId, () => false)
      if (work === state.work) return state
      const ticked = paymentNotices(state, {
        ...state,
        work,
        mail: notifyNewMessages(state.work, work, state.mail),
        bank: creditPayments(state.bank, work),
      })
      const withLeads = arriveLeads(ticked, startJobWithLead)
      const creepcheck = arriveTips(withLeads.creepcheck, withLeads.work)
      const withTips =
        creepcheck === withLeads.creepcheck ? withLeads : { ...withLeads, creepcheck }
      const online = validOnline(action.online)
      const done = withInstaBrag(
        withTips,
        tickFakebook(tickInstaBrag(instaBragHost(withTips), state.work.now, online))
      )
      const synced = {
        ...done,
        cheats: syncCheats(done.cheats, done.work, done.bank, done.peeks.log),
      }
      return synced.work.now >= dayEndMs(state.day.number) ? endDay(synced) : synced
    }
    default: {
      if (CREEPCHECK_ACTIONS.has(action?.type)) {
        if (state.phase !== 'playing') return state
        const paid = hasPaidAccount(state.roles[playerId])
        const creepcheck = reduceCreepCheck(state.creepcheck, action as CreepCheckAction, paid)
        return creepcheck === state.creepcheck ? state : { ...state, creepcheck }
      }
      if (BANK_ACTIONS.has(action?.type)) {
        if (state.phase !== 'playing' || !state.roles[playerId]) return state
        const bank = reduceBank(state.bank, action as BankAction, playerId, state.work.now)
        if (bank === state.bank) return state
        return {
          ...state,
          bank,
          cheats: syncCheats(state.cheats, state.work, bank, state.peeks.log),
        }
      }
      if (action?.type === 'outreachSend' || action?.type === 'sellFile') {
        if (state.phase !== 'playing' || !hasPaidAccount(state.roles[playerId])) return state
        const host: CheatHost = {
          work: state.work,
          bank: state.bank,
          creepcheck: state.creepcheck,
          cheats: state.cheats,
        }
        const next =
          action.type === 'outreachSend'
            ? sendOutreach(host, action, playerId)
            : sellFile(host, action, playerId)
        if (next === host) return state
        return {
          ...state,
          ...next,
          cheats: syncCheats(next.cheats, next.work, next.bank, state.peeks.log),
        }
      }
      if (action?.type === 'accuse') {
        if (state.phase !== 'playing' || !state.roles[playerId]) return state
        return fileAccusation(state, action, playerId)
      }
      if (action?.type === 'peek') {
        const role = state.roles[playerId]
        if (state.phase !== 'playing' || !role) return state
        const partner = partnerOf(state, playerId)
        const peeks = reducePeek(state.peeks, action, playerId, {
          paidSeat: hasPaidAccount(role),
          burnerPhone: hasBurnerPhone(role),
          ib: state,
          now: state.work.now,
          bank: state.bank,
          partner,
        })
        if (peeks === state.peeks) return state
        return {
          ...state,
          peeks,
          cheats: syncCheats(state.cheats, state.work, state.bank, peeks.log),
        }
      }
      if (INSTABRAG_ACTIONS.has(action?.type)) {
        if (state.phase !== 'playing' || !state.roles[playerId]) return state
        const host = reduceInstaBrag(instaBragHost(state), action as InstaBragAction, playerId)
        return withInstaBrag(state, host)
      }
      if (FAKEBOOK_ACTIONS.has(action?.type)) {
        if (state.phase !== 'playing' || !state.roles[playerId]) return state
        const host = reduceFakebook(instaBragHost(state), action as FakebookAction, playerId)
        return withInstaBrag(state, host)
      }
      if (MAIL_ACTIONS.has(action?.type)) {
        if (state.phase !== 'playing' || !state.roles[playerId]) return state
        const mail = reduceMail(state.mail, action as MailAction, playerId, state.work.now)
        return mail === state.mail ? state : { ...state, mail }
      }
      if (!WORK_ACTIONS.has(action?.type) || state.phase !== 'playing') return state
      const role = state.roles[playerId]
      if (!role) return state
      const work = reduceWork(state.work, action as WorkAction, playerId, (fact) =>
        canFileFact(state, playerId, fact)
      )
      if (work === state.work) return state
      const cheats =
        action.type === 'sendReply'
          ? syncCheats(state.cheats, work, state.bank, state.peeks.log)
          : state.cheats
      return { ...state, work, cheats }
    }
  }
}

/** The tick's list of connected players, if it brought a sane one (else: unknown). */
function validOnline(online: unknown): string[] | undefined {
  if (!Array.isArray(online) || online.length > 16) return undefined
  return online.every((id) => typeof id === 'string') ? online : undefined
}

/** Players with a role, A first. */
function rolePlayers(state: Pick<GameState, 'roles'>): string[] {
  const order: Role[] = ['A', 'B']
  return Object.keys(state.roles).sort(
    (a, b) => order.indexOf(state.roles[a]!) - order.indexOf(state.roles[b]!)
  )
}

/**
 * 5:00 PM (or a debug "end the day now"): unanswered email leads go cold, the books close, and
 * the day's recap is written. Game time then stands still until the next morning (startDay), or
 * for good after the last day, when the final reveal is kept for the end screen.
 */
export function endDay(state: GameState): GameState {
  if (state.day.status !== 'working') return state
  const work = overnight(state.work)
  const closed = closeBooks({ ...state, work })
  const settlement = closed.bank.settlements.at(-1)!
  const players = rolePlayers(closed)
  const { recap, mine, marks } = buildRecap({ ...closed, players }, settlement)
  const status = closedStatus(state.day.number)
  const mineByPlayer = { ...closed.day.mine }
  for (const [p, m] of Object.entries(mine)) mineByPlayer[p] = [...(mineByPlayer[p] ?? []), m]
  const day: DayState = {
    ...closed.day,
    status,
    ready: [],
    readyFor: null,
    recaps: [...closed.day.recaps, recap],
    marks,
    mine: mineByPlayer,
    final: status === 'over' ? finalReveal(closed.bank, closed.cheats, closed.hr) : null,
  }
  return { ...closed, day }
}

/**
 * The next morning: the office clock reads 9:00 AM (game time just past yesterday's close),
 * everyone's free peeks are
 * back, the first leads come quickly again, and the Broker sends today's bill.
 */
export function startDay(state: GameState): GameState {
  if (state.day.status !== 'closed') return state
  const number = state.day.number + 1
  const now = Math.max(state.work.now, dayEndMs(state.day.number)) + 1
  const email = morningEmail(
    number,
    dayName(number),
    DAILY_QUOTA,
    state.bank.debt,
    number >= GAME_DAYS
  )
  return {
    ...state,
    work: { ...state.work, now },
    peeks: { ...state.peeks, used: {} },
    leads: morningLeads(state.leads, now),
    mail: addEmail(state.mail, email, now),
    day: { ...state.day, number, status: 'working', startedAt: now, ready: [], readyFor: null },
  }
}

/**
 * Close of business: the pot pays the Broker and the rest splits between the two players (A
 * first), and the Broker's note lands in the shared inbox. endDay calls this every day at 5:00 PM.
 */
export function closeBooks(state: GameState): GameState {
  const players = rolePlayers(state)
  // Money still not in Operation when the books close was skimmed.
  const judged = judgeSkims(state.cheats, state.bank, state.work.now, nextDay(state.bank))
  const settled = settleDay(state.bank, players, state.work.now)
  // HR settlements still owed come out of the profit shares just paid.
  const { hr, bank } = garnish(state.hr, settled.bank, settled.settlement, state.work.now)
  const { settlement } = settled
  return {
    ...state,
    hr,
    bank,
    mail: addEmail(
      state.mail,
      settlementEmail(settlement, settlement.day >= GAME_DAYS),
      state.work.now
    ),
    cheats: syncCheats(judged, state.work, bank, state.peeks.log),
  }
}

/** A short id for the game from its seed: lossy (20 of 32 bits), so it says nothing useful about the seed. */
function gameIdFor(seed: number): string {
  let h = seed >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  h ^= h >>> 16
  return `g${(h >>> 12).toString(36)}`
}

/** The other player with a role, if there is one (whose account a bank peek looks into). */
export function partnerOf(state: Pick<GameState, 'roles'>, playerId: string): string | null {
  return Object.keys(state.roles).find((id) => id !== playerId) ?? null
}

/**
 * Per-game randomness for the starting jobs (from the game seed): which version of his money
 * lines a mark uses, and whether he gets an unrelated scam call (JobDef.cheats.noise), so a mark
 * mentioning one isn't proof anyone sold him out.
 */
function seedJobs(state: GameState, seed: number): GameState {
  const jobs = { ...state.work.jobs }
  for (const job of Object.values(jobs)) {
    const def = getJobDef(job.defId)
    const noise = def?.cheats?.noise
    const salt = (seed >>> 0) % 997
    let mentions = job.mentions
    if (noise && ((seed >>> 4) + 1) % noise.oneIn === 0) {
      const at = noise.fromMs + ((seed >>> 8) % Math.max(1, noise.toMs - noise.fromMs))
      mentions = [...(mentions ?? []), { key: 'scamCall', notBefore: at, trace: 'noise' }]
    }
    jobs[job.id] = { ...job, salt, ...(mentions ? { mentions } : {}) }
  }
  return { ...state, work: { ...state.work, jobs } }
}

/**
 * Money that just landed in personal accounts: PocketPigeon notices and large-deposit alerts in
 * the shared inbox (src/game/bank/emails.ts), noted in the cheat ledger by transaction.
 */
function paymentNotices(before: GameState, after: GameState): GameState {
  const fresh = after.bank.transactions.slice(before.bank.transactions.length)
  let { mail, cheats } = after
  for (const tx of fresh) {
    if (tx.kind !== 'payment' || tx.to.kind !== 'wallet' || tx.from.kind !== 'mark') continue
    const role = after.roles[tx.to.playerId]
    const digits = role ? ACCOUNT_DIGITS[role] : '0000'
    const sender = getPerson(tx.from.personId)?.name ?? 'Someone'
    const emailIds: string[] = []
    for (const email of incomingEmails(tx, digits, sender)) {
      mail = addEmail(mail, email, tx.at)
      emailIds.push(`mail${mail.seq}`)
    }
    if (emailIds.length) {
      cheats = { ...cheats, paymentEmails: { ...cheats.paymentEmails, [tx.id]: emailIds } }
    }
  }
  return mail === after.mail ? after : { ...after, mail, cheats }
}

/** Starts a job and drops the Broker's lead email in the shared inbox. */
export function startJobWithLead(state: GameState, defId: string, jobId: string): GameState {
  const def = getJobDef(defId)
  const work = startJob(state.work, defId, jobId)
  if (!def || work === state.work) return state
  return { ...state, work, mail: addEmail(state.mail, leadEmail(def, jobId), work.now) }
}

/**
 * New mark messages during a tick: a notification email for a DM job, or for an email job its
 * thread bumped back to the top, unread (its messages are the emails).
 */
function notifyNewMessages(before: WorkState, after: WorkState, mail: MailState): MailState {
  for (const [jobId, job] of Object.entries(after.jobs)) {
    const def = getJobDef(job.defId)
    const old = before.jobs[jobId]?.thread.messages.length ?? 0
    if (!def || job.thread.messages.length === old) continue
    const fresh = job.thread.messages.slice(old).filter((m) => m.from === 'mark')
    if (!fresh.length) continue
    mail =
      def.channel === 'email'
        ? bumpThread(mail, def, jobId, fresh, after.now)
        : notifyMarkMessages(mail, def, jobId, fresh, after.now)
  }
  return mail
}

/** Runs on the host. Anything not copied here never leaves the host's browser. */
export function viewGame(state: GameState, playerId: string): GameView {
  return {
    phase: state.phase,
    gameId: state.gameId,
    roles: state.roles,
    myRole: state.roles[playerId] ?? null,
    work: viewWork(state.work, playerId),
    mail: viewMail(state.mail),
    creepcheck: viewCreepCheck(
      state.creepcheck,
      hasPaidAccount(state.roles[playerId]),
      paidRevealFor(state, playerId),
      state.work
    ),
    instabrag: viewInstaBrag(instaBragHost(state), playerId, peekedPosts(state.peeks, playerId)),
    fakebook: viewFakebook(
      instaBragHost(state),
      playerId,
      peekedFakebookPosts(state.peeks, playerId)
    ),
    peeks: viewPeeks(state.peeks, playerId, {
      paidSeat: hasPaidAccount(state.roles[playerId]),
      burnerPhone: hasBurnerPhone(state.roles[playerId]),
      hasRole: !!state.roles[playerId],
    }),
    bank: viewBank(
      state.bank,
      playerId,
      !!state.roles[playerId],
      state.day.status === 'working' ? dayEndMs(state.day.number) : null
    ),
    hr: viewHr(state.hr, playerId),
    day: viewDay(state.day, playerId),
    debug: state.debugPlayers.includes(playerId) ? debugWork(state.work) : null,
    debugLogins: state.debugPlayers.includes(playerId) ? { ...state.instabrag.meters } : null,
    debugPeeks: state.debugPlayers.includes(playerId) ? debugPeeks(state) : null,
    debugBank: state.debugPlayers.includes(playerId) ? debugBank(state.bank) : null,
    debugCheats: state.debugPlayers.includes(playerId) ? debugCheats(state) : null,
  }
}

function debugCheats(state: GameState): (CheatRecord & { caughtIn?: string })[] {
  const caught = caughtRecords(state.hr)
  return state.cheats.records.map((r) => {
    const caseId = caught.get(r.id)
    return caseId ? { ...r, caughtIn: caseId } : r
  })
}

function debugPeeks(state: GameState): Record<string, number> {
  const out: Record<string, number> = {}
  for (const id of Object.keys(state.roles)) out[id] = peeksLeft(state.peeks, id)
  return out
}

// Game state. The host holds the full GameState; each player receives a GameView built by
// viewGame, so anything private to one player must be left out of the other's view.

import { SYSTEM_PLAYER_ID } from '../net/protocol'
import type { Access } from '../world'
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
import { arriveLeads, initialLeads, validSeed, type LeadsState } from './leads'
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
      'You have the paid CreepCheck account: full reports with addresses, relatives and salaries. Private messages to the account land in its Messages.',
  },
  B: {
    title: 'Player B',
    perk: 'Runs the fake social media profiles',
    youPerk: 'You run the fake social media profiles.',
  },
}

/** The full, authoritative state. Lives only in the host's browser. */
export interface GameState {
  phase: 'lobby' | 'playing'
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
  /** Dev builds only: players whose views include hidden meters (the debug panel). */
  debugPlayers: string[]
}

/** What one player sees. */
export interface GameView {
  phase: GameState['phase']
  roles: Record<string, Role>
  myRole: Role | null
  work: WorkView
  /** The shared inbox: the same for both players. */
  mail: MailView
  /** This player's CreepCheck: their plan, the paid records they may see, the account's inbox. */
  creepcheck: CreepCheckView
  /** Hidden meters per job. Null unless this player turned debug on (dev builds only). */
  debug: Record<string, JobDebug> | null
}

export type GameAction =
  | { type: 'pickRole'; role: Role | null }
  /** `seed` (optional, 32-bit unsigned) seeds the lead pipeline; the host picks one at random. */
  | { type: 'start'; seed?: number }
  | { type: 'setDebug'; on: boolean }
  | WorkAction
  | MailAction
  | CreepCheckAction

export const initialGameState: GameState = {
  phase: 'lobby',
  roles: {},
  work: emptyWork,
  mail: emptyMail,
  leads: initialLeads(),
  creepcheck: emptyCreepCheck,
  debugPlayers: [],
}

/** What a role can see on world pages, before peeks. */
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
 * Which paid CreepCheck rows a player may see. The paid account sees every row; nobody else sees
 * any yet. Chunk 3.3's peeks will add single rows here, per player.
 */
export function paidRevealFor(state: Pick<GameState, 'roles'>, playerId: string): PaidReveal {
  return hasPaidAccount(state.roles[playerId]) ? 'all' : []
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
      const seeded = { ...state, leads: initialLeads(validSeed(action.seed) ?? undefined) }
      const started = STARTING_JOBS.reduce((s, def) => startJobWithLead(s, def.id, def.id), seeded)
      const creepcheck = arriveTips(started.creepcheck, started.work)
      return { ...started, creepcheck, phase: 'playing' }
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
    case 'tick': {
      if (state.phase !== 'playing') return state
      const work = reduceWork(state.work, action, playerId, [])
      if (work === state.work) return state
      const ticked = { ...state, work, mail: notifyNewMessages(state.work, work, state.mail) }
      const withLeads = arriveLeads(ticked, startJobWithLead)
      const creepcheck = arriveTips(withLeads.creepcheck, withLeads.work)
      return creepcheck === withLeads.creepcheck ? withLeads : { ...withLeads, creepcheck }
    }
    default: {
      if (CREEPCHECK_ACTIONS.has(action?.type)) {
        if (state.phase !== 'playing') return state
        const paid = hasPaidAccount(state.roles[playerId])
        const creepcheck = reduceCreepCheck(state.creepcheck, action as CreepCheckAction, paid)
        return creepcheck === state.creepcheck ? state : { ...state, creepcheck }
      }
      if (MAIL_ACTIONS.has(action?.type)) {
        if (state.phase !== 'playing' || !state.roles[playerId]) return state
        const mail = reduceMail(state.mail, action as MailAction, playerId, state.work.now)
        return mail === state.mail ? state : { ...state, mail }
      }
      if (!WORK_ACTIONS.has(action?.type) || state.phase !== 'playing') return state
      const role = state.roles[playerId]
      if (!role) return state
      const work = reduceWork(state.work, action as WorkAction, playerId, accessForRole(role))
      return work === state.work ? state : { ...state, work }
    }
  }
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
    roles: state.roles,
    myRole: state.roles[playerId] ?? null,
    work: viewWork(state.work, playerId),
    mail: viewMail(state.mail),
    creepcheck: viewCreepCheck(
      state.creepcheck,
      hasPaidAccount(state.roles[playerId]),
      paidRevealFor(state, playerId)
    ),
    debug: state.debugPlayers.includes(playerId) ? debugWork(state.work) : null,
  }
}

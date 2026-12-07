// The lead pipeline (chunk 2.7): new leads arrive in the shared inbox over time, so the players
// juggle many threads at once (design.md "Workload"). Runs inside reduceGame on system ticks and
// stays deterministic: randomness comes from a seeded PRNG whose state lives in game state.
// Every pacing number is in src/game/jobs/quick/tuning.ts.

import { LEAD_POOL, type JobDef, type WorkState } from './jobs'
import { DEFAULT_LEAD_SEED, LEAD_TUNING } from './jobs/quick/tuning'

export interface LeadsState {
  /** PRNG state (32-bit unsigned). */
  rng: number
  /** Game time the next lead is due. */
  nextAt: number
  /** Leads delivered so far (lead job ids are `lead<n>`). */
  count: number
  /**
   * The morning ramp (5.1): until `count` reaches this, leads come at the quick ramp pace, like
   * the first few of day 1. Optional so older saved shapes still load.
   */
  rampTo?: number
}

export function initialLeads(seed: number = DEFAULT_LEAD_SEED): LeadsState {
  return { rng: seed >>> 0, nextAt: LEAD_TUNING.firstAtMs, count: 0 }
}

/** A start action's seed, if it's a usable one (guest actions arrive over the network). */
export function validSeed(seed: unknown): number | null {
  return typeof seed === 'number' && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff
    ? seed
    : null
}

/** mulberry32: one step. Returns a float in [0, 1) and the next state. */
export function nextRandom(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) >>> 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next]
}

/** Jobs still running (any kind): what the cap on open threads counts. */
export function activeJobCount(work: WorkState): number {
  return Object.values(work.jobs).filter((j) => j.status === 'active').length
}

/**
 * Pool scams that could come in now. Every scam comes in once before any repeats. After that,
 * the only repeats are marks nobody answered: a scam can come round again (same mark and
 * dossier, a fresh thread) only if every run of it went cold, at least `repeatAfterMs` ago. A
 * mark trying again after being ignored reads naturally; one who paid and said goodbye, blocked
 * the players, walked off, or revealed himself (a dead end's reveal) never comes back.
 */
export function leadCandidates(work: WorkState): JobDef[] {
  const jobs = Object.values(work.jobs)
  const unused = LEAD_POOL.filter((def) => !jobs.some((j) => j.defId === def.id))
  if (unused.length) return unused
  return LEAD_POOL.filter((def) =>
    jobs
      .filter((j) => j.defId === def.id)
      .every(
        (j) =>
          j.outcome?.kind === 'ghosted' &&
          j.outcome.cold === true &&
          work.now - j.outcome.at >= LEAD_TUNING.repeatAfterMs
      )
  )
}

/** Picks the next lead: a dead end about `deadEndShare` of the time, if one is free. */
export function pickLead(work: WorkState, rng: number): { def: JobDef | null; rng: number } {
  const candidates = leadCandidates(work)
  if (!candidates.length) return { def: null, rng }
  const [r1, s1] = nextRandom(rng)
  const [r2, s2] = nextRandom(s1)
  const dead = candidates.filter((d) => d.deadEnd)
  const live = candidates.filter((d) => !d.deadEnd)
  const wantDead = r1 < LEAD_TUNING.deadEndShare
  const group = (wantDead ? dead : live).length ? (wantDead ? dead : live) : candidates
  return { def: group[Math.floor(r2 * group.length)]!, rng: s2 }
}

function gapAfter(count: number, rng: number, rampTo = 0): [number, number] {
  const ramp = count < LEAD_TUNING.rampLeads || count < rampTo
  const [lo, hi] = ramp ? LEAD_TUNING.rampGapMs : LEAD_TUNING.gapMs
  const [r, next] = nextRandom(rng)
  return [Math.round(lo + r * (hi - lo)), next]
}

/**
 * A new workday (5.1): the first lead comes as quickly as on day 1's morning, and the next few
 * at the ramp pace, so the inbox fills up again after the night's leads went cold.
 */
export function morningLeads(leads: LeadsState, now: number): LeadsState {
  return {
    ...leads,
    nextAt: Math.min(leads.nextAt, now + LEAD_TUNING.firstAtMs),
    rampTo: leads.count + LEAD_TUNING.rampLeads,
  }
}

/** Most leads one tick can deliver (a long, clamped tick shouldn't flood the inbox). */
const MAX_PER_TICK = 3

/**
 * Delivers any leads that are due, through `start` (which starts the job and drops its lead
 * email in the inbox). Generic over the state so it can live outside state.ts.
 */
export function arriveLeads<S extends { work: WorkState; leads: LeadsState }>(
  state: S,
  start: (state: S, defId: string, jobId: string) => S
): S {
  let s = state
  let leads = s.leads
  for (let i = 0; i < MAX_PER_TICK && s.work.now >= leads.nextAt; i++) {
    if (activeJobCount(s.work) >= LEAD_TUNING.maxActive) {
      leads = { ...leads, nextAt: s.work.now + LEAD_TUNING.retryMs }
      break
    }
    const picked = pickLead(s.work, leads.rng)
    if (!picked.def) {
      leads = { ...leads, rng: picked.rng, nextAt: s.work.now + LEAD_TUNING.retryMs }
      break
    }
    s = start(s, picked.def.id, `lead${leads.count + 1}`)
    const [gap, rng] = gapAfter(leads.count + 1, picked.rng, leads.rampTo)
    // Scheduled from when it was due, not from now, so tick sizes don't change the pace.
    leads = {
      ...leads,
      rng,
      count: leads.count + 1,
      nextAt: Math.max(leads.nextAt + gap, s.work.now + 1),
    }
  }
  return leads === s.leads ? s : { ...s, leads }
}

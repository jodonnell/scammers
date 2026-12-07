// Every number that sets the pace of the lead pipeline, in one place (chunk 2.7). Aim: 6–10
// threads open at once after the first few minutes, when two players can only work three or
// four properly. Derek stays the big five-minute job; the pool is quick email scams and dead ends.

import type { Tuning } from '../types'

/** When leads arrive (src/game/leads.ts). All game time. */
export const LEAD_TUNING = {
  /** The first pool lead lands this long after the start (Derek's lead arrives at once). */
  firstAtMs: 20_000,
  /** The first few leads come quicker, so the inbox fills up in the first few minutes… */
  rampLeads: 4,
  rampGapMs: [15_000, 30_000] as const,
  /** …then one every 25–45 seconds, picked at random (seeded, so the reducer stays pure). */
  gapMs: [25_000, 45_000] as const,
  /** No new lead while this many jobs are active: it waits until one ends or goes cold. */
  maxActive: 10,
  /** How long a held-back lead waits before trying again. */
  retryMs: 10_000,
  /** Roughly this share of leads are dead ends. */
  deadEndShare: 0.25,
  /** Once every scam has come in, a finished one can come round again after this long. */
  repeatAfterMs: 4 * 60_000,
} as const

/** The seed used when the start action doesn't bring a valid one. */
export const DEFAULT_LEAD_SEED = 0x5ca33e75

/**
 * Scoring and patience shared by every quick scam (each can override). Ignored, a quick mark
 * nudges once after `patienceMs` and gives up after the second wait: an unanswered lead goes
 * cold after 3 minutes. Critical moments use much shorter stage patience (in their data).
 */
export const QUICK_TUNING: Tuning = {
  onTopicTrust: 15,
  goodSuspicionDrop: 3,
  offTopicSuspicion: 12,
  likeTrust: 10,
  dislikeSuspicion: 15,
  wrongFactSuspicion: 30,
  contradictionSuspicion: 30,
  patienceMs: 90_000,
  patienceTrust: 10,
  giveUpAfterNudges: 2,
  replyDelayMs: 3_000,
  wary: { suspicionAtLeast: 45 },
  warm: { trustAtLeast: 45, suspicionBelow: 30 },
  startTrust: 25,
  startSuspicion: 15,
}

/** Trust a quick mark needs after the first answer to get to the ask. */
export const QUICK_HOOK_TRUST = 40

/** Dead ends are eager: they wait longer for a reply, which is exactly how they waste time. */
export const DEAD_END_PATIENCE = { patienceMs: 120_000, giveUpAfterNudges: 3 } as const

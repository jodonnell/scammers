// Every job the engine knows about, by id. A new job is a JobDef in its own file, added here.

import { DEREK_JOB_DEF } from './derek'
import { DEAD_ENDS } from './quick/deadEnds'
import { QUICK_SCAMS } from './quick/scams'
import type { JobDef } from './types'

/** Jobs that start the moment the game does (the Broker's big lead). */
export const STARTING_JOBS: readonly JobDef[] = [DEREK_JOB_DEF]

/** Leads that arrive over time (src/game/leads.ts): quick email scams and dead ends. */
export const LEAD_POOL: readonly JobDef[] = [...QUICK_SCAMS, ...DEAD_ENDS]

export const JOB_DEFS: readonly JobDef[] = [...STARTING_JOBS, ...LEAD_POOL]

const byId = new Map(JOB_DEFS.map((d) => [d.id, d]))

export function getJobDef(id: string): JobDef | undefined {
  return byId.get(id)
}

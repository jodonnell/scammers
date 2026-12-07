// Every job the engine knows about, by id. A new job is a JobDef in its own file, added here.

import { DEREK_JOB_DEF } from './derek'
import type { JobDef } from './types'

export const JOB_DEFS: readonly JobDef[] = [DEREK_JOB_DEF]

const byId = new Map(JOB_DEFS.map((d) => [d.id, d]))

export function getJobDef(id: string): JobDef | undefined {
  return byId.get(id)
}

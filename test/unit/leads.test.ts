import {
  LEAD_POOL,
  STARTING_JOBS,
  getJobDef,
  getPrompt,
  getStage,
  type JobOutcome,
} from '../../src/game/jobs'
import { DEFAULT_LEAD_SEED, LEAD_TUNING } from '../../src/game/jobs/quick/tuning'
import {
  activeJobCount,
  initialLeads,
  leadCandidates,
  nextRandom,
  validSeed,
} from '../../src/game/leads'
import {
  initialGameState,
  reduceGame,
  startJobWithLead,
  viewGame,
  type GameState,
} from '../../src/game/state'
import { factsAbout, getPerson } from '../../src/world'

const A = 'player-a'
const B = 'player-b'

function start(seed?: number): GameState {
  let s = reduceGame(initialGameState, { type: 'pickRole', role: 'A' }, A)
  s = reduceGame(s, { type: 'pickRole', role: 'B' }, B)
  return reduceGame(s, seed === undefined ? { type: 'start' } : { type: 'start', seed }, A)
}

const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, '')

/** Real-time ticks (one a second) for this long. */
function run(s: GameState, ms: number): GameState {
  for (let t = 0; t < ms; t += 1_000) s = tick(s, 1_000)
  return s
}

const leadJobs = (s: GameState) => Object.values(s.work.jobs).filter((j) => j.id.startsWith('lead'))

describe('lead pipeline', () => {
  it('starts with only the Broker’s Derek lead, then leads arrive on ticks', () => {
    let s = start(42)
    expect(Object.keys(s.work.jobs)).toEqual(STARTING_JOBS.map((d) => d.id))
    expect(s.mail.emails).toHaveLength(1)
    s = run(s, LEAD_TUNING.firstAtMs - 1_000)
    expect(leadJobs(s)).toHaveLength(0)
    s = run(s, 1_000)
    expect(leadJobs(s)).toHaveLength(1)
    // Its lead email is a GeeMale thread from the mark himself.
    const job = leadJobs(s)[0]!
    const def = getJobDef(job.defId)!
    const thread = s.mail.emails.find((e) => e.jobId === job.id)!
    expect(thread.kind).toBe('thread')
    expect(thread.from.name).toBe(getPerson(def.markId)!.name)
    expect(thread.subject).toBe(def.lead.subject)
    // The body isn't copied into state: it's the def's lead.
    expect(thread.body).toEqual([])
  })

  it('keeps arriving at a steady pace: 6–10 threads open after the first few minutes', () => {
    let s = start(7)
    const open: number[] = []
    for (let minute = 1; minute <= 12; minute++) {
      s = run(s, 60_000)
      open.push(activeJobCount(s.work))
    }
    // Nobody is replying, so ignored leads go cold, but new ones keep coming.
    expect(Math.max(...open.slice(0, 1))).toBeLessThan(6)
    for (const n of open.slice(3)) {
      expect(n).toBeGreaterThanOrEqual(5)
      expect(n).toBeLessThanOrEqual(LEAD_TUNING.maxActive)
    }
    expect(s.leads.count).toBeGreaterThanOrEqual(14)
  })

  it('is deterministic: the same seed brings the same leads at the same times', () => {
    const order = (seed: number) =>
      leadJobs(run(start(seed), 8 * 60_000)).map((j) => `${j.defId}@${j.startedAt}`)
    expect(order(1234)).toEqual(order(1234))
    expect(order(1234)).not.toEqual(order(99))
  })

  it('validates the seed (guest actions arrive over the network)', () => {
    expect(validSeed(5)).toBe(5)
    for (const bad of [-1, 1.5, 2 ** 32, '7', null, undefined, Number.NaN]) {
      expect(validSeed(bad)).toBeNull()
    }
    expect(start(-3).leads.rng).toBe(DEFAULT_LEAD_SEED)
    expect(start().leads.rng).toBe(DEFAULT_LEAD_SEED)
    expect(start(77).leads.rng).toBe(77)
    // The PRNG is pure.
    expect(nextRandom(77)).toEqual(nextRandom(77))
    expect(nextRandom(77)[0]).toBeGreaterThanOrEqual(0)
    expect(nextRandom(77)[0]).toBeLessThan(1)
  })

  it('never delivers leads before the game starts, and players can’t tick', () => {
    let s = reduceGame(initialGameState, { type: 'tick', ms: 60_000 }, '')
    expect(s.leads).toEqual(initialLeads())
    s = start(1)
    expect(reduceGame(s, { type: 'tick', ms: 60_000 }, A)).toBe(s)
  })

  it('holds new leads back while 10 jobs are active', () => {
    let s = start(3)
    s = { ...s, leads: { ...s.leads, nextAt: 1e12 } }
    LEAD_POOL.slice(0, LEAD_TUNING.maxActive - 1).forEach((def, i) => {
      s = startJobWithLead(s, def.id, `x${i}`)
    })
    expect(activeJobCount(s.work)).toBe(LEAD_TUNING.maxActive)
    s = { ...s, leads: { ...s.leads, nextAt: s.work.now } }
    const before = Object.keys(s.work.jobs).length
    s = tick(s, 1_000)
    expect(Object.keys(s.work.jobs)).toHaveLength(before)
    expect(s.leads.nextAt).toBe(s.work.now + LEAD_TUNING.retryMs)
  })

  it('brings every scam in once before any repeat, then only long-finished ones', () => {
    let s = start(5)
    s = { ...s, leads: { ...s.leads, nextAt: 1e12 } }
    expect(leadCandidates(s.work)).toHaveLength(LEAD_POOL.length)
    LEAD_POOL.forEach((def, i) => (s = startJobWithLead(s, def.id, `x${i}`)))
    // All in play: nothing to send.
    expect(leadCandidates(s.work)).toHaveLength(0)
    // Ignored, they all go cold; a while later they can come round again.
    s = run(s, 8 * 60_000)
    expect(activeJobCount(s.work)).toBe(1) // only Derek, who never gives up
    expect(leadCandidates(s.work).length).toBeGreaterThan(0)
  })

  it('only repeats marks who went cold, never ones who paid, blocked, walked off or revealed', () => {
    let s = start(5)
    s = { ...s, leads: { ...s.leads, nextAt: 1e12 } }
    LEAD_POOL.forEach((def, i) => (s = startJobWithLead(s, def.id, `x${i}`)))
    s = run(s, 12 * 60_000)
    const ended = (defId: string, outcome: JobOutcome): GameState => {
      const [id, job] = Object.entries(s.work.jobs).find(([, j]) => j.defId === defId)!
      return {
        ...s,
        work: { ...s.work, jobs: { ...s.work.jobs, [id]: { ...job, outcome } } },
      }
    }
    const at = s.work.now - LEAD_TUNING.repeatAfterMs
    s = ended('support-doreen', { kind: 'finished', at })
    s = ended('parcel-brad', { kind: 'ghosted', at }) // revealed and left
    s = ended('invoice-glenda', { kind: 'blocked', at })
    const ids = leadCandidates(s.work).map((d) => d.id)
    expect(ids).toContain('prize-marvin') // went cold
    expect(ids).not.toContain('support-doreen')
    expect(ids).not.toContain('parcel-brad')
    expect(ids).not.toContain('invoice-glenda')
    expect(ids).toHaveLength(LEAD_POOL.length - 3)
  })

  it('has well-formed pool data: stages, prompts and facts all exist', () => {
    for (const def of LEAD_POOL) {
      expect(def.channel, def.id).toBe('email')
      expect(def.alias?.address, def.id).toMatch(/@/)
      expect(getPerson(def.markId)?.kind, def.id).toBe('mark')
      expect(getPerson(def.personaId)?.kind, def.id).toBe('persona')
      for (const t of def.templates) {
        for (const stage of t.stages ?? [])
          expect(getStage(def, stage), `${def.id} ${t.id}`).toBeDefined()
        for (const b of t.blanks) {
          if (b.kind === 'mark') {
            // A research blank has something to find.
            const facts = factsAbout(def.markId).filter((f) => b.fields.includes(f.field))
            expect(facts.length, `${def.id} ${t.id}`).toBeGreaterThan(0)
          }
        }
      }
      expect(def.money.afterPaymentStage && getStage(def, def.money.afterPaymentStage)).toBeTruthy()
      const first = def.stages[0]!
      expect(getPrompt(def, first.id, first.prompts[0]!.id)?.lines, def.id).toBeUndefined()
    }
    expect(LEAD_POOL.filter((d) => d.deadEnd).length).toBeGreaterThanOrEqual(3)
    // Payouts vary a lot, so which lead to work matters.
    const limits = LEAD_POOL.filter((d) => !d.deadEnd).map((d) => d.money.limit)
    expect(Math.max(...limits) / Math.min(...limits)).toBeGreaterThan(20)
  })

  it('keeps the lead pipeline out of player views', () => {
    const s = run(start(9), 60_000)
    const view = viewGame(s, B) as unknown as Record<string, unknown>
    expect(view.leads).toBeUndefined()
    expect(JSON.stringify(view)).not.toContain('"rng"')
  })
})

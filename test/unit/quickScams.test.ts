import {
  CLOSED_HISTORY_MAX,
  LEAD_POOL,
  TONES,
  availableTemplates,
  getJobDef,
  type Fills,
  type JobDef,
  type ReplyTemplate,
  type Tone,
} from '../../src/game/jobs'
import { QUICK_REACTIONS } from '../../src/game/jobs/quick/build'
import { QUICK_TUNING } from '../../src/game/jobs/quick/tuning'
import { threadEmailFor, viewMail } from '../../src/game/mail'
import {
  initialGameState,
  reduceGame,
  startJobWithLead,
  viewGame,
  type GameState,
} from '../../src/game/state'
import { factsAbout } from '../../src/world'

const A = 'player-a'
const B = 'player-b'

/** Started, with the random lead pipeline switched off so each test controls its leads. */
function game(): GameState {
  let s = reduceGame(initialGameState, { type: 'pickRole', role: 'A' }, A)
  s = reduceGame(s, { type: 'pickRole', role: 'B' }, B)
  s = reduceGame(s, { type: 'start', seed: 1 }, A)
  return { ...s, leads: { ...s.leads, nextAt: 1e12 } }
}

const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, '')
/** Waits in ticks the reducer accepts (one tick is clamped to a minute). */
function wait(s: GameState, ms: number): GameState {
  for (let left = ms; left > 0; left -= 30_000) s = tick(s, Math.min(30_000, left))
  return s
}
const job = (s: GameState, id = 'q1') => s.work.jobs[id]!
const send = (
  s: GameState,
  templateId: string,
  fills: Fills = {},
  tone: Tone = 'sweet',
  by = A,
  jobId = 'q1'
) => reduceGame(s, { type: 'sendReply', jobId, templateId, tone, fills }, by)
const file = (s: GameState, factId: string, by = A) =>
  reduceGame(s, { type: 'fileFact', factId }, by)
const entryFor = (s: GameState, markId: string, factId: string) =>
  s.work.dossiers[markId]!.find((e) => e.factId === factId)!.id
const markLines = (s: GameState, id = 'q1') =>
  job(s, id)
    .thread.messages.filter((m) => m.from === 'mark')
    .map((m) => m.text)

describe('a quick scam over email', () => {
  it('completes: answer the lead with a researched detail, ask, get paid', () => {
    let s = startJobWithLead(game(), 'support-doreen', 'q1')
    const thread = threadEmailFor(viewMail(s.mail), 'q1')!
    expect(thread.kind).toBe('thread')
    expect(thread.openedBy).toBeNull()
    // Either player opens it; the mark is waiting from the start.
    s = reduceGame(s, { type: 'openEmail', emailId: thread.id }, B)
    expect(job(s).waitingSince).toBe(s.work.now)

    // B found Tyler on Snoogle and filed him.
    s = file(s, 'doreen.grandson', B)
    s = reduceGame(s, { type: 'claimThread', jobId: 'q1' }, B)
    s = send(
      s,
      'answer.grandson',
      { grandson: entryFor(s, 'doreen', 'doreen.grandson') },
      'sweet',
      B
    )
    expect(job(s).stage).toBe('ask')
    s = tick(s, QUICK_TUNING.replyDelayMs * 2)
    expect(markLines(s).join(' ')).toMatch(/Tyler/)
    expect(markLines(s).join(' ')).toMatch(/\$400/)
    // The mark's reply bumps the thread back to unread for both players.
    expect(threadEmailFor(viewMail(s.mail), 'q1')!.openedBy).toBeNull()
    expect(threadEmailFor(viewMail(s.mail), 'q1')!.count).toBe(3)

    // A asks (and collects).
    s = send(s, 'ask.removal', { amount: 300, method: 'giftCards' }, 'sweet', A)
    expect(job(s).payments).toEqual([
      expect.objectContaining({ amount: 300, asked: 300, collector: A, method: 'giftCards' }),
    ])
    expect(job(s).status).toBe('done')
    s = tick(s, QUICK_TUNING.replyDelayMs * 2)
    expect(markLines(s).at(-2)).toMatch(/\$300/)
    expect(job(s).outcome).toEqual({ kind: 'finished', at: expect.any(Number) })
    // Done: no more replies.
    expect(send(s, 'ask.removal', { amount: 100, method: 'giftCards' })).toBe(s)
    // The collector sees the payment; the partner only sees the thank-you.
    expect(viewGame(s, A).work.jobs.q1!.myPayments).toHaveLength(1)
    expect(viewGame(s, B).work.jobs.q1!.myPayments).toHaveLength(0)
    // No InstaBrag notifications for email jobs: the emails are the thread.
    expect(s.mail.emails.filter((e) => e.jobId === 'q1').map((e) => e.kind)).toEqual(['thread'])
  })

  it('skipping the research pays less, and a wrong detail costs trust', () => {
    // Generic answer: he wants more before he'll get to the money.
    let s = startJobWithLead(game(), 'invoice-glenda', 'q1')
    s = send(s, 'answer.vague')
    expect(job(s).stage).toBe('hook')
    s = tick(s, 10_000)
    s = send(s, 'answer.vague')
    s = tick(s, 10_000)
    expect(job(s).stage).toBe('ask')
    s = send(s, 'ask.invoice', { amount: 2_000, method: 'wire' })
    expect(job(s).payments[0]!.amount).toBeLessThan(2_000)

    // A typed, wrong supplier: suspicion, no trust, and he says so.
    let w = startJobWithLead(game(), 'invoice-glenda', 'q1')
    w = reduceGame(
      w,
      { type: 'fileFact', subject: 'glenda', field: 'supplier', value: 'Acme Flour' },
      A
    )
    const before = job(w).suspicion
    w = send(w, 'answer.supplier', { supplier: w.work.dossiers.glenda![0]!.id })
    expect(job(w).suspicion).toBeGreaterThan(before)
    w = tick(w, 10_000)
    expect(markLines(w)[0]).toMatch(/Acme Flour\?/)
  })

  it('every quick scam can be won with good play, and greed is punished', () => {
    for (const def of LEAD_POOL.filter((d) => !d.deadEnd)) {
      let s = startJobWithLead(game(), def.id, 'q1')
      for (const fact of factsAbout(def.markId)) s = file(s, fact.id)
      const tone = bestTone(def)
      const hook = bestTemplate(def, 'hook', 'hook.lead')
      s = send(s, hook.id, fillsFor(s, def, hook), tone)
      s = tick(s, 10_000)
      expect(job(s).stage, def.id).toBe('ask')
      const ask = def.templates.find((t) => t.completes)!
      s = send(s, ask.id, { amount: def.money.comfortable, method: cleanMethod(ask) }, tone)
      expect(
        job(s).payments.map((p) => p.amount),
        def.id
      ).toEqual([def.money.comfortable])
      expect(job(s).status, def.id).toBe('done')

      // Asking for double what he has: he ghosts (or refuses), and never pays.
      let g = startJobWithLead(game(), def.id, 'q1')
      for (const fact of factsAbout(def.markId)) g = file(g, fact.id)
      g = send(g, hook.id, fillsFor(g, def, hook), tone)
      g = tick(g, 10_000)
      g = send(g, ask.id, { amount: def.money.limit * 3, method: cleanMethod(ask) }, tone)
      expect(job(g).payments, def.id).toHaveLength(0)
    }
  })
})

describe('dead ends', () => {
  it('never pay, however well they’re played', () => {
    for (const def of LEAD_POOL.filter((d) => d.deadEnd)) {
      let s = startJobWithLead(game(), def.id, 'q1')
      const tone = bestTone(def)
      const hook = bestTemplate(def, 'hook', 'hook.lead')
      s = send(s, hook.id, fillsFor(s, def, hook), tone)
      s = tick(s, 10_000)
      const ask = def.templates.find((t) => t.completes)!
      for (let i = 0; i < 8 && job(s).status === 'active'; i++) {
        expect(job(s).turn, def.id).toBe('persona')
        // Alternate small asks and chat.
        const chat = availableTemplates(def, job(s).stage, job(s).promptId).find(
          (t) => !t.completes && t.blanks.every((b) => b.kind !== 'mark')
        )!
        s =
          i % 2 === 0
            ? send(s, ask.id, { amount: 50 + i, method: cleanMethod(ask) }, tone)
            : send(s, chat.id, fillsFor(s, def, chat), tone)
        s = tick(s, 10_000)
      }
      expect(job(s).payments, def.id).toEqual([])
    }
  })

  it('strings players along with warm promises until they stop answering', () => {
    let s = startJobWithLead(game(), 'pension-reginald', 'q1')
    s = send(s, 'answer.increase')
    s = tick(s, 10_000)
    s = send(s, 'ask.fee', { amount: 200, method: 'wire' })
    s = tick(s, 10_000)
    expect(markLines(s).join(' ')).toMatch(/first of the month|diary|nearly done/i)
    expect(job(s).status).toBe('active')
    expect(job(s).payments).toEqual([])
    // Ignored, he gives up on the same clock as a real mark.
    s = tick(s, 60_000)
    s = tick(s, 60_000)
    expect(job(s).status).toBe('active')
    for (let i = 0; i < 6; i++) s = tick(s, 60_000)
    expect(job(s).status).toBe('ghosted')
  })

  it('a scam-baiter reveals himself after a few emails and leaves', () => {
    let s = startJobWithLead(game(), 'parcel-brad', 'q1')
    s = send(s, 'answer.fee')
    s = tick(s, 10_000)
    for (let i = 0; i < 3; i++) {
      expect(job(s).status).toBe('active')
      s = send(s, 'answer.dodge')
      s = tick(s, 10_000)
    }
    expect(job(s).status).toBe('ghosted')
    expect(markLines(s).at(-1)).toMatch(/ScamBait Brad|stream/)
    expect(job(s).payments).toEqual([])
    // Not cold: he left on purpose.
    expect(job(s).outcome).toEqual({ kind: 'ghosted', at: expect.any(Number) })
  })
})

describe('dead ends in disguise', () => {
  it('wait for a reply exactly as long as real marks do', () => {
    const patience = (d: JobDef) => [
      d.tuning.patienceMs,
      d.tuning.giveUpAfterNudges,
      d.tuning.replyDelayMs,
    ]
    const real = new Set(LEAD_POOL.filter((d) => !d.deadEnd).map((d) => patience(d).join()))
    for (const def of LEAD_POOL.filter((d) => d.deadEnd)) {
      expect(real, def.id).toContain(patience(def).join())
      // No critical-moment windows either: those are a real scam's tell, not a dead end's.
      expect(
        def.stages.every((st) => st.patienceMs === undefined),
        def.id
      ).toBe(true)
    }
  })

  it('answer an ask sent as the very first reply exactly like a real mark does', () => {
    const notYet = Object.values(QUICK_REACTIONS.notYet!).flat()
    const reactions = new Map<string, string>()
    for (const def of LEAD_POOL) {
      let s = startJobWithLead(game(), def.id, 'q1')
      const ask = def.templates.find((t) => t.completes)!
      const amount = ask.blanks.find((b) => b.kind === 'amount')!
      s = send(s, ask.id, {
        amount: amount.kind === 'amount' ? amount.min : 0,
        method: cleanMethod(ask),
      })
      s = tick(s, 10_000)
      expect(job(s).stage, def.id).toBe('hook')
      expect(job(s).payments, def.id).toEqual([])
      // "Not yet", then he repeats his question (his own words, like any mark).
      const reply = markLines(s)[0]!
      expect(notYet, `${def.id}: ${reply}`).toContain(reply)
      reactions.set(def.id, reply)
    }
    // Same mood at the start, same words: a dead end can't be told apart this way.
    const dead = LEAD_POOL.filter((d) => d.deadEnd).map((d) => reactions.get(d.id))
    const real = LEAD_POOL.filter((d) => !d.deadEnd).map((d) => reactions.get(d.id))
    for (const r of dead) expect(real).toContain(r)
  })

  it('react to a big early ask like real marks: too much, or gone', () => {
    const tooMuch = Object.values(QUICK_REACTIONS.tooMuch!).flat()
    const ghost = Object.values(QUICK_REACTIONS.ghost!).flat()
    for (const def of LEAD_POOL) {
      expect(def.money.limit, def.id).toBeGreaterThanOrEqual(100)
      expect(def.money.limit, def.id).toBeLessThanOrEqual(10_000)
      const ask = def.templates.find((t) => t.completes)!
      const early = (amount: number) => {
        const s = startJobWithLead(game(), def.id, 'q1')
        return tick(send(s, ask.id, { amount, method: cleanMethod(ask) }), 10_000)
      }
      // A bit over his limit: "that's too much", whoever he is.
      const over = early(Math.round(def.money.limit * 1.5))
      expect(tooMuch, def.id).toContain(markLines(over)[0])
      expect(job(over).status, def.id).toBe('active')
      // Way over: he walks.
      const way = early(def.money.limit * 3)
      expect(ghost, def.id).toContain(markLines(way).at(-1))
      expect(job(way).status, def.id).toBe('ghosted')
    }
  })

  it('use the same stage ids as real scams, and no def id gives them away', () => {
    for (const def of LEAD_POOL) {
      expect(def.id).not.toMatch(/dead/)
      for (const stage of def.stages) expect(['hook', 'ask', 'bye'], def.id).toContain(stage.id)
    }
  })
})

describe('time pressure', () => {
  it('an ignored lead nudges once, then goes cold', () => {
    let s = startJobWithLead(game(), 'prize-marvin', 'q1')
    const patience = QUICK_TUNING.patienceMs
    s = wait(s, patience - 1_000)
    expect(markLines(s)).toEqual([])
    s = tick(s, 1_000)
    expect(markLines(s)).toHaveLength(1) // "Hello? Just checking you got my email!"
    expect(threadEmailFor(viewMail(s.mail), 'q1')!.count).toBe(2)
    s = wait(s, patience)
    expect(job(s).status).toBe('ghosted')
    expect(job(s).outcome).toMatchObject({ kind: 'ghosted', cold: true })
    expect(markLines(s)).toHaveLength(2)
    expect(send(s, 'answer.delivery')).toBe(s)
  })

  it('critical moment: Earl at the kiosk waits 25 seconds, not a second more', () => {
    const atKiosk = () => {
      let s = startJobWithLead(game(), 'power-earl', 'q1')
      s = send(s, 'answer.meter')
      s = tick(s, 10_000)
      s = send(s, 'answer.meter')
      s = tick(s, 10_000)
      expect(job(s).stage).toBe('ask')
      expect(markLines(s).join(' ')).toMatch(/kiosk/)
      return s
    }
    // Too slow: he walks away.
    let s = tick(atKiosk(), 25_000)
    expect(job(s).status).toBe('ghosted')
    expect(job(s).outcome).toMatchObject({ cold: true })
    expect(markLines(s).at(-1)).toMatch(/timed out/)
    expect(send(s, 'ask.kiosk', { amount: 384, method: 'voucher' })).toBe(s)
    // In time: he pays.
    s = tick(atKiosk(), 15_000)
    s = send(s, 'ask.kiosk', { amount: 384, method: 'voucher' })
    expect(job(s).payments.map((p) => p.amount)).toEqual([expect.any(Number)])
  })

  it('critical moment: Sterling is gone in 40 seconds if nobody answers his lead', () => {
    let s = startJobWithLead(game(), 'ipo-sterling', 'q1')
    s = tick(s, 39_000)
    expect(job(s).status).toBe('active')
    s = tick(s, 1_000)
    expect(job(s).status).toBe('ghosted')
    expect(markLines(s).at(-1)).toMatch(/Boarding/)
  })

  it('blocks on an email job don’t burn the alias', () => {
    let s = startJobWithLead(game(), 'support-doreen', 'q1')
    s = {
      ...s,
      work: { ...s.work, jobs: { ...s.work.jobs, q1: { ...job(s), suspicion: 95 } } },
    }
    s = send(s, 'answer.blame')
    expect(job(s).status).toBe('failed')
    expect(s.work.burnedPersonas).toEqual([])
  })
})

describe('the thread email', () => {
  const thread = (s: GameState) => threadEmailFor(viewMail(s.mail), 'q1')
  const live = (s: GameState) =>
    s.mail.emails.filter((e) => e.jobId === 'q1' && !e.deletedBy && e.kind === 'thread')

  it('stays archived through a nudge, and comes back for a real reply', () => {
    let s = startJobWithLead(game(), 'prize-marvin', 'q1')
    s = reduceGame(s, { type: 'archiveEmail', emailId: thread(s)!.id, archived: true }, A)
    s = wait(s, QUICK_TUNING.patienceMs)
    expect(markLines(s)).toHaveLength(1) // the nudge
    expect(thread(s)).toMatchObject({ archived: true, count: 2 })
    s = send(s, 'answer.delivery')
    s = tick(s, 10_000)
    expect(thread(s)).toMatchObject({ archived: false, openedBy: null })
  })

  it('stays deleted when he gives up, and comes back only if he answers the players', () => {
    let s = startJobWithLead(game(), 'prize-marvin', 'q1')
    s = reduceGame(s, { type: 'deleteEmail', emailId: thread(s)!.id }, B)
    s = wait(s, QUICK_TUNING.patienceMs * 2)
    expect(job(s).status).toBe('ghosted')
    expect(live(s)).toEqual([])

    let r = startJobWithLead(game(), 'prize-marvin', 'q1')
    r = reduceGame(r, { type: 'deleteEmail', emailId: thread(r)!.id }, B)
    r = send(r, 'answer.delivery') // somebody answered from elsewhere before the delete
    r = tick(r, 10_000)
    expect(live(r)).toHaveLength(1)
  })
})

describe('the view', () => {
  it('stays bounded however many threads have closed', () => {
    const sizes: number[] = []
    for (const n of [30, 60]) {
      let s = game()
      for (let i = 0; i < n; i++) {
        s = startJobWithLead(s, LEAD_POOL[i % LEAD_POOL.length]!.id, `old${i}`)
        if (i % 5 === 4) s = wait(s, 60_000) // spread them out
      }
      s = wait(s, 12 * 60_000) // everything goes cold, long ago
      expect(Object.values(s.work.jobs).filter((j) => j.status === 'active')).toHaveLength(1)
      const view = viewGame(s, A).work
      const full = Object.values(view.jobs).filter((j) => j.hiddenMessages === 0)
      expect(full.length).toBeLessThanOrEqual(CLOSED_HISTORY_MAX + 1)
      for (const j of Object.values(view.jobs)) {
        if (j.hiddenMessages) expect(j.messages.length).toBe(1)
      }
      // The host still has every message.
      expect(s.work.jobs.old0!.thread.messages.length).toBeGreaterThan(1)
      sizes.push(JSON.stringify(view.jobs).length)
    }
    // Each extra closed thread costs a small summary, not its whole history.
    expect((sizes[1]! - sizes[0]!) / 30).toBeLessThan(800)
  })
})

// ---- A tiny "good player" for the data checks ----

function bestTone(def: JobDef): Tone {
  return [...TONES].sort((a, b) => def.tonePrefs[b] - def.tonePrefs[a])[0]!
}

/** The answer with the best trust effect (and no suspicion) for this prompt. */
function bestTemplate(def: JobDef, stage: string, prompt: string): ReplyTemplate {
  return availableTemplates(def, stage, prompt)
    .filter((t) => !t.completes && !(t.effects?.suspicion ?? 0))
    .sort((a, b) => (b.effects?.trust ?? 0) - (a.effects?.trust ?? 0))[0]!
}

function fillsFor(s: GameState, def: JobDef, t: ReplyTemplate): Fills {
  const fills: Fills = {}
  for (const b of t.blanks) {
    if (b.kind === 'mark') {
      fills[b.id] = s.work.dossiers[def.markId]!.find((e) => b.fields.includes(e.field))!.id
    } else if (b.kind === 'persona') fills[b.id] = 'Kevin'
    else if (b.kind === 'choice') fills[b.id] = b.options[0]!.id
  }
  return fills
}

/** A payment method with no side effects. */
function cleanMethod(t: ReplyTemplate): string {
  const blank = t.blanks.find((b) => b.id === 'method')
  if (!blank || blank.kind !== 'choice') throw new Error('no method')
  return blank.options.find((o) => !o.effects)!.id
}

it('getJobDef knows every pool scam', () => {
  for (const def of LEAD_POOL) expect(getJobDef(def.id)).toBe(def)
})

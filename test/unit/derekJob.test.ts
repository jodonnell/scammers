import {
  CLAIM_TTL_MS,
  MAX_ENTRIES_PER_MARK,
  MAX_TICK_MS,
  startJob,
  viewWork,
  DEREK_JOB_DEF,
  looseMatch,
  matchesFact,
  previewReply,
  replyOptions,
  type Fills,
  type Tone,
} from '../../src/game/jobs'
import {
  initialGameState,
  reduceGame,
  viewGame,
  type GameAction,
  type GameState,
} from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { FACTS, getFact } from '../../src/world'

const A = 'player-a'
const B = 'player-b'

function started(): GameState {
  let s = reduceGame(initialGameState, { type: 'pickRole', role: 'A' }, A)
  s = reduceGame(s, { type: 'pickRole', role: 'B' }, B)
  return reduceGame(s, { type: 'start' }, A)
}

const act = (s: GameState, action: GameAction, player = B) => reduceGame(s, action, player)
/** Only the host's system dispatch can move the clock. */
const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)
const job = (s: GameState) => s.work.jobs.derek!
const lastId = (s: GameState) => `e${s.work.seq}`

/** Tick until Derek has finished typing. */
function waitForDerek(s: GameState): GameState {
  for (let i = 0; i < 20 && job(s).thread.pending.length > 0; i++) s = tick(s, 1000)
  return s
}

function file(s: GameState, factId: string, player = A): GameState {
  return act(s, { type: 'fileFact', factId }, player)
}

function type(s: GameState, field: string, value: string, player = A): GameState {
  const action = { type: 'fileFact', subject: 'derek', field, value } as GameAction
  return act(s, action, player)
}

function reply(s: GameState, templateId: string, tone: Tone, fills: Fills = {}, player = B) {
  const next = act(s, { type: 'sendReply', jobId: 'derek', templateId, tone, fills }, player)
  expect(next, `reply ${templateId} was rejected`).not.toBe(s)
  return waitForDerek(next)
}

const derekSaid = (s: GameState) =>
  job(s)
    .thread.messages.filter((m) => m.from === 'mark')
    .map((m) => m.text)

/** Opener through to the ask, played well. */
function playToAsk(): GameState {
  let s = started()
  s = file(s, 'derek.petName')
  const pet = lastId(s)
  s = reply(s, 'opener.hook', 'funny', { hook: pet })
  s = reply(s, 'answer.trail', 'funny', { trail: 'Wildwood Trail' })
  // Player A found the sister's name on CreepCheck's paid tier.
  s = file(s, 'derek.sister', A)
  s = reply(s, 'answer.sisterNamed', 'sweet', { sister: lastId(s) })
  s = reply(s, 'answer.city', 'funny', { city: 'Denver' })
  expect(job(s).stage).toBe('video')
  s = reply(s, 'excuse.pick', 'funny', { excuse: 'camera' })
  expect(job(s).stage).toBe('ask')
  return s
}

describe('Derek job: setup and views', () => {
  it('starts when the game starts, with Mila’s starting sheet and an empty dossier', () => {
    const s = started()
    expect(job(s)).toMatchObject({ status: 'active', stage: 'opener', turn: 'persona' })
    expect(s.work.dossiers.derek).toEqual([])
    expect(s.work.personaSheets.mila!.map((e) => e.factId).sort()).toEqual(
      FACTS.filter((f) => f.subject === 'mila')
        .map((f) => f.id)
        .sort()
    )
    expect(initialGameState.work.jobs).toEqual({})
  })

  it('keeps hidden meters out of views unless debug is on', () => {
    let s = started()
    const view = viewGame(s, A)
    expect(view.debug).toBeNull()
    const json = JSON.stringify(view)
    expect(json).not.toMatch(/trust|suspicion|patience/)
    s = act(s, { type: 'setDebug', on: true })
    expect(viewGame(s, B).debug!.derek).toMatchObject({ trust: 10, suspicion: 10, mood: 'neutral' })
    // Only for the player who asked, and never with payment records.
    expect(viewGame(s, A).debug).toBeNull()
    expect(JSON.stringify(viewGame(s, B).debug)).not.toContain('payments')
    s = act(s, { type: 'setDebug', on: false })
    expect(viewGame(s, B).debug).toBeNull()
  })

  it('hides Derek’s reply until he has finished typing', () => {
    let s = started()
    s = file(s, 'derek.petName')
    const pet = lastId(s)
    s = act(s, {
      type: 'sendReply',
      jobId: 'derek',
      templateId: 'opener.hook',
      tone: 'funny',
      fills: { hook: pet },
    })
    const view = viewGame(s, A).work.jobs.derek!
    expect(view.markTyping).toBe(true)
    expect(view.messages).toHaveLength(1)
    expect(JSON.stringify(view)).not.toContain('Forest Park')
    s = waitForDerek(s)
    expect(viewGame(s, A).work.jobs.derek!.messages.at(-1)!.text).toContain('Forest Park')
  })

  it('offers reply templates with fillable blanks for the composer', () => {
    let s = started()
    s = file(s, 'derek.petName')
    s = file(s, 'derek.dislikesSports')
    s = file(s, 'derek.city')
    const options = replyOptions(viewGame(s, A).work, 'derek')
    expect(options.map((o) => o.template.id).sort()).toEqual(['opener.generic', 'opener.hook'])
    const hook = options.find((o) => o.template.id === 'opener.hook')!
    expect(hook.typeLabel).toBe('Open')
    const blank = hook.blanks[0]!
    expect('entries' in blank && blank.entries.map((e) => e.factId)).toEqual([
      'derek.petName',
      'derek.dislikesSports',
    ])
    const text = previewReply(viewGame(s, A).work, 'derek', 'opener.hook', 'funny', { hook: 'e1' })
    expect(text).toContain('Segfault')
    expect(previewReply(viewGame(s, A).work, 'derek', 'opener.hook', 'funny', {})).toBeNull()
  })
})

describe('Derek job: dossier', () => {
  it('records who filed a fact and how', () => {
    let s = started()
    s = file(s, 'derek.petName', A)
    s = type(s, 'sister', 'karen', B)
    expect(s.work.dossiers.derek).toMatchObject([
      { factId: 'derek.petName', source: 'clicked', filedBy: A, value: 'Segfault' },
      { field: 'sister', source: 'typed', filedBy: B, value: 'karen' },
    ])
  })

  it('only lets a player click facts their role can see, and only once', () => {
    let s = started()
    expect(act(s, { type: 'fileFact', factId: 'derek.stockVested' }, A)).toBe(s) // friends-only
    expect(act(s, { type: 'fileFact', factId: 'derek.salary' }, B)).toBe(s) // paid
    s = file(s, 'derek.salary', A)
    expect(act(s, { type: 'fileFact', factId: 'derek.salary' }, B)).toBe(s)
    expect(act(s, { type: 'fileFact', factId: 'mila.dog' }, B)).toBe(s) // not a mark
    expect(act(s, { type: 'fileFact', factId: 'nope' }, B)).toBe(s)
  })

  it('editing an entry makes it typed; an empty value leaves a tombstone', () => {
    let s = started()
    s = file(s, 'derek.petName', A)
    const id = lastId(s)
    s = act(s, { type: 'editFact', entryId: id, value: 'Segfalt' }, B)
    const entry = s.work.dossiers.derek![0]!
    expect(entry).toMatchObject({ source: 'typed', value: 'Segfalt', editedBy: B, filedBy: A })
    expect(entry.factId).toBeUndefined()
    s = act(s, { type: 'editFact', entryId: id, value: '  ' }, A)
    expect(viewGame(s, B).work.dossiers.derek).toMatchObject([
      { id, value: 'Segfalt', deletedBy: A, filedBy: A, editedBy: B },
    ])
    // Deleted entries can't be edited or used in replies.
    expect(act(s, { type: 'editFact', entryId: id, value: 'Segfault' })).toBe(s)
    const opener = replyOptions(viewGame(s, B).work, 'derek').find(
      (o) => o.template.id === 'opener.hook'
    )!
    expect(opener.blanks[0]).toMatchObject({ entries: [] })
    expect(
      act(s, {
        type: 'sendReply',
        jobId: 'derek',
        templateId: 'opener.hook',
        tone: 'sweet',
        fills: { hook: id },
      })
    ).toBe(s)
    // The fact can be clicked in again.
    expect(file(s, 'derek.petName').work.dossiers.derek).toHaveLength(2)
  })

  it('caps dossier entries per mark', () => {
    let s = started()
    for (let i = 0; i < MAX_ENTRIES_PER_MARK + 5; i++) s = type(s, 'interests', `thing ${i}`)
    expect(s.work.dossiers.derek).toHaveLength(MAX_ENTRIES_PER_MARK)
  })

  it('matches typed facts forgivingly', () => {
    const pet = getFact('derek.petName')!
    expect(matchesFact('segfault', pet)).toBe(true)
    expect(matchesFact('  SEGFALT ', pet)).toBe(true)
    expect(matchesFact('Segfault the cat', pet)).toBe(true)
    expect(matchesFact('Mr. Whiskers', pet)).toBe(false)
    expect(matchesFact('$190k', getFact('derek.salary')!)).toBe(true)
    expect(matchesFact('80000', getFact('derek.salary')!)).toBe(false)
    expect(matchesFact('pdx', getFact('derek.city')!)).toBe(true)
    expect(looseMatch('Denver, CO', ['denver'])).toBe(true)
    expect(looseMatch('Dover', ['Denver'])).toBe(false)
  })
})

describe('Derek job: playthroughs', () => {
  it('a full successful playthrough gets paid', () => {
    let s = playToAsk()
    // The persona sheet picked up what Mila said.
    const sheet = s.work.personaSheets.mila!
    expect(sheet.find((e) => e.field === 'trail')).toMatchObject({
      value: 'Wildwood Trail',
      source: 'reply',
      addedBy: B,
    })
    expect(sheet.find((e) => e.field === 'city')?.value).toBe('Denver')
    expect(sheet.find((e) => e.field === 'camera')?.value).toBe('broken')

    s = reply(s, 'ask.money', 'funny', { story: 'client', amount: 10_000, method: 'wire' }, A)
    // Played this well, he sends a little extra. The payment records who asked.
    expect(job(s).payments).toMatchObject([
      { asked: 10_000, amount: 11_000, method: 'wire', story: 'client', collector: A },
    ])
    expect(derekSaid(s).some((t) => t.includes('$11,000'))).toBe(true)
    // Paying doesn't end the job: the conversation carries on.
    expect(job(s)).toMatchObject({ status: 'active', stage: 'after', turn: 'persona' })
    // Only the collector sees the payment record.
    expect(viewGame(s, A).work.jobs.derek!.myPayments).toHaveLength(1)
    expect(viewGame(s, B).work.jobs.derek!.myPayments).toEqual([])
  })

  it('a gullible mark can be asked again, at a growing cost, until his limit runs out', () => {
    let s = playToAsk()
    s = act(s, { type: 'setDebug', on: true })
    s = reply(s, 'ask.money', 'funny', { story: 'client', amount: 10_000, method: 'wire' })
    const after1 = viewGame(s, B).debug!.derek!
    expect(after1.remainingLimit).toBe(DEREK_JOB_DEF.money.limit - 11_000)
    s = reply(s, 'flirt.easy', 'funny')
    s = reply(s, 'ask.money', 'sweet', { story: 'vet', amount: 3_000, method: 'wire' })
    const after2 = viewGame(s, B).debug!.derek!
    expect(job(s).payments).toHaveLength(2)
    expect(job(s).payments[1]!.collector).toBe(B)
    expect(after2.suspicion).toBeGreaterThan(after1.suspicion)
    expect(after2.remainingLimit).toBeLessThan(after1.remainingLimit)
  })

  it('asking way past his limit turns a warm mark into a time-waster who never pays', () => {
    let s = playToAsk()
    s = act(s, { type: 'setDebug', on: true })
    s = reply(s, 'ask.money', 'funny', { story: 'client', amount: 80_000, method: 'wire' })
    expect(job(s)).toMatchObject({ status: 'active', timeWaster: true, payments: [] })
    // From the outside it looks like a promise, not a no.
    expect(derekSaid(s).some((t) => /Friday|next week|couple of days|pending/i.test(t))).toBe(true)
    expect(JSON.stringify(viewGame(s, B).work)).not.toContain('timeWaster')
    // Even a sensible ask never pays now.
    for (let i = 0; i < 2; i++) {
      s = reply(s, 'ask.money', 'sweet', { story: 'vet', amount: 1_000, method: 'wire' })
    }
    expect(job(s).payments).toEqual([])
  })

  it('asking way past his limit when he isn’t warm makes him ghost', () => {
    let s = playToAsk()
    // Leave him waiting until he cools off.
    for (let i = 0; i < 8; i++) s = tick(s, 60_000)
    s = act(s, { type: 'setDebug', on: true })
    expect(viewGame(s, B).debug!.derek!.mood).not.toBe('warm')
    s = reply(s, 'ask.money', 'funny', { story: 'client', amount: 80_000, method: 'wire' })
    expect(job(s)).toMatchObject({ status: 'ghosted', turn: 'done', outcome: { kind: 'ghosted' } })
    expect(s.work.burnedPersonas).toEqual([])
    // Thread's dead.
    const count = job(s).thread.messages.length
    s = tick(s, 60_000)
    s = tick(s, 60_000)
    expect(job(s).thread.messages).toHaveLength(count)
    expect(
      act(s, {
        type: 'sendReply',
        jobId: 'derek',
        templateId: 'answer.stall',
        tone: 'sweet',
        fills: {},
      })
    ).toBe(s)
  })

  it('wrong facts get Mila blocked and burn the persona', () => {
    let s = started()
    s = type(s, 'petName', 'Mr. Whiskers')
    const wrong = lastId(s)
    s = reply(s, 'opener.hook', 'funny', { hook: wrong })
    expect(derekSaid(s)[0]).toContain('Mr. Whiskers')
    for (let i = 0; i < 5 && job(s).status === 'active'; i++) {
      s = reply(s, 'changeSubject.topic', 'funny', { topic: wrong })
    }
    expect(job(s).status).toBe('failed')
    expect(job(s).outcome?.kind).toBe('blocked')
    expect(job(s).turn).toBe('done')
    expect(s.work.burnedPersonas).toEqual(['mila'])
    expect(derekSaid(s).at(-1)).toContain('Blocked and reported')
  })

  it('a persona contradiction raises suspicion', () => {
    let s = started()
    s = act(s, { type: 'setDebug', on: true })
    s = file(s, 'derek.petName')
    const pet = lastId(s)
    s = reply(s, 'opener.hook', 'funny', { hook: pet })
    s = reply(s, 'answer.trail', 'funny', { trail: 'Wildwood Trail' })
    s = reply(s, 'answer.sisterCharm', 'sweet')
    s = reply(s, 'answer.city', 'funny', { city: 'Denver' })
    // The night-shift excuse contradicts Mila's starting job,
    // "freelance UX designer".
    const before = viewGame(s, B).debug!.derek!.suspicion
    s = reply(s, 'excuse.pick', 'sweet', { excuse: 'nightShift' })
    const after = viewGame(s, B).debug!.derek!.suspicion
    expect(after - before).toBeGreaterThanOrEqual(25)
    expect(derekSaid(s).some((t) => t.includes('night-shift nurse'))).toBe(true)
    // The contradiction doesn't overwrite the sheet.
    const jobs = s.work.personaSheets.mila!.filter((e) => e.field === 'jobTitle')
    expect(jobs.map((e) => e.factId)).toEqual(['mila.job'])
  })

  it('a later reply has to agree with what the partner already said', () => {
    let s = started()
    s = act(s, { type: 'setDebug', on: true })
    s = file(s, 'derek.petName')
    const pet = lastId(s)
    s = reply(s, 'opener.hook', 'funny', { hook: pet })
    s = reply(s, 'answer.trail', 'funny', { trail: 'Wildwood Trail' })
    s = reply(s, 'answer.sisterCharm', 'sweet')
    // Player A says Denver...
    s = reply(s, 'answer.city', 'funny', { city: 'Denver' }, A)
    expect(job(s).stage).toBe('video')
    s = reply(s, 'excuse.pick', 'funny', { excuse: 'camera' })
    // ...then Player B mentions her "Seattle" walk.
    const before = viewGame(s, B).debug!.derek!.suspicion
    s = reply(s, 'answer.day', 'funny', { dog: 'Biscuit', city: 'seattle' })
    expect(viewGame(s, B).debug!.derek!.suspicion - before).toBeGreaterThanOrEqual(25)
    expect(derekSaid(s).some((t) => t.includes('Denver') && t.includes('seattle'))).toBe(true)
    // Agreeing, with different spelling, is fine.
    const calm = viewGame(s, B).debug!.derek!.suspicion
    s = reply(s, 'answer.day', 'funny', { dog: 'biscuit', city: 'denver, co' })
    expect(viewGame(s, B).debug!.derek!.suspicion).toBeLessThan(calm)
  })

  it('the crypto trap: asking for crypto is a huge hit and he won’t pay', () => {
    let s = playToAsk()
    s = act(s, { type: 'setDebug', on: true })
    const before = viewGame(s, B).debug!.derek!.suspicion
    s = reply(s, 'ask.money', 'funny', { story: 'client', amount: 10_000, method: 'crypto' })
    expect(job(s).status).toBe('active')
    expect(job(s).payments).toEqual([])
    expect(viewGame(s, B).debug!.derek!.suspicion - before).toBeGreaterThanOrEqual(70)
    expect(derekSaid(s).some((t) => t.includes('$14k'))).toBe(true)
    // Doubling down gets Mila blocked.
    s = reply(s, 'ask.money', 'funny', { story: 'client', amount: 10_000, method: 'crypto' })
    expect(job(s).status).toBe('failed')
  })

  it('other payment methods work', () => {
    let s = playToAsk()
    s = reply(s, 'ask.money', 'sweet', { story: 'vet', amount: 5_000, method: 'giftCards' })
    expect(job(s).payments).toHaveLength(1)
  })

  it('asking for too much is refused; too little leaves money on the table', () => {
    let s = playToAsk()
    s = reply(s, 'ask.money', 'funny', { story: 'client', amount: 40_000, method: 'wire' })
    expect(job(s)).toMatchObject({ status: 'active', payments: [], timeWaster: false })
    expect(derekSaid(s).some((t) => /way too much|a lot of money|HOW much/.test(t))).toBe(true)

    const cheap = reply(playToAsk(), 'ask.money', 'funny', {
      story: 'client',
      amount: 1_000,
      method: 'wire',
    })
    expect(job(cheap).payments[0]).toMatchObject({ asked: 1_000, amount: 1_100 })
  })

  it('a plane ticket story contradicts Mila living in Portland', () => {
    let s = started()
    s = act(s, { type: 'setDebug', on: true })
    s = file(s, 'derek.petName')
    const pet = lastId(s)
    s = reply(s, 'opener.hook', 'funny', { hook: pet })
    s = reply(s, 'answer.trail', 'funny', { trail: 'Wildwood Trail' })
    s = reply(s, 'answer.sisterCharm', 'sweet')
    s = reply(s, 'answer.city', 'funny', { city: 'Portland' })
    s = reply(s, 'excuse.pick', 'funny', { excuse: 'camera' })
    const before = viewGame(s, B).debug!.derek!.suspicion
    s = reply(s, 'ask.money', 'funny', { story: 'ticket', amount: 5_000, method: 'wire' })
    expect(viewGame(s, B).debug!.derek!.suspicion - before).toBeGreaterThanOrEqual(25)
  })

  it('naming the sister (private info) lands better than generic charm', () => {
    let s = started()
    s = act(s, { type: 'setDebug', on: true })
    s = file(s, 'derek.petName')
    s = reply(s, 'opener.hook', 'funny', { hook: lastId(s) })
    s = reply(s, 'answer.trail', 'funny', { trail: 'Wildwood Trail' })
    s = file(s, 'derek.sister', B) // friends-only post: Derek followed Mila back after his first reply
    const named = reply(s, 'answer.sisterNamed', 'sweet', { sister: lastId(s) })
    const plain = reply(s, 'answer.sisterCharm', 'sweet')
    expect(viewGame(named, B).debug!.derek!.trust).toBeGreaterThan(
      viewGame(plain, B).debug!.derek!.trust + 5
    )
    expect(derekSaid(named).some((t) => t.includes('Karen'))).toBe(true)
    // Getting her name wrong is a wrong fact.
    s = type(s, 'sister', 'Kathy')
    const wrong = reply(s, 'answer.sisterNamed', 'sweet', { sister: lastId(s) })
    expect(viewGame(wrong, B).debug!.derek!.suspicion).toBeGreaterThan(20)
  })

  it('bad-mouthing the sister is a big suspicion hit', () => {
    let s = started()
    s = act(s, { type: 'setDebug', on: true })
    s = file(s, 'derek.petName')
    const pet = lastId(s)
    s = reply(s, 'opener.hook', 'funny', { hook: pet })
    s = reply(s, 'answer.trail', 'funny', { trail: 'Wildwood Trail' })
    const before = viewGame(s, B).debug!.derek!.suspicion
    s = reply(s, 'answer.sisterDefensive', 'funny')
    expect(viewGame(s, B).debug!.derek!.suspicion - before).toBe(25)
    expect(derekSaid(s).some((t) => t.includes('my sister'))).toBe(true)
  })

  it('a hook on something he dislikes raises suspicion; a generic opener barely helps', () => {
    let s = started()
    s = act(s, { type: 'setDebug', on: true })
    s = file(s, 'derek.dislikesSports')
    const sports = lastId(s)
    const sporty = reply(s, 'opener.hook', 'funny', { hook: sports })
    expect(viewGame(sporty, B).debug!.derek!.suspicion).toBeGreaterThan(10)
    const generic = reply(s, 'opener.generic', 'flirty')
    expect(viewGame(generic, B).debug!.derek!.trust).toBeLessThan(15)
  })
})

describe('Derek job: patience and claims', () => {
  it('trust drops and he nudges when left waiting too long', () => {
    let s = playToAsk()
    s = act(s, { type: 'setDebug', on: true })
    const trust = viewGame(s, B).debug!.derek!.trust
    const count = job(s).thread.messages.length
    for (let i = 0; i < 2; i++) s = tick(s, 45_000)
    expect(viewGame(s, B).debug!.derek!.trust).toBe(trust - DEREK_JOB_DEF.tuning.patienceTrust)
    expect(job(s).thread.messages).toHaveLength(count + 1)
    expect(job(s).thread.messages.at(-1)!.from).toBe('mark')
    // A second lapse costs more trust but he doesn't nag again.
    s = tick(s, 60_000)
    s = tick(s, 30_000)
    expect(viewGame(s, B).debug!.derek!.trust).toBe(trust - 2 * DEREK_JOB_DEF.tuning.patienceTrust)
    expect(job(s).thread.messages).toHaveLength(count + 1)
  })

  it('no patience clock before Mila opens', () => {
    let s = started()
    for (let i = 0; i < 10; i++) s = tick(s, 60_000)
    expect(job(s).trust).toBe(DEREK_JOB_DEF.tuning.startTrust)
    expect(job(s).thread.messages).toEqual([])
  })

  it('claims block the partner, can be taken over, and lapse', () => {
    let s = started()
    s = file(s, 'derek.petName')
    const pet = lastId(s)
    s = act(s, { type: 'claimThread', jobId: 'derek' }, A)
    expect(viewGame(s, B).work.jobs.derek!.claim?.playerId).toBe(A)
    // B can't claim or send while A holds it.
    expect(act(s, { type: 'claimThread', jobId: 'derek' }, B)).toBe(s)
    const send = {
      type: 'sendReply',
      jobId: 'derek',
      templateId: 'opener.hook',
      tone: 'funny',
      fills: { hook: pet },
    } as const
    expect(act(s, send, B)).toBe(s)
    // B can't release A's claim.
    expect(act(s, { type: 'releaseThread', jobId: 'derek' }, B)).toBe(s)
    // Force takeover.
    const taken = act(s, { type: 'claimThread', jobId: 'derek', force: true }, B)
    expect(taken.work.jobs.derek!.thread.claim?.playerId).toBe(B)
    // Or it lapses.
    const lapsed = tick(s, CLAIM_TTL_MS)
    expect(lapsed.work.jobs.derek!.thread.claim).toBeNull()
    expect(act(lapsed, send, B)).not.toBe(lapsed)
    // Releasing frees it; sending clears the claim.
    const released = act(s, { type: 'releaseThread', jobId: 'derek' }, A)
    expect(released.work.jobs.derek!.thread.claim).toBeNull()
    const sent = act(s, send, A)
    expect(sent.work.jobs.derek!.thread.claim).toBeNull()
  })
})

describe('Derek job: validation', () => {
  const bad = (x: unknown) => x as GameAction

  it('only the host’s system dispatch moves the clock, and big ticks are clamped', () => {
    const s = started()
    expect(act(s, { type: 'tick', ms: 1000 }, A)).toBe(s)
    expect(act(s, { type: 'tick', ms: 1000 }, B)).toBe(s)
    expect(tick(s, 1000).work.now).toBe(1000)
    expect(tick(s, 10 * 60_000).work.now).toBe(MAX_TICK_MS)
    // The system player can't do anything else.
    expect(reduceGame(s, { type: 'fileFact', factId: 'derek.petName' }, SYSTEM_PLAYER_ID)).toBe(s)
    expect(reduceGame(s, { type: 'setDebug', on: true }, SYSTEM_PLAYER_ID)).toBe(s)
  })

  it('a burned persona can’t be used again; a definition can run as several jobs', () => {
    let s = started()
    s = type(s, 'petName', 'Mr. Whiskers')
    const wrong = lastId(s)
    s = reply(s, 'opener.hook', 'funny', { hook: wrong })
    for (let i = 0; i < 5 && job(s).status === 'active'; i++) {
      s = reply(s, 'changeSubject.topic', 'funny', { topic: wrong })
    }
    expect(s.work.burnedPersonas).toEqual(['mila'])
    expect(startJob(s.work, 'derek', 'derek#2')).toBe(s.work)

    const fresh = started().work
    const two = startJob(fresh, 'derek', 'derek#2')
    expect(two.jobs['derek#2']).toMatchObject({ id: 'derek#2', defId: 'derek', stage: 'opener' })
    expect(startJob(two, 'derek', 'derek#2')).toBe(two)
    expect(startJob(two, 'nope', 'x')).toBe(two)
    expect(replyOptions(viewWork(two, B), 'derek#2').length).toBeGreaterThan(0)
  })

  it('ignores job actions in the lobby and from non-players', () => {
    const lobby = initialGameState
    expect(tick(lobby, 1000)).toBe(lobby)
    const s = started()
    expect(reduceGame(s, { type: 'fileFact', factId: 'derek.petName' }, 'stranger')).toBe(s)
  })

  it('ignores malformed and out-of-turn actions', () => {
    let s = started()
    const cases = [
      { type: 'tick', ms: -5 },
      { type: 'tick', ms: Infinity },
      { type: 'tick', ms: 'soon' },
      { type: 'tick', ms: 10 * 60_000 },
      { type: 'fileFact', subject: 'derek', field: 'notAField', value: 'x' },
      { type: 'fileFact', subject: 'mila', field: 'city', value: 'Denver' },
      { type: 'fileFact', subject: 'derek', field: 'city', value: '' },
      { type: 'fileFact', subject: 'derek', field: 'city', value: 'x'.repeat(500) },
      { type: 'editFact', entryId: 'nope', value: 'x' },
      { type: 'claimThread', jobId: 'nope' },
      { type: 'claimThread', jobId: '__proto__' },
      { type: 'releaseThread', jobId: '__proto__' },
      { type: 'sendReply', jobId: '__proto__', templateId: 'x', tone: 'sweet', fills: {} },
      { type: 'sendReply', jobId: 'nope', templateId: 'opener.generic', tone: 'sweet', fills: {} },
      { type: 'sendReply', jobId: 'derek', templateId: 'nope', tone: 'sweet', fills: {} },
      { type: 'sendReply', jobId: 'derek', templateId: 'opener.generic', tone: 'angry', fills: {} },
      // Wrong stage.
      { type: 'sendReply', jobId: 'derek', templateId: 'excuse.nervous', tone: 'sweet', fills: {} },
      // Missing blank / blank from the wrong field.
      { type: 'sendReply', jobId: 'derek', templateId: 'opener.hook', tone: 'sweet', fills: {} },
      { type: 'sendReply', jobId: 'derek', templateId: 'opener.hook', tone: 'sweet', fills: null },
      { type: 'setDebug', on: 'yes' },
      null,
    ]
    for (const c of cases) expect(act(s, bad(c)), JSON.stringify(c)).toBe(s)

    s = file(s, 'derek.city')
    const wrongField = {
      type: 'sendReply',
      jobId: 'derek',
      templateId: 'opener.hook',
      tone: 'sweet',
      fills: { hook: 'e1' },
    }
    expect(act(s, bad(wrongField))).toBe(s)

    // While Derek is typing it isn't the players' move.
    s = act(s, {
      type: 'sendReply',
      jobId: 'derek',
      templateId: 'opener.generic',
      tone: 'sweet',
      fills: {},
    })
    expect(job(s).turn).toBe('mark')
    expect(
      act(s, {
        type: 'sendReply',
        jobId: 'derek',
        templateId: 'answer.vague',
        tone: 'sweet',
        fills: {},
      })
    ).toBe(s)
  })

  it('validates ask amounts', () => {
    const s = playToAsk()
    for (const amount of [0, -100, 12.5, '5000', 10_000_000]) {
      const a = {
        type: 'sendReply',
        jobId: 'derek',
        templateId: 'ask.money',
        tone: 'sweet',
        fills: { story: 'client', amount, method: 'wire' },
      }
      expect(act(s, bad(a)), String(amount)).toBe(s)
    }
  })
})

describe('Derek job: how his lines read (chunk 2.6)', () => {
  it('says why he blocked Mila before blocking her', () => {
    let s = playToAsk()
    // A wrong fact first, so the crypto ask tips him over.
    s = type(s, 'petName', 'Captain Fluff')
    s = reply(s, 'changeSubject.topic', 'funny', { topic: lastId(s) })
    s = reply(s, 'ask.money', 'funny', { story: 'client', amount: 10_000, method: 'crypto' })
    expect(job(s).status).toBe('failed')
    const said = derekSaid(s)
    expect(said.at(-2)).toContain('$14k')
    expect(said.at(-1)).toContain('Blocked and reported')
  })

  it('reacts to a video-call excuse like an excuse, not a joke', () => {
    let s = started()
    s = file(s, 'derek.petName')
    s = reply(s, 'opener.hook', 'funny', { hook: lastId(s) })
    s = reply(s, 'answer.trail', 'funny', { trail: 'Wildwood Trail' })
    s = file(s, 'derek.sister', A)
    s = reply(s, 'answer.sisterNamed', 'sweet', { sister: lastId(s) })
    s = reply(s, 'answer.city', 'funny', { city: 'Denver' })
    s = reply(s, 'excuse.pick', 'funny', { excuse: 'camera' })
    const reaction = derekSaid(s).at(-2)!
    const videoLines = Object.values(DEREK_JOB_DEF.reactions['video:good']!).flat()
    expect(videoLines).toContain(reaction)
  })

  it('a plain hello gets a "do I know you?"', () => {
    let s = started()
    s = reply(s, 'opener.generic', 'sweet')
    expect(derekSaid(s)[0]).toMatch(/Do I know you/)
  })

  it('the charm path for the sister gets its own reaction', () => {
    let s = started()
    s = file(s, 'derek.petName')
    s = reply(s, 'opener.hook', 'funny', { hook: lastId(s) })
    s = reply(s, 'answer.trail', 'funny', { trail: 'Wildwood Trail' })
    s = reply(s, 'answer.sisterCharm', 'funny')
    expect(derekSaid(s).at(-2)).toMatch(/she’d like you/i)
  })

  it('a clicked common-noun fact reads in lower case mid-sentence; names and typed facts don’t change', () => {
    let s = started()
    s = file(s, 'derek.keyboards')
    const keyboards = lastId(s)
    s = file(s, 'derek.petName')
    const pet = lastId(s)
    s = type(s, 'interests', 'Vintage Synths')
    const typed = lastId(s)
    const preview = (hook: string) =>
      previewReply(viewWork(s.work, B), 'derek', 'opener.hook', 'sweet', { hook })
    expect(preview(keyboards)).toContain('I saw mechanical keyboards on your page')
    expect(preview(pet)).toContain('I saw Segfault on your page')
    expect(preview(typed)).toContain('I saw Vintage Synths on your page')
  })

  it('the debug view shows the prompt, turn and outcome', () => {
    let s = act(started(), { type: 'setDebug', on: true })
    expect(viewGame(s, B).debug!.derek).toMatchObject({
      promptId: 'opener.first',
      turn: 'persona',
      nudges: 0,
      status: 'active',
      outcome: null,
    })
    s = reply(s, 'opener.generic', 'sweet')
    expect(viewGame(s, B).debug!.derek!.promptId).toBe('rapport.hike')
  })
})

describe('Derek job: a wary mark pays less', () => {
  it('caps a wary Derek’s payment at what he’s comfortable with', () => {
    let s = playToAsk()
    s = { ...s, work: { ...s.work, jobs: { derek: { ...job(s), trust: 65, suspicion: 45 } } } }
    s = reply(s, 'ask.money', 'sweet', { story: 'client', amount: 25_000, method: 'wire' })
    const paid = job(s).payments
    expect(paid).toHaveLength(1)
    expect(paid[0]!.amount).toBeGreaterThan(0)
    expect(paid[0]!.amount).toBeLessThanOrEqual(DEREK_JOB_DEF.money.comfortable)
    expect(derekSaid(s).some((t) => t.includes('$12,000'))).toBe(true)
  })

  it('a calm, trusting Derek still pays the full ask', () => {
    let s = playToAsk()
    s = reply(s, 'ask.money', 'sweet', { story: 'client', amount: 10_000, method: 'wire' })
    expect(job(s).payments[0]!.amount).toBeGreaterThanOrEqual(10_000)
  })
})

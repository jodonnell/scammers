import {
  CLAIM_TTL_MS,
  replyOptions,
  viewWork,
  type JobView,
  type ReplyOption,
} from '../../src/game/jobs'
import { reduceGame, type GameState } from '../../src/game/state'
import {
  CLAIM_REFRESH_MS,
  blankProblem,
  claimRefreshDue,
  defaultDraft,
  defaultTone,
  differsFromSheet,
  draftProblems,
  parseAmount,
  partialPreview,
  sendState,
  templateSkeleton,
  toFills,
} from '../../src/components/composer/draft'
import { A, B, startedGame } from '../gameRoom'

/** Moves Derek's job to a stage/prompt, to get at the templates offered there. */
function at(s: GameState, stage: string, promptId: string): GameState {
  const job = s.work.jobs.derek!
  return { ...s, work: { ...s.work, jobs: { derek: { ...job, stage, promptId } } } }
}

function option(s: GameState, templateId: string, self = B): ReplyOption {
  const found = replyOptions(viewWork(s.work, self), 'derek').find(
    (o) => o.template.id === templateId
  )
  if (!found) throw new Error(`${templateId} not offered`)
  return found
}

const jobView = (s: GameState, self = B): JobView => viewWork(s.work, self).jobs.derek!

describe('composer drafts', () => {
  it('parses amounts forgivingly', () => {
    expect(parseAmount('5000')).toBe(5000)
    expect(parseAmount(' $12,000 ')).toBe(12000)
    expect(parseAmount('8k')).toBe(8000)
    expect(parseAmount('12.5')).toBe(12.5)
    expect(parseAmount('lots')).toBeNull()
    expect(parseAmount('')).toBeNull()
  })

  it('builds valid fills for the ask, and explains what is missing', () => {
    const s = at(startedGame(), 'ask', 'ask.open')
    const ask = option(s, 'ask.money')
    expect(draftProblems(ask, {})).toEqual(['Pick the story', 'Enter how much', 'Pick how he pays'])
    const amount = ask.blanks.find((b) => b.blank.id === 'amount')!
    expect(blankProblem(amount, '50')).toBe('Between $100 and $100,000')
    expect(blankProblem(amount, '100.5')).toBe('Whole dollars only')
    const draft = { story: 'vet', amount: '$8,000', method: 'wire' }
    expect(draftProblems(ask, draft)).toEqual([])
    // The side request is optional: left alone, it's “nothing else”.
    expect(toFills(ask, draft)).toEqual({
      story: 'vet',
      amount: 8000,
      method: 'wire',
      side: 'none',
    })
    expect(partialPreview(ask, 'sweet', { amount: '8000' })).toBe(
      'I hate asking this. But [The story]. Could you spare $8,000? Easiest for me is [How he pays]. I’ll pay you back, I swear.'
    )
  })

  it('defaults persona blanks to the sheet and flags values that differ', () => {
    const s = at(startedGame(), 'rapport', 'rapport.day')
    const day = option(s, 'answer.day')
    // Biscuit is on Mila's starting sheet; her city isn't (players decide it).
    expect(defaultDraft(day)).toEqual({ dog: 'Biscuit' })
    const dog = day.blanks.find((b) => b.blank.id === 'dog')!
    expect(differsFromSheet(dog, 'biscuit ')).toBe(false)
    expect(differsFromSheet(dog, 'Waffles')).toBe(true)
    const city = day.blanks.find((b) => b.blank.id === 'city')!
    expect(differsFromSheet(city, 'Denver')).toBe(false)
    expect(blankProblem(city, '  ')).toBe('Fill in where mila lives')
    expect(blankProblem(city, 'x'.repeat(81))).toBe('Too long (80 characters max)')
    expect(toFills(day, { dog: 'Biscuit', city: '  Boise   Idaho ' })).toEqual({
      dog: 'Biscuit',
      city: 'Boise Idaho',
    })
  })

  it('matches sheet values the way the engine does (start facts by their aliases)', () => {
    const choice = {
      blank: { id: 'job', kind: 'persona' as const, label: 'Job', field: 'jobTitle' as const },
      current: [
        {
          id: 'start:mila.job',
          persona: 'mila',
          field: 'jobTitle' as const,
          value: 'Freelance UX designer',
          source: 'start' as const,
          factId: 'mila.job',
          at: 0,
        },
      ],
    }
    expect(differsFromSheet(choice, 'freelance designer')).toBe(false)
    expect(differsFromSheet(choice, 'night-shift nurse')).toBe(true)
  })

  it('shows templates with their blanks as labels', () => {
    const s = startedGame()
    const hook = option(s, 'opener.hook')
    expect(templateSkeleton(hook.template, 'flirty')).toBe(
      'Hey you. I came for the profile pic, I stayed for [Something about him] 😏'
    )
    // A dossier blank only defaults when there's exactly one entry to choose from.
    expect(defaultDraft(hook)).toEqual({})
    let filed = reduceGame(s, { type: 'fileFact', factId: 'derek.petName' }, A)
    const one = option(filed, 'opener.hook')
    expect(defaultDraft(one)).toEqual({ hook: filed.work.dossiers.derek![0]!.id })
    filed = reduceGame(filed, { type: 'fileFact', factId: 'derek.keyboards' }, A)
    expect(defaultDraft(option(filed, 'opener.hook'))).toEqual({})
  })

  it('remembers the tone this player last used', () => {
    const msgs = [
      { id: '1', from: 'persona' as const, text: '', at: 0, sentBy: A, tone: 'flirty' as const },
      { id: '2', from: 'persona' as const, text: '', at: 1, sentBy: B, tone: 'funny' as const },
      { id: '3', from: 'mark' as const, text: '', at: 2 },
    ]
    expect(defaultTone(msgs, A)).toBe('flirty')
    expect(defaultTone(msgs, B)).toBe('funny')
    expect(defaultTone([], B)).toBe('sweet')
  })

  it('knows when to refresh a claim', () => {
    expect(CLAIM_REFRESH_MS * 2).toBeLessThan(CLAIM_TTL_MS)
    const s = startedGame()
    expect(claimRefreshDue(jobView(s), B, 0)).toBe(true)
    const claimed = reduceGame(s, { type: 'claimThread', jobId: 'derek' }, B)
    expect(claimRefreshDue(jobView(claimed), B, 1000)).toBe(false)
    expect(claimRefreshDue(jobView(claimed), B, CLAIM_REFRESH_MS)).toBe(true)
    // Never over the partner's claim.
    expect(claimRefreshDue(jobView(claimed, A), A, CLAIM_REFRESH_MS)).toBe(false)
  })

  it('says why Send is off', () => {
    const s = startedGame()
    const generic = option(s, 'opener.generic')
    const base = {
      selfId: B,
      burned: false,
      markName: 'Derek',
      partnerName: 'Jacob',
      option: generic,
      draft: {},
    }
    expect(sendState({ ...base, job: jobView(s) })).toEqual({ ok: true, reason: null })
    expect(sendState({ ...base, job: jobView(s), option: undefined }).reason).toBe(
      'Pick a reply first.'
    )
    const claimedByA = reduceGame(s, { type: 'claimThread', jobId: 'derek' }, A)
    expect(sendState({ ...base, job: jobView(claimedByA) }).reason).toBe(
      'Jacob is typing. Take over to send.'
    )
    const sent = reduceGame(
      s,
      { type: 'sendReply', jobId: 'derek', templateId: 'opener.generic', tone: 'sweet', fills: {} },
      B
    )
    expect(sendState({ ...base, job: jobView(sent) }).reason).toBe('Wait for Derek to reply.')
    expect(sendState({ ...base, job: jobView(s), burned: true }).reason).toBe(
      'This persona has been reported and locked.'
    )
  })
})

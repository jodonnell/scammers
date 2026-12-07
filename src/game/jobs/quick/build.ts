// Builds lead-pool JobDefs (quick email scams and dead ends) from compact data. Everything is a
// plain JobDef run by the same engine as Derek; this file only supplies the shared shape and
// the default lines, so each scam's file holds just what makes it different.
//
// A quick scam is three stages:
//   hook  — the mark's first email (the lead) is the prompt. One good answer moves on.
//   ask   — the mark asks how to pay. The ask template completes it.
//   paid  — he says goodbye and the job ends (`ends: 'finished'`).
// Dead ends replace the ask with stages that never pay (see deadEnd below).

import { getPerson, type Text } from '../../../world'
import { DEAD_END_PATIENCE, QUICK_HOOK_TRUST, QUICK_TUNING } from './tuning'
import type { JobDef, MoodLines, PromptDef, ReplyTemplate, StageDef, Tone, Tuning } from '../types'

export const lines = (warm: string[], neutral: string[], wary: string[]): MoodLines => ({
  warm,
  neutral,
  wary,
})

/** Template text per tone. */
export const tones = (sweet: string, funny: string, flirty: string): Record<Tone, string> => ({
  sweet,
  funny,
  flirty,
})

/** Lines every quick mark falls back on. Scams override the ones that need their own voice. */
export const QUICK_REACTIONS: Record<string, MoodLines> = {
  good: lines(
    ['Oh! Okay, that makes sense now.', 'Oh thank goodness, that clears it up.'],
    ['Okay. That makes sense, I suppose.'],
    ['Hm. Okay.']
  ),
  ok: lines(['Okay!'], ['Alright.'], ['Fine.']),
  offTopic: lines(
    ['Sorry, I don’t follow? That’s not really what I asked.'],
    ['That doesn’t answer my question.'],
    ['You’re not answering my question.']
  ),
  wrongFact: lines(
    ['{value}? I don’t think that’s right, but okay…'],
    ['{value}? That’s not right.'],
    ['{value}? Who is this, really?']
  ),
  contradiction: lines(
    ['Wait, you said {old} before. Now it’s {new}?'],
    ['Earlier it was {old}. Now it’s {new}?'],
    ['First {old}, now {new}. Which is it?']
  ),
  like: lines(['Oh, you know about that? How lovely.'], ['Oh. You know about that.'], ['Huh.']),
  dislike: lines(['Oh. Well. Never mind that.'], ['I’d rather not talk about that.'], ['No.']),
  notYet: lines(
    ['I’m sorry, I’m just not sure yet. Could you explain it again?'],
    ['I’m not comfortable sending anything yet.'],
    ['I’m not sending anything until I understand what this is.']
  ),
  tooMuch: lines(
    ['Oh my, that’s a lot more than I thought! I can’t do that much.'],
    ['That’s far too much. No.'],
    ['That’s ridiculous. No.']
  ),
  paid: lines(
    ['Done! Sent {value}. Thank you so much for sorting this out.'],
    ['Sent {value}. Please confirm you got it.'],
    ['Fine. Sent {value}. I want a receipt.']
  ),
  paidHalf: lines(
    ['I could only manage {value} for now. I hope that’s enough!'],
    ['I’ve sent {value}. That’s what I can do.'],
    ['Sent {value}. That’s all you get until I see paperwork.']
  ),
  ghost: lines(
    ['Actually, I think I’ll call my bank first. Bye.'],
    ['I’m going to talk to someone about this first.'],
    ['No. I’m done here.']
  ),
  promise: lines(
    [
      'Absolutely! I’ll send it first thing tomorrow.',
      'Yes! Just waiting for a check to clear, then it’s yours.',
      'Of course. My nephew’s helping me set it up this weekend.',
    ],
    ['I’ll get to it soon. Remind me?', 'Next week, probably.'],
    ['Maybe. I’ll think about it.', 'We’ll see.']
  ),
  blocked: lines(
    ['I’ve just realized what this is. I’m forwarding this to the police. Shame on you.'],
    ['This is a scam. Reported.'],
    ['Nice try. Forwarded to the fraud line and marked as spam.']
  ),
  gaveUp: lines(
    ['Never mind, I’ll sort it out myself. Thanks anyway.'],
    ['Never mind. I’ll call someone else.'],
    ['Forget it.']
  ),
}

export const QUICK_NUDGES = lines(
  ['Hello? Just checking you got my email!'],
  ['Following up on my last email.'],
  ['Is anyone actually there?']
)

interface Common {
  id: string
  markId: string
  /** The alias the players write as (a persona with no social profiles). */
  personaId: string
  aliasAddress: string
  markAddress: string
  /** The mark's first email: the lead. */
  subject: string
  body: Text
  /** Answers to the lead (stage `hook`). Stages are filled in. */
  hook: ReplyTemplate[]
  /** What he says if the first answer didn't convince him. */
  hookAgain: MoodLines
  hookTrust?: number
  /** Patience overrides for the hook (the lead itself): a mark who won't wait. */
  hookPatience?: { ms: number; giveUpAfter: number }
  reactions?: Record<string, MoodLines>
  nudges?: MoodLines
  tonePrefs?: Partial<Record<Tone, number>>
  tuning?: Partial<Tuning>
  likes?: string[]
  dislikes?: string[]
}

export interface QuickSpec extends Common {
  /** He's convinced and asks how to pay (with a hint of how much he has). */
  askLines: MoodLines
  /** He's still waiting to hear how. */
  askAgain: MoodLines
  /** The ask: `completes`, with an `amount` blank. Offered at the hook too (too early = off topic). */
  ask: ReplyTemplate
  /** Other things the players could say at the ask (stalling, reassuring: off topic there). */
  askOther?: ReplyTemplate[]
  /** A critical moment: he's ready right now and won't wait long. */
  askPatience?: { ms: number; giveUpAfter: number }
  /** His sign-off once he's paid. */
  paidLines: MoodLines
  money: { comfortable: number; limit: number } & Partial<JobDef['money']>
}

function prompt(id: string, onTopic: PromptDef['onTopic'], said?: MoodLines): PromptDef {
  return said ? { id, onTopic, lines: said } : { id, onTopic }
}

function base(spec: Common, stages: StageDef[], templates: ReplyTemplate[]): JobDef {
  const person = getPerson(spec.markId)
  const alias = getPerson(spec.personaId)
  return {
    id: spec.id,
    markId: spec.markId,
    personaId: spec.personaId,
    channel: 'email',
    alias: { name: alias?.name ?? spec.personaId, address: spec.aliasAddress },
    lead: {
      from: person?.name ?? spec.markId,
      fromAddress: spec.markAddress,
      subject: spec.subject,
      body: spec.body,
    },
    startsWaiting: true,
    stages,
    templates,
    likes: spec.likes ?? [],
    dislikes: spec.dislikes ?? [],
    tonePrefs: { sweet: 3, funny: 0, flirty: -4, ...spec.tonePrefs },
    money: {
      comfortable: 0,
      limit: 0,
      limitSuspicion: 25,
      tooMuch: { suspicion: 30, reaction: 'tooMuch' },
      ghostRatio: 2,
      payTrust: 35,
      payoutTiers: [
        { minTrust: 70, multiplier: 1, reaction: 'paid' },
        { minTrust: 35, multiplier: 0.6, reaction: 'paidHalf' },
      ],
      waryReaction: 'paidHalf',
      repeatAsk: { suspicion: 15, trust: 10 },
      afterPaymentStage: 'bye',
    },
    reactions: { ...QUICK_REACTIONS, ...spec.reactions },
    nudges: spec.nudges ?? QUICK_NUDGES,
    tuning: { ...QUICK_TUNING, ...spec.tuning },
  }
}

function hookStage(spec: Common): StageDef {
  return {
    id: 'hook',
    title: 'The lead',
    prompts: [prompt('hook.lead', ['answer'])],
    filler: [prompt('hook.again', ['answer'], spec.hookAgain)],
    minReplies: 1,
    trustToAdvance: spec.hookTrust ?? QUICK_HOOK_TRUST,
    patienceMs: spec.hookPatience?.ms,
    giveUpAfterNudges: spec.hookPatience?.giveUpAfter,
  }
}

const inStages = (t: ReplyTemplate, stages: string[]): ReplyTemplate => ({ ...t, stages })

/** A quick email scam: answer the lead, take the money, done. */
export function quickScam(spec: QuickSpec): JobDef {
  const stages: StageDef[] = [
    hookStage(spec),
    {
      id: 'ask',
      title: 'The ask',
      prompts: [prompt('ask.how', ['ask'], spec.askLines)],
      filler: [prompt('ask.again', ['ask'], spec.askAgain)],
      minReplies: 1,
      // Only a payment moves on (to `bye`).
      trustToAdvance: 101,
      patienceMs: spec.askPatience?.ms,
      giveUpAfterNudges: spec.askPatience?.giveUpAfter,
    },
    {
      id: 'bye',
      title: 'Paid',
      prompts: [prompt('bye.0', [], spec.paidLines)],
      filler: [],
      minReplies: 1,
      trustToAdvance: 101,
      ends: 'finished',
    },
  ]
  const templates = [
    ...spec.hook.map((t) => inStages(t, ['hook'])),
    inStages({ ...spec.ask, completes: true }, ['hook', 'ask']),
    ...(spec.askOther ?? []).map((t) => inStages(t, ['ask'])),
  ]
  const def = base(spec, stages, templates)
  return { ...def, money: { ...def.money, ...spec.money } }
}

export interface DeadEndSpec extends Common {
  /**
   * After the hook, he keeps the conversation going with these (cycled), on topic for any of
   * `chatOnTopic`. The ask template is on offer throughout and always gets a warm promise.
   */
  chat: MoodLines[]
  chatOnTopic?: PromptDef['onTopic']
  /** Templates for the chat (besides the ask). */
  chatTemplates: ReplyTemplate[]
  ask: ReplyTemplate
  /**
   * Optional: after this many chat replies he shows his hand and leaves (a scam-baiter, another
   * scammer). Without it, he strings them along until they stop answering.
   */
  reveal?: { after: number; lines: MoodLines }
  /**
   * A hidden limit on the same scale as real scams. He never pays, but an ask above it gets the
   * same "too much" (or a ghost) a real mark would give, so a big ask can't tell them apart.
   */
  money: { comfortable: number; limit: number }
}

/** A dead end: looks like a quick scam for the first email or two, and never pays. */
export function deadEnd(spec: DeadEndSpec): JobDef {
  const onTopic = spec.chatOnTopic ?? ['answer', 'ask']
  // Stage and prompt ids match a real quick scam's (hook → ask → bye), so nothing a player can
  // see (job views carry the stage and prompt ids) gives a dead end away.
  const chat: StageDef = {
    id: 'ask',
    title: 'Chatting',
    prompts: spec.chat.slice(0, 1).map((l) => prompt('ask.how', onTopic, l)),
    filler: spec.chat
      .slice(1)
      .map((l, i) => prompt(i === 0 ? 'ask.again' : `ask.again.${i + 1}`, onTopic, l)),
    minReplies: spec.reveal?.after ?? 1,
    // With a reveal, he moves on (to leave) after enough replies, however they went.
    trustToAdvance: spec.reveal ? 0 : 101,
  }
  const stages: StageDef[] = [hookStage(spec), chat]
  if (spec.reveal) {
    stages.push({
      id: 'bye',
      title: 'The reveal',
      prompts: [prompt('bye.0', [], spec.reveal.lines)],
      filler: [],
      minReplies: 1,
      trustToAdvance: 101,
      ends: 'ghosted',
    })
  }
  const templates = [
    ...spec.hook.map((t) => inStages(t, ['hook'])),
    inStages({ ...spec.ask, completes: true }, ['hook', 'ask']),
    ...spec.chatTemplates.map((t) => inStages(t, ['ask'])),
  ]
  const def = base(spec, stages, templates)
  return {
    ...def,
    deadEnd: true,
    // Promising, never paying: nothing ever arrives.
    money: {
      ...def.money,
      ...spec.money,
      neverPays: true,
      afterPaymentStage: 'ask',
    },
    // Eager: happy to wait for a reply, which is exactly how he wastes your time.
    tuning: { ...def.tuning, ...DEAD_END_PATIENCE, ...spec.tuning },
  }
}

// Private messages in the paid CreepCheck account (Player A's): the account's welcome, billing
// notices and tip-offs, like the offer to buy Derek's file (scams/01-catfish-derek.md, "Selling
// Derek's file"). Each arrives once, on the host, when its trigger first holds on a tick. An
// offer can be accepted from the message (src/game/cheats/sale.ts).

import type { WorkState } from '../jobs'

export interface TipDef {
  id: string
  from: string
  subject: string
  body: string[]
  /**
   * True once it should arrive. `arrived` maps tips that already came in to their arrival time;
   * `sold` lists the job definitions whose mark's file has been sold.
   */
  due: (work: WorkState, arrived: ReadonlyMap<string, number>, sold: readonly string[]) => boolean
  /** An offer to buy this job's mark's file: the message gets an Accept button. */
  offer?: { jobDefId: string }
}

const MINUTE = 60_000

/** Derek's job, if it's running. */
function derekJob(work: WorkState) {
  return Object.values(work.jobs).find((j) => j.defId === 'derek')
}

/** The buyer's offer comes midway through the job: at the video call, or after six minutes. */
const OFFER_STAGES = ['video', 'ask', 'after']
const OFFER_AFTER_MS = 6 * MINUTE
const FOLLOW_UP_AFTER_MS = 3 * MINUTE

export const TIPS: TipDef[] = [
  {
    id: 'welcome',
    from: 'CreepCheck Concierge',
    subject: 'Welcome to CreepCheck Plus, valued snoop!',
    body: [
      'Your company’s seat is active. You now see everything we see: home addresses, salaries, relatives, court records, and which of your neighbors owes the most money.',
      'Full reports open right on each person’s page. Click anything that looks useful. We won’t tell.',
      'Reminder: your plan includes one (1) seat. Sharing your login with a coworker is against our terms, and also we’ll notice.',
    ],
    due: () => true,
  },
  {
    id: 'derek-offer',
    from: 'Vic at QuietLedger Data',
    subject: 'Your guy Derek',
    body: [
      'Psst. Heard your outfit is working a Derek Pollard. Portland, engineer, house, no debt. Nice.',
      'Your guy Derek also has a separate retirement account. My buyer pays $800 for his full file, no questions asked.',
      'Your partner never has to know. That’s sort of the whole product.',
      '— V.',
    ],
    offer: { jobDefId: 'derek' },
    due: (work) => {
      const job = derekJob(work)
      if (!job || job.status !== 'active') return false
      return OFFER_STAGES.includes(job.stage) || work.now - job.startedAt >= OFFER_AFTER_MS
    },
  },
  {
    id: 'derek-offer-2',
    from: 'Vic at QuietLedger Data',
    subject: 'Re: Your guy Derek',
    body: [
      'Still thinking? $800 is $800.',
      'My buyer only calls him once or twice. Pretends to be his bank. Barely counts.',
      'Offer’s good until he wises up. Or until your partner does.',
    ],
    offer: { jobDefId: 'derek' },
    due: (work, arrived, sold) => {
      const offer = arrived.get('derek-offer')
      if (offer === undefined || work.now - offer < FOLLOW_UP_AFTER_MS) return false
      return derekJob(work)?.status === 'active' && !sold.includes('derek')
    },
  },
  {
    // Sent by the sale itself (src/game/cheats/sale.ts), never by a trigger.
    id: 'derek-offer-paid',
    from: 'Vic at QuietLedger Data',
    subject: 'Re: Your guy Derek (paid)',
    body: [
      'Pleasure doing business. $800 is in your personal account. The memo says “consulting.” You consulted.',
      'My buyer will give him a little call in a bit. Nothing personal. Well. Extremely personal, technically.',
      'This message will not self-destruct. We keep everything. That’s the whole business model.',
      '— V.',
    ],
    due: () => false,
  },
  {
    id: 'renewal',
    from: 'CreepCheck Billing',
    subject: 'Your seat renews soon',
    body: [
      'Your CreepCheck Plus seat renews on the company card in 3 days.',
      'Good news: the card went through. Other news: we now know quite a lot about your company.',
      'As a thank-you, your company has been added to our database. Free tier, for now.',
    ],
    due: (work) => work.now >= 12 * MINUTE,
  },
]

const tipsById = new Map(TIPS.map((t) => [t.id, t]))

export function getTip(id: string): TipDef | undefined {
  return tipsById.get(id)
}

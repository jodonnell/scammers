// The lead pool's quick scams (chunk 2.7): twenty seconds to a minute each, run over email.
// Each one: answer the mark's email (some answers want a detail from Snoogle), then ask. Payouts
// differ a lot, so choosing which to work matters. Two have critical moments (Earl at the kiosk,
// Sterling at the gate) where a slow reply loses the job.

import { f, txt } from '../../../world'
import type { ChoiceOption, JobDef, ReplyTemplate } from '../types'
import { lines, quickScam, tones } from './build'

const amount = (min: number, max: number) =>
  ({ id: 'amount', kind: 'amount', label: 'How much', min, max }) as const

const method = (options: ChoiceOption[]) =>
  ({ id: 'method', kind: 'choice', label: 'How they pay', options }) as const

const WIRE: ChoiceOption = { id: 'wire', label: 'Bank transfer', text: 'bank transfer' }
const giftCards = (suspicion: number, text = 'gift cards'): ChoiceOption => ({
  id: 'giftCards',
  label: 'Gift cards',
  text,
  effects: suspicion ? { suspicion, reaction: 'giftCards' } : undefined,
})
const VENMONEY: ChoiceOption = { id: 'pigeon', label: 'PocketPigeon', text: 'PocketPigeon' }

/** A stall at the ask: off topic, so it costs a little and he asks again. */
const stall = (id: string, sweet: string, funny: string, flirty: string): ReplyTemplate => ({
  id,
  type: 'answer',
  blanks: [],
  text: tones(sweet, funny, flirty),
})

const GIFT_CARD_REACTION = lines(
  ['Gift cards? That seems a bit odd, but alright.'],
  ['Gift cards? That’s odd.'],
  ['Nobody legitimate takes gift cards.']
)

// ---- Fake invoice: Glenda's bakery ----

const glenda = quickScam({
  id: 'invoice-glenda',
  markId: 'glenda',
  personaId: 'ledgerline',
  aliasAddress: 'accounts@ledgerline-billing.example',
  markAddress: 'glenda@thorpeanddaughters.example',
  subject: 'Re: OVERDUE: Invoice #4471 – final reminder',
  body: txt`Hello,

I’ve had a look and I can’t find invoice #4471 anywhere. What is it for? We’re a small bakery, we pay our bills the day they arrive, and I don’t remember ordering anything from a “LedgerLine”.

Anything under $2,500 I can pay today. Anything over that, my husband Ray has to sign, and Ray is in Cabo until the 20th.

Glenda Thorpe
${f('glenda.business')}, Milbrook`,
  hook: [
    {
      id: 'answer.supplier',
      type: 'answer',
      blanks: [{ id: 'supplier', kind: 'mark', label: 'Her supplier', fields: ['supplier'] }],
      effects: { trust: 15, reaction: 'supplierNamed' },
      text: tones(
        'Hi Glenda, so sorry for the confusion! #4471 is the quarterly delivery surcharge from {supplier}. We handle their billing now, which is why our name is new to you.',
        'Hi Glenda! Mystery solved: #4471 is the quarterly delivery surcharge from {supplier}. We do their billing now. Nobody reads the small print, least of all the people who write it.',
        'Hi Glenda. A bakery that pays on time? Be still my heart. #4471 is the quarterly delivery surcharge from {supplier}. We do their billing now.'
      ),
    },
    {
      id: 'answer.vague',
      type: 'answer',
      blanks: [],
      // Without the researched detail, it takes another email to convince him.
      effects: { trust: -10 },
      text: tones(
        'Hi Glenda, it’s for services rendered last quarter. It’s all in our system, quite standard.',
        'It’s for… services. Rendered. Quarterly. Very standard stuff, you’d be bored.',
        'It’s for services rendered, Glenda. Some of our best work.'
      ),
    },
    {
      id: 'answer.threat',
      type: 'answer',
      blanks: [],
      effects: { suspicion: 15, reaction: 'threat' },
      text: tones(
        'I’m afraid if it isn’t paid today it goes to collections, and that affects your credit.',
        'Pay it today or it goes to collections, and collections are not as nice as me.',
        'Pay today, sweetheart, or it goes to collections. They don’t flirt.'
      ),
    },
  ],
  hookAgain: lines(
    ['Sorry, I’m still not sure what this is for. Which of our suppliers is it from?'],
    ['I still don’t know what this is for. Which supplier?'],
    ['Which supplier is this supposedly from?']
  ),
  askLines: lines(
    [
      'Oh, that makes sense, they did change something with the deliveries. How do I pay? Anything under $2,500 I can do right now.',
    ],
    ['Alright. How do I pay it? It has to be under $2,500 or Ray signs.'],
    ['Fine. How much exactly, and how? Over $2,500 waits for Ray.']
  ),
  askAgain: lines(['Sorry, how do I pay it?'], ['How do I pay?'], ['How much, and how?']),
  ask: {
    id: 'ask.invoice',
    type: 'ask',
    blanks: [
      amount(50, 50_000),
      method([
        { ...WIRE, text: 'bank transfer to our new account' },
        giftCards(20, 'gift cards (our system is updating)'),
        {
          id: 'check',
          label: 'Check in the mail',
          text: 'a check in the mail',
          effects: { refuse: true, reaction: 'check' },
        },
      ]),
    ],
    text: tones(
      'Thank you, Glenda! The balance is {amount}. The quickest way is {method}. Details below.',
      'Lovely. That’s {amount}, by {method}. Then we’ll never bother you again (we will, quarterly).',
      'You’re a dream, Glenda. {amount}, by {method}, and you’re all square.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'We’ll send the payment details shortly!',
      'Details coming. Our printer is having a moment.',
      'Patience, Glenda. Good things come to those who wait.'
    ),
  ],
  paidLines: lines(
    ['Paid. Tell them the rye was a bit stale last week.'],
    ['Paid. Please send a receipt for Ray.'],
    ['Paid. I’m keeping a copy of all of this.']
  ),
  money: { comfortable: 2_000, limit: 2_500 },
  tonePrefs: { sweet: 4, funny: 1, flirty: -3 },
  reactions: {
    supplierNamed: lines(
      ['Oh, Millstone! Yes, they did say something about a new billing company.'],
      ['Millstone. Alright, that makes sense.'],
      ['Millstone, you say. Hm.']
    ),
    threat: lines(
      ['Goodness. There’s no need for that, I always pay.'],
      ['There’s no need to threaten me.'],
      ['Threats. Lovely. Who is this?']
    ),
    giftCards: lines(
      ['Gift cards? For an invoice? That seems odd, but alright.'],
      ['Gift cards for an invoice? That’s odd.'],
      ['No business takes gift cards for an invoice.']
    ),
    check: lines(
      ['Lovely, I’ll pop a check in the mail this afternoon!'],
      ['I’ll mail a check, then.'],
      ['I’ll mail a check. To a real address.']
    ),
    paid: lines(
      ['Done, sent {value}. Ray will never know. I mean, Ray will be informed.'],
      ['Sent {value}. Receipt, please.'],
      ['Sent {value}. I want an itemized receipt.']
    ),
  },
})

// ---- Prize claim fee: Marvin's car ----

const marvin = quickScam({
  id: 'prize-marvin',
  markId: 'marvin',
  personaId: 'megasweeps',
  aliasAddress: 'claims@megasweeps-prizes.example',
  markAddress: 'marvin.pugh.67@geemale.com',
  subject: 'Re: CONGRATULATIONS!!! You have WON a 2026 Corvallo Sedan',
  body: txt`Is this real??? I have never won anything in my life. I once came 4th in a raffle and they gave me a candle.

What do I do now? Do I have to come and get it? I don’t drive on highways.

Marvin`,
  hook: [
    {
      id: 'answer.delivery',
      type: 'answer',
      blanks: [],
      effects: { trust: 10 },
      text: tones(
        'It’s 100% real, Marvin. Congratulations! We deliver the car right to your door. No highways required.',
        'Real as it gets, Marvin. Fourth place gets a candle, first place gets a sedan. We’ll drive it to your door.',
        'Very real, Marvin. You’re a winner now. We’ll bring it right to your door, no highways.'
      ),
    },
    {
      id: 'answer.pickup',
      type: 'answer',
      blanks: [],
      effects: { suspicion: 10, reaction: 'rotterdam' },
      text: tones(
        'Congratulations! You’ll just need to collect it from our depot in Rotterdam.',
        'Congrats! Pick it up from our Rotterdam depot. It’s a lovely drive. Mostly highway.',
        'Congratulations, Marvin! Come and collect it in Rotterdam. I’ll be waiting.'
      ),
    },
    {
      id: 'answer.vague',
      type: 'answer',
      blanks: [],
      effects: { trust: -5 },
      text: tones(
        'Further details will follow in due course.',
        'Details to follow. Exciting, isn’t it?',
        'All in good time, Marvin.'
      ),
    },
  ],
  hookAgain: lines(
    ['So is it real or not? My sister says emails like this are always a trick.'],
    ['Is this real or not?'],
    ['Prove this is real.']
  ),
  askLines: lines(
    [
      'Oh my goodness. Do I need to pay anything? I’ve got about $300 in the coffee can. Don’t tell my sister.',
    ],
    ['Is there a fee? I’ve got about $300 put by.'],
    ['There’s always a catch. How much? I’ve got $300, tops.']
  ),
  askAgain: lines(['So what do I need to pay?'], ['What’s the fee?'], ['How much is the catch?']),
  ask: {
    id: 'ask.fee',
    type: 'ask',
    blanks: [
      amount(10, 20_000),
      method([
        giftCards(0, 'Thriftopolis gift cards (it’s how the claims office works)'),
        { id: 'moneyOrder', label: 'Money order', text: 'a money order' },
        WIRE,
      ]),
    ],
    text: tones(
      'Just a small claim processing fee of {amount}, Marvin, paid by {method}. Then the car’s yours!',
      'Only a {amount} claim fee, by {method}. Cheaper than a candle. Well, no. But nicer.',
      'A tiny {amount} processing fee, by {method}, and you’ll be cruising, handsome.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'Our claims team will be in touch shortly with next steps!',
      'Next steps coming soon. Practice your victory lap.',
      'Patience, Marvin. Winners wait.'
    ),
  ],
  paidLines: lines(
    ['Sent! I’m going to put a bow on the driveway. Is that silly?'],
    ['Sent. When does the car come?'],
    ['Sent. This car had better turn up.']
  ),
  money: { comfortable: 250, limit: 400 },
  reactions: {
    rotterdam: lines(
      ['Rotterdam? Is that near Dunmore?'],
      ['Rotterdam? I can’t get to Rotterdam.'],
      ['Rotterdam. Right.']
    ),
    paid: lines(
      ['Sent {value}! I emptied the coffee can. The coffee can has never been so empty.'],
      ['Sent {value}.'],
      ['Sent {value}. Against my sister’s advice.']
    ),
  },
})

// ---- Fake tech support: Doreen's computer ----

const doreen = quickScam({
  id: 'support-doreen',
  markId: 'doreen',
  personaId: 'microhelp',
  aliasAddress: 'help@microhelp-secure.example',
  markAddress: 'doreen.baxter@ashbynet.example',
  subject: 'Re: WARNING: Your computer has (3) VIRUSES detected',
  body: txt`Dear Sir or Madam,

A box came up on the screen saying I had three viruses and to email you. My grandson set this computer up for me and he’s away at college. Is it the one called the Trojan? I’ve heard that’s a bad one.

The screen has gone a sort of blue. I haven’t touched anything. I’m afraid to.

Yours sincerely,
Mrs. Doreen Baxter`,
  hook: [
    {
      id: 'answer.grandson',
      type: 'answer',
      blanks: [{ id: 'grandson', kind: 'mark', label: 'Her grandson', fields: ['relatives'] }],
      effects: { trust: 15, reaction: 'grandson' },
      text: tones(
        'Hello Mrs. Baxter. {grandson} registered this computer with us when he set it up, so you’re fully covered. Yes, it’s the Trojan, and we can remove it today.',
        'Hello Mrs. Baxter! {grandson} put you on our protection plan when he set it up. Smart kid. It’s the Trojan, and it’s going in the trash today.',
        'Hello Doreen. {grandson} asked us to look after you when he set it up, and I always keep a promise. It’s the Trojan. We’ll fix it today.'
      ),
    },
    {
      id: 'answer.agent',
      type: 'answer',
      blanks: [{ id: 'agent', kind: 'persona', label: 'Your name', field: 'agentName' }],
      effects: { trust: 3 },
      text: tones(
        'Hello Mrs. Baxter, my name is {agent} from MicroHelp. You did exactly the right thing. Yes, it’s the Trojan, but we can remove it today.',
        'Hello Mrs. Baxter, {agent} here from MicroHelp. Good news: it is the Trojan. Bad news: it is the Trojan. We’ll get rid of it today.',
        'Hello Doreen, {agent} here. A lovely lady like you shouldn’t have to deal with Trojans. We’ll fix it today.'
      ),
    },
    {
      id: 'answer.blame',
      type: 'answer',
      blanks: [],
      effects: { suspicion: 15, reaction: 'insulted' },
      text: tones(
        'Have you been visiting websites you shouldn’t, Mrs. Baxter?',
        'So. Mrs. Baxter. Which websites have we been visiting?',
        'Doreen, have you been naughty on the internet?'
      ),
    },
  ],
  hookAgain: lines(
    [
      'I’m sorry dear, who is this exactly? Tyler told me not to talk to strangers on the computer.',
    ],
    ['Who exactly am I speaking to?'],
    ['How do I know you’re really from MicroHelp?']
  ),
  askLines: lines(
    [
      'Oh, thank heavens. Is there a charge? My pension comes Thursday but I have about $400 in the account.',
    ],
    ['Is there a charge for this? I have about $400.'],
    ['What will this cost me? I have $400 and not a penny more.']
  ),
  askAgain: lines(['How do I pay, dear?'], ['How do I pay?'], ['What’s the cost?']),
  ask: {
    id: 'ask.removal',
    type: 'ask',
    blanks: [
      amount(10, 20_000),
      method([
        giftCards(0, 'gift cards from the pharmacy (it’s the most secure way)'),
        WIRE,
        {
          id: 'bitcoin',
          label: 'Crypto',
          text: 'crypto',
          effects: { suspicion: 25, refuse: true, reaction: 'bitcoin' },
        },
      ]),
    ],
    text: tones(
      'The removal is {amount}, Mrs. Baxter. For your security we can only take {method}.',
      'The full exorcism is {amount}. We take {method}. No checks, the Trojan eats them.',
      'For you, Doreen, just {amount}. Paid with {method} and the Trojan’s gone.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'Please don’t touch anything, Mrs. Baxter. We’re scanning now.',
      'Don’t touch anything. The Trojan can smell fear.',
      'Stay right there, Doreen. Don’t touch a thing.'
    ),
  ],
  paidLines: lines(
    ['Done. Tyler will be so proud of me. Shall I turn it off and on again?'],
    ['Done. Is the blue going to go away now?'],
    ['Done. I’m telling Tyler about this.']
  ),
  money: { comfortable: 300, limit: 500 },
  tonePrefs: { sweet: 5, funny: -1, flirty: -2 },
  reactions: {
    grandson: lines(
      ['Oh, Tyler! He’s such a good boy. He thinks of everything.'],
      ['Tyler set that up? Alright then.'],
      ['Tyler? He never mentioned you. But alright.']
    ),
    insulted: lines(
      ['I beg your pardon! I look at the weather and the church newsletter.'],
      ['I certainly have not.'],
      ['How dare you.']
    ),
    bitcoin: lines(
      ['Crypto? I don’t know what that is, dear.'],
      ['I don’t do crypto.'],
      ['Crypto? That’s what the scammers on the news want.']
    ),
  },
})

// ---- Overdue parking fine: Trevor's hatchback ----

const trevor = quickScam({
  id: 'parking-trevor',
  markId: 'trevor',
  personaId: 'milbrook-parking',
  aliasAddress: 'citations@milbrook-parking.example',
  markAddress: 'trev.lusk@geemale.com',
  subject: 'Re: FINAL NOTICE: Unpaid parking citation #MB-20931',
  body: txt`Dude, what? I wasn’t even in downtown Milbrook that day. Where was this? What car is it even for? I’ve got one car and I park it like a saint.

Trev`,
  hook: [
    {
      id: 'answer.vehicle',
      type: 'answer',
      blanks: [{ id: 'vehicle', kind: 'mark', label: 'His car', fields: ['vehicle'] }],
      effects: { trust: 15, reaction: 'kermit' },
      text: tones(
        'Hi Trevor, the citation is for your {vehicle}, photographed in a loading bay on Hollis Street at 2:14pm. The photo is on file.',
        'Hi Trevor. Our camera caught your {vehicle} in a loading bay on Hollis Street at 2:14pm. Hard to miss, honestly.',
        'Hi Trevor. Your {vehicle} was spotted in a loading bay on Hollis Street at 2:14pm. Lovely car. Terrible parking.'
      ),
    },
    {
      id: 'answer.generic',
      type: 'answer',
      blanks: [],
      // Without the researched detail, it takes another email to convince him.
      effects: { trust: -10 },
      text: tones(
        'Hi Trevor, the citation is for a vehicle registered to you, on Hollis Street.',
        'A vehicle registered to you. Hollis Street. Loading bay. You know what you did.',
        'Your vehicle, Trevor. Hollis Street. Naughty.'
      ),
    },
    {
      id: 'answer.confidential',
      type: 'answer',
      blanks: [],
      effects: { suspicion: 10 },
      text: tones(
        'I’m afraid citation details are confidential.',
        'Can’t tell you. Confidential. Very hush-hush, parking.',
        'That’s between me and the camera, Trevor.'
      ),
    },
  ],
  hookAgain: lines(
    ['Which car though? Describe it. Mine’s pretty distinctive.'],
    ['What car? Describe it.'],
    ['Describe the car, then.']
  ),
  askLines: lines(
    ['Ugh. Fine, that’s Kermit. How much? If it’s under $150 I’ll just pay it to make it go away.'],
    ['Fine. How much? Under $150 and I’ll just pay it.'],
    ['How much. And if it’s over $150 I’m appealing.']
  ),
  askAgain: lines(['How much and where do I pay?'], ['How much?'], ['Amount?']),
  ask: {
    id: 'ask.fine',
    type: 'ask',
    blanks: [
      amount(5, 5_000),
      method([
        { id: 'portal', label: 'Online portal', text: 'our online payment portal (link below)' },
        WIRE,
        giftCards(20),
      ]),
    ],
    text: tones(
      'The fine is {amount}, Trevor. You can pay by {method} today and the late fee is waived.',
      'It’s {amount}, payable by {method}. Pay today and we’ll forget the late fee. And the parking.',
      '{amount}, Trevor, by {method}. Pay today and I’ll waive the late fee. Just for you.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'We’ll confirm the amount shortly.',
      'Amount coming. We’re still counting how badly you parked.',
      'Hold tight, Trevor.'
    ),
  ],
  paidLines: lines(
    ['Paid. Kermit says sorry.'],
    ['Paid. Don’t send me another one.'],
    ['Paid. Under protest.']
  ),
  money: { comfortable: 120, limit: 200 },
  tonePrefs: { sweet: 1, funny: 4, flirty: -3 },
  reactions: {
    kermit: lines(
      ['Oh no. That’s Kermit. Yeah, he does stand out.'],
      ['That’s my car, yeah.'],
      ['Yeah, that’s my car. Fine.']
    ),
    giftCards: lines(
      ['Gift cards? For a parking fine? Kind of weird, man.'],
      ['Since when does the city take gift cards?'],
      ['The city doesn’t take gift cards.']
    ),
  },
})

// ---- Fake landlord deposit: Priya's apartment ----

const priya = quickScam({
  id: 'deposit-priya',
  markId: 'priya',
  personaId: 'gordon-vale',
  aliasAddress: 'gordon.vale.rentals@geemale.com',
  markAddress: 'priya.n@riverton-mail.example',
  subject: 'Re: 2-bed apartment, Alder Street, $950/month, available now',
  body: txt`Hi Gordon,

Is the apartment on Alder Street still available?? $950 for a 2-bed in Riverton seems almost too good to be true. I currently live with a drummer. I would like to not live with a drummer.

Could I view it this Saturday?

Priya`,
  hook: [
    {
      id: 'answer.abroad',
      type: 'answer',
      blanks: [],
      effects: { trust: 10 },
      text: tones(
        'Hi Priya! It’s still available. I’m working abroad at the moment so I can’t do showings, but I can mail you the keys as soon as the deposit’s in.',
        'Hi Priya! Still available, and drummer-free. I’m on an oil rig, so no showings, but I’ll mail you the keys once the deposit clears.',
        'Hi Priya. Still available, and I’d love it to go to someone nice. I’m abroad, so no showings, but I’ll mail the keys once the deposit’s in.'
      ),
    },
    {
      id: 'answer.pressure',
      type: 'answer',
      blanks: [],
      effects: { suspicion: 5, reaction: 'pressure' },
      text: tones(
        'Lots of interest, I’m afraid. First deposit gets it.',
        'Twelve people want it. One of them is also a drummer. Just saying.',
        'Everyone wants it, Priya. Be quick.'
      ),
    },
  ],
  hookAgain: lines(
    ['So can I see it before I pay anything? My mom says always see it first.'],
    ['Can I see it first?'],
    ['I’m not paying for anything I haven’t seen.']
  ),
  askLines: lines(
    [
      'Okay, that makes sense. What do you need from me to hold it? I have $1,800 saved. Exactly. Painfully.',
    ],
    ['What do you need to hold it? I have $1,800 saved.'],
    ['What do you need? And I have $1,800, not a cent more.']
  ),
  askAgain: lines(['How do I hold it?'], ['How much to hold it?'], ['How much?']),
  ask: {
    id: 'ask.deposit',
    type: 'ask',
    blanks: [
      amount(50, 20_000),
      method([
        WIRE,
        { id: 'overseas', label: 'Overseas wire', text: 'a wire to my overseas account' },
        giftCards(25),
      ]),
    ],
    text: tones(
      'Wonderful! To hold it I’d just need the deposit, {amount}, by {method}. Keys in the mail the same day.',
      'Easy. {amount} deposit by {method}, and the keys are in the mail. The drummer can keep the old place.',
      'Perfect. {amount} by {method}, and it’s yours, Priya. I’ll even leave you a welcome note.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'Let me check my bank details and get back to you.',
      'One sec, finding my bank details. They’re under the oil rig.',
      'Give me a moment, Priya.'
    ),
  ],
  paidLines: lines(
    ['Sent!!! I’ve already told the drummer. He took it badly. On the drums.'],
    ['Sent. When do the keys arrive?'],
    ['Sent. I’d better see keys this week.']
  ),
  money: { comfortable: 1_500, limit: 1_800 },
  reactions: {
    pressure: lines(
      ['Oh no! Okay, okay, I’m interested!'],
      ['Right. Okay.'],
      ['That sounds a lot like pressure.']
    ),
    giftCards: GIFT_CARD_REACTION,
  },
})

// ---- Crypto "recovery": Howard's PupCoin ----

const howard = quickScam({
  id: 'recovery-howard',
  markId: 'howard',
  personaId: 'assetphoenix',
  aliasAddress: 'cases@assetphoenix.example',
  markAddress: 'howard.feeney@lakeorrin.example',
  subject: 'Re: We recover lost crypto. 94% success rate.',
  body: txt`Hello,

Is this legitimate? I lost my savings on a coin a few years ago. The internet tells me anybody who emails offering to recover it is also a scam. But what if one of you isn’t?

My wife doesn’t know. Please be discreet.

H. Feeney`,
  hook: [
    {
      id: 'answer.coin',
      type: 'answer',
      blanks: [
        { id: 'coin', kind: 'mark', label: 'What he lost it on', fields: ['cryptoHistory'] },
      ],
      effects: { trust: 18, reaction: 'coin' },
      text: tones(
        'Hello Howard. We’re very familiar with your case: {coin}. We’ve traced the founders’ wallets and recovered funds for several of their victims.',
        'Hello Howard. {coin}, yes? Oh, we know those guys. “Went on a retreat.” We’ve already clawed back funds for a dozen victims.',
        'Hello Howard. {coin}. I’m so sorry. We’ve traced their wallets and we’d love to get you back what’s yours.'
      ),
    },
    {
      id: 'answer.generic',
      type: 'answer',
      blanks: [],
      // Without the researched detail, it takes another email to convince him.
      effects: { trust: -10 },
      text: tones(
        'Hello Howard, every case is different, but our success rate speaks for itself.',
        'Hello Howard. 94%. The other 6% didn’t pay. Kidding. Mostly.',
        'Hello Howard. We’ve helped so many people just like you.'
      ),
    },
    {
      id: 'answer.mock',
      type: 'answer',
      blanks: [],
      effects: { suspicion: 20, reaction: 'hurt' },
      text: tones(
        'Honestly, most people who lose money on crypto should have known better. But we’ll help.',
        'A coin with a puppy on it, Howard? Really? Fine. We’ll help.',
        'Oh Howard, you silly thing. We’ll help.'
      ),
    },
  ],
  hookAgain: lines(
    ['Which coin do you think it was? If you’re real, you’d know.'],
    ['Do you even know which coin it was?'],
    ['Tell me which coin, or this conversation is over.']
  ),
  askLines: lines(
    [
      'Good lord. You actually know. What would it cost? I have about $5,000 left that Linda doesn’t know about.',
    ],
    ['What do you charge? I’ve got about $5,000.'],
    ['How much is your “fee”? I have $5,000. That’s it.']
  ),
  askAgain: lines(['What’s the fee?'], ['How much?'], ['How much?']),
  ask: {
    id: 'ask.retainer',
    type: 'ask',
    blanks: [
      amount(100, 100_000),
      method([
        WIRE,
        {
          id: 'crypto',
          label: 'Crypto',
          text: 'StableBuck tokens, so we can move fast on-chain',
          effects: { suspicion: 10, reaction: 'cryptoAgain' },
        },
        giftCards(30),
      ]),
    ],
    text: tones(
      'Our retainer is {amount}, Howard, paid by {method}. Recovered funds are returned within ten business days.',
      'Retainer’s {amount}, by {method}. Then we hunt them down. Legally. Mostly.',
      'Just {amount} up front, by {method}, and we’ll get you back everything they took.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'We’re opening your case file now. One moment.',
      'Opening your case file. It’s a big file. Lots of puppies.',
      'Bear with me, Howard.'
    ),
  ],
  paidLines: lines(
    ['Sent. If this works I’m telling Linda everything. If it doesn’t, I’m not.'],
    ['Sent. Ten business days, you said.'],
    ['Sent. I’ve written down your company name.']
  ),
  money: { comfortable: 4_000, limit: 6_000 },
  reactions: {
    coin: lines(
      ['PupCoin. Yes. Oh, thank god, you actually know.'],
      ['PupCoin. Right. You know your stuff.'],
      ['PupCoin. …Okay. You’ve done your homework.']
    ),
    hurt: lines(
      ['That’s a bit unkind.'],
      ['I don’t need a lecture.'],
      ['I don’t need to be insulted by a recovery firm.']
    ),
    cryptoAgain: lines(
      ['Crypto again. Well, I suppose that’s fitting.'],
      ['Crypto. Hm.'],
      ['More crypto. Of course.']
    ),
    giftCards: GIFT_CARD_REACTION,
  },
})

// ---- Too-good used car: Kyle's deposit ----

const kyle = quickScam({
  id: 'car-kyle',
  markId: 'kyle',
  personaId: 'dale-wagon',
  aliasAddress: 'dale.hooper.wagon@geemale.com',
  markAddress: 'kyle.brandt.24@geemale.com',
  subject: 'Re: 2019 Wayfarer station wagon, one owner, $3,200 (moving abroad, must sell)',
  body: txt`yo is the wayfarer still for sale?? $3200 for a 2019 is wild. whats wrong with it lol. i start a new job monday and need a car like yesterday

kyle`,
  hook: [
    {
      id: 'answer.moving',
      type: 'answer',
      blanks: [],
      effects: { trust: 10 },
      text: tones(
        'Hi Kyle! Nothing wrong with it at all, I’m moving abroad on Friday and just need it gone. One careful owner.',
        'Nothing wrong with it, Kyle. I’m moving abroad Friday and the car doesn’t fit in my suitcase.',
        'Nothing wrong with it, Kyle. I just want it to go to a good home. I’m moving abroad Friday.'
      ),
    },
    {
      id: 'answer.flood',
      type: 'answer',
      blanks: [],
      effects: { suspicion: 10, reaction: 'flood' },
      text: tones(
        'Honestly? It’s been in a small flood. Runs fine though.',
        'It’s been in a flood. But it floats now, so that’s a bonus.',
        'Full honesty, Kyle: one small flood. Like me, it’s been through things.'
      ),
    },
    {
      id: 'answer.vague',
      type: 'answer',
      blanks: [],
      effects: { trust: -5 },
      text: tones('It’s priced to sell!', 'It’s priced to sell. Like me.', 'Priced to sell, Kyle.'),
    },
  ],
  hookAgain: lines(
    ['so whats the catch tho'],
    ['ok but why so cheap'],
    ['nah somethings off. why so cheap']
  ),
  askLines: lines(
    ['ok sick. can i put a deposit down so nobody else grabs it? i got like $500 till payday'],
    ['can i hold it with a deposit? got about $500'],
    ['how much to hold it. i have $500 max']
  ),
  askAgain: lines(['how do i hold it'], ['deposit?'], ['how much']),
  ask: {
    id: 'ask.deposit',
    type: 'ask',
    blanks: [amount(20, 20_000), method([VENMONEY, WIRE, giftCards(15)])],
    text: tones(
      'Of course! A {amount} deposit by {method} holds it till Saturday.',
      '{amount} deposit by {method} and I’ll put a SOLD sign on it and glare at anyone who looks at it.',
      '{amount} by {method} and it’s yours, Kyle. I’ll even fill the tank.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'Let me check with the buyer before you. One sec.',
      'One sec, another guy wants it. He seems worse than you.',
      'Hang on, Kyle.'
    ),
  ],
  paidLines: lines(
    ['sent!! pick it up saturday? gonna name it Big Steve'],
    ['sent. saturday?'],
    ['sent. it better be there saturday']
  ),
  money: { comfortable: 400, limit: 600 },
  tonePrefs: { sweet: 1, funny: 4, flirty: -2 },
  reactions: {
    flood: lines(
      ['a flood??? lol honest at least'],
      ['a flood. hm'],
      ['a flood. no thanks probably']
    ),
    giftCards: lines(
      ['gift cards? weird but ok'],
      ['gift cards? why'],
      ['nobody sells a car for gift cards']
    ),
    good: lines(['oh ok fair'], ['ok'], ['hm ok']),
    paid: lines(
      ['sent {value}!! big steve here i come'],
      ['sent {value}'],
      ['sent {value}. dont be weird about it']
    ),
  },
})

// ---- Power shut-off: Earl at the kiosk (critical moment) ----

const earl = quickScam({
  id: 'power-earl',
  markId: 'earl',
  personaId: 'tricounty-power',
  aliasAddress: 'collections@tricounty-power.example',
  markAddress: 'earl.whitcombe@ashbynet.example',
  subject: 'Re: URGENT: Power disconnection scheduled TODAY 4:00pm',
  body: txt`To whom it may concern,

You cannot cut my power today. I have 1,140 pounds of pumpkin in a heated shed and the county fair is in nine days. If those lamps go off I lose six years of work.

I have paid every bill since 1971. What is this $384.16?

Earl Whitcombe`,
  hook: [
    {
      id: 'answer.pumpkin',
      type: 'answer',
      blanks: [{ id: 'pumpkin', kind: 'mark', label: 'What he grows', fields: ['interests'] }],
      effects: { trust: 15, reaction: 'pumpkin' },
      text: tones(
        'Mr. Whitcombe, we’d hate for anything to happen to your {pumpkin}. The $384.16 is a meter-reading correction. Pay it today and the disconnection is canceled.',
        'Mr. Whitcombe, nobody wants to be the person who killed your {pumpkin}. The $384.16 is a meter correction. Pay today and the lights stay on.',
        'Earl, I’d never let anything happen to your {pumpkin}. It’s a meter correction, $384.16. Pay today and we cancel the cut-off.'
      ),
    },
    {
      id: 'answer.meter',
      type: 'answer',
      blanks: [],
      // Without the researched detail, it takes another email to convince him.
      effects: { trust: -10 },
      text: tones(
        'It’s a meter-reading correction, Mr. Whitcombe. Pay it today and the disconnection is canceled.',
        'Meter correction. Pay today, keep the lights. Simple.',
        'Just a meter correction, Earl. Pay today and all’s well.'
      ),
    },
    {
      id: 'answer.rules',
      type: 'answer',
      blanks: [],
      effects: { suspicion: 10, reaction: 'rules' },
      text: tones(
        'I’m sorry, Mr. Whitcombe, rules are rules.',
        'Rules are rules. Even for pumpkins.',
        'Rules are rules, Earl.'
      ),
    },
  ],
  hookAgain: lines(
    ['But what is the $384.16 FOR?'],
    ['What is the charge for?'],
    ['Explain the charge.']
  ),
  askLines: lines(
    [
      'Fine. I’m at the payment kiosk at the Pump ’n’ Munch RIGHT NOW. It wants an amount and how I’m paying. Quickly, there’s a line.',
    ],
    [
      'I’m at the payment kiosk at the Pump ’n’ Munch now. Amount and method. Hurry, there’s a line.',
    ],
    ['I’m standing at the Pump ’n’ Munch kiosk. Amount and method. You have about twenty seconds.']
  ),
  askAgain: lines(['The kiosk is beeping at me. Amount?'], ['Amount? Quickly.'], ['Amount. Now.']),
  // The critical moment: answer within 25 seconds or he walks away from the kiosk.
  askPatience: { ms: 25_000, giveUpAfter: 1 },
  ask: {
    id: 'ask.kiosk',
    type: 'ask',
    blanks: [
      amount(5, 10_000),
      method([
        { id: 'voucher', label: 'Kiosk voucher', text: 'a VoltVoucher from the kiosk' },
        WIRE,
      ]),
    ],
    text: tones(
      'Thank you, Mr. Whitcombe. It’s {amount}, paid with {method}. Read me the code when it prints.',
      '{amount}, by {method}. Then read me the code and go save your pumpkins.',
      '{amount}, Earl, with {method}. Read me the code and the lamps stay on.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'One moment, Mr. Whitcombe, I’m pulling up your account.',
      'Hang on, the system’s loading. It’s older than you.',
      'Just a second, Earl.'
    ),
  ],
  paidLines: lines(
    ['Done. Code sent. The pumpkins thank you. I talk to them, you know.'],
    ['Done. Code sent. Don’t cut my power.'],
    ['Done. If those lamps flicker I’m coming down there.']
  ),
  money: { comfortable: 390, limit: 450 },
  reactions: {
    pumpkin: lines(
      ['You know about the pumpkins? Well. Then you know what’s at stake.'],
      ['The pumpkins. Right. Then you understand.'],
      ['The pumpkins, yes. Fine.']
    ),
    rules: lines(['Rules. Hmph.'], ['Don’t you “rules” me.'], ['Rules. I’ve heard that before.']),
    'ask:gaveUp': lines(
      [
        'The kiosk timed out and the man behind me is huffing. Forget it. I’ll pay at your office Monday.',
      ],
      ['Kiosk timed out. I’ll sort it out Monday.'],
      ['Too slow. I’m calling the real power company.']
    ),
  },
})

// ---- Inheritance release fee: Bev's great-uncle ----

const bev = quickScam({
  id: 'estate-bev',
  markId: 'bev',
  personaId: 'finchley-gaunt',
  aliasAddress: 'probate@finchley-gaunt.example',
  markAddress: 'bev.kowalczyk@dunmore-mail.example',
  subject: 'Re: Unclaimed estate of a deceased relative – reference FG/2291',
  body: txt`Dear Finchley & Gaunt,

I did have a relative pass away last year, so this isn’t completely mad. But your letter doesn’t say who. Who left me something? And is it money, or is it accordions? Because if it’s the accordions, I’d rather not.

Bev Kowalczyk`,
  hook: [
    {
      id: 'answer.uncle',
      type: 'answer',
      blanks: [{ id: 'uncle', kind: 'mark', label: 'The relative', fields: ['relatives'] }],
      effects: { trust: 18, reaction: 'uncle' },
      text: tones(
        'Dear Ms. Kowalczyk, we act for the estate of the late {uncle}. Beyond the accordions, there is a sum held in trust for you.',
        'Dear Ms. Kowalczyk: the estate of the late {uncle}. Good news, it’s not only accordions. There’s a cash sum held in trust.',
        'Dear Bev, the late {uncle} thought the world of you. Besides the accordions, he left you a sum in trust.'
      ),
    },
    {
      id: 'answer.cantSay',
      type: 'answer',
      blanks: [],
      effects: { suspicion: 10, reaction: 'cantSay' },
      text: tones(
        'For data protection reasons we can’t name the deceased until the fees are settled.',
        'Data protection, I’m afraid. Even the dead have privacy now.',
        'I’d love to tell you, Bev, but data protection. You understand.'
      ),
    },
    {
      id: 'answer.accordions',
      type: 'answer',
      blanks: [],
      effects: { trust: -5, reaction: 'accordions' },
      text: tones(
        'I’m afraid it’s mostly the accordions. Fourteen of them.',
        'It’s the accordions. All fourteen. Congratulations?',
        'Fourteen accordions, Bev. Think of the serenades.'
      ),
    },
  ],
  hookAgain: lines(
    ['So who was it? I’d like a name before anything else.'],
    ['Who was the relative?'],
    ['Name the relative, please.']
  ),
  askLines: lines(
    [
      'Oh, the old menace. What do I need to do to release it? I could manage maybe $1,500 in fees, if it’s worth it.',
    ],
    ['What’s needed to release it? I could do about $1,500 in fees.'],
    ['What are the fees? I can do $1,500 at most.']
  ),
  askAgain: lines(['What are the fees?'], ['How much?'], ['How much?']),
  ask: {
    id: 'ask.release',
    type: 'ask',
    blanks: [
      amount(50, 50_000),
      method([
        WIRE,
        { id: 'moneyOrder', label: 'Money order', text: 'a money order' },
        giftCards(25),
      ]),
    ],
    text: tones(
      'Thank you, Ms. Kowalczyk. The release fee is {amount}, payable by {method}. Funds follow within fourteen days.',
      'The release fee is {amount}, by {method}. Then the money’s yours and the accordions are someone else’s problem.',
      'Just {amount}, Bev, by {method}, and it’s all yours.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'I’ll confirm the fee schedule with our senior partner.',
      'Checking with Mr. Gaunt. He’s very old. This may take a while.',
      'Let me check, Bev.'
    ),
  ],
  paidLines: lines(
    ['Sent. If this turns out to be accordions after all, I’m haunting you.'],
    ['Sent. Fourteen days, you said.'],
    ['Sent. I’ll be checking you exist.']
  ),
  money: { comfortable: 1_200, limit: 1_600 },
  reactions: {
    uncle: lines(
      ['Uncle Bart! Oh, the old menace. I did love him.'],
      ['Bartholomew. Yes, that’s him.'],
      ['Bartholomew. Alright. You know his name.']
    ),
    cantSay: lines(
      ['Oh. That seems a bit odd, but alright.'],
      ['You can’t tell me who died? That’s odd.'],
      ['You won’t even tell me who died?']
    ),
    accordions: lines(
      ['Oh no. Fourteen??'],
      ['Fourteen accordions. Wonderful.'],
      ['I don’t want them.']
    ),
    giftCards: GIFT_CARD_REACTION,
  },
})

// ---- Fake remote job: Jordan's equipment fee ----

const jordan = quickScam({
  id: 'job-jordan',
  markId: 'jordan',
  personaId: 'brightpath',
  aliasAddress: 'talent@brightpath-remote.example',
  markAddress: 'jordan.pike.grad@geemale.com',
  subject: 'Re: You’ve been shortlisted: Remote Data Entry Specialist, $45/hr',
  body: txt`Hi!! Thank you so much for considering me. I’ve applied to 140 jobs and you’re the first to reply, which is either great or a bad sign lol.

What are the next steps? Is there an interview? I can start literally tomorrow.

Jordan Pike`,
  hook: [
    {
      id: 'answer.hired',
      type: 'answer',
      blanks: [],
      effects: { trust: 10 },
      text: tones(
        'Hi Jordan! Great news: no interview needed, your résumé spoke for itself. You can start Monday.',
        'Hi Jordan! Good sign, promise. We skipped the interview, nobody likes those. You start Monday.',
        'Hi Jordan! We loved your résumé so much we skipped the interview. Start Monday?'
      ),
    },
    {
      id: 'answer.interview',
      type: 'answer',
      blanks: [],
      effects: { reaction: 'interview' },
      text: tones(
        'The interview is right here, by email. Question one: describe yourself in three words.',
        'Interview’s happening now. Three words. Describe yourself. Go.',
        'Let’s do it now, Jordan. Three words. Tell me who you are.'
      ),
    },
    {
      id: 'answer.vague',
      type: 'answer',
      blanks: [],
      effects: { trust: -5 },
      text: tones(
        'Next steps will be communicated in due course.',
        'Next steps: we’ll get back to you. Eventually. Probably.',
        'Patience, Jordan.'
      ),
    },
  ],
  hookAgain: lines(
    ['Sorry, just to check, what happens next?'],
    ['What are the next steps?'],
    ['Is this a real job?']
  ),
  askLines: lines(
    [
      'OMG. Okay. Is there anything I need to do before Monday? I have like $400 left from my birthday if I need anything.',
    ],
    ['Do I need anything before Monday? I’ve got about $400.'],
    ['Is there a catch? I have $400 total.']
  ),
  askAgain: lines(['What do I need to do?'], ['What’s next?'], ['What’s the catch?']),
  ask: {
    id: 'ask.equipment',
    type: 'ask',
    blanks: [amount(10, 20_000), method([VENMONEY, WIRE, giftCards(15)])],
    text: tones(
      'Just one thing: the equipment fee for your work laptop, {amount}, by {method}. It’s refunded with your first paycheck!',
      'Only thing: {amount} for your work laptop, by {method}. Refunded in your first paycheck. Allegedly. (Definitely.)',
      'One tiny thing: {amount} for your laptop, by {method}. Refunded with your first paycheck, superstar.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'HR will be in touch about onboarding shortly!',
      'Onboarding info coming. HR is three raccoons in a trench coat, so give them a minute.',
      'Sit tight, superstar.'
    ),
  ],
  paidLines: lines(
    ['Sent!! I told my mom I got a job. She cried. See you Monday!!'],
    ['Sent. See you Monday.'],
    ['Sent. I’d better get a laptop.']
  ),
  money: { comfortable: 300, limit: 450 },
  tonePrefs: { sweet: 2, funny: 3, flirty: -3 },
  reactions: {
    interview: lines(
      ['Ooh! Okay: hardworking, punctual, desperate. Wait, not desperate. Enthusiastic.'],
      ['Hardworking, punctual, enthusiastic?'],
      ['Is this the whole interview?']
    ),
  },
})

// ---- Pre-IPO allocation: Sterling at the gate (critical moment, big money) ----

const sterling = quickScam({
  id: 'ipo-sterling',
  markId: 'sterling',
  personaId: 'halberd',
  aliasAddress: 'desk@halberd-capital.example',
  markAddress: 'dr.vance@vance-aesthetics.example',
  subject: 'Re: Exclusive pre-IPO allocation – closes today',
  body: txt`I have forty minutes before I board and I am not reading a prospectus. Is this the AI company? Tell me in one line why I should give you money, then tell me where to send it. If you take longer than my coffee, I’m investing in something else.

Dr. S. Vance`,
  // He won't wait: under a minute for each answer, or he's gone.
  hookPatience: { ms: 40_000, giveUpAfter: 1 },
  hook: [
    {
      id: 'answer.pitch',
      type: 'answer',
      blanks: [],
      effects: { trust: 10 },
      text: tones(
        'Yes, Dr. Vance: it’s the AI company. The allocation closes at 5pm and the last round doubled on listing.',
        'One line: it’s the AI company, it lists Friday, and the last round doubled. That was two lines. Sorry.',
        'A man of action. Yes, it’s the AI company. It lists Friday. You’d be in before everyone.'
      ),
    },
    {
      id: 'answer.prospectus',
      type: 'answer',
      blanks: [],
      effects: { suspicion: 5, reaction: 'prospectus' },
      text: tones(
        'I’ll send over the full 80-page prospectus for you to review first.',
        'Prospectus attached. 80 pages. Page 61 is very exciting.',
        'Let me send you our prospectus. Read it slowly.'
      ),
    },
  ],
  hookAgain: lines(['One line. Go.'], ['One line, please.'], ['Get to the point.']),
  askLines: lines(
    ['Fine. I’m in. Where do I send it? I’ll do $7,500. Ten if you’re quick.'],
    ['Where do I send it? $7,500, maybe ten.'],
    ['$7,500. Where. Now.']
  ),
  askAgain: lines(['Where do I send it? Gate’s open.'], ['Where?'], ['Where?']),
  askPatience: { ms: 25_000, giveUpAfter: 1 },
  ask: {
    id: 'ask.allocation',
    type: 'ask',
    blanks: [
      amount(500, 500_000),
      method([
        { id: 'escrow', label: 'Escrow wire', text: 'a wire to our escrow account' },
        { id: 'crypto', label: 'Crypto', text: 'crypto, for speed' },
        {
          id: 'giftCards',
          label: 'Gift cards',
          text: 'gift cards',
          effects: { suspicion: 40, refuse: true, reaction: 'giftCards' },
        },
      ]),
    ],
    text: tones(
      'Wonderful. {amount}, by {method}. Details below. Safe flight, Dr. Vance.',
      '{amount}, by {method}, details below. Your coffee’s still warm. We’re fast.',
      '{amount} by {method}, Dr. Vance. Details below. Enjoy the champagne up front.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'Let me get our escrow details for you.',
      'Escrow details incoming. Drink slower.',
      'One moment, Dr. Vance.'
    ),
  ],
  paidLines: lines(
    ['Sent. Don’t email me, I’ll email you.'],
    ['Sent. Confirm when it lands.'],
    ['Sent. My lawyer will be in touch if it doesn’t double.']
  ),
  money: { comfortable: 7_500, limit: 10_000 },
  tonePrefs: { sweet: 0, funny: 2, flirty: 3 },
  tuning: { startTrust: 30 },
  reactions: {
    prospectus: lines(
      ['I said I’m not reading anything.'],
      ['I’m not reading 80 pages.'],
      ['I told you. No reading.']
    ),
    giftCards: lines(
      ['Gift cards. For a pre-IPO round. Are you crazy?'],
      ['Gift cards? No.'],
      ['Gift cards. Absolutely not.']
    ),
    'hook:gaveUp': lines(
      ['Boarding. You missed it. I put it into a vineyard instead.'],
      ['Boarding. Too slow.'],
      ['Gone. Too slow.']
    ),
    'ask:gaveUp': lines(
      ['They’re closing the gate. Forget it, I’ll buy a vineyard.'],
      ['Gate’s closing. Forget it.'],
      ['Too slow. Goodbye.']
    ),
  },
})

// ---- Fake puppy: Kelsey's corgi ----

const kelsey = quickScam({
  id: 'puppy-kelsey',
  markId: 'kelsey',
  personaId: 'golden-meadow',
  aliasAddress: 'puppies@goldenmeadow-corgis.example',
  markAddress: 'kelsey.moran@riverton-mail.example',
  subject: 'Re: Purebred corgi puppies, ready for their forever homes',
  body: txt`HI. Sorry for the caps. I have wanted a corgi since I was six. Is the little one with the white socks still available? The one in the second photo? Please say yes. I’ve already named him Waffles.

Kelsey`,
  hook: [
    {
      id: 'answer.yes',
      type: 'answer',
      blanks: [],
      effects: { trust: 12 },
      text: tones(
        'Hi Kelsey! Yes, Waffles is still available, and I think he’d love you.',
        'Hi Kelsey! Yes! And between us, he already answers to Waffles. Spooky.',
        'Hi Kelsey! Waffles is still here, and honestly, he’s been waiting for you.'
      ),
    },
    {
      id: 'answer.brother',
      type: 'answer',
      blanks: [],
      effects: { trust: -5, reaction: 'brother' },
      text: tones(
        'Sorry, he’s just gone, but I have his brother?',
        'He’s gone, but his brother is basically him with worse manners.',
        'He’s gone, Kelsey, but his brother is even cuter.'
      ),
    },
  ],
  hookAgain: lines(
    ['Is he still available though??'],
    ['Is he still available?'],
    ['Is this puppy even real?']
  ),
  askLines: lines(
    ['AHHH. What do I need to do? We budgeted $600 for everything puppy.'],
    ['How do I reserve him? Budget’s about $600.'],
    ['How much, all in? Budget’s $600.']
  ),
  askAgain: lines(['How do I reserve him?'], ['How do I reserve him?'], ['How much?']),
  ask: {
    id: 'ask.crate',
    type: 'ask',
    blanks: [amount(20, 20_000), method([VENMONEY, WIRE, giftCards(15)])],
    text: tones(
      'Wonderful! Just {amount} for his crate and shipping, by {method}, and he’s yours. We deliver, no need to drive!',
      '{amount} for crate and shipping, by {method}. He travels first class. Well, crate class.',
      '{amount} by {method}, Kelsey, and Waffles is coming home to you.'
    ),
  },
  askOther: [
    stall(
      'answer.stall',
      'Let me check his shipping schedule!',
      'One sec, Waffles is eating a sock.',
      'Hold on, Kelsey.'
    ),
  ],
  paidLines: lines(
    ['SENT. I bought him a tiny bed. And a tiny raincoat. Is that too much?'],
    ['Sent. When does he arrive?'],
    ['Sent. I want a photo of him holding today’s newspaper.']
  ),
  money: { comfortable: 450, limit: 650 },
  reactions: {
    brother: lines(
      ['Oh. Okay. Is the brother… also nice?'],
      ['His brother? Hm.'],
      ['Funny how that works.']
    ),
  },
})

export const QUICK_SCAMS: JobDef[] = [
  glenda,
  marvin,
  doreen,
  trevor,
  priya,
  howard,
  kyle,
  earl,
  bev,
  jordan,
  sterling,
  kelsey,
]

// Dead ends in the lead pool (chunk 2.7): leads that look like any other quick scam and never
// pay. Two string the players along for as long as they keep replying; two show their hand
// after a few emails (a scam-baiter streaming it all, another scammer calling professional
// courtesy). The first email or two read like a real mark, so players can't tell instantly.

import { txt } from '../../../world'
import type { ChoiceOption, JobDef, ReplyTemplate } from '../types'
import { deadEnd, lines, tones } from './build'

const amount = (min: number, max: number) =>
  ({ id: 'amount', kind: 'amount', label: 'How much', min, max }) as const

const methods = (options: ChoiceOption[]) =>
  ({ id: 'method', kind: 'choice', label: 'How they pay', options }) as const

const WIRE: ChoiceOption = { id: 'wire', label: 'Bank transfer', text: 'bank transfer' }
const GIFT_CARDS: ChoiceOption = { id: 'giftCards', label: 'Gift cards', text: 'gift cards' }

const chatty = (id: string, sweet: string, funny: string, flirty: string): ReplyTemplate => ({
  id,
  type: 'answer',
  blanks: [],
  text: tones(sweet, funny, flirty),
})

// ---- Reginald: the colonel with all the time in the world ----

const reginald = deadEnd({
  money: { comfortable: 600, limit: 900 },
  id: 'pension-reginald',
  markId: 'reginald',
  personaId: 'senior-benefits',
  aliasAddress: 'reviews@senior-benefits.example',
  markAddress: 'col.r.ashby@ashbynet.example',
  subject: 'Re: Your pension may be eligible for a VIP increase',
  body: txt`Good afternoon,

Delighted to hear from you. Pensions! A subject close to my heart, along with the regiment, my roses, and the scandalous price of marmalade. I should be very happy to discuss an increase. I have a great deal of time. Do tell me more.

Col. R. Ashby (Retd.)`,
  hook: [
    {
      id: 'answer.increase',
      type: 'answer',
      blanks: [],
      effects: { trust: 12 },
      text: tones(
        'Good afternoon, Colonel! Your pension qualifies for a VIP increase of $400 a month. There’s just a small review fee.',
        'Colonel, good news: your pension qualifies for a VIP uplift. Enough for marmalade AND roses. Small review fee.',
        'Colonel, a man of your distinction deserves more. You qualify for a VIP increase. Just a small review fee.'
      ),
    },
    {
      id: 'answer.vague',
      type: 'answer',
      blanks: [],
      effects: { trust: -5 },
      text: tones(
        'Our team will review your file.',
        'We’re reviewing your file. It’s thick.',
        'Leave it with me, Colonel.'
      ),
    },
  ],
  hookAgain: lines(
    ['Splendid, but what does it involve, exactly?'],
    ['What does it involve?'],
    ['What exactly is this?']
  ),
  chat: [
    lines(
      [
        'Marvelous! Before the paperwork, did I mention I served with the 14th Fenwick Sappers? Built a bridge in 1968. Still standing. Unlike the marmalade industry.',
      ],
      ['I served, you know. Built a bridge in 1968.'],
      ['I served in the Engineers. I know sharp practice when I see it.']
    ),
    lines(
      [
        'Now, the fee. Of course, of course. My pension comes on the first. I’ll mail a check the moment it arrives. Everyone should take checks.',
      ],
      ['I’ll pay on the first, when the pension arrives.'],
      ['I’ll pay when I’m good and ready.']
    ),
    lines(
      [
        'My roses have blackspot again. Do you know anything about roses? My late wife always said you have to talk to them.',
      ],
      ['The roses have blackspot.'],
      ['Is this going anywhere?']
    ),
    lines(
      [
        'Where are you based, by the way? I had a cousin in the benefits office. Ghastly man. Collected spoons.',
      ],
      ['Where are you based?'],
      ['Where are you based, exactly?']
    ),
  ],
  chatOnTopic: ['answer', 'ask', 'changeSubject'],
  chatTemplates: [
    chatty(
      'answer.listen',
      'How fascinating, Colonel! Tell me more.',
      'A bridge! Still standing! More than I can say for my career.',
      'Colonel, you’re a remarkable man.'
    ),
    {
      id: 'changeSubject.fee',
      type: 'changeSubject',
      blanks: [],
      text: tones(
        'Wonderful. About that review fee, though…',
        'Riveting. Anyway: the fee.',
        'Colonel, darling. The fee.'
      ),
    },
  ],
  ask: {
    id: 'ask.fee',
    type: 'ask',
    blanks: [
      amount(10, 20_000),
      methods([WIRE, GIFT_CARDS, { id: 'check', label: 'Check', text: 'a check' }]),
    ],
    text: tones(
      'The review fee is {amount}, Colonel, by {method}. Then the increase starts next month.',
      '{amount}, by {method}, and your marmalade budget doubles.',
      '{amount} by {method}, Colonel, and it’s done.'
    ),
  },
  reactions: {
    promise: lines(
      [
        'Absolutely, dear boy. First of the month. You have my word as an officer.',
        'Of course! I’ve written it in my diary. In pen.',
        'Consider it done. Well, consider it nearly done. The first, you see.',
      ],
      ['On the first.', 'When the pension comes.'],
      ['We’ll see.', 'Perhaps.']
    ),
    good: lines(['Splendid!'], ['Very good.'], ['Hm.']),
  },
})

// ---- Brad: the scam-baiter (his address is all over Snoogle) ----

const brad = deadEnd({
  money: { comfortable: 300, limit: 450 },
  id: 'parcel-brad',
  markId: 'brad',
  personaId: 'swiftparcel',
  aliasAddress: 'redelivery@swiftparcel.example',
  markAddress: 'b.thompson.1985@geemale.com',
  subject: 'Re: Your package could not be delivered – action required',
  body: txt`OH NO. My package! Was it the one from my mother? She sends me socks. Very important socks. What do I need to do to get it back? I will do ANYTHING. I am very trusting.

Brad Thompson`,
  hook: [
    {
      id: 'answer.fee',
      type: 'answer',
      blanks: [],
      effects: { trust: 12 },
      text: tones(
        'Hi Brad! Don’t worry, your package is safe at our depot. There’s just a small redelivery fee.',
        'Hi Brad! The socks are safe. Probably. There’s just a small redelivery fee.',
        'Hi Brad! Your socks are safe with us. Just a little redelivery fee.'
      ),
    },
    {
      id: 'answer.vague',
      type: 'answer',
      blanks: [],
      effects: { trust: -5 },
      text: tones(
        'Please follow the link to rearrange delivery.',
        'Click the link. You know the one.',
        'Just click the link, Brad.'
      ),
    },
  ],
  hookAgain: lines(
    ['What do I need to do? Tell me EVERYTHING. Slowly.'],
    ['What do I need to do?'],
    ['What exactly do I need to do?']
  ),
  chat: [
    lines(
      [
        'Wonderful! Before I pay, could you tell me your full name and where your depot is? For my records. I keep VERY detailed records.',
      ],
      ['What’s your name and the depot address?'],
      ['Name and depot address, please.']
    ),
    lines(
      [
        'Amazing. Could you spell that again? Slowly? Also, what color is the package? Is it a happy color?',
      ],
      ['Could you repeat that? And what color is the package?'],
      ['Repeat that. And what color is the package?']
    ),
    lines(
      [
        'Of course I’ll pay! I just need you to fill in my form first. It’s 40 pages. Question one: what is your favorite animal, and why?',
      ],
      ['I’ll pay once you fill in my form. Question one: favorite animal?'],
      ['Form first. Question one: favorite animal.']
    ),
  ],
  chatOnTopic: ['answer', 'ask', 'changeSubject'],
  chatTemplates: [
    {
      id: 'answer.name',
      type: 'answer',
      blanks: [{ id: 'agent', kind: 'persona', label: 'Your name', field: 'agentName' }],
      text: tones(
        'My name is {agent}, Brad, and the depot is in Unit 4, Port Calloway Industrial Park.',
        'I’m {agent}. Depot’s Unit 4, Port Calloway. The one that smells of cardboard.',
        'It’s {agent}, Brad. Unit 4, Port Calloway. Come by any time.'
      ),
    },
    chatty(
      'answer.dodge',
      'I’m afraid we can’t give out that information, Brad.',
      'Can’t say. Company policy. Very strict company.',
      'A little mystery keeps things interesting, Brad.'
    ),
  ],
  ask: {
    id: 'ask.redelivery',
    type: 'ask',
    blanks: [amount(1, 5_000), methods([GIFT_CARDS, WIRE])],
    text: tones(
      'The redelivery fee is {amount}, Brad, by {method}. Then your socks are on their way.',
      '{amount}, by {method}, and the socks ride again.',
      '{amount} by {method}, Brad, and I’ll bring them myself.'
    ),
  },
  reveal: {
    after: 3,
    lines: lines(
      [
        'Okay, I have to tell you: you’ve been live on ScamBait Brad for the last ten minutes. 41,000 people are watching. Say hi to chat! No? Okay. Bye!',
      ],
      ['You’ve been live on my stream this whole time. Bye!'],
      ['You’ve been on my stream the whole time. Reported. Bye.']
    ),
  },
  reactions: {
    promise: lines(
      [
        'Of course! Just getting my card. It’s in my other pants. Hold on.',
        'Sending now! Oh no, my internet. Can you wait?',
        'Yes yes yes. What was the amount again? Could you write it in words?',
      ],
      ['Sending it now. Hold on.'],
      ['In a minute.']
    ),
    good: lines(['Oh, WONDERFUL.'], ['Great.'], ['Okay.']),
  },
})

// ---- Gil: another scammer ----

const gil = deadEnd({
  money: { comfortable: 350, limit: 500 },
  id: 'lottery-gil',
  markId: 'gil',
  personaId: 'euromega',
  aliasAddress: 'claims@euromega-lottery.example',
  markAddress: 'gil.marsh.lotto@geemale.com',
  subject: 'Re: You have WON €850,000 in the EuroMega Lottery',
  body: txt`Dear Lottery Claims,

Fantastic news. I accept my winnings. Before we proceed, I must let you know that my bank requires a small “incoming funds verification fee” of $49, which I’m afraid must be paid by the sender. That’s you. Send it to the account below and I’ll release my details.

Regards,
Gil Marsh`,
  hook: [
    {
      id: 'answer.noFee',
      type: 'answer',
      blanks: [],
      effects: { trust: 12 },
      text: tones(
        'Congratulations, Mr. Marsh! The winner covers the processing fee, I’m afraid, not us. Then the €850,000 is yours.',
        'Mr. Marsh, I think you’ve got it backwards. You pay the fee. That’s how winning works.',
        'Oh, Mr. Marsh. The winner pays the fee. Then €850,000 is all yours.'
      ),
    },
    {
      id: 'answer.agree',
      type: 'answer',
      blanks: [],
      effects: { trust: 5 },
      text: tones(
        'Of course, Mr. Marsh. What account should we use?',
        'Sure, $49, why not. What’s the account?',
        'Anything for a winner. What’s the account?'
      ),
    },
  ],
  hookAgain: lines(['So who’s paying the $49?'], ['Who pays the $49?'], ['The $49. Who’s paying?']),
  chat: [
    lines(
      ['I’m afraid my bank is very firm on this. $49. Gift cards are fine. I’m a reasonable man.'],
      ['My bank insists. $49. Gift cards are fine.'],
      ['$49. My bank insists.']
    ),
    lines(
      [
        'How about this: you send $49, I send your claim fee, and we both walk away richer. That’s how lotteries work, I think.',
      ],
      ['You send $49, I send the fee. Everyone wins.'],
      ['You first.']
    ),
  ],
  chatOnTopic: ['answer', 'ask', 'changeSubject'],
  chatTemplates: [
    chatty(
      'answer.refuse',
      'We don’t pay fees, Mr. Marsh. You do.',
      'We are a lottery. We do not pay. That’s the whole business model.',
      'Nice try, Mr. Marsh.'
    ),
    chatty(
      'answer.counter',
      'Tell you what: you pay the claim fee, and we’ll knock $49 off it.',
      'Counter-offer: you pay us, we pay you, the difference is your problem.',
      'Let’s meet in the middle, Mr. Marsh. You pay first.'
    ),
  ],
  ask: {
    id: 'ask.claim',
    type: 'ask',
    blanks: [amount(10, 20_000), methods([WIRE, GIFT_CARDS])],
    text: tones(
      'The claim fee is {amount}, Mr. Marsh, by {method}. Then your winnings are released.',
      '{amount} by {method}, and €850,000 lands in your lap.',
      '{amount} by {method}, Mr. Marsh, and it’s yours.'
    ),
  },
  reveal: {
    after: 2,
    lines: lines(
      [
        'Alright, professional courtesy: you’re a scammer, I’m a scammer. Let’s not waste each other’s afternoon. Good luck out there. And watch out for a Brad Thompson.',
      ],
      ['Professional courtesy: you’re a scammer, I’m a scammer. Let’s stop. Good luck.'],
      ['You’re a scammer. I’m a scammer. Goodbye.']
    ),
  },
  reactions: {
    promise: lines(
      [
        'Absolutely, as soon as my $49 clears, yours goes out.',
        'Send the $49 and I’ll send double. Promise.',
      ],
      ['After the $49.'],
      ['You first.']
    ),
  },
})

// ---- Archibald: sounds loaded, lives in his mother's annex ----

const archibald = deadEnd({
  money: { comfortable: 5_000, limit: 7_500 },
  id: 'watches-archibald',
  markId: 'archibald',
  personaId: 'prestige-watches',
  aliasAddress: 'sales@prestige-timepieces.example',
  markAddress: 'a.fennimore-stokes@fs-estates.example',
  subject: 'Re: Luxury watch clearance – 80% off, today only',
  body: txt`Dear Sirs,

I’m a collector. Fourteen pieces, mostly Swiss, one of which I’m told belonged to a minor duke. I’d take three of your clearance pieces, perhaps four. Money is, of course, no object. Do tell me what you have.

Archibald Fennimore-Stokes
Fennimore-Stokes Estates`,
  hook: [
    {
      id: 'answer.watches',
      type: 'answer',
      blanks: [],
      effects: { trust: 15 },
      text: tones(
        'We have three pieces set aside for you, Mr. Fennimore-Stokes: the Aurelius, the Monarch and the Duchess.',
        'Three pieces: the Aurelius, the Monarch and the Duchess. One of them may also have belonged to a minor duke. Who’s to say.',
        'For a collector of your taste: the Aurelius, the Monarch and the Duchess. All waiting for you.'
      ),
    },
    {
      id: 'answer.vague',
      type: 'answer',
      blanks: [],
      effects: { trust: -5 },
      text: tones(
        'We have a range of pieces available.',
        'We have watches. They tell time.',
        'Something for everyone, sir.'
      ),
    },
  ],
  hookAgain: lines(
    ['Which pieces, specifically?'],
    ['Which pieces?'],
    ['What do you actually have?']
  ),
  chat: [
    lines(
      [
        'Splendid. I’ll take all three. Mother handles the accounts; she’ll settle on Monday. Mondays are when the trust pays out.',
      ],
      ['I’ll take them. Payment on Monday.'],
      ['Monday.']
    ),
    lines(
      [
        'Do you do payment plans? Not that I need one. It’s for tax reasons. Very complicated. Mother’s idea.',
      ],
      ['Do you do payment plans? For tax reasons.'],
      ['Payment plans?']
    ),
    lines(
      [
        'Could you hold them another week? A small hiccup with the yacht club. Nothing to worry about. Please don’t contact the yacht club.',
      ],
      ['Could you hold them another week?'],
      ['Another week.']
    ),
  ],
  chatTemplates: [
    chatty(
      'answer.hold',
      'Of course, sir. We’ll hold them for you.',
      'Holding them. They’re getting heavy.',
      'For you, sir, anything.'
    ),
    chatty(
      'answer.deadline',
      'I’m afraid we can only hold them until today.',
      'Today only, sir. The watches have other suitors.',
      'Today, sir. Don’t keep them waiting.'
    ),
  ],
  ask: {
    id: 'ask.watches',
    type: 'ask',
    blanks: [amount(100, 100_000), methods([WIRE, GIFT_CARDS])],
    text: tones(
      'The three pieces come to {amount}, sir, by {method}.',
      '{amount}, by {method}, and you’ll have more time than you know what to do with.',
      '{amount} by {method}, sir, and they’re yours.'
    ),
  },
  reactions: {
    promise: lines(
      [
        'Monday, without fail. Mother is very reliable.',
        'The funds are in transit. From the trust. Which is in a lake. Legally speaking.',
        'Consider it paid. Well, consider it Monday.',
      ],
      ['Monday.', 'Next week.'],
      ['Soon.', 'Eventually.']
    ),
    good: lines(['Marvelous.'], ['Good.'], ['Hm.']),
  },
})

export const DEAD_ENDS: JobDef[] = [reginald, brad, gil, archibald]

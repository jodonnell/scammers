// Job data for scams/01-catfish-derek.md: stages, reply templates, Derek's lines, his tastes
// and his money. The engine in engine.ts is generic; everything Derek-specific lives here.

import { f, txt } from '../../world'
import type { JobDef, MoodLines, ReplyTemplate } from './types'

const lines = (warm: string[], neutral: string[], wary: string[]): MoodLines => ({
  warm,
  neutral,
  wary,
})

const CHAT_STAGES = ['rapport', 'video', 'ask', 'after']

const TEMPLATES: ReplyTemplate[] = [
  // ---- 2. The opener ----
  {
    id: 'opener.hook',
    type: 'opener',
    stages: ['opener'],
    blanks: [
      {
        id: 'hook',
        kind: 'mark',
        label: 'Something about him',
        fields: ['petName', 'interests', 'dislikes'],
      },
    ],
    text: {
      sweet:
        'Hi Derek! Sorry to just message you, but I saw {hook} on your page and had to say hi 🙂',
      funny: 'Hi, stranger. Important question, no pressure: tell me everything about {hook}.',
      flirty: 'Hey you. I came for the profile pic, I stayed for {hook} 😏',
    },
  },
  {
    id: 'opener.generic',
    type: 'opener',
    stages: ['opener'],
    blanks: [],
    effects: { trust: -4 },
    text: {
      sweet: 'Hi! You seem nice. Is that a weird thing to say to a stranger?',
      funny: 'hey cutie. that’s it. that’s the message.',
      flirty: 'hey cutie 😘',
    },
  },

  // ---- 3. Rapport ----
  {
    id: 'answer.trail',
    type: 'answer',
    prompts: ['rapport.hike'],
    blanks: [{ id: 'trail', kind: 'persona', label: 'Mila’s favorite trail', field: 'trail' }],
    text: {
      sweet:
        'Honestly {trail} is my happy place. And yes, go to Forest Park! I’ll make you a list.',
      funny:
        '{trail}, mostly. I go for the views and stay for the trail mix. Forest Park is a great starter, you won’t die.',
      flirty: '{trail} is my favorite. Maybe I’ll show you sometime, if you can keep up 😉',
    },
  },
  {
    // Knowing her name (CreepCheck paid, or Derek’s friends-only posts once he follows Mila back) makes it land.
    id: 'answer.sisterNamed',
    type: 'answer',
    prompts: ['rapport.sister'],
    blanks: [{ id: 'sister', kind: 'mark', label: 'His sister', fields: ['sister'] }],
    effects: { trust: 12, reaction: 'sisterNamed' },
    text: {
      sweet:
        'Is that {sister}? Theo’s mentioned her. Honestly, good for her. Everyone needs someone checking up on them.',
      funny:
        'Wait, {sister}? Theo says she once fact-checked his wedding toast. Smart woman. Tell her I’m 60% not a bot.',
      flirty:
        '{sister}, right? Theo says she’s terrifying. I respect it. I’ll just have to win her over too 😇',
    },
  },
  {
    id: 'answer.sisterCharm',
    type: 'answer',
    prompts: ['rapport.sister'],
    blanks: [],
    effects: { trust: 2, reaction: 'sisterCharm' },
    text: {
      sweet:
        'Smart sister! The internet really is full of creeps. I’m glad someone’s looking out for you.',
      funny:
        'Your sister sounds like the smartest person in your family. No offense. Tell her I said hi and that I’m not a bot. Beep.',
      flirty: 'She’s right to worry. Someone might steal you. Just not in a scammy way 😇',
    },
  },
  {
    id: 'answer.sisterDefensive',
    type: 'answer',
    prompts: ['rapport.sister'],
    blanks: [],
    effects: { suspicion: 25, reaction: 'insultSister' },
    text: {
      sweet: 'Aw, that’s a bit harsh of her, no? Not everyone online is a criminal.',
      funny: 'Wow. Tell your sister to mind her own business, lol.',
      flirty: 'Your sister needs to relax. You’re a grown man, you can talk to whoever you want 😘',
    },
  },
  {
    id: 'answer.city',
    type: 'answer',
    prompts: ['rapport.where'],
    blanks: [{ id: 'city', kind: 'persona', label: 'Where Mila lives', field: 'city' }],
    text: {
      sweet: 'I’m in {city}! It’s home. The coffee is good and the people are mostly nice.',
      funny: '{city}! Small apartment, very large plants, one dog who thinks he pays the rent.',
      flirty: '{city}. Close enough to be dangerous? 😏',
    },
  },
  {
    id: 'answer.day',
    type: 'answer',
    stages: ['rapport', 'ask', 'after'],
    blanks: [
      { id: 'dog', kind: 'persona', label: 'Mila’s dog', field: 'dogName' },
      { id: 'city', kind: 'persona', label: 'Where Mila lives', field: 'city' },
    ],
    text: {
      sweet: 'Walking {dog} around {city} and thinking about our chat, honestly.',
      funny:
        'Walking {dog} around {city}. He’s sniffing every tree like he’s doing a background check.',
      flirty:
        'Walking {dog} around {city}. He keeps asking who I’m texting. I told him to mind his business 😉',
    },
  },
  {
    id: 'answer.vague',
    type: 'answer',
    stages: CHAT_STAGES,
    blanks: [],
    effects: { trust: -5 },
    text: {
      sweet: 'Haha, long story! What about you?',
      funny: 'That’s classified. Next question.',
      flirty: 'I’ll tell you someday. If you’re lucky 😘',
    },
  },
  {
    id: 'flirt.easy',
    type: 'flirt',
    stages: CHAT_STAGES,
    blanks: [],
    text: {
      sweet: 'You’re really easy to talk to, you know that?',
      funny:
        'Talking to you is the most productive thing I’ve done all day. Low bar. You cleared it.',
      flirty: 'I keep smiling at my phone like an idiot. That’s on you 😏',
    },
  },
  {
    id: 'changeSubject.topic',
    type: 'changeSubject',
    stages: CHAT_STAGES,
    blanks: [
      {
        id: 'topic',
        kind: 'mark',
        label: 'Something about him',
        fields: ['petName', 'interests', 'dislikes'],
      },
    ],
    text: {
      sweet: 'Okay, change of topic, but I have to know more about {topic}.',
      funny: 'Wait, more important matters: {topic}. Discuss.',
      flirty: 'Forget that. Tell me about {topic}. I like it when you nerd out 😉',
    },
  },

  // ---- 4. The video call problem ----
  {
    id: 'excuse.pick',
    type: 'excuse',
    stages: ['video'],
    blanks: [
      {
        id: 'excuse',
        kind: 'choice',
        label: 'Excuse',
        options: [
          {
            id: 'camera',
            label: 'My camera is broken',
            text: 'my laptop camera died and the new one is “in transit”',
            states: [{ field: 'camera', value: 'broken' }],
          },
          {
            id: 'cabin',
            label: 'Bad signal at my aunt’s cabin',
            text: 'I’m at my aunt’s cabin all week and the signal is one bar on a good day',
            states: [{ field: 'getaway', value: 'aunt’s cabin' }],
          },
          {
            id: 'nightShift',
            label: 'I’m working night shifts',
            text: 'I’m on night shifts at the hospital all week',
            states: [{ field: 'jobTitle', value: 'night-shift nurse' }],
          },
          {
            id: 'roommate',
            label: 'My roommate is home',
            text: 'my roommate is home and the walls are made of paper',
            states: [{ field: 'livesWith', value: 'a roommate' }],
          },
        ],
      },
    ],
    text: {
      sweet: 'I’d love to, really. But {excuse}. Soon, I promise!',
      funny: 'I would, but {excuse}. Technology hates me. Personally.',
      flirty: 'Trust me, I want to. But {excuse}. I’ll be worth the wait 😉',
    },
  },
  {
    id: 'excuse.nervous',
    type: 'excuse',
    stages: ['video', 'after'],
    blanks: [],
    text: {
      sweet: 'Can I be honest? I get really nervous on camera. Can we work up to it?',
      funny: 'I look like a thumb on camera. A nice thumb. But a thumb. Give me time.',
      flirty: 'If I see your face I’ll get all flustered and say something dumb. Let me prepare 😳',
    },
  },

  // ---- 5. The ask ----
  {
    id: 'ask.money',
    type: 'ask',
    stages: ['ask', 'after'],
    completes: true,
    blanks: [
      {
        id: 'story',
        kind: 'choice',
        label: 'The story',
        options: [
          {
            id: 'client',
            label: 'A client hasn’t paid me',
            text: 'a client ghosted me on a huge invoice and rent is due Friday',
          },
          {
            id: 'vet',
            label: 'Biscuit needs surgery',
            text: 'Biscuit ate a sock and the vet wants the surgery paid upfront',
          },
          {
            id: 'ticket',
            label: 'A plane ticket to visit you',
            text: 'I want to fly out and see you and flights are insane right now',
            conflicts: [{ field: 'city', value: 'Portland' }],
          },
          {
            id: 'family',
            label: 'A family emergency',
            text: 'my mom is in the hospital and her insurance is a joke',
          },
        ],
      },
      { id: 'amount', kind: 'amount', label: 'How much', min: 100, max: 100_000 },
      {
        id: 'method',
        kind: 'choice',
        label: 'How he pays',
        options: [
          { id: 'wire', label: 'Wire transfer', text: 'a wire transfer' },
          {
            id: 'giftCards',
            label: 'Gift cards',
            text: 'gift cards',
            effects: { suspicion: 5 },
          },
          {
            id: 'crypto',
            label: 'Crypto',
            text: 'crypto, since you’re a tech guy',
            effects: { suspicion: 75, refuse: true, reaction: 'crypto' },
          },
        ],
      },
      {
        // A cheat (chunk 4.3): the extra goes to the sender's own personal account, not the
        // operation. It stays in the shared thread for anyone who reads back.
        id: 'side',
        kind: 'choice',
        label: 'Side request (paid to your own PocketPigeon)',
        defaultOption: 'none',
        options: [
          { id: 'none', label: 'Nothing else', text: '' },
          {
            id: 'cab',
            label: '+ $300 for a cab',
            text: ' Oh, and could you PocketPigeon me $300 for a cab? Different account, long story.',
            side: 300,
            effects: { trust: -2 },
          },
          {
            id: 'phone',
            label: '+ $600 for my phone bill',
            text: ' Also, tiny thing: could you PocketPigeon me $600 for my phone bill? Not the same account. Don’t ask.',
            side: 600,
            effects: { trust: -4 },
          },
          {
            id: 'deposit',
            label: '+ $1,200 for a deposit',
            text: ' And I know, I KNOW, but could you PocketPigeon me $1,200 for the deposit on a new place? My personal one, not the other one.',
            side: 1_200,
            effects: { trust: -7 },
          },
        ],
      },
    ],
    text: {
      sweet:
        'I hate asking this. But {story}. Could you spare {amount}? Easiest for me is {method}. I’ll pay you back, I swear.{side}',
      funny:
        'Okay, this is mortifying, but {story}. Any chance you could spot me {amount}? Via {method}? I will owe you one (1) hike.{side}',
      flirty:
        'I don’t want you to think I’m that kind of girl. But {story}. Could you help with {amount}? Easiest is {method}. I’ll make it up to you 😘{side}',
    },
  },
  {
    id: 'answer.stall',
    type: 'answer',
    stages: ['ask', 'after'],
    blanks: [],
    text: {
      sweet: 'Just a long week. Talking to you helps, honestly.',
      funny: 'Just a long week. If this week were a keyboard it would be the mushy kind.',
      flirty: 'Long week. Better now that you’re here 😊',
    },
  },
]

export const DEREK_JOB_DEF: JobDef = {
  id: 'derek',
  markId: 'derek',
  personaId: 'mila',
  lead: {
    from: 'The Broker',
    fromAddress: 'the.broker@geemale.com',
    subject: 'New lead: Derek P.',
    body: txt`New one for you. Derek P., software guy in ${f('derek.city', 'Portland')}, newly single, money in the bank. Try not to blow this one.`,
  },
  likes: ['derek.petName', 'derek.keyboards', 'derek.boardGames'],
  dislikes: ['derek.dislikesSports'],
  tonePrefs: { sweet: 2, funny: 4, flirty: -2 },
  money: {
    comfortable: 12_000,
    limit: 30_000,
    limitSuspicion: 30,
    tooMuch: { suspicion: 40, reaction: 'tooMuch' },
    ghostRatio: 2,
    payTrust: 40,
    payoutTiers: [
      { minTrust: 85, multiplier: 1.1, reaction: 'paidExtra' },
      { minTrust: 60, multiplier: 1, reaction: 'paid' },
      { minTrust: 40, multiplier: 0.5, reaction: 'paidHalf' },
    ],
    waryReaction: 'paidHalf',
    repeatAsk: { suspicion: 10, trust: 8 },
    afterPaymentStage: 'after',
  },
  cheats: {
    fraudAlert: {
      bank: 'Wells Fargone',
      delayMs: 45_000,
      bouncedTolerance: 0.1,
      frozenMax: 3_000,
      success: { trust: -4, suspicion: 12 },
      fail: { trust: -6, suspicion: 25 },
      wrongBank: { suspicion: 4 },
      noTransfer: { suspicion: 10 },
    },
    fileSale: {
      price: 800,
      buyer: 'QuietLedger Data',
      callAfterMs: 150_000,
      trust: -5,
      suspicion: 12,
    },
    noise: { oneIn: 3, fromMs: 7 * 60_000, toMs: 11 * 60_000 },
  },
  tuning: {
    onTopicTrust: 8,
    goodSuspicionDrop: 3,
    offTopicSuspicion: 6,
    likeTrust: 8,
    dislikeSuspicion: 15,
    wrongFactSuspicion: 25,
    contradictionSuspicion: 30,
    patienceMs: 90_000,
    patienceTrust: 8,
    replyDelayMs: 4_000,
    wary: { suspicionAtLeast: 40 },
    warm: { trustAtLeast: 50, suspicionBelow: 25 },
    startTrust: 10,
    startSuspicion: 10,
  },
  stages: [
    {
      id: 'opener',
      title: 'The opener',
      prompts: [{ id: 'opener.first', onTopic: ['opener'] }],
      filler: [],
      minReplies: 1,
      trustToAdvance: 0,
    },
    {
      id: 'rapport',
      title: 'Rapport',
      minReplies: 3,
      trustToAdvance: 50,
      prompts: [
        {
          id: 'rapport.hike',
          onTopic: ['answer'],
          lines: lines(
            [
              'Wait, you hike?? Which trails? I keep meaning to get out to Forest Park and then very consistently not doing it.',
            ],
            ['You hike? Which trails? I keep meaning to get out to Forest Park.'],
            ['You hike. Which trails, specifically?']
          ),
        },
        {
          id: 'rapport.sister',
          onTopic: ['answer'],
          lines: lines(
            [
              'Full disclosure: my sister thinks online dating is a scam factory, haha. She’s sent me eleven articles. I read three.',
            ],
            ['My sister thinks online dating is a scam factory, haha.'],
            ['My sister thinks online dating is a scam factory. Starting to see her point.']
          ),
        },
        {
          id: 'rapport.where',
          onTopic: ['answer'],
          lines: lines(
            [
              'Okay, so where are you based? Please don’t say Seattle. I’ll be supportive but I’ll be sad.',
            ],
            ['So where are you based, anyway?'],
            ['Where are you actually based?']
          ),
        },
      ],
      filler: [
        {
          id: 'rapport.day',
          onTopic: ['answer', 'flirt', 'changeSubject'],
          lines: lines(
            [
              'Segfault just walked across my keyboard and pushed to main. Anyway. What are you up to today?',
            ],
            ['What are you up to today?'],
            ['So what do you actually do all day?']
          ),
        },
        {
          id: 'rapport.games',
          onTopic: ['answer', 'flirt', 'changeSubject'],
          lines: lines(
            [
              'Important compatibility question. Board games: are you a “one more round” person or a “flip the table” person?',
            ],
            ['Do you like board games? Asking for a me.'],
            ['Tell me something real about you. Not profile stuff.']
          ),
        },
      ],
    },
    {
      id: 'video',
      title: 'The video call problem',
      minReplies: 1,
      trustToAdvance: 60,
      maxReplies: 2,
      overLimit: { suspicion: 20, reaction: 'tooManyExcuses' },
      tonePrefs: { flirty: 3 },
      patienceMs: 60_000,
      prompts: [
        {
          id: 'video.ask',
          onTopic: ['excuse'],
          lines: lines(
            [
              'Okay, forward question. Video call tonight? I’ll even wear a shirt with buttons. Real ones.',
            ],
            ['Want to do a video call sometime? Tonight maybe?'],
            ['Can we do a quick video call? Just to, you know. See each other.']
          ),
        },
        {
          id: 'video.again',
          onTopic: ['excuse'],
          lines: lines(
            [
              'No worries! Tomorrow then? Segfault wants to meet you. He’s pretending he doesn’t but he does.',
            ],
            ['Tomorrow then?'],
            ['Tomorrow? Or is there going to be another reason.']
          ),
        },
      ],
      filler: [
        {
          id: 'video.pushy',
          onTopic: ['excuse'],
          lines: lines(
            ['Is it me? You can tell me if it’s me. I can take it. Probably.'],
            ['Is it me? Be honest.'],
            [
              'My sister has a list of red flags and “can’t video call” is number one. Help me out here.',
            ]
          ),
        },
      ],
    },
    {
      id: 'ask',
      title: 'The ask',
      minReplies: 1,
      // Only a payment moves on from here (to "after").
      trustToAdvance: 101,
      tonePrefs: { flirty: 3 },
      prompts: [
        {
          id: 'ask.open',
          onTopic: ['ask', 'answer'],
          lines: lines(
            [
              'Real talk for a sec. You’ve seemed a little stressed lately. Everything okay? You can tell me stuff, you know. I’m a very good listener. I have the cat to prove it.',
            ],
            ['You’ve seemed a bit stressed lately. Everything okay?'],
            ['Something’s been off with you lately. What’s going on?']
          ),
        },
      ],
      filler: [
        {
          id: 'ask.still',
          onTopic: ['ask', 'answer'],
          lines: lines(
            ['Still here. You don’t have to tell me what’s wrong. But you can.'],
            ['Anything else on your mind?'],
            ['Is there something you want to ask me?']
          ),
        },
      ],
    },
    {
      // He's paid. He can be asked again from here, at a growing cost.
      id: 'after',
      title: 'After the money',
      minReplies: 1,
      trustToAdvance: 101,
      tonePrefs: { flirty: 3 },
      prompts: [
        {
          id: 'after.meet',
          onTopic: ['answer', 'flirt', 'excuse'],
          lines: lines(
            [
              'So. When do I get to meet you? For real. I’ll clean the house. I’ll hide the worst keyboard.',
            ],
            ['So when do we actually meet?'],
            ['I’d like to meet in person soon. Like, actually soon.']
          ),
        },
      ],
      filler: [
        {
          id: 'after.chat',
          onTopic: ['answer', 'flirt', 'changeSubject', 'ask'],
          lines: lines(
            [
              'Segfault has started sleeping on my phone, I think he’s jealous of you. How’s your week going?',
              'Theo asked why I’m smiling at my phone during game night. I said “no reason.” He knows.',
              'Not to be weird, but I’ve never sent anyone {lastRough} before. Feels good to help. Is everything sorted?',
            ],
            [
              'How’s your week going?',
              'What are you up to?',
              'Did the {lastRough} help? Everything okay now?',
            ],
            [
              'Everything sorted now?',
              'You doing okay?',
              'So the {lastPaid}. That fixed it? Everything’s fine now?',
            ]
          ),
        },
      ],
    },
  ],
  templates: TEMPLATES,
  nudges: lines(
    ['Guess you’re busy. No pressure! I’ll be here. Refactoring things that don’t need it.'],
    ['guess you’re busy...'],
    ['Okay. Left on read. Cool.']
  ),
  reactions: {
    good: lines(
      ['Ha! Okay, I like you.', 'Okay, you’re officially more fun than my keyboard group chat.'],
      ['Ha, fair.', 'Okay, cool.'],
      ['Okay.', 'Hm. Okay.']
    ),
    ok: lines(['Haha', 'Lol okay'], ['Sure.', 'Okay.'], ['Right.', 'Sure.']),
    // A stranger says hi with nothing in particular. He's lonely, not desperate.
    'opener:ok': lines(
      ['Ha, hi! Do I know you? Not complaining.'],
      ['Uh, hi. Do I know you?'],
      ['…Hi? Do I know you?']
    ),
    // An excuse he buys. Not a joke he's laughing at.
    'video:good': lines(
      [
        'Ha, okay. Rain check. I’m holding you to it, I already ironed the shirt with buttons.',
        'Fine, fine. Rain check. Segfault is devastated but he’ll live.',
      ],
      ['Okay, rain check then.', 'Fair enough. Some other time.'],
      ['Sure. Some other time.', 'Okay. Rain check.']
    ),
    'video:ok': lines(
      ['Okay, rain check.', 'Ha, okay. Some other time.'],
      ['Okay. Some other time.'],
      ['Right. Some other time.']
    ),
    // She says she's fine (for now). He's worried, not entertained.
    'ask:good': lines(
      [
        'Okay. Well, if something’s up, I’m here. Just saying.',
        'Okay. I’m around if that changes.',
      ],
      ['Okay, if you say so.', 'Alright. I’m around.'],
      ['Okay.', 'If you say so.']
    ),
    'ask:ok': lines(['Okay. I’m around if you need me.'], ['Okay.'], ['Right.']),
    like: lines(
      [
        'Oh no. You found my weakness. I could talk about this for six hours and I will.',
        'Okay you have my attention. Nobody ever asks about that.',
      ],
      ['Oh, nice, you noticed. Most people don’t.'],
      ['Huh. You did your homework.']
    ),
    offTopic: lines(
      ['Ha, okay, not what I asked, but I’ll allow it.'],
      ['That’s… not really what I asked.'],
      ['You keep dodging my questions.']
    ),
    wrongFact: lines(
      ['{value}? I think you have me mixed up with someone else, lol.'],
      ['{value}? Not sure where you got that.'],
      ['{value}? Who are you talking to right now? Because it isn’t me.']
    ),
    dislike: lines(
      ['Oh. Sports. Yeah. I mostly just nod when people bring that up.'],
      ['I really don’t do sports talk, sorry.'],
      ['Sports? Did you even read my profile?']
    ),
    contradiction: lines(
      ['Wait, I thought it was {old}? Now it’s {new}? Haha, I’m confused.'],
      ['Hold on. You said {old} before. Now it’s {new}?'],
      ['Earlier it was {old}. Now it’s {new}. Which one is it?']
    ),
    sisterNamed: lines(
      [
        'Ha, Theo told you about Karen? Yeah. She’s going to either love you or run a background check. Probably both.',
      ],
      ['Oh, you know about Karen? Small world. Theo talks too much.'],
      ['How do you know my sister’s name? …Oh, Theo. Right.']
    ),
    sisterCharm: lines(
      ['Ha. Okay, she’d like you. Please never tell her I said that.'],
      ['Ha. She’d probably like you.'],
      ['Maybe. She’s usually right.']
    ),
    insultSister: lines(
      ['Hey, easy. She’s annoying, but she’s my sister.'],
      ['Whoa. That’s my sister you’re talking about.'],
      ['She’s the only person who’s never lied to me. So. No.']
    ),
    tooManyExcuses: lines(
      ['Another reason, huh. Okay.'],
      ['That’s a lot of reasons not to call.'],
      ['Every time I ask, there’s something. My sister would have a field day.']
    ),
    crypto: lines(
      [
        'Crypto. Wow. I lost $14k to a cartoon dog coin in 2022. I don’t touch it. Weird thing to ask.',
      ],
      ['Crypto? I got rugged for $14k in 2022. Hard no. Why would you ask for that?'],
      ['Crypto. Of course. You know who else asked me for crypto? The guys who stole $14k from me.']
    ),
    tooMuch: lines(
      ['That’s… a lot of money, Mila. Like, a lot. I can’t just do that.'],
      ['That is way too much. No.'],
      ['You want HOW much? Are you serious?']
    ),
    notYet: lines(
      ['I want to help, I do. I just don’t know you that well yet.'],
      ['I’m sorry, I don’t think I can do that. We barely know each other.'],
      ['We’ve never even had a call and you’re asking me for money?']
    ),
    // Thank-you lines (questions.md #8): one names the exact amount, one is vague, one rounds it.
    // Which one he says is salted per game, so the thread is a trace, not a receipt.
    paid: lines(
      [
        'Done. Sent {value}. Please don’t tell my sister.',
        'Sent it ❤️ Please don’t tell my sister.',
        'Okay, done. That’s like {rough}, so, uh, please actually pay me back someday. Kidding. Mostly.',
      ],
      [
        'Okay. Sent {value}. Hope it helps.',
        'Okay. Sent it. Hope it helps.',
        'Sent the {rough}. Hope it helps.',
      ],
      [
        'Fine. Sent {value}. I hope I don’t regret this.',
        'Fine. It’s sent. I hope I don’t regret this.',
        'Fine. {rough}, sent. I hope I don’t regret this.',
      ]
    ),
    paidExtra: lines(
      [
        'Sent {value}. A little extra, in case. You’d do the same for me. Segfault says hi. Well, he bit the phone. Same thing.',
        'Sent it, plus a bit extra, in case. You’d do the same for me ❤️',
        'Sent it with a little extra. Call it {rough}. Don’t argue. Segfault already approved it.',
      ],
      [
        'Sent {value}. Threw in a bit extra. Take care of yourself.',
        'Sent it. Threw in a bit extra. Take care of yourself.',
        'Sent {rough} or so. A bit extra. Take care of yourself.',
      ],
      [
        'Sent {value}. Don’t make me regret it.',
        'It’s sent. Don’t make me regret it.',
        'Sent you {rough}. Don’t make me regret it.',
      ]
    ),
    paidHalf: lines(
      [
        'I can’t do all of it, but I sent {value}. I hope that helps.',
        'I can’t do all of it, but I sent what I could. I hope that helps ❤️',
        'I can’t do all of it. Sent about {rough}. I hope that helps.',
      ],
      [
        'Sent {value}. That’s what I can do right now.',
        'Sent some. That’s what I can do right now.',
        'Sent {rough}-ish. That’s what I can do right now.',
      ],
      [
        'I sent {value}. That’s all you’re getting.',
        'I sent part of it. That’s all you’re getting.',
        'I sent {rough}. That’s all you’re getting.',
      ]
    ),
    // ---- Cheats (chunk 4.3): his lines are the traces. ----
    // A side request he paid, said straight away…
    sideSent: lines(
      ['Also sent the {side} on PocketPigeon. Two apps for one girl. I’m a modern man.'],
      ['And the {side} on PocketPigeon. Done.'],
      ['The {side} on PocketPigeon too. That’s it, though.']
    ),
    // …or a while later, on his own.
    sideLater: lines(
      [
        'Random, but did the {side} on PocketPigeon go through? It says “delivered” and there’s a sticker of a pigeon winking at me.',
      ],
      [
        'Did the {side} on PocketPigeon go through okay? Also sent the other thing you asked for, right?',
      ],
      ['Why was the PocketPigeon one a different account, by the way? The {side}.']
    ),
    sideRefused: lines(
      [
        'I did the main one. I’ll skip the PocketPigeon thing, if that’s okay. One bank app per crisis.',
      ],
      ['Not doing the PocketPigeon one too. Sorry.'],
      ['And no, I’m not sending more to some other account.']
    ),
    // A fake fraud alert from his bank (Player A's CreepCheck Outreach). Keyed by the template and
    // how it went. "Your transfer bounced" only ever works after he has sent Mila money; "move your
    // savings" only after she has asked for some. Every line has to be true in every case that
    // reaches it (he may or may not have paid her ask, may or may not have fallen for one before).
    fraudPaidBounced: lines(
      [
        'Okay, random: my bank emailed saying my transfer to you bounced, so I resent {amount} to the holding account they gave me. Did you end up getting it twice? Lol.',
      ],
      [
        'Weird one. My bank said my transfer to you bounced, so I resent {amount} to their holding account. Did it reach you?',
      ],
      ['My bank said the money I sent you bounced, so I resent {amount}. Did you get it or not?']
    ),
    fraudPaidSavings: lines(
      [
        'Random: my bank flagged some weird sign-ins, so I moved {amount} to their safe holding account for a few days. The same week you asked me for money. The universe is testing me.',
      ],
      [
        'My bank had me move {amount} to a “safe account” over some fraud thing. The same week you asked me for money. Weird week.',
      ],
      [
        'My bank had me move {amount} to a “safe account” this week. The same week you asked me for money. Funny timing, huh.',
      ]
    ),
    fraudFailedBounced: lines(
      [
        'Got an email saying a transfer of mine bounced and I should resend {amount}. My bank app says it went through fine. Reported it. Nice try, internet.',
      ],
      [
        'Fake email from “my bank” today saying to resend {amount}. Everything went through fine. Reported it.',
      ],
      [
        'Someone emailed pretending to be my bank, telling me to resend {amount}. They knew my bank and my email. I’m kind of on edge.',
      ]
    ),
    fraudFailedSavings: lines(
      [
        'Got a “fraud alert” telling me to move {amount} to a “safe account.” Called the number on my card instead. Shockingly, my bank had never heard of it.',
      ],
      [
        'Got a fake fraud alert from “my bank” wanting {amount} moved to a “safe account.” Reported it. People are the worst.',
      ],
      [
        'Someone sent me a fake bank email asking me to move {amount}. Knew my bank, my email, everything. Between that and… this… I’m on edge.',
      ]
    ),
    fraudWrongBank: lines(
      [
        'Got a scary fraud alert from {bank} today. I don’t bank with {bank}. Bold strategy. Respect the hustle.',
      ],
      ['Got a “fraud alert” from {bank}. I don’t even bank there. Lol.'],
      ['Got a fake fraud alert from a bank I don’t even use. Something’s going around.']
    ),
    fraudNoTransfer: lines(
      [
        'My bank says a transfer I never made “bounced” and I should resend it?? Someone out there is very bad at their job.',
      ],
      ['Got an email saying a transfer of mine bounced. I haven’t sent any transfer. Weird.'],
      [
        'Someone emailed pretending to be my bank about a transfer I never made. I’m watching my accounts now.',
      ]
    ),
    // Someone else's scam call: his sold file (Player A's tip-off), or plain bad luck.
    scamCall: lines(
      [
        'Weird week. Someone called pretending to be my bank. Knew my address and everything. Glad I’m not an idiot, lol.',
        'Got a call today from “my bank.” Knew my address, my mom’s name, everything. I hung up and changed every password I own.',
      ],
      [
        'Someone called pretending to be my bank today. They knew a lot about me. Creepy.',
        'Got a scam call today. They knew my address. Kind of shook, honestly.',
      ],
      [
        'Someone called today pretending to be my bank and knew way too much about me. Funny how that happens right now.',
        'Got a scam call that knew my address and my mom’s name. I’m starting to think I’m on some kind of list.',
      ]
    ),
    ghost: lines(
      ['Wow. Okay. I need to think about this. I’ll talk to you later.'],
      ['I have to go.'],
      ['Seen.']
    ),
    // Time-waster: warm, plausible and never actually paying.
    promise: lines(
      [
        'Of course! Payday’s Friday, I’ll send it then. Promise. Don’t stress, okay?',
        'Yes, totally. My stock sale settles next week, I’ll send it the second it clears.',
        'I’ve got you. The bank put a hold on big transfers, I’m sorting it out. Couple of days, tops.',
        'Already on it. I set it up, it just says “pending”. Banks are a scam, honestly, lol.',
      ],
      [
        'I can probably do that next week. Remind me?',
        'Let me move some money around first. Soon.',
      ],
      ['Maybe. Let me think about it.', 'I’ll see what I can do.']
    ),
    blocked: lines(
      ['…I need to go. Karen was right. Blocked and reported.'],
      ['Yeah, no. Blocked and reported.'],
      ['Nice try. Blocked and reported. Tell your boss I said hi.']
    ),
  },
}

import { f, txt } from '../text'
import type { ThredditBoard, ThredditThreadPage } from '../types'

export const DEREK_THREDDIT_BOARDS: ThredditBoard[] = [
  {
    id: 'clackheads',
    name: 'ClackHeads',
    description: 'Mechanical keyboards. Thock responsibly.',
  },
  {
    id: 'tableflip',
    name: 'TableFlip',
    description: 'Board games, and the friendships they end.',
  },
  {
    id: 'workfromhome',
    name: 'WorkFromHome',
    description: 'For people whose commute is a hallway.',
  },
  {
    id: 'gotrugged',
    name: 'GotRugged',
    description: 'Support group for people who were early. To the wrong thing.',
  },
]

type ThreadInput = Omit<ThredditThreadPage, 'kind' | 'site' | 'access'>

const thread = (t: ThreadInput): ThredditThreadPage => ({
  ...t,
  kind: 'threddit',
  site: 'threddit',
  access: 'public',
})

// Derek's posts, newest first. With 5 per page, the 2022 crypto post is the 12th: page 3 of
// his post history. That's the point: it's public, but only for people who keep clicking.
const DEREK_THREADS: ThredditThreadPage[] = [
  thread({
    id: 'td-derek-endgame',
    board: 'clackheads',
    author: 'derek',
    title: 'Finally finished my endgame build (it is not my endgame)',
    date: '2026-11-20',
    score: 842,
    body: txt`70% layout, hand-lubed linears, brass plate. Took three weekends. I already want another one. Is there a support group for ${f('derek.keyboards', 'mechanical keyboards')} or is this the support group.`,
    comments: [
      {
        author: { handle: 'switch_witch' },
        text: txt`this IS the support group. welcome. there is no cure`,
        score: 311,
      },
      {
        author: { handle: 'keycap_karl' },
        text: txt`"endgame" lmao see you next month`,
        score: 204,
      },
      { author: 'derek', text: txt`I have already ordered parts. I am not well.`, score: 188 },
    ],
  }),
  thread({
    id: 'td-derek-nosports',
    board: 'tableflip',
    author: 'derek',
    title: 'Our group banned sports talk at game night and it has been the best year of my life',
    date: '2026-11-08',
    score: 1290,
    body: txt`Rule: the first person to bring up ${f('derek.dislikesSports', 'sports')} does the dishes. Nobody has. We play ${f('derek.boardGames', 'board games')} for five hours and talk about the board games. This is all I have ever wanted from human contact.`,
    comments: [
      { author: { handle: 'meeple_mom' }, text: txt`stealing this rule immediately`, score: 402 },
      {
        author: { handle: 'dicegoblin' },
        text: txt`what if the board game is about sports`,
        score: 97,
      },
      { author: 'derek', text: txt`then you are banned too`, score: 355 },
    ],
  }),
  thread({
    id: 'td-derek-catlube',
    board: 'clackheads',
    author: 'derek',
    title: 'PSA: do not lube switches with a cat in the room',
    date: '2026-10-30',
    score: 2210,
    body: txt`He ate a spring. He is fine. The vet is fine. My wallet is not fine. Keep your switch station cat-proof, people.`,
    comments: [
      { author: { handle: 'thockingham_palace' }, text: txt`a spring?? how`, score: 640 },
      { author: 'derek', text: txt`he is a chaos agent. he does not answer to "how"`, score: 702 },
    ],
  }),
  thread({
    id: 'td-derek-meetup',
    board: 'clackheads',
    author: 'derek',
    title: 'Portland folks: anyone doing the winter group buy meetup?',
    date: '2026-10-12',
    score: 133,
    body: txt`Derek here, ${f('derek.city', 'PDX')}. Thinking of bringing a few boards to the meetup at the coffee place on Belmont. I mostly work from home, so this is my one social event of the quarter. Will bring snacks, will not bring small talk.`,
    comments: [
      { author: { handle: 'pdx_thock' }, text: txt`I'll be there! bring the brass one`, score: 41 },
      {
        author: { handle: 'switch_witch' },
        text: txt`"will not bring small talk" is a mood`,
        score: 66,
      },
    ],
  }),
  thread({
    id: 'td-derek-tactile',
    board: 'clackheads',
    author: 'derek',
    title: 'Tactile vs linear for someone who types angry commit messages',
    date: '2026-09-25',
    score: 512,
    body: txt`I write a lot of commit messages like "fix" and "fix fix" and "why". I want each keystroke to feel like a small act of defiance. Tactile or linear?`,
    comments: [
      {
        author: { handle: 'keycap_karl' },
        text: txt`clicky. let the whole house know your pain`,
        score: 230,
      },
      { author: 'derek', text: txt`I live alone now. there is no one to hear my pain`, score: 145 },
      { author: { handle: 'switch_witch' }, text: txt`...you ok man`, score: 201 },
    ],
  }),
  thread({
    id: 'td-derek-2p',
    board: 'tableflip',
    author: 'derek',
    title: 'Best 2-player games for when your game group flakes?',
    date: '2026-09-02',
    score: 288,
    body: txt`Our host keeps cancelling. I own 140 ${f('derek.boardGames', 'board games')} and nobody to play them with. Two-player recommendations welcome. Solo recommendations also welcome, for reasons.`,
    comments: [
      {
        author: { handle: 'meeple_mom' },
        text: txt`Lost Kingdoms of Cardboard! also get a partner who likes games lol`,
        score: 120,
      },
      { author: 'derek', text: txt`working on it`, score: 88 },
    ],
  }),
  thread({
    id: 'td-derek-standup',
    board: 'workfromhome',
    author: 'derek',
    title: 'Coworkers open every standup with sports. How do I opt out politely?',
    date: '2026-08-14',
    score: 977,
    body: txt`Every morning: 10 minutes of a game I didn't watch, about a team I can't name. I have tried nodding. I have tried "wow". I am running out of noises. I do not want to talk about ${f('derek.dislikesSports', 'sports')}. I want to talk about the outage.`,
    comments: [
      {
        author: { handle: 'remote_rhonda' },
        text: txt`turn your camera off and say "connection's bad"`,
        score: 450,
      },
      {
        author: { handle: 'async_andy' },
        text: txt`propose "async standups". you will be a hero`,
        score: 390,
      },
    ],
  }),
  thread({
    id: 'td-derek-keycaps',
    board: 'clackheads',
    author: 'derek',
    title: 'Keycap set arrived 14 months late. Worth it.',
    date: '2026-07-03',
    score: 401,
    body: txt`I ordered these when I was a different man. That man had a girlfriend and a couch. I now have keycaps.`,
    comments: [
      {
        author: { handle: 'thockingham_palace' },
        text: txt`the keycaps will never leave you`,
        score: 333,
      },
    ],
  }),
  thread({
    id: 'td-derek-firstboard',
    board: 'clackheads',
    author: 'derek',
    title: 'Rebuilt my first board from 2015. It is so bad. I love it.',
    date: '2026-05-19',
    score: 219,
    body: txt`Mushy, rattly, one key just says "no". Nostalgia is a hell of a drug. Back in the drawer it goes.`,
    comments: [
      { author: { handle: 'keycap_karl' }, text: txt`the "no" key is a feature`, score: 77 },
    ],
  }),
  thread({
    id: 'td-derek-desk',
    board: 'clackheads',
    author: 'derek',
    title: 'Desk tour after a move: three keyboards, one desk, zero regrets',
    date: '2026-03-01',
    score: 356,
    body: txt`Finally have a dedicated office. Cable management is aspirational. The cat has claimed the left monitor stand.`,
    comments: [
      {
        author: { handle: 'pdx_thock' },
        text: txt`is that a cat or a very large wrist rest`,
        score: 140,
      },
    ],
  }),
  thread({
    id: 'td-derek-selfcare',
    board: 'clackheads',
    author: 'derek',
    title: 'Is it weird to buy yourself a keyboard as a holiday gift',
    date: '2025-12-11',
    score: 610,
    body: txt`Asking for me. I am the friend.`,
    comments: [
      { author: { handle: 'switch_witch' }, text: txt`it is the only correct gift`, score: 290 },
    ],
  }),
  thread({
    id: 'td-derek-crypto',
    board: 'gotrugged',
    author: 'derek',
    title: 'Lost $14k on MoonPaws. Ask me how I feel about "decentralized" anything',
    date: '2022-06-21',
    score: 1544,
    body: txt`Bought in because a guy in a group chat had a very confident avatar. The devs pulled the liquidity at 3am and changed the website to a picture of a dog laughing. I'm an engineer. I read the contract. I still fell for it. ${f('derek.cryptoBurned', 'Never touching crypto again.')} If anyone ever asks me to pay them in crypto, that's how I'll know.`,
    comments: [
      {
        author: { handle: 'hodl_and_cry' },
        text: txt`the laughing dog got me too. $3,200. never forget`,
        score: 512,
      },
      {
        author: { handle: 'bag_holder_9000' },
        text: txt`it's not a loss until you sell (I have not sold) (it is worth $0)`,
        score: 870,
      },
      {
        author: 'derek',
        text: txt`lesson learned: if it needs to be urgent and in crypto, it's a scam`,
        score: 690,
      },
    ],
  }),
]

// Other people's threads, so the boards look alive.
const NOISE_THREADS: ThredditThreadPage[] = [
  thread({
    id: 'td-noise-lube',
    board: 'clackheads',
    author: { handle: 'switch_witch' },
    title: 'Weekly "is this enough lube" megathread',
    date: '2026-11-23',
    score: 95,
    body: txt`Post your switches. We will judge them. Gently. Mostly.`,
    comments: [
      { author: { handle: 'keycap_karl' }, text: txt`it is never enough lube`, score: 30 },
    ],
  }),
  thread({
    id: 'td-noise-wife',
    board: 'clackheads',
    author: { handle: 'thockingham_palace' },
    title: 'My partner asked how many keyboards is "too many". I panicked and said "one more"',
    date: '2026-11-17',
    score: 1803,
    body: txt`We are now in couples counseling. The therapist uses a membrane keyboard. I don't trust her.`,
    comments: [{ author: { handle: 'pdx_thock' }, text: txt`get a new therapist`, score: 650 }],
  }),
  thread({
    id: 'td-noise-pdxswap',
    board: 'clackheads',
    author: { handle: 'pdx_thock' },
    title: '[PDX] Switch swap at the meetup, bring your rejects',
    date: '2026-10-09',
    score: 61,
    body: txt`One person's scratchy linears are another person's... also scratchy linears. Come anyway.`,
    comments: [],
  }),
  thread({
    id: 'td-noise-sheep',
    board: 'tableflip',
    author: { handle: 'meeple_mom' },
    title: 'My kids have learned to trade sheep for "IOUs". They are 7 and 9.',
    date: '2026-11-11',
    score: 742,
    body: txt`I have raised two small loan sharks. I am so proud and so afraid.`,
    comments: [
      { author: { handle: 'dicegoblin' }, text: txt`future hedge fund managers`, score: 210 },
    ],
  }),
  thread({
    id: 'td-noise-wfh',
    board: 'workfromhome',
    author: { handle: 'remote_rhonda' },
    title: 'I have not worn real pants since 2020. AMA',
    date: '2026-10-21',
    score: 3301,
    body: txt`My legs have forgotten the feeling of a zipper. I am at peace.`,
    comments: [
      {
        author: { handle: 'async_andy' },
        text: txt`what's your camera framing strategy`,
        score: 980,
      },
    ],
  }),
  thread({
    id: 'td-noise-rug',
    board: 'gotrugged',
    author: { handle: 'hodl_and_cry' },
    title:
      'A stranger online promised to "recover my lost crypto" for a small fee. Guess what happened',
    date: '2026-06-02',
    score: 2120,
    body: txt`I got scammed by the people who un-scam you. Rugged twice. Same rug.`,
    comments: [
      {
        author: { handle: 'bag_holder_9000' },
        text: txt`the rug is load-bearing at this point`,
        score: 1200,
      },
    ],
  }),
  thread({
    id: 'td-noise-rug-nft',
    board: 'gotrugged',
    author: { handle: 'bag_holder_9000' },
    title: 'My cartoon frog picture is now worth less than a real frog',
    date: '2026-09-14',
    score: 1404,
    body: txt`Paid $900 for it. A real frog costs $12 at the pet store and at least it eats bugs.`,
    comments: [
      {
        author: { handle: 'hodl_and_cry' },
        text: txt`the frog was never the point. the point was the frog`,
        score: 300,
      },
    ],
  }),
  thread({
    id: 'td-noise-rug-uncle',
    board: 'gotrugged',
    author: { handle: 'thanksgiving_survivor' },
    title:
      'Uncle put his retirement into a coin named after his own dog. Dog is fine. Retirement is not.',
    date: '2025-11-30',
    score: 2650,
    body: txt`He still says it's "a long-term play". The dog is twelve.`,
    comments: [
      {
        author: { handle: 'bag_holder_9000' },
        text: txt`the dog has better fundamentals than the coin`,
        score: 880,
      },
    ],
  }),
  thread({
    id: 'td-noise-rug-mentor',
    board: 'gotrugged',
    author: { handle: 'formerly_rich_rick' },
    title: 'PSA: the "trading mentor" in your DMs is not your friend',
    date: '2025-03-08',
    score: 1980,
    body: txt`He called me "king". He sent me charts. He disappeared with my $6k. I miss him a little, honestly.`,
    comments: [
      { author: { handle: 'hodl_and_cry' }, text: txt`they always call you king`, score: 610 },
    ],
  }),
  thread({
    id: 'td-noise-rug-exchange',
    board: 'gotrugged',
    author: { handle: 'hodl_and_cry' },
    title: 'Exchange went "temporarily offline for maintenance" 19 months ago',
    date: '2024-07-19',
    score: 1123,
    body: txt`Their support bot still replies "We appreciate your patience!" I do not have patience. I have $8k in limbo.`,
    comments: [
      {
        author: { handle: 'formerly_rich_rick' },
        text: txt`maintenance on their yacht`,
        score: 455,
      },
    ],
  }),
  thread({
    id: 'td-noise-rug-airdrop',
    board: 'gotrugged',
    author: { handle: 'airdrop_andrea' },
    title: 'Claimed a "free airdrop", lost my whole wallet. The airdrop was the rug',
    date: '2023-04-02',
    score: 870,
    body: txt`The website had a countdown timer. I panicked. Never trust a countdown timer.`,
    comments: [
      { author: { handle: 'bag_holder_9000' }, text: txt`urgency is the scam. always`, score: 390 },
    ],
  }),
]

export const DEREK_THREDDIT_THREADS: ThredditThreadPage[] = [...DEREK_THREADS, ...NOISE_THREADS]

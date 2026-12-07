import { f, txt } from '../text'
import type { FakebookPostPage, FakebookProfilePage } from '../types'

// Fakebook: where Derek's family lives online. Derek barely uses it (his mother made him join);
// his sister Karen and mother Linda use it for everything. Public posts are safe to show anyone:
// nothing public ties Karen or Linda to Derek, so the sister trap stays private. Friends-only posts
// show to the timeline owner's Fakebook friends (Person.fakebookFriends, plus Derek accepting
// Mila's friend request during play): Brenda is in with Karen and Linda, Mila only gets Derek's.

const profile = (
  p: Omit<FakebookProfilePage, 'kind' | 'site' | 'access'>
): FakebookProfilePage => ({ ...p, kind: 'fakebookProfile', site: 'fakebook', access: 'public' })

const post = (p: Omit<FakebookPostPage, 'kind' | 'site'>): FakebookPostPage => ({
  ...p,
  kind: 'fakebookPost',
  site: 'fakebook',
})

export const DEREK_FAKEBOOK_PROFILES: FakebookProfilePage[] = [
  profile({
    id: 'fb-profile-derek',
    personId: 'derek',
    displayName: 'Derek Pollard',
    intro: [txt`Works at ${f('derek.employer')}`, txt`Lives in ${f('derek.city')}`],
    bio: txt`I mostly use this for event invites. I do not go to the events.`,
    friendCount: 87,
    joined: '2009',
  }),
  profile({
    id: 'fb-profile-karen',
    personId: 'karen',
    displayName: 'Karen Pollard',
    intro: [
      txt`Treasurer at Lincoln Park Elementary PTA`,
      txt`Lives in Portland, Oregon`,
      txt`Married to a man who has learned not to argue`,
    ],
    bio: txt`Mom of 3. Lemon bars. I WILL check your sources.`,
    friendCount: 1184,
    joined: '2008',
  }),
  profile({
    id: 'fb-profile-linda',
    personId: 'linda',
    displayName: 'Linda Pollard',
    intro: [
      txt`Retired after 33 years teaching third grade!!`,
      txt`Lives in Beaverton, Oregon`,
      txt`Went to Cruise Ship Karaoke Night, Deck 9`,
    ],
    bio: txt`Retired. Cruise lover. If I tagged you by accident that is between you and God.`,
    friendCount: 212,
    joined: '2011',
  }),
  profile({
    id: 'fb-profile-brenda',
    personId: 'brenda',
    displayName: 'Brenda Kowalski',
    intro: [txt`Retired`, txt`Lives in Tampa, Florida`, txt`15 cruises and counting`],
    bio: txt`Life is short. Buffets are long.`,
    friendCount: 963,
    joined: '2010',
  }),
  profile({
    id: 'fb-profile-mila',
    personId: 'mila',
    displayName: 'Mila Reyes',
    intro: [txt`${f('mila.job')}`, txt`Dog mom`],
    bio: txt`Mostly on InstaBrag. This account exists so my aunt can see the dog.`,
    friendCount: 46,
    joined: '2015',
  }),
  profile({
    id: 'fb-profile-theo',
    personId: 'theo',
    displayName: 'Theo Nakamura',
    intro: [txt`Game night host (unpaid, unthanked)`, txt`Lives in Portland, Oregon`],
    bio: txt`Accepting all friend requests. I don’t check. I can’t stop.`,
    friendCount: 4911,
    joined: '2008',
  }),
]

export const DEREK_FAKEBOOK_POSTS: FakebookPostPage[] = [
  // ---- Derek, public: ancient and reluctant ----
  post({
    id: 'fb-derek-joined',
    access: 'public',
    authorId: 'derek',
    text: txt`My mom made me join. Hello, Fakebook. Please do not invite me to anything.`,
    date: '2009-03-14',
    reactions: 12,
    comments: [
      { author: { handle: 'Mom' }, text: txt`HI HONEY!!! Is this how you post` },
      { author: { handle: 'Mom' }, text: txt`Love, Mom` },
      { author: 'derek', text: txt`You don’t have to sign comments` },
      { author: { handle: 'Mom' }, text: txt`Ok. Love, Mom` },
    ],
  }),
  post({
    id: 'fb-derek-league',
    access: 'public',
    authorId: 'derek',
    text: txt`Fakebook says I haven’t posted in three years and “my friends miss me.” Hi friends. Please stop inviting me to ${f('derek.dislikesSports', 'fantasy football')} leagues. I will not draft a quarterback. I don’t know what a quarterback does.`,
    date: '2019-09-02',
    reactions: 31,
    comments: [
      { author: 'theo', text: txt`you’re in mine. I drafted for you. you’re in 2nd place` },
      {
        author: 'derek',
        text: txt`I don’t want to be in 2nd place in something I don’t understand`,
      },
      { author: { handle: 'Greg Albertson' }, text: txt`bro the trade deadline is tuesday` },
    ],
  }),

  // ---- Derek, friends-only: what he lets family see ----
  post({
    id: 'fb-derek-single',
    access: 'friends',
    authorId: 'derek',
    lifeEvent: 'Became single',
    text: txt`${f('derek.ex', 'Relationship status: single.')} Fakebook asked if I want to “celebrate this milestone.” I do not. The house is very quiet. Segfault has started sleeping on her pillow, which is either loyalty or a land grab.`,
    date: '2026-04-21',
    reactions: 48,
    comments: [
      { author: 'linda', text: txt`Oh honey. Call your mother. Love, Mom` },
      {
        author: 'karen',
        text: txt`I’m bringing lasagna. ${f('derek.sisterProtective', 'And we are NOT downloading any apps. You are vulnerable right now.')}`,
      },
      {
        author: 'theo',
        text: txt`game night friday. you’re the banker. nobody trusts you with feelings`,
      },
    ],
  }),
  post({
    id: 'fb-derek-birthday',
    access: 'friends',
    authorId: 'linda',
    wallId: 'derek',
    text: txt`HAPPY 38th BIRTHDAY to my baby boy Derek!!! 🎂🎈 I remember the day you were born like it was yesterday, you were 9 lbs and you would not stop crying and honestly you still sigh exactly like that. So proud of you sweetheart. Call me back. Love, ${f('derek.mother', 'Mom')}`,
    date: '2026-06-03',
    reactions: 64,
    comments: [
      { author: 'karen', text: txt`Mom, this is his wall, everyone can see it` },
      { author: 'linda', text: txt`Good!!! Love, Mom` },
      { author: 'derek', text: txt`Thanks Mom. I did call you back. Twice.` },
    ],
  }),
  post({
    id: 'fb-derek-webinar',
    access: 'friends',
    authorId: 'derek',
    feeling: 'monitored',
    text: txt`My sister ${f('derek.sister', 'Karen')} has signed me up for a free webinar called “Is Your Online Friend a Robot? (Probably).” I don’t have an online friend. She says that’s “exactly what a robot would want me to say.” ${f('derek.sisterProtective', 'She has asked to approve anyone I talk to.')} I am 38.`,
    date: '2026-11-09',
    reactions: 27,
    comments: [
      { author: 'karen', text: txt`Attendance is mandatory. I can see who logs in.` },
      { author: 'theo', text: txt`can I come. I also want to know if I’m a robot` },
      { author: 'linda', text: txt`Listen to your sister. Love, Mom` },
    ],
  }),

  // ---- Karen, public: PTA business only ----
  post({
    id: 'fb-karen-bakesale',
    access: 'public',
    authorId: 'karen',
    group: 'Lincoln Park Elementary PTA',
    text: txt`BAKE SALE SATURDAY 9 AM. Lemon bars are $2. Do not ask for a discount. I am the treasurer. I will know. Last year someone paid with an IOU. We found him.`,
    date: '2026-10-14',
    reactions: 56,
    shares: 9,
    comments: [
      { author: { handle: 'Marcy Delgado' }, text: txt`I’ll bring my snickerdoodles!!` },
      { author: 'karen', text: txt`Marcy, we discussed the snickerdoodles.` },
    ],
  }),
  post({
    id: 'fb-karen-copypaste',
    access: 'public',
    authorId: 'karen',
    text: txt`I do NOT give Fakebook permission to use my photos, my lemon bar recipe, or my likeness. This is a legally binding post. My cousin’s lawyer says copy and paste, don’t share.`,
    date: '2026-07-30',
    reactions: 19,
    comments: [
      { author: { handle: 'Marcy Delgado' }, text: txt`Done!!! Is this real??` },
      { author: 'karen', text: txt`It is now.` },
    ],
  }),

  // ---- Karen, friends-only: the protective sister at full volume ----
  post({
    id: 'fb-karen-psa',
    access: 'friends',
    authorId: 'karen',
    feeling: 'protective',
    text: txt`Friendly reminder to everyone, especially my little brother, who I know reads this: if a woman you met online can’t video call, she is not real. Broken camera? Fake. “Bad signal at my aunt’s cabin”? Fake. “I work nights”? FAKE. “My roommate’s home”? FAKE. “I get nervous on camera”? Babe, everyone gets nervous on camera. FAKE. Too pretty? Fake. Likes the same board games as you? Suspicious. Has a dog? Dogs can be rented. If she asks for money, I will personally find her. ${f('derek.sisterProtective', 'Nobody talks to my brother without going through me.')} Love you, nerd. — ${f('derek.sister', 'Karen')}`,
    date: '2026-11-18',
    reactions: 93,
    shares: 14,
    comments: [
      { author: 'linda', text: txt`She’s right honey. Love, Mom` },
      {
        author: 'brenda',
        text: txt`Preach!! My cousin married a “Navy SEAL” he met online. He was a guy in Ohio.`,
      },
      { author: 'derek', text: txt`Karen I am not talking to anyone` },
      { author: 'karen', text: txt`Yet.` },
    ],
  }),
  post({
    id: 'fb-karen-lemonbars',
    access: 'friends',
    authorId: 'karen',
    group: 'Lemon Bar Ladies of the Pacific Northwest',
    text: txt`Update for the ladies: my brother says he is “thinking about putting himself out there.” Please keep him in your prayers. Or better yet, pray for whoever messages him, because I will be reading her messages over his shoulder at Thanksgiving.`,
    date: '2026-11-03',
    reactions: 71,
    comments: [
      { author: 'brenda', text: txt`Oh Karen 😂 he’s lucky to have you. Tell him I said hi!` },
      { author: 'linda', text: txt`He has a cat and a good job ladies!!! Love, Mom` },
      { author: 'karen', text: txt`MOM. This is not a listing.` },
    ],
  }),
  post({
    id: 'fb-karen-meme',
    access: 'friends',
    authorId: 'karen',
    meme: {
      top: 'I’M NOT NOSY',
      bottom: 'I’M INVESTIGATIVE',
      picture: '🦉',
    },
    text: txt`Tagging my brother Derek because this is me with him and I will not apologize.`,
    date: '2026-09-25',
    reactions: 38,
    comments: [
      { author: 'linda', text: txt`LOL Karen you got that from me. Love, Mom` },
      { author: 'derek', text: txt`Please untag me` },
    ],
  }),

  // ---- Linda, public: memes, all of them public, forever ----
  post({
    id: 'fb-linda-coffee',
    access: 'public',
    authorId: 'linda',
    meme: {
      top: 'DON’T TALK TO ME UNTIL I’VE HAD MY COFFEE',
      bottom: 'AND THEN ALSO DON’T',
      picture: '🐱☕',
    },
    text: txt`SO TRUE!!! 😂😂😂`,
    date: '2026-11-21',
    reactions: 4,
    shares: 2,
    comments: [{ author: 'brenda', text: txt`This is us on the Lido deck 😂` }],
  }),
  post({
    id: 'fb-linda-amen',
    access: 'public',
    authorId: 'linda',
    feeling: 'blessed',
    text: txt`Type AMEN if you love your children. 97% of people won’t repost this. I know who my real friends are!!!`,
    date: '2026-08-11',
    reactions: 9,
    shares: 1,
    comments: [
      { author: 'linda', text: txt`AMEN` },
      { author: { handle: 'Dolores Fitch' }, text: txt`AMEN Linda` },
      { author: 'brenda', text: txt`AMEN!! 🙏 Miss you!!` },
    ],
  }),
  post({
    id: 'fb-linda-cruise',
    access: 'public',
    authorId: 'linda',
    lifeEvent: 'Went on a cruise',
    text: txt`Back from the Caribbean with my cruise buddy Brenda!! Seven nights, four buffets a day, one very handsome man at the piano bar (Brenda you KNOW). Already planning the next one.`,
    date: '2026-03-28',
    reactions: 22,
    comments: [
      { author: 'brenda', text: txt`Linda you promised you wouldn’t mention the piano man` },
      { author: 'linda', text: txt`What happens on deck 9… gets posted on Fakebook!!` },
    ],
  }),

  // ---- Linda, friends-only: the family news ----
  post({
    id: 'fb-linda-brunch',
    access: 'friends',
    authorId: 'linda',
    feeling: 'blessed',
    text: txt`Mother’s Day brunch with my two favorite people!!! ${f('derek.sister', 'Karen')} planned everything down to the minute as usual and Derek showed up ON TIME (first time since 1994). Ladies, my son is SINGLE, he has a cat and a good job!!! Love, ${f('derek.mother', 'Mom')}`,
    date: '2026-05-10',
    reactions: 41,
    comments: [
      { author: 'derek', text: txt`Mom please` },
      { author: 'karen', text: txt`He’s not ready. Nobody DM him. I mean it.` },
      { author: 'brenda', text: txt`What a handsome boy!! 😍` },
    ],
  }),

  // ---- Brenda, public ----
  post({
    id: 'fb-brenda-cruise',
    access: 'public',
    authorId: 'brenda',
    feeling: 'blessed',
    text: txt`Cruise number 15 is BOOKED!!! Seven nights, three ports, and I have been told by a friend (Linda) that I am not allowed to give my number to the piano man again. We’ll see.`,
    date: '2026-10-22',
    reactions: 33,
    comments: [
      { author: 'linda', text: txt`BRENDA. No piano man. Love, Linda` },
      {
        author: { handle: 'Dolores Fitch' },
        text: txt`Sunscreen! And send pictures of the buffet.`,
      },
    ],
  }),
  post({
    id: 'fb-brenda-buffet',
    access: 'public',
    authorId: 'brenda',
    meme: {
      top: 'ME: I’LL JUST HAVE A SALAD',
      bottom: 'ALSO ME AT THE CRUISE BUFFET:',
      picture: '🦞🍰🍤🥩',
    },
    text: txt`Guilty as charged 😂😂`,
    date: '2026-09-04',
    reactions: 17,
    shares: 3,
    comments: [{ author: 'linda', text: txt`HAHA this is you Brenda!!` }],
  }),

  // ---- Mila, public: the cover story's quiet second account ----
  post({
    id: 'fb-mila-trail',
    access: 'public',
    authorId: 'mila',
    feeling: 'outdoorsy',
    text: txt`Hello to my aunt, the only person who reads this. Yes, I’m still ${f('mila.hiking', 'hiking')}. Yes, I’m eating. Yes, the dog is fine. No, I won’t join your essential oils team.`,
    date: '2026-08-19',
    reactions: 8,
    comments: [{ author: { handle: 'Tía Rosa' }, text: txt`Mija the oils would help your knees` }],
  }),

  // ---- Theo, public ----
  post({
    id: 'fb-theo-gamenight',
    access: 'public',
    authorId: 'theo',
    text: txt`Game night is canceled this week. Just kidding. Game night has never been canceled. Game night will outlive us all. Bring snacks.`,
    date: '2026-11-12',
    reactions: 44,
    comments: [
      { author: 'derek', text: txt`I’ll bring the chips nobody eats` },
      { author: 'theo', text: txt`the tradition continues` },
    ],
  }),
]

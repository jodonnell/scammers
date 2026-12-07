import { f, txt } from '../text'
import type { SnoogleDocPage, ThredditThreadPage } from '../types'

type DocInput = Omit<SnoogleDocPage, 'kind' | 'site' | 'access'>

const doc = (d: DocInput): SnoogleDocPage => ({
  ...d,
  kind: 'snoogle',
  site: 'snoogle',
  access: 'public',
})

// Howard's sob story, old enough to sit behind Derek's crypto post on t/GotRugged.
export const QUICK_THREDDIT: ThredditThreadPage[] = [
  {
    id: 'td-howard-pupcoin',
    kind: 'threddit',
    site: 'threddit',
    access: 'public',
    board: 'gotrugged',
    author: { handle: 'howie_lake_orrin' },
    title: 'Put my savings into a coin with a puppy on it. The puppy is fine.',
    date: '2021-11-02',
    score: 388,
    body: txt`61 years old. Should have known better. ${f('howard.lostCoin', 'Lost everything on PupCoin')} when the founders "went on a retreat" and never came back. If anyone knows a way to get it back I will pay, I mean it. Wife doesn't know yet. Please don't tell Linda.`,
    comments: [
      {
        author: { handle: 'hodl_and_cry' },
        text: txt`anyone who DMs you offering to recover it is also a scam, howard`,
        score: 412,
      },
      {
        author: { handle: 'howie_lake_orrin' },
        text: txt`noted. but what if one of them isn't`,
        score: 97,
      },
    ],
  },
]

// Search results for the lead pool's marks: a few hold a detail worth filing, one or two give a
// dead end away to anyone who bothers to look.
export const QUICK_SNOOGLE: SnoogleDocPage[] = [
  doc({
    id: 'sn-glenda-reviews',
    title: 'Thorpe & Daughters Bakery – Milbrook – Reviews | Yumpl',
    url: 'yumpl.com › biz › thorpe-daughters-milbrook',
    snippet: txt`★★★★★ “Best sourdough in Milbrook.” Owner Glenda swears by her flour: “30 years with ${f('glenda.supplier')}, never once had a bad batch.” ${f('glenda.business')}, 14 Main St.`,
    keywords: ['glenda', 'thorpe', 'bakery', 'daughters', 'milbrook', 'flour', 'reviews'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-glenda-gazette',
    title: 'Milbrook bakery turns 30, still refuses to make cronuts – Milbrook Gazette',
    url: 'milbrookgazette.example › local › bakery-30',
    snippet: txt`Glenda Thorpe of ${f('glenda.business')} says the secret is “early mornings, good flour, and paying the bills the day they arrive.” Her husband Ray handles the big ones.`,
    keywords: ['glenda', 'thorpe', 'bakery', 'milbrook', 'gazette', 'ray'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-glenda-realtor',
    title: 'Glenda Thorpe-Ng, Realtor – Dunmore Homes',
    url: 'dunmorehomes.example › agents › glenda',
    snippet: txt`Glenda Thorpe-Ng helps Dunmore families find the home of their dreams. Call today!`,
    keywords: ['glenda', 'thorpe', 'realtor', 'dunmore'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-doreen-newsletter',
    title: 'St. Agnes Parish Newsletter – Ashby Falls – News from the pews',
    url: 'stagnes-ashbyfalls.example › newsletter',
    snippet: txt`Doreen Baxter would like to thank her grandson ${f('doreen.grandson', 'Tyler')} for setting up her new computer, and asks that nobody email her anything “with pictures”.`,
    keywords: ['doreen', 'baxter', 'ashby', 'falls', 'tyler', 'grandson', 'computer', 'parish'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-trevor-hatch',
    title: 'Show us your hatch: “Kermit” the Zephyr – HatchLife Forum',
    url: 'hatchlife.example › forum › show-your-hatch',
    snippet: txt`Trevor L. (Milbrook): Meet Kermit, my ${f('trevor.vehicle', 'lime-green Zephyr hatchback')}. Yes he’s parked badly in every photo. No I will not be taking questions.`,
    keywords: ['trevor', 'lusk', 'milbrook', 'zephyr', 'hatchback', 'car', 'kermit', 'hatchlife'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-howard-threddit',
    title: 'Put my savings into a coin with a puppy on it : t/GotRugged',
    url: 'threddit.com › t › GotRugged › comments',
    snippet: txt`u/howie_lake_orrin: 61 years old. Should have known better. ${f('howard.lostCoin', 'Lost everything on PupCoin')} when the founders “went on a retreat”…`,
    keywords: ['howard', 'feeney', 'howie', 'lake', 'orrin', 'crypto', 'coin', 'threddit'],
    target: { kind: 'page', pageId: 'td-howard-pupcoin' },
  }),
  doc({
    id: 'sn-bev-obituary',
    title: 'Bartholomew Kowalczyk, 1931–2025 – Dunmore Herald Obituaries',
    url: 'dunmoreherald.example › obituaries › kowalczyk',
    snippet: txt`${f('bev.greatUncle', 'Bartholomew “Bart” Kowalczyk')}, beloved accordion menace, passed peacefully. Survived by his great-niece Bev Kowalczyk of Dunmore and an estate “consisting mainly of accordions.”`,
    keywords: ['bev', 'kowalczyk', 'bartholomew', 'bart', 'obituary', 'dunmore', 'uncle'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-earl-fair',
    title: 'Ashby Falls County Fair results: Whitcombe takes gold again',
    url: 'ashbyfallsfair.example › results',
    snippet: txt`Earl Whitcombe’s 1,140 lb entry wins ${f('earl.pumpkins', 'competition pumpkins')} for a sixth year. “I keep the shed at 75 degrees. Heat lamps. Don’t ask what that does to the electric bill.”`,
    keywords: ['earl', 'whitcombe', 'ashby', 'falls', 'fair', 'pumpkin', 'pumpkins'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-brad-channel',
    title: 'ScamBait Brad – I waste scammers’ time so you don’t have to | VidTube',
    url: 'vidtube.example › @scambaitbrad',
    snippet: txt`412k subscribers. Live every weekday: I answer scam emails from b.thompson.1985@geemale.com and keep them talking as long as humanly possible. Current record: 6 hours with a fake prince.`,
    keywords: [
      'brad',
      'thompson',
      'b.thompson.1985@geemale.com',
      'b.thompson.1985',
      'scambait',
      'vidtube',
      'port',
      'calloway',
    ],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-brad-noise',
    title: 'Brad Thompson – Regional Sales Manager | WorkedUP',
    url: 'workedup.com › in › brad-thompson-sales',
    snippet: txt`Brad Thompson. Regional Sales Manager. Port Calloway. “Crushing quotas since 2009.”`,
    keywords: ['brad', 'thompson', 'sales', 'port', 'calloway'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-archibald-notice',
    title: 'Notice of bankruptcy: A. Fennimore-Stokes – Port Calloway Gazette',
    url: 'portcallowaygazette.example › notices',
    snippet: txt`Archibald Fennimore-Stokes, of the annex, 9 Larch Court (his mother’s address), filed for bankruptcy for the third time. Creditors include a yacht club, a wine club and his mother.`,
    keywords: ['archibald', 'fennimore', 'stokes', 'fennimore-stokes', 'bankruptcy', 'port'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-sterling-retires',
    title: 'Dr. Sterling Vance retires, buys yacht named “Second Opinion”',
    url: 'portcallowaygazette.example › society › vance',
    snippet: txt`The cosmetic surgeon behind half of Port Calloway’s faces is hanging up the scalpel. “I intend to invest aggressively and travel constantly. Usually at the same time.”`,
    keywords: ['sterling', 'vance', 'surgeon', 'yacht', 'port', 'calloway'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-gil-forum',
    title: 'Anyone else get “lottery fee” emails from a Gil Marsh? – ScamWatch Forum',
    url: 'scamwatch-forum.example › threads › gil-marsh',
    snippet: txt`He says I won and I just need to pay a $49 verification fee to HIM. When I asked which lottery he said “the big one.”`,
    keywords: ['gil', 'marsh', 'lottery', 'fee', 'scam', 'dunmore'],
    target: { kind: 'none' },
  }),
]

import { f, txt } from '../text'
import type { SnoogleDocPage } from '../types'

type DocInput = Omit<SnoogleDocPage, 'kind' | 'site' | 'access'>

const doc = (d: DocInput): SnoogleDocPage => ({
  ...d,
  kind: 'snoogle',
  site: 'snoogle',
  access: 'public',
})

// Search results. Most point at a page on another site; a few are dead ends for flavor.
export const DEREK_SNOOGLE: SnoogleDocPage[] = [
  // ---- The right Derek ----
  doc({
    id: 'sn-derek-workedup',
    title: 'Derek Pollard – Senior Backend Engineer – Quillbyte | WorkedUP',
    url: 'workedup.com › in › derek-pollard',
    snippet: txt`${f('derek.jobTitle')} at ${f('derek.employer')}. Portland, Oregon. 412 connections. I build the part of the payments stack nobody notices until it breaks…`,
    keywords: ['derek', 'pollard', 'portland', 'engineer', 'quillbyte', 'workedup'],
    target: { kind: 'page', pageId: 'wu-derek' },
  }),
  doc({
    id: 'sn-derek-instabrag',
    title: 'Derek P. (@dpollard_pdx) • InstaBrag photos',
    url: 'instabrag.com › dpollard_pdx',
    snippet: txt`143 followers. Backend by day. Cat staff by night. Opinions about switches. "This is ${f('derek.petName')}. He is named after the thing that happens when…"`,
    keywords: ['derek', 'pollard', 'dpollard_pdx', 'instabrag', 'cat', 'portland'],
    target: { kind: 'profile', site: 'instabrag', personId: 'derek' },
  }),
  doc({
    id: 'sn-derek-fakebook',
    title: 'Derek Pollard | Fakebook',
    url: 'fakebook.com › derek.pollard.395',
    snippet: txt`Derek Pollard is on Fakebook. Works at ${f('derek.employer')} · Lives in ${f('derek.city')} · 87 friends. Join Fakebook to connect with Derek. He will not post anything.`,
    keywords: ['derek', 'pollard', 'fakebook', 'portland', 'quillbyte'],
    target: { kind: 'profile', site: 'fakebook', personId: 'derek' },
  }),
  doc({
    id: 'sn-derek-meetup',
    title: 'Portland folks: anyone doing the winter group buy meetup? : t/ClackHeads',
    url: 'threddit.com › t › ClackHeads › comments',
    snippet: txt`Derek here, PDX. Thinking of bringing a few boards to the meetup… Posted by u/thock_and_awe in t/ClackHeads, the ${f('derek.keyboards', 'mechanical keyboard')} community.`,
    keywords: ['derek', 'portland', 'pdx', 'keyboard', 'keyboards', 'meetup', 'threddit'],
    target: { kind: 'page', pageId: 'td-derek-meetup' },
  }),
  doc({
    id: 'sn-derek-threddit-user',
    title: 'u/thock_and_awe – Threddit',
    url: 'threddit.com › user › thock_and_awe',
    snippet: txt`Posts in t/ClackHeads, t/TableFlip, t/WorkFromHome and more. "Finally finished my endgame build (it is not my endgame)"…`,
    keywords: ['thock_and_awe', 'threddit', 'keyboard', 'keyboards', 'clackheads'],
    target: { kind: 'profile', site: 'threddit', personId: 'derek' },
  }),
  doc({
    id: 'sn-derek-blog',
    title: 'How we cut settlement latency by 40% – Quillbyte Engineering Blog',
    url: 'quillbyte.dev › blog › settlement-latency',
    snippet: txt`By Derek Pollard, ${f('derek.jobTitle')}, ${f('derek.employer')}. "The trick was to stop doing the slow thing. It took us eight months to realize that."`,
    keywords: ['derek', 'pollard', 'quillbyte', 'engineering', 'blog', 'latency'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-derek-creepcheck',
    title: 'Derek Pollard, Age 35–40, Portland, OR | CreepCheck',
    url: 'creepcheck.com › people › derek-pollard',
    snippet: txt`Derek J. Pollard, age ${f('derek.age')}, lives in ${f('derek.city')}. ${f('derek.relativesCount')}. See phone, address, salary and more…`,
    keywords: ['derek', 'pollard', 'portland', 'creepcheck', 'age', 'address'],
    target: { kind: 'page', pageId: 'cc-derek-free' },
  }),
  doc({
    id: 'sn-quillbyte',
    title: 'Quillbyte – Payments that just work (mostly)',
    url: 'quillbyte.dev',
    snippet: txt`Quillbyte moves money for 30,000 businesses. Remote-first. 99.99% uptime, and we're very sorry about the other 0.01%.`,
    keywords: ['quillbyte', 'payments', 'company'],
    target: { kind: 'none' },
  }),

  // ---- The persona's cover story ----
  doc({
    id: 'sn-mila-instabrag',
    title: 'Mila Reyes (@mila.makes.things) • InstaBrag photos',
    url: 'instabrag.com › mila.makes.things',
    snippet: txt`621 followers. ${f('mila.job')} · trail person · Biscuit's mom · will cry at a cartoon`,
    keywords: ['mila', 'reyes', 'instabrag', 'designer', 'ux'],
    target: { kind: 'profile', site: 'instabrag', personId: 'mila' },
  }),
  doc({
    id: 'sn-mila-workedup',
    title: 'Mila Reyes – Freelance UX Designer | WorkedUP',
    url: 'workedup.com › in › mila-reyes-ux',
    snippet: txt`${f('mila.job')}. I help small teams turn "the users are confused" into "the users are slightly less confused".`,
    keywords: ['mila', 'reyes', 'workedup', 'designer', 'ux', 'freelance'],
    target: { kind: 'page', pageId: 'wu-mila' },
  }),

  // ---- Side characters ----
  doc({
    id: 'sn-karen-instabrag',
    title: 'Karen P. (@karenp_bakes) • InstaBrag photos',
    url: 'instabrag.com › karenp_bakes',
    snippet: txt`Mom of 3. PTA treasurer. Lemon bar enthusiast. Portland.`,
    keywords: ['karen', 'pollard', 'instabrag', 'portland'],
    target: { kind: 'profile', site: 'instabrag', personId: 'karen' },
  }),
  doc({
    id: 'sn-karen-fakebook',
    title: 'Karen Pollard | Fakebook',
    url: 'fakebook.com › karen.pollard.pta',
    snippet: txt`Karen Pollard is on Fakebook. Treasurer at Lincoln Park Elementary PTA · Lives in Portland, Oregon · 1,184 friends. “BAKE SALE SATURDAY 9 AM. Lemon bars are $2…”`,
    keywords: ['karen', 'pollard', 'fakebook', 'portland', 'pta', 'bake sale'],
    target: { kind: 'profile', site: 'fakebook', personId: 'karen' },
  }),
  doc({
    id: 'sn-linda-fakebook',
    title: 'Linda Pollard | Fakebook',
    url: 'fakebook.com › linda.pollard.1955',
    snippet: txt`Linda Pollard is on Fakebook. Retired after 33 years teaching third grade!! · Lives in Beaverton, Oregon. “Type AMEN if you love your children…”`,
    keywords: ['linda', 'pollard', 'fakebook', 'beaverton', 'cruise'],
    target: { kind: 'profile', site: 'fakebook', personId: 'linda' },
  }),
  doc({
    id: 'sn-karen-pta',
    title: 'Lincoln Park Elementary PTA – Meet the Board',
    url: 'lincolnparkpta.org › board',
    snippet: txt`Treasurer: Karen Pollard. "Every dollar is accounted for. Every. Dollar." Karen also runs the spring bake sale, which has never once run out of lemon bars.`,
    keywords: ['karen', 'pollard', 'pta', 'portland'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-theo-instabrag',
    title: 'Theo Nakamura (@theo.rolls.dice) • InstaBrag photos',
    url: 'instabrag.com › theo.rolls.dice',
    snippet: txt`1,877 followers. Host of the longest-running game night in the Pacific Northwest. Accepts all friend requests.`,
    keywords: ['theo', 'nakamura', 'instabrag', 'game night', 'portland'],
    target: { kind: 'profile', site: 'instabrag', personId: 'theo' },
  }),

  // ---- Wrong Dereks ----
  doc({
    id: 'sn-tulsa-dentist',
    title: 'Beloved Tulsa dentist Dr. Derek Pollard retires after 34 years – Tulsa Ledger',
    url: 'tulsaledger.news › community › pollard-retires',
    snippet: txt`"I've seen a lot of teeth," said Pollard, 63, who plans to spend retirement fishing and "not looking into anyone's mouth ever again."`,
    keywords: ['derek', 'pollard', 'tulsa', 'dentist', 'retired'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-tulsa-creepcheck',
    title: 'Derek Pollard, Age 60–65, Tulsa, OK | CreepCheck',
    url: 'creepcheck.com › people › derek-pollard-tulsa',
    snippet: txt`Derek R. Pollard, age 60–65, lives in Tulsa, OK. 5 relatives found. See phone, address and more…`,
    keywords: ['derek', 'pollard', 'tulsa', 'creepcheck'],
    target: { kind: 'page', pageId: 'cc-derek-tulsa-free' },
  }),
  doc({
    id: 'sn-derrick-workedup',
    title: 'Derrick Pollard – Real Estate Agent – Pollard Premier Realty | WorkedUP',
    url: 'workedup.com › in › derrick-sells-pdx',
    snippet: txt`Top 1% Portland. Let's Talk Square Footage!! Ask me about my podcast, "Closing Time with Derrick".`,
    keywords: ['derrick', 'derek', 'pollard', 'portland', 'realtor', 'real estate'],
    target: { kind: 'page', pageId: 'wu-derrick' },
  }),
  doc({
    id: 'sn-derrick-realty',
    title: 'Pollard Premier Realty | Portland Homes, Pollard Prices',
    url: 'pollardpremier.homes',
    snippet: txt`Thinking of selling? Derrick Pollard has sold 600+ Portland homes and smiled on 600+ yard signs. Call today!`,
    keywords: ['derrick', 'derek', 'pollard', 'portland', 'realtor', 'homes'],
    target: { kind: 'none' },
  }),
  doc({
    id: 'sn-pollack-instabrag',
    title: 'Derek Pollack (@pollack_lifts) • InstaBrag photos',
    url: 'instabrag.com › pollack_lifts',
    snippet: txt`2,840 followers. Lift. Eat. Game day. Repeat. PDX. DM for meal prep plans.`,
    keywords: ['derek', 'pollack', 'pollard', 'portland', 'gym', 'sports'],
    target: { kind: 'profile', site: 'instabrag', personId: 'pollack' },
  }),
]

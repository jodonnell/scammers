import type { Job, Person } from '../types'

// The lead pipeline's marks (chunk 2.7): quick email scams and dead ends. Every one of them
// wrote back to one of the operation's mass emails, so each conversation is a GeeMale thread.
// The players reply as an alias (a fake business), one per scam. Aliases are personas with
// no social profiles: nothing to log into, nothing to burn.

const mark = (p: Omit<Person, 'kind' | 'handles'>): Person => ({ ...p, kind: 'mark', handles: {} })

const alias = (id: string, name: string, note: string): Person => ({
  id,
  name,
  kind: 'persona',
  age: 0,
  city: '',
  handles: {},
  note,
})

export const QUICK_MARKS: Person[] = [
  // ---- Quick scams ----
  mark({
    id: 'glenda',
    name: 'Glenda Thorpe',
    age: 58,
    city: 'Milbrook',
    note: 'Runs a bakery, pays any invoice that looks official and is under $2,500. Fake invoice.',
  }),
  mark({
    id: 'marvin',
    name: 'Marvin Pugh',
    age: 67,
    city: 'Dunmore',
    note: 'Has never won anything. Is about to win a car. Prize claim fee.',
  }),
  mark({
    id: 'doreen',
    name: 'Doreen Baxter',
    age: 79,
    city: 'Ashby Falls',
    note: 'New computer, set up by her grandson Tyler. Fake tech support.',
  }),
  mark({
    id: 'trevor',
    name: 'Trevor Lusk',
    age: 34,
    city: 'Milbrook',
    note: 'Drives a lime-green hatchback he loves too much. Overdue parking fine.',
  }),
  mark({
    id: 'priya',
    name: 'Priya Nandakumar',
    age: 27,
    city: 'Riverton',
    note: 'Desperate to move out of an apartment share with a drummer. Fake landlord deposit.',
  }),
  mark({
    id: 'howard',
    name: 'Howard Feeney',
    age: 61,
    city: 'Lake Orrin',
    note: 'Lost his savings on PupCoin. Wants it back. Crypto "recovery" service.',
  }),
  mark({
    id: 'kyle',
    name: 'Kyle Brandt',
    age: 24,
    city: 'Riverton',
    note: 'Needs a car by Monday for a new job. Too-good used car sale.',
  }),
  mark({
    id: 'earl',
    name: 'Earl Whitcombe',
    age: 74,
    city: 'Ashby Falls',
    note: 'Grows competition pumpkins in a heated shed. Power shut-off. Critical moment: at the kiosk.',
  }),
  mark({
    id: 'bev',
    name: 'Bev Kowalczyk',
    age: 52,
    city: 'Dunmore',
    note: 'Great-uncle Bartholomew really did die last year. Inheritance release fee.',
  }),
  mark({
    id: 'jordan',
    name: 'Jordan Pike',
    age: 22,
    city: 'Lake Orrin',
    note: 'Fresh graduate, 140 applications, no replies. Fake remote job, equipment fee.',
  }),
  mark({
    id: 'sterling',
    name: 'Sterling Vance',
    age: 63,
    city: 'Port Calloway',
    note: 'Retired cosmetic surgeon, rich, impatient, boarding a plane. Critical: gone in 40 seconds.',
  }),
  mark({
    id: 'kelsey',
    name: 'Kelsey Moran',
    age: 30,
    city: 'Riverton',
    note: 'Has wanted a corgi since she was six. Fake puppy sale, crate and shipping fee.',
  }),

  // ---- Dead ends ----
  mark({
    id: 'reginald',
    name: 'Reginald Ashby',
    age: 81,
    city: 'Ashby Falls',
    note: 'Dead end: a retired colonel with all the time in the world and no intention of paying.',
  }),
  mark({
    id: 'brad',
    name: 'Brad Thompson',
    age: 40,
    city: 'Port Calloway',
    note: 'Dead end: a scam-baiter streaming the whole thing. His email gives him away on Snoogle.',
  }),
  mark({
    id: 'gil',
    name: 'Gil Marsh',
    age: 45,
    city: 'Dunmore',
    note: 'Dead end: another scammer. Tries to charge you a fee, then calls professional courtesy.',
  }),
  mark({
    id: 'archibald',
    name: 'Archibald Fennimore-Stokes',
    age: 49,
    city: 'Port Calloway',
    note: 'Dead end: sounds loaded, lives in his mother’s annex. Always paying “Monday”.',
  }),
]

export const QUICK_ALIASES: Person[] = [
  alias('ledgerline', 'LedgerLine Billing', 'Fake invoicing company.'),
  alias('megasweeps', 'MegaSweeps Prize Desk', 'Fake sweepstakes.'),
  alias('microhelp', 'MicroHelp Security', 'Fake tech support. Agents give a first name.'),
  alias('milbrook-parking', 'Milbrook Parking Enforcement', 'Fake parking authority.'),
  alias('gordon-vale', 'Gordon Vale', 'Fake landlord with a lovely apartment he has never seen.'),
  alias('assetphoenix', 'AssetPhoenix Recovery', 'Fake crypto recovery service.'),
  alias('dale-wagon', 'Dale Hooper', 'Fake private seller of a suspiciously cheap wagon.'),
  alias('tricounty-power', 'Tri-County Power Collections', 'Fake utility collections desk.'),
  alias('finchley-gaunt', 'Finchley & Gaunt Attorneys', 'Fake probate lawyers.'),
  alias('brightpath', 'Brightpath Remote Talent', 'Fake remote employer.'),
  alias('halberd', 'Halberd Private Capital', 'Fake private equity desk.'),
  alias('golden-meadow', 'Golden Meadow Corgis', 'Fake breeder. The puppies are a stock photo.'),
  alias('senior-benefits', 'Senior Benefits Review Office', 'Fake pension review.'),
  alias('swiftparcel', 'SwiftParcel Redelivery', 'Fake courier.'),
  alias('euromega', 'EuroMega Lottery Claims', 'Fake lottery.'),
  alias('prestige-watches', 'Prestige Timepieces', 'Fake luxury watch clearance.'),
]

export const QUICK_PEOPLE: Person[] = [...QUICK_MARKS, ...QUICK_ALIASES]

/** One world Job per lead-pool scam (ids match their JobDefs). */
export const QUICK_JOBS: Job[] = [
  ['invoice-glenda', 'Fake invoice: Thorpe & Daughters', 'glenda', 'ledgerline'],
  ['prize-marvin', 'Prize claim fee: Marvin', 'marvin', 'megasweeps'],
  ['support-doreen', 'Tech support: Doreen', 'doreen', 'microhelp'],
  ['parking-trevor', 'Parking fine: Trevor', 'trevor', 'milbrook-parking'],
  ['deposit-priya', 'Landlord deposit: Priya', 'priya', 'gordon-vale'],
  ['recovery-howard', 'Crypto recovery: Howard', 'howard', 'assetphoenix'],
  ['car-kyle', 'Used car deposit: Kyle', 'kyle', 'dale-wagon'],
  ['power-earl', 'Power shut-off: Earl', 'earl', 'tricounty-power'],
  ['estate-bev', 'Inheritance fee: Bev', 'bev', 'finchley-gaunt'],
  ['job-jordan', 'Remote job: Jordan', 'jordan', 'brightpath'],
  ['ipo-sterling', 'Pre-IPO allocation: Sterling', 'sterling', 'halberd'],
  ['puppy-kelsey', 'Corgi puppy: Kelsey', 'kelsey', 'golden-meadow'],
  ['pension-reginald', 'Pension review: Reginald', 'reginald', 'senior-benefits'],
  ['parcel-brad', 'Parcel redelivery: Brad', 'brad', 'swiftparcel'],
  ['lottery-gil', 'Lottery claim: Gil', 'gil', 'euromega'],
  ['watches-archibald', 'Watch clearance: Archibald', 'archibald', 'prestige-watches'],
].map(([id, title, markId, personaId]) => ({
  id: id!,
  title: title!,
  markId: markId!,
  personaId: personaId!,
}))

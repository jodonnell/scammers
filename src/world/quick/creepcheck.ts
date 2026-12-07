import { CREEPCHECK_LOCKED } from '../derek/creepcheck'
import { f, txt } from '../text'
import type { CreepCheckRecordPage, CreepCheckRow, PersonId, Text } from '../types'

// CreepCheck records for the lead pipeline's marks (chunk 3.1). Every mark has a free record
// (age range, city, a relatives count). A few have a paid one too: a second source for a fact
// that helps the scam, a detail that gives a dead end away, or a scary report on a real mark. Only Player A's view ever
// carries the paid rows (see src/game/creepcheck).

function free(
  personId: PersonId,
  name: string,
  age: string,
  city: string,
  relatives: number
): CreepCheckRecordPage {
  return {
    id: `cc-${personId}-free`,
    kind: 'creepcheck',
    site: 'creepcheck',
    access: 'public',
    personId,
    tier: 'free',
    rows: [
      { label: 'Name', value: txt`${name}` },
      { label: 'Age', value: txt`${age}` },
      { label: 'Lives in', value: txt`${city}` },
      { label: 'Relatives', value: txt`${`${relatives} relatives found`}` },
    ],
    locked: CREEPCHECK_LOCKED,
  }
}

function paid(personId: PersonId, rows: [label: string, value: Text][]): CreepCheckRecordPage {
  return {
    id: `cc-${personId}-paid`,
    kind: 'creepcheck',
    site: 'creepcheck',
    access: 'paid',
    personId,
    tier: 'paid',
    rows: rows.map(([label, value]): CreepCheckRow => ({ label, value })),
  }
}

export const QUICK_CREEPCHECK: CreepCheckRecordPage[] = [
  free('glenda', 'Glenda R. Thorpe', '55–60', 'Milbrook', 4),
  paid('glenda', [
    ['Full name', txt`Glenda Rose Thorpe`],
    ['Business filings', txt`Owner, ${f('glenda.business')} (est. 1995, still no website)`],
    ['Relatives', txt`Ray Thorpe (husband, 61) · three daughters, all in the business`],
    [
      'Financial',
      txt`Pays every invoice within 48 hours. Has never disputed a charge in her life.`,
    ],
    ['Court records', txt`None. A neighbor once complained about the smell of bread. Dismissed.`],
  ]),
  free('marvin', 'Marvin L. Pugh', '65–70', 'Dunmore', 2),
  free('doreen', 'Doreen M. Baxter', '75–80', 'Ashby Falls', 5),
  paid('doreen', [
    ['Full name', txt`Doreen Margaret Baxter`],
    [
      'Relatives',
      txt`${f('doreen.grandson', 'Tyler Baxter')} (grandson, 23) · Gail Baxter (daughter, 54)`,
    ],
    ['Phone', txt`A landline. Listed. In an actual phone book.`],
    [
      'Financial',
      txt`Pension and savings at Ashby Falls Credit Union. Has never logged in online.`,
    ],
    ['Devices', txt`One new laptop, set up by family. Password is on a sticky note on the laptop.`],
  ]),
  free('trevor', 'Trevor J. Lusk', '30–35', 'Milbrook', 3),
  paid('trevor', [
    ['Full name', txt`Trevor James Lusk`],
    ['Vehicles', txt`${f('trevor.vehicle')}. Registered name: “Kermit”. We don’t know how either.`],
    ['Parking citations', txt`11 paid, 0 contested. Pays the same day, every time.`],
    ['Financial', txt`Car loan: paid off early. Everything else: spent on the car.`],
  ]),
  free('priya', 'Priya Nandakumar', '25–30', 'Riverton', 3),
  free('howard', 'Howard P. Feeney', '60–65', 'Lake Orrin', 2),
  paid('howard', [
    ['Full name', txt`Howard Peter Feeney`],
    ['Financial', txt`Retirement savings: formerly substantial. Now in ${f('howard.lostCoin')}.`],
    [
      'Court records',
      txt`Small claims vs. a coin founder, 2025. Dismissed: defendant “on a retreat”.`,
    ],
    ['Online activity', txt`Searches “how to get crypto back” about nine times a day.`],
  ]),
  free('kyle', 'Kyle D. Brandt', '20–25', 'Riverton', 3),
  // A real mark with a scary-looking report, so a scary report isn't automatically a dead end.
  paid('kyle', [
    ['Full name', txt`Kyle Dean Brandt`],
    [
      'Court records',
      txt`Bench warrant, 2024: failure to appear (speeding). Resolved: he overslept, then paid.`,
    ],
    [
      'Vehicles',
      txt`None currently registered. Last one: totaled, 2025 (not his fault, says Kyle).`,
    ],
    ['Financial', txt`Checking account. Overdrawn twice. New paycheck starts Monday.`],
  ]),
  free('earl', 'Earl W. Whitcombe', '70–75', 'Ashby Falls', 1),
  paid('earl', [
    ['Full name', txt`Earl Wendell Whitcombe`],
    ['Utilities', txt`Electric bill averages $612 a month. The shed is heated. For the gourds.`],
    ['Hobbies on file', txt`Six-time county champion, ${f('earl.pumpkins')}`],
    ['Financial', txt`Pays in cash at the payment kiosk outside the Pump ’n’ Munch. Every month.`],
  ]),
  free('bev', 'Beverly A. Kowalczyk', '50–55', 'Dunmore', 7),
  paid('bev', [
    ['Full name', txt`Beverly Ann Kowalczyk`],
    ['Relatives', txt`${f('bev.greatUncle')} (great-uncle, deceased 2025) · six cousins`],
    ['Probate', txt`Estate of B. Kowalczyk, value est. $3,100. Mostly accordions.`],
    ['Financial', txt`Comfortable. Would like to be more comfortable.`],
  ]),
  free('jordan', 'Jordan T. Pike', '20–25', 'Lake Orrin', 2),
  free('sterling', 'Sterling A. Vance', '60–65', 'Port Calloway', 3),
  paid('sterling', [
    ['Full name', txt`Dr. Sterling Augustus Vance`],
    ['Net worth', txt`$8M–$12M (est.)`],
    ['Property', txt`Three homes and a yacht named “Second Opinion”`],
    ['Court records', txt`Four malpractice suits, all settled quietly. Very quietly.`],
  ]),
  free('kelsey', 'Kelsey A. Moran', '30–35', 'Riverton', 4),

  // ---- Dead ends: two paid records give them away; two only hint, if anyone reads closely ----
  free('reginald', 'Reginald H. Ashby', '80–85', 'Ashby Falls', 2),
  paid('reginald', [
    ['Full name', txt`Col. Reginald Horace Ashby (ret.)`],
    ['Financial', txt`Military pension. Savings account opened 1971. Withdrawals since: none.`],
    ['Property', txt`Same house since 1968. Mortgage paid off before most of you were born.`],
  ]),
  free('brad', 'Bradley K. Thompson', '40–45', 'Port Calloway', 3),
  paid('brad', [
    ['Full name', txt`Bradley Kent Thompson`],
    ['Known aliases', txt`“ScamBait Brad” (VidTube, 412k subscribers)`],
    ['Employer', txt`Self-employed. Streams weekdays. Income from viewers watching scammers lose.`],
  ]),
  free('gil', 'Gilbert N. Marsh', '45–50', 'Dunmore', 1),
  paid('gil', [
    ['Full name', txt`Gilbert Nolan Marsh`],
    ['Court records', txt`Wire fraud, 2019 (pled down). Lottery fraud, 2022 (pending forever).`],
    ['Known aliases', txt`“Lotto Verification Dept.”, “Prize Desk”, “Gil from the Lottery”`],
  ]),
  free('archibald', 'Archibald F. Fennimore-Stokes', '45–50', 'Port Calloway', 2),
  paid('archibald', [
    ['Full name', txt`Archibald Fitzwilliam Fennimore-Stokes`],
    ['Current address', txt`9 Larch Court (the annex), Port Calloway`],
    [
      'Business filings',
      txt`Director, Fennimore-Stokes Holdings. Registered 2025. Status: “pending”.`,
    ],
    ['Memberships', txt`Port Calloway Yacht Club · The Cellar Society (wine)`],
  ]),
]

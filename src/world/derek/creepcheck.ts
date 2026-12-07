import { f, txt } from '../text'
import type { CreepCheckRecordPage } from '../types'

// Free records list what CreepCheck Plus "may include", whether or not a paid record exists,
// so the teaser never tells a free user who has one.
export const CREEPCHECK_LOCKED = [
  'Current address',
  'Phone & email',
  'Relatives (names)',
  'Salary estimate',
  'Property records',
  'Financial records',
  'Court records',
]
const LOCKED = CREEPCHECK_LOCKED

export const DEREK_CREEPCHECK: CreepCheckRecordPage[] = [
  {
    id: 'cc-derek-free',
    kind: 'creepcheck',
    site: 'creepcheck',
    access: 'public',
    personId: 'derek',
    tier: 'free',
    rows: [
      { label: 'Name', value: txt`Derek J. Pollard` },
      { label: 'Age', value: txt`${f('derek.age')}` },
      { label: 'Lives in', value: txt`${f('derek.city')}` },
      { label: 'Relatives', value: txt`${f('derek.relativesCount')}` },
    ],
    locked: LOCKED,
  },
  {
    id: 'cc-derek-paid',
    kind: 'creepcheck',
    site: 'creepcheck',
    access: 'paid',
    personId: 'derek',
    tier: 'paid',
    rows: [
      { label: 'Full name', value: txt`Derek James Pollard` },
      { label: 'Current address', value: txt`${f('derek.address')}` },
      { label: 'Email', value: txt`${f('derek.email')}` },
      { label: 'Phone', value: txt`(503) 555-0148` },
      {
        label: 'Relatives',
        value: txt`${f('derek.sister')} (sister, 43) · ${f('derek.mother')} (mother, 71)`,
      },
      { label: 'Salary estimate', value: txt`${f('derek.salary')} (est.)` },
      { label: 'Property', value: txt`${f('derek.house')}` },
      {
        label: 'Financial',
        value: txt`Banks with ${f('derek.bank')} · ${f('derek.debt')} · Brokerage account on file`,
      },
      { label: 'Vehicles', value: txt`One sensible gray hatchback. Zero personality. Paid off.` },
      { label: 'Court records', value: txt`None found. Not even a parking ticket. Boring.` },
    ],
  },
  {
    id: 'cc-derek-tulsa-free',
    kind: 'creepcheck',
    site: 'creepcheck',
    access: 'public',
    personId: 'derek-tulsa',
    tier: 'free',
    rows: [
      { label: 'Name', value: txt`Derek R. Pollard` },
      { label: 'Age', value: txt`60–65` },
      { label: 'Lives in', value: txt`Tulsa, OK` },
      { label: 'Relatives', value: txt`5 relatives found` },
    ],
    locked: LOCKED,
  },
  {
    id: 'cc-derrick-free',
    kind: 'creepcheck',
    site: 'creepcheck',
    access: 'public',
    personId: 'derrick',
    tier: 'free',
    rows: [
      { label: 'Name', value: txt`Derrick M. Pollard` },
      { label: 'Age', value: txt`45–50` },
      { label: 'Lives in', value: txt`Portland, OR` },
      { label: 'Relatives', value: txt`3 relatives found` },
    ],
    locked: LOCKED,
  },
  {
    id: 'cc-pollack-free',
    kind: 'creepcheck',
    site: 'creepcheck',
    access: 'public',
    personId: 'pollack',
    tier: 'free',
    rows: [
      { label: 'Name', value: txt`Derek T. Pollack` },
      { label: 'Age', value: txt`30–35` },
      { label: 'Lives in', value: txt`Portland, OR` },
      { label: 'Relatives', value: txt`4 relatives found` },
    ],
    locked: LOCKED,
  },
  {
    id: 'cc-karen-free',
    kind: 'creepcheck',
    site: 'creepcheck',
    access: 'public',
    personId: 'karen',
    tier: 'free',
    rows: [
      { label: 'Name', value: txt`Karen L. Pollard` },
      { label: 'Age', value: txt`40–45` },
      { label: 'Lives in', value: txt`Portland, OR` },
      { label: 'Relatives', value: txt`6 relatives found` },
    ],
    locked: LOCKED,
  },
]

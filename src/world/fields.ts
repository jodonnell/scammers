// Dossier and persona sheet fields. A fact files into exactly one field; `multi` fields hold a
// list (several interests), the rest hold one value.

export const FIELDS = {
  // Who they are
  age: { label: 'Age', multi: false },
  city: { label: 'City', multi: false },
  address: { label: 'Home address', multi: false },
  email: { label: 'Email', multi: false },
  // Work and money
  employer: { label: 'Employer', multi: false },
  jobTitle: { label: 'Job title', multi: false },
  salary: { label: 'Salary', multi: false },
  bank: { label: 'Bank', multi: false },
  property: { label: 'Property', multi: false },
  debt: { label: 'Debt', multi: false },
  stock: { label: 'Stock and savings', multi: false },
  cryptoHistory: { label: 'Crypto history', multi: false },
  // People
  relativesCount: { label: 'Relatives found', multi: false },
  sister: { label: 'Sister', multi: false },
  sisterAttitude: { label: 'Sister’s attitude', multi: false },
  mother: { label: 'Mother', multi: false },
  relationship: { label: 'Relationship status', multi: false },
  // Life
  petName: { label: 'Pet’s name', multi: false },
  dogName: { label: 'Dog’s name', multi: false },
  interests: { label: 'Interests', multi: true },
  dislikes: { label: 'Dislikes', multi: true },
  // Persona details players invent in replies (see src/game/jobs)
  trail: { label: 'Favorite trail', multi: false },
  camera: { label: 'Camera', multi: false },
  getaway: { label: 'Getaway spot', multi: false },
  livesWith: { label: 'Lives with', multi: false },
} as const satisfies Record<string, { label: string; multi: boolean }>

export type FieldKey = keyof typeof FIELDS

export function fieldLabel(key: FieldKey): string {
  return FIELDS[key].label
}

// Paid CreepCheck records, as one player's view carries them. The CreepCheck site renders paid
// rows only from here (GameView.creepcheck.records), never from the bundled world data, so a
// player without access never has a paid value in their state or their page.

import {
  allCreepCheckRecords,
  getFact,
  type CreepCheckRecordPage,
  type PersonId,
  type Text,
} from '../../world'

export interface PaidRowView {
  /** Stable within a record (from the label): what a future per-field reveal (a peek) names. */
  key: string
  label: string
  /** Fact references carry their display text, so the page doesn't look values up itself. */
  value: Text
}

export interface PaidRecordView {
  personId: PersonId
  rows: PaidRowView[]
}

/**
 * Which paid rows a player may see: every row (the paid account) or a list of `<personId>/<key>`
 * ids (chunk 3.3's peeks will reveal one row at a time).
 */
export type PaidReveal = 'all' | readonly string[]

export function rowKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** The id a per-field reveal uses for one paid row. */
export function paidRowId(personId: PersonId, label: string): string {
  return `${personId}/${rowKey(label)}`
}

function paidPages(): CreepCheckRecordPage[] {
  return allCreepCheckRecords().filter((p) => p.tier === 'paid' && p.access === 'paid')
}

function resolve(text: Text): Text {
  return text.map((part) =>
    typeof part === 'string'
      ? part
      : { fact: part.fact, text: part.text ?? getFact(part.fact)?.display ?? '' }
  )
}

function recordView(page: CreepCheckRecordPage, reveal: PaidReveal): PaidRecordView | null {
  const rows = page.rows
    .filter((row) => reveal === 'all' || reveal.includes(paidRowId(page.personId, row.label)))
    .map((row) => ({ key: rowKey(row.label), label: row.label, value: resolve(row.value) }))
  return rows.length ? { personId: page.personId, rows } : null
}

let allRecords: Record<PersonId, PaidRecordView> | null = null

/** The paid records (or rows) a player may see, by person. Empty when they may see none. */
export function viewPaidRecords(reveal: PaidReveal): Record<PersonId, PaidRecordView> {
  if (reveal === 'all' && allRecords) return allRecords
  const out: Record<PersonId, PaidRecordView> = {}
  if (reveal !== 'all' && reveal.length === 0) return out
  for (const page of paidPages()) {
    const view = recordView(page, reveal)
    if (view) out[page.personId] = view
  }
  if (reveal === 'all') allRecords = out
  return out
}

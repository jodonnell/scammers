// Paid CreepCheck records, as one player's view carries them. The CreepCheck site renders paid
// rows only from here (GameView.creepcheck.records), never from the bundled world data, so a
// player without access never has a paid value in their state or their page.

import {
  allCreepCheckRecords,
  factIdsIn,
  getFact,
  type CreepCheckRecordPage,
  type FactId,
  type PersonId,
  type Text,
} from '../../world'
import { CREEPCHECK_LOCKED } from '../../world/derek/creepcheck'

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
 * ids (rows a free player peeked, chunk 3.3).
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

/**
 * What a peek at one locked teaser row (the free record's "Salary estimate", "Phone & email", ...)
 * reveals: the paid rows, by label, that fall under it. A paid record may have none of them (or
 * no paid record at all): the peek then shows nothing on file. Rows not listed here (full name,
 * aliases, devices, ...) can't be peeked; they come only with the paid seat.
 */
export const LOCKED_ROW_LABELS: Record<string, readonly string[]> = {
  'Current address': ['Current address'],
  'Phone & email': ['Phone', 'Email'],
  'Relatives (names)': ['Relatives'],
  'Salary estimate': ['Salary estimate', 'Employer'],
  'Property records': ['Property', 'Vehicles'],
  'Financial records': ['Financial', 'Net worth', 'Probate', 'Utilities', 'Business filings'],
  'Court records': ['Court records', 'Parking citations'],
}

/** True if `field` is one of the free record's locked teaser rows (something a peek can name). */
export function isLockedField(field: unknown): field is string {
  return (
    typeof field === 'string' && CREEPCHECK_LOCKED.includes(field) && field in LOCKED_ROW_LABELS
  )
}

/** The paid row keys a peek at this locked teaser row reveals. */
export function lockedRowKeys(field: string): string[] {
  return (LOCKED_ROW_LABELS[field] ?? []).map(rowKey)
}

/** The reveal ids a peek at `field` on this person's record unlocks. */
export function peekedRowIds(personId: PersonId, field: string): string[] {
  return (LOCKED_ROW_LABELS[field] ?? []).map((label) => paidRowId(personId, label))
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

/** Facts on the paid rows a player may see: what those rows make fileable. */
export function factsOnPaidRows(reveal: PaidReveal): Set<FactId> {
  const out = new Set<FactId>()
  for (const record of Object.values(viewPaidRecords(reveal))) {
    for (const row of record.rows) for (const id of factIdsIn(row.value)) out.add(id)
  }
  return out
}

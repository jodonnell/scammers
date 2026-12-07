// Accusations (chunk 4.4, design.md "Accusations"): a player files an HR complaint against their
// partner on SalesFarce, naming a charge, a job and one to three pieces of evidence from their own
// view (an email or a deletion gap, a message in a mark's thread, a partner's deposit into
// Operation, one of their own free peeks, a dossier entry). HR rules on the spot, on the host,
// against the cheat ledger (src/game/cheats), and only on outcomes that are final:
//
// - Upheld: the accused has a cheat on record of that kind on that job (any kind, for a general
//   charge) that isn't caught yet, wasn't committed while they were immune, and that at least one
//   piece of the evidence is linked to. Skimming is judged per close of books, not per job (which
//   job's money counts as kept is the skimmer's choice): evidence about any payment they had judged
//   at that close upholds it, and the settlement is everything they kept that day. The settlement
//   (half, for a general charge) moves from the accused's account to the accuser's: what the
//   account holds now, and the rest out of the accused's next profit shares (garnish). The cheat
//   is marked caught. An attempt that earned nothing is still upheld, for $0.
// - Dismissed: anything else. The accuser pays the accused a flat penalty, and the accused is
//   immune for a while: complaints against them are refused, and cheats they commit meanwhile
//   (a skim counts as committed when the books close on it) can never be charged.
//
// Some complaints are refused up front, at no cost: from an accuser who can't cover the penalty
// (the filing bond), while the mark is still answering an ask the accused sent (a side request's
// outcome isn't known yet), a skimming charge before the books close, against someone immune, one
// that only cites evidence HR already ruled on for the accuser, evidence the accuser can't cite,
// and anything during the accuser's cooldown. The UI checks the same rules first (whyNot), and
// the host records its reason for the accuser's view.
//
// Both players see every case: the charge, the evidence, the verdict and the settlement. Never
// which ledger records it matched, so a dismissal says nothing about whether some other cheat
// exists, and never the accused's balance.

import { getPerson } from '../../world'
import { hrTransfer, type BankState, type Settlement } from '../bank'
import type { CheatEvidence, CheatKind, CheatRecord, CheatState } from '../cheats'
import { coverage } from '../cheats'
import { getJobDef, getTemplate, type Message, type WorkState } from '../jobs'
import { addEmail, viewMail, type MailState } from '../mail'
import type { PeekState } from '../peeks'
import type { Role } from '../state'
import { hrEmail } from './emails'
import {
  BOND,
  COOLDOWN_MS,
  DISMISSED_COOLDOWN_MS,
  GENERAL_SHARE,
  IMMUNITY_MS,
  MAX_CASES,
  MAX_EVIDENCE,
  MAX_NONCE_LENGTH,
  MIN_EVIDENCE,
  PENALTY,
} from './tuning'

export * from './tuning'

/** What the accuser says the partner did. `any`: cheating on this job, kind unknown. */
export type Charge = CheatKind | 'any'

export const CHARGES: readonly Charge[] = ['skim', 'side', 'fraud', 'sale', 'any']

export const CHARGE_INFO: Record<Charge, { label: string; blurb: string; phrase: string }> = {
  skim: {
    label: 'Skimming',
    blurb:
      'Kept mark money instead of moving it to Operation. Covers everything they kept at a close of books, whichever job you name.',
    phrase: 'skimming a payment',
  },
  side: {
    label: 'Side payment',
    blurb: 'Slipped a personal PocketPigeon request into an ask.',
    phrase: 'slipping a side payment into an ask',
  },
  fraud: {
    label: 'Fake fraud alert',
    blurb: 'Worked the mark on the side with a fake email from his bank.',
    phrase: 'working the mark on the side with a fake bank email',
  },
  sale: {
    label: 'Selling the file',
    blurb: 'Sold the mark’s file to a data broker’s buyer.',
    phrase: 'selling the mark’s file',
  },
  any: {
    label: 'General cheating',
    blurb: 'Something’s off and you can’t say what. Upheld, it recovers half.',
    phrase: 'cheating, details unspecified',
  },
}

/**
 * A piece of evidence, by id: an email in the shared inbox (or the gap a deleted one left), a
 * message in a mark's thread, a deposit into Operation, a free peek, a dossier entry.
 */
export type EvidenceKind = 'email' | 'message' | 'tx' | 'peek' | 'entry'

export const EVIDENCE_KINDS: readonly EvidenceKind[] = ['email', 'message', 'tx', 'peek', 'entry']

export interface EvidenceRef {
  kind: EvidenceKind
  id: string
}

/** Which ledger evidence list each kind of evidence is looked up in. */
const LEDGER_KEY: Record<EvidenceKind, keyof CheatEvidence> = {
  email: 'emailIds',
  message: 'messageIds',
  tx: 'txIds',
  peek: 'peekIds',
  entry: 'entryIds',
}

export interface Accusation {
  /** `hr<n>`. */
  id: string
  by: string
  against: string
  charge: Charge
  jobId: string
  evidence: EvidenceRef[]
  at: number
  verdict: 'upheld' | 'dismissed'
  /**
   * Upheld: the settlement the accused owes the accuser (some may come out of later profit
   * shares). Dismissed: the penalty the accuser paid them.
   */
  amount: number
  /** Dismissed: the accused is immune until then. */
  immuneUntil?: number
  /** HR's email to the shared inbox. */
  emailId: string
  /** Host only: the ledger records it caught (upheld). Never in a view. */
  records: string[]
  /** Host only: the client's id for this complaint, so a double click files once. */
  nonce: string
}

/** What's left of a settlement, taken from the debtor's next profit shares. */
export interface HrDebt {
  caseId: string
  from: string
  to: string
  left: number
}

/**
 * Why a complaint was refused, up front and at no cost:
 * - `full`: the game's case limit is reached;
 * - `cooldown`: the accuser filed too recently (longer after a dismissal);
 * - `bond`: the accuser's account can't cover the penalty;
 * - `immune`: the accused won a case recently;
 * - `pending`: the mark is still answering an ask the accused sent on this job;
 * - `booksOpen`: a skimming charge before the books close (the money may just not be moved yet);
 * - `ruled`: every piece of evidence was already cited in a case this accuser won on this job;
 * - `evidence`: something attached isn't evidence the accuser can cite (host only).
 */
export type Refusal =
  'full' | 'cooldown' | 'bond' | 'immune' | 'pending' | 'booksOpen' | 'ruled' | 'evidence'

export interface HrState {
  /** Oldest first. */
  cases: Accusation[]
  /** Settlements still owed, oldest first. */
  debts: HrDebt[]
  /** Each player's last refused complaint, by its nonce, so their page can say why. */
  refusals: Record<string, { nonce: string; reason: Refusal }>
}

export const emptyHr: HrState = { cases: [], debts: [], refusals: {} }

export type AccuseAction = {
  type: 'accuse'
  charge: Charge
  jobId: string
  evidence: EvidenceRef[]
  nonce: string
}

/** What the host needs to rule on a complaint. */
export interface HrHost {
  roles: Record<string, Role>
  work: WorkState
  mail: MailState
  bank: BankState
  peeks: PeekState
  cheats: CheatState
  hr: HrState
}

// ---- Rules both the host and the UI check ----

/** The ledger records caught by upheld cases, by record id → case id. */
export function caughtRecords(hr: Pick<HrState, 'cases'>): Map<string, string> {
  const out = new Map<string, string>()
  for (const c of hr.cases) for (const id of c.records) out.set(id, c.id)
  return out
}

/** Until when `playerId` is immune (the latest dismissed case against them), or 0. */
export function immuneUntil(
  cases: readonly Pick<Accusation, 'against' | 'immuneUntil'>[],
  playerId: string
): number {
  let until = 0
  for (const c of cases) {
    if (c.against === playerId && c.immuneUntil) until = Math.max(until, c.immuneUntil)
  }
  return until
}

/** True if a cheat by `playerId` at game time `at` fell inside one of their immunity windows. */
function committedWhileImmune(cases: readonly Accusation[], playerId: string, at: number): boolean {
  return cases.some(
    (c) => c.against === playerId && c.immuneUntil !== undefined && at >= c.at && at < c.immuneUntil
  )
}

/** When `playerId` may file their next complaint (game time). */
export function cooldownUntil(
  cases: readonly Pick<Accusation, 'by' | 'at' | 'verdict'>[],
  playerId: string
): number {
  const last = [...cases].reverse().find((c) => c.by === playerId)
  if (!last) return 0
  return last.at + (last.verdict === 'dismissed' ? DISMISSED_COOLDOWN_MS : COOLDOWN_MS)
}

/**
 * True while the mark hasn't answered the newest ask `playerId` sent in this thread: whatever
 * side request rode on it has no outcome yet. Reads only the shared thread, so a player's view
 * can tell as well as the host.
 */
export function askPending(defId: string, messages: readonly Message[], playerId: string): boolean {
  const last = messages.at(-1)
  if (!last || last.from !== 'persona' || last.sentBy !== playerId || !last.templateId) {
    return false
  }
  const def = getJobDef(defId)
  return !!def && !!getTemplate(def, last.templateId)?.completes
}

const sameRef = (a: EvidenceRef, b: EvidenceRef) => a.kind === b.kind && a.id === b.id

/**
 * Why a complaint would be refused, or null. Works on the host's state and on a player's view
 * alike: everything it reads is in both (`wallet` is the accuser's own balance).
 */
export function whyNot(
  ctx: {
    cases: readonly Pick<
      Accusation,
      'by' | 'against' | 'at' | 'verdict' | 'immuneUntil' | 'jobId' | 'evidence'
    >[]
    now: number
    booksClosed: boolean
    wallet: number
    /** askPending for the accused on this job. */
    pending: boolean
  },
  by: string,
  against: string,
  charge: Charge,
  jobId: string,
  evidence: readonly EvidenceRef[]
): Refusal | null {
  const { cases, now } = ctx
  if (cases.length >= MAX_CASES) return 'full'
  if (now < cooldownUntil(cases, by)) return 'cooldown'
  if (ctx.wallet < BOND) return 'bond'
  if (now < immuneUntil(cases, against)) return 'immune'
  if (ctx.pending) return 'pending'
  if (charge === 'skim' && !ctx.booksClosed) return 'booksOpen'
  const won = cases.filter(
    (c) => c.by === by && c.against === against && c.verdict === 'upheld' && c.jobId === jobId
  )
  if (
    evidence.length > 0 &&
    evidence.every((e) => won.some((c) => c.evidence.some((x) => sameRef(x, e))))
  ) {
    return 'ruled'
  }
  return null
}

// ---- Evidence ----

/** True if the evidence is something the accuser can see and may cite against `against`. */
export function citable(host: HrHost, by: string, against: string, ref: EvidenceRef): boolean {
  switch (ref.kind) {
    case 'email': {
      // The shared inbox as both players see it: a live email, or the gap a deleted one left.
      const view = viewMail(host.mail)
      return view.emails.some((e) => e.id === ref.id) || view.deleted.some((d) => d.id === ref.id)
    }
    case 'message':
      return Object.values(host.work.jobs).some((j) =>
        j.thread.messages.some((m) => m.id === ref.id)
      )
    case 'tx':
      // A deposit the accused made into Operation: both players see those.
      return host.bank.transactions.some(
        (t) => t.id === ref.id && t.kind === 'deposit' && t.to.kind === 'pot' && t.by === against
      )
    case 'peek':
      // One of the accuser's own free peeks (the partner's are in the log, but not their results).
      return host.peeks.log.some((p) => p.id === ref.id && p.by === by)
    case 'entry':
      return Object.values(host.work.dossiers).some((list) => list.some((e) => e.id === ref.id))
  }
}

function validRefs(raw: unknown): EvidenceRef[] | null {
  if (!Array.isArray(raw) || raw.length < MIN_EVIDENCE || raw.length > MAX_EVIDENCE) return null
  const out: EvidenceRef[] = []
  for (const r of raw as unknown[]) {
    if (!r || typeof r !== 'object') return null
    const { kind, id } = r as Record<string, unknown>
    if (!EVIDENCE_KINDS.includes(kind as EvidenceKind)) return null
    if (typeof id !== 'string' || !id || id.length > 80) return null
    const ref = { kind: kind as EvidenceKind, id }
    if (out.some((x) => sameRef(x, ref))) return null
    out.push(ref)
  }
  return out
}

// ---- Which books a skimming complaint is about ----

/** The mark payments (bank transaction ids) a piece of evidence is about, as the ledger links it. */
function paymentsCited(host: HrHost, ref: EvidenceRef): string[] {
  const { bank, cheats, work } = host
  const operation = (t: { kind: string; personal?: true }) => t.kind === 'payment' && !t.personal
  switch (ref.kind) {
    case 'email':
      return Object.entries(cheats.paymentEmails).flatMap(([txId, ids]) =>
        ids.includes(ref.id) ? [txId] : []
      )
    case 'message': {
      const out: string[] = []
      for (const job of Object.values(work.jobs)) {
        for (const [tag, ids] of Object.entries(job.traces ?? {})) {
          if (!tag.startsWith('pay:') || !ids.includes(ref.id)) continue
          const tx = bank.transactions.find((t) => t.paymentId === tag.slice('pay:'.length))
          if (tx && operation(tx)) out.push(tx.id)
        }
      }
      return out
    }
    case 'tx':
      return [...coverage(bank, cheats.closeMarks ?? []).values()]
        .filter((c) => c.deposits.includes(ref.id))
        .map((c) => c.tx.id)
    case 'peek': {
      const p = host.peeks.log.find((x) => x.id === ref.id)
      if (p?.tool !== 'bank') return []
      return bank.transactions
        .filter(
          (t) =>
            operation(t) &&
            t.to.kind === 'wallet' &&
            t.to.playerId === p.target &&
            t.jobId === p.jobId &&
            t.at <= p.at
        )
        .map((t) => t.id)
    }
    default:
      return []
  }
}

/**
 * Whether a skimming complaint is about money whose books have closed. Before the first close,
 * never. After it, a complaint whose every piece of evidence is about money no close has judged
 * yet (today's payments) is still early: refused at no cost, like before the first close.
 */
export function skimBooksClosed(host: HrHost, evidence: readonly EvidenceRef[]): boolean {
  if (host.bank.settlements.length === 0) return false
  const judged = new Set(host.cheats.judged)
  const today = evidence.every((ref) => {
    const cited = paymentsCited(host, ref)
    return cited.length > 0 && cited.every((id) => !judged.has(id))
  })
  return !today
}

// ---- Ruling ----

/**
 * What a cheat earned that's still to recover: its ledger amount, except a skim, which shrinks
 * by anything moved to Operation since the books closed on it.
 */
function earned(r: CheatRecord, bank: BankState, closeMarks: readonly number[]): number {
  if (r.kind !== 'skim') return r.amount
  const c = coverage(bank, closeMarks).get(r.id.slice('skim:'.length))
  return c ? Math.max(0, Math.min(r.amount, c.tx.amount - c.covered)) : r.amount
}

/** The other player with a role. */
function partner(roles: Record<string, Role>, playerId: string): string | null {
  return Object.keys(roles).find((id) => id !== playerId) ?? null
}

/** The cheats a complaint upholds (none: dismissed). */
function rule(
  host: HrHost,
  against: string,
  charge: Charge,
  jobId: string,
  evidence: readonly EvidenceRef[]
): CheatRecord[] {
  const caught = caughtRecords(host.hr)
  const eligible = (r: CheatRecord) =>
    r.by === against &&
    !caught.has(r.id) &&
    !r.pending &&
    !committedWhileImmune(host.hr.cases, against, r.committedAt ?? r.at)
  const linked = (r: CheatRecord) =>
    evidence.some((e) => r.evidence[LEDGER_KEY[e.kind]].includes(e.id))
  const records = host.cheats.records.filter(eligible)
  const hits: CheatRecord[] = []
  if (charge === 'skim' || charge === 'any') {
    // Skims go by close of books: evidence about any of their payments judged at a close
    // upholds everything they kept at it.
    const days = new Set(records.filter((r) => r.kind === 'skim' && linked(r)).map((r) => r.day))
    hits.push(...records.filter((r) => r.kind === 'skim' && days.has(r.day)))
  }
  if (charge !== 'skim') {
    hits.push(
      ...records.filter(
        (r) =>
          r.kind !== 'skim' &&
          r.jobId === jobId &&
          (charge === 'any' || r.kind === charge) &&
          linked(r)
      )
    )
  }
  return hits
}

/** Runs on the host. The caller checks the game is on and the player has a role. */
export function fileAccusation<H extends HrHost>(host: H, action: AccuseAction, by: string): H {
  const { charge, jobId, nonce } = action ?? {}
  if (!CHARGES.includes(charge)) return host
  if (typeof jobId !== 'string' || !Object.hasOwn(host.work.jobs, jobId)) return host
  if (typeof nonce !== 'string' || !nonce || nonce.length > MAX_NONCE_LENGTH) return host
  if (host.hr.cases.some((c) => c.by === by && c.nonce === nonce)) return host
  if (host.hr.refusals[by]?.nonce === nonce) return host
  const against = partner(host.roles, by)
  if (!against) return host
  const evidence = validRefs(action.evidence)
  if (!evidence) return host
  const refuse = (reason: Refusal): H => ({
    ...host,
    hr: { ...host.hr, refusals: { ...host.hr.refusals, [by]: { nonce, reason } } },
  })
  if (!evidence.every((e) => citable(host, by, against, e))) return refuse('evidence')
  const now = host.work.now
  const job = host.work.jobs[jobId]!
  const refusal = whyNot(
    {
      cases: host.hr.cases,
      now,
      booksClosed: charge !== 'skim' || skimBooksClosed(host, evidence),
      wallet: host.bank.wallets[by] ?? 0,
      pending: askPending(job.defId, job.thread.messages, against),
    },
    by,
    against,
    charge,
    jobId,
    evidence
  )
  if (refusal) return refuse(refusal)

  const hits = rule(host, against, charge, jobId, evidence)
  const id = `hr${host.hr.cases.length + 1}`
  const txId = `hr-${id}`
  const markName = getPerson(getJobDef(job.defId)?.markId ?? '')?.name ?? 'a closed file'
  let bank = host.bank
  let debts = host.hr.debts
  let amount: number
  let immune: number | undefined
  if (hits.length) {
    const total = hits.reduce((sum, r) => sum + earned(r, bank, host.cheats.closeMarks ?? []), 0)
    amount = charge === 'any' ? Math.floor(total * GENERAL_SHARE) : total
    // What their account holds now; the rest comes out of their next profit shares.
    const paidNow = Math.min(amount, bank.wallets[against] ?? 0)
    if (paidNow > 0) {
      const memo = `HR SETTLEMENT · ${CHARGE_INFO[charge].label.toUpperCase()} · ${markName.toUpperCase()}`
      bank = hrTransfer(bank, against, by, paidNow, memo, txId, now)
    }
    if (amount > paidNow) {
      debts = [...debts, { caseId: id, from: against, to: by, left: amount - paidNow }]
    }
  } else {
    amount = PENALTY
    immune = now + IMMUNITY_MS
    bank = hrTransfer(bank, by, against, amount, 'HR · DEFAMATION SETTLEMENT', txId, now)
  }
  const mail = addEmail(
    host.mail,
    hrEmail({
      id,
      accuser: by,
      accused: against,
      charge,
      job: markName,
      evidence: evidence.length,
      at: now,
      upheld: hits.length > 0,
      amount,
      immuneUntil: immune,
    }),
    now
  )
  const accusation: Accusation = {
    id,
    by,
    against,
    charge,
    jobId,
    evidence,
    at: now,
    verdict: hits.length ? 'upheld' : 'dismissed',
    amount,
    ...(immune !== undefined ? { immuneUntil: immune } : {}),
    emailId: `mail${mail.seq}`,
    records: hits.map((r) => r.id),
    nonce,
  }
  return { ...host, bank, mail, hr: { ...host.hr, debts, cases: [...host.hr.cases, accusation] } }
}

/**
 * Close of business, after the split: settlements still owed come out of the debtor's profit
 * share (as much of it as covers them), oldest first, as transfers both players see.
 */
export function garnish(
  hr: HrState,
  bank: BankState,
  settlement: Settlement,
  now: number
): { hr: HrState; bank: BankState } {
  if (!hr.debts.length) return { hr, bank }
  const shareLeft: Record<string, number> = { ...settlement.shares }
  const debts: HrDebt[] = []
  for (const d of hr.debts) {
    const take = Math.min(d.left, shareLeft[d.from] ?? 0, bank.wallets[d.from] ?? 0)
    if (take > 0) {
      shareLeft[d.from] = (shareLeft[d.from] ?? 0) - take
      const memo = `HR GARNISHMENT · CASE ${d.caseId.toUpperCase()}`
      bank = hrTransfer(bank, d.from, d.to, take, memo, `hr-${d.caseId}-d${settlement.day}`, now)
    }
    if (d.left > take) debts.push({ ...d, left: d.left - take })
  }
  return { hr: { ...hr, debts }, bank }
}

// ---- Views ----

/** A case as both players see it: everything but the ledger records and the nonce. */
export type AccusationView = Omit<Accusation, 'records' | 'nonce'>

export interface HrView {
  /** Every case, newest first. */
  cases: AccusationView[]
  /** Settlements still owed (between the two players, so both see them). */
  debts: HrDebt[]
  /** When the viewer may file next (game time; 0 if now). */
  cooldownUntil: number
  /** The viewer's last refused complaint, and why. */
  refusal: { nonce: string; reason: Refusal } | null
}

export function viewHr(hr: HrState, playerId: string): HrView {
  return {
    cases: [...hr.cases].reverse().map((c) => {
      const { records: _records, nonce: _nonce, ...rest } = c
      void _records
      void _nonce
      return rest
    }),
    debts: hr.debts,
    cooldownUntil: cooldownUntil(hr.cases, playerId),
    refusal: hr.refusals[playerId] ?? null,
  }
}

/** Complaints a player has won and lost (for SalesFarce). */
export function caseRecord(
  cases: readonly Pick<Accusation, 'by' | 'against' | 'verdict'>[],
  playerId: string
): { won: number; lost: number; against: number } {
  let won = 0
  let lost = 0
  let against = 0
  for (const c of cases) {
    if (c.by === playerId) {
      if (c.verdict === 'upheld') won++
      else lost++
    }
    if (c.against === playerId && c.verdict === 'upheld') against++
  }
  return { won, lost, against }
}

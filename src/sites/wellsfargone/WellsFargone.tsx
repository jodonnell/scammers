import { useState, type FormEvent } from 'react'
import { EvidenceButton } from '../../components/EvidenceButton'
import {
  ACCOUNT_DIGITS,
  MAX_MEMO_LENGTH,
  MIN_TRANSFER,
  POT_DIGITS,
  type Account,
  type BankView,
  type Settlement,
  type Transaction,
} from '../../game/bank'
import { formatGameStamp, formatGameTime, officeMs } from '../../game/clock'
import { formatAmount, getJobDef } from '../../game/jobs'
import type { PeekEntry } from '../../game/peeks'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import { usePeek } from '../../game/usePeek'
import { useRoute } from '../../router'
import { getPerson } from '../../world'
import { useCommit } from '../commotion/useCommit'
import {
  href,
  wellsFargoneAccountRoute,
  wellsFargoneHomeRoute,
  wellsFargoneTransferRoute,
} from '../links'
import type { SiteInfo } from '../registry'
import '../sites.css'
import { useTabChrome } from '../useTabChrome'
import { Logo } from './Logo'
import { parseDollars } from './money'
import './wellsfargone.css'

// Routes: #/wellsfargone (overview), #/wellsfargone/account/<personal|operation>,
// #/wellsfargone/transfer[/<paymentTxId>].
//
// Everything comes from the player's bank view (state.bank), built on the host: their own
// balance, the pot, and only the transactions that touch one of those. The partner's personal
// account never reaches this page.

/** Wells Fargone: online banking for the operation. */
export function WellsFargone({ site }: { site: SiteInfo }) {
  const route = useRoute()
  const bank = useGameRoom().state.bank
  let page
  let subtitle: string | undefined
  if (route[1] === 'account' && route[2] === 'operation') {
    page = <OperationAccount bank={bank} />
    subtitle = 'Operation'
  } else if (route[1] === 'account' && route[2] === 'personal') {
    page = <PersonalAccount bank={bank} />
    subtitle = 'Personal Checking'
  } else if (route[1] === 'transfer') {
    page = <Transfer key={route[2] ?? ''} bank={bank} paymentTxId={route[2]} />
    subtitle = 'Transfer'
  } else {
    page = <Overview bank={bank} />
    subtitle = 'Accounts'
  }
  useTabChrome(site, subtitle)
  return (
    <div className="site-page wf">
      <TopBar />
      <main className="wf-main">{page}</main>
      <footer className="wf-footer">
        <span>Wells Fargone, N.A. Member FDIC-ish.</span>
        <span>Deposits insured up to an amount we’ll get back to you on.</span>
        <span>Equal Housing Lender of Last Resort.</span>
        <span>© Wells Fargone. Your money, eventually.</span>
      </footer>
    </div>
  )
}

function TopBar() {
  const route = useRoute()
  const tab = route[1] === 'transfer' ? 'transfer' : route[1] === 'account' ? route[2] : 'home'
  const nav = (id: string, label: string, to: string[]) => (
    <a href={href(to)} className={tab === id ? 'wf-nav-on' : undefined}>
      {label}
    </a>
  )
  return (
    <header className="wf-top">
      <div className="wf-top-inner">
        <a className="wf-brand" href={href(wellsFargoneHomeRoute())}>
          <Logo />
          <span>
            <span className="wf-name">WELLS FARGONE</span>
            <span className="wf-motto">We’ll find it eventually.</span>
          </span>
        </a>
        <span className="wf-signed">Signed on · Sign off (unavailable)</span>
      </div>
      <nav className="wf-nav">
        {nav('home', 'Accounts', wellsFargoneHomeRoute())}
        {nav('personal', 'Personal Checking', wellsFargoneAccountRoute('personal'))}
        {nav('operation', 'Operation', wellsFargoneAccountRoute('operation'))}
        {nav('transfer', 'Transfer to Operation', wellsFargoneTransferRoute())}
      </nav>
    </header>
  )
}

// ---- Overview ----

/** The last four digits of this player's personal account (the bank's alerts name accounts by them). */
function useMyDigits(): string {
  const role = useGameRoom().state.myRole
  return role ? ACCOUNT_DIGITS[role] : '0000'
}

function greeting(now: number): string {
  const hour = 9 + Math.floor(officeMs(now) / 3_600_000)
  if (hour % 24 < 12) return 'Good morning'
  if (hour % 24 < 17) return 'Good afternoon'
  return 'Good evening'
}

/**
 * Incoming payments still to move, newest first: not yet covered by deposits naming them, and
 * only while there's money in the account (untagged deposits may have covered them already).
 */
function waitingPayments(bank: BankView): BankView['waiting'] {
  return bank.wallet ? [...bank.waiting].reverse() : []
}

function Overview({ bank }: { bank: BankView }) {
  const { state } = useGameRoom()
  const digits = useMyDigits()
  const waiting = waitingPayments(bank)
  return (
    <>
      <h1 className="wf-hello">{greeting(state.work.now)}.</h1>
      <p className="wf-sub">Here’s where your money is. For now.</p>
      <div className="wf-grid">
        <section className="wf-card" aria-label="Your accounts">
          <h2>Accounts</h2>
          <a className="wf-acct" href={href(wellsFargoneAccountRoute('personal'))}>
            <span>
              <span className="wf-acct-name">Everyday Personal Checking ...{digits}</span>
              <span className="wf-acct-note">Only you can see this account.</span>
            </span>
            <span className="wf-acct-bal" data-testid="wf-wallet">
              {bank.wallet === null ? '—' : formatAmount(bank.wallet)}
            </span>
          </a>
          <a className="wf-acct" href={href(wellsFargoneAccountRoute('operation'))}>
            <span>
              <span className="wf-acct-name">
                Operation (Joint Business Checking) ...{POT_DIGITS}
              </span>
              <span className="wf-acct-note">Shared with your partner.</span>
            </span>
            <span className="wf-acct-bal" data-testid="wf-pot">
              {formatAmount(bank.pot)}
            </span>
          </a>
        </section>
        <Obligations bank={bank} />
      </div>
      {bank.wallet !== null && (
        <section className="wf-card" aria-label="Incoming payments">
          <h2>Incoming payments</h2>
          {waiting.length === 0 && (
            <p className="wf-muted">
              Nothing waiting. When someone pays after you ask, it lands here first. Then move it to
              Operation.
            </p>
          )}
          {waiting.length > 0 && (
            <ul className="wf-incoming">
              {waiting.map(({ tx: t, left }) => (
                <li key={t.id}>
                  <span>
                    <strong>{t.memo}</strong>
                    <span className="wf-muted">
                      {' '}
                      · {formatGameStamp(t.at, state.work.now)} · {formatAmount(t.amount)}
                      {left < t.amount && ` · ${formatAmount(t.amount - left)} moved so far`}
                    </span>
                  </span>
                  <a className="wf-btn" href={href(wellsFargoneTransferRoute(t.id))}>
                    Move to Operation
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {bank.wallet !== null && <PartnerPeek />}
    </>
  )
}

/**
 * A free peek into the partner's personal account (chunk 4.3): what one job has paid into it so
 * far, as of the peek. The skimming check. Both players see who peeked at what, never the amounts
 * unless it's their own account or their own peek.
 */
function PartnerPeek() {
  const { state, players, selfId } = useGameRoom()
  const { peek, busy } = usePeek()
  // The big DM jobs first (where the big money is), then the most recently active.
  const lastAt = (j: (typeof state.work.jobs)[string]) => j.messages.at(-1)?.at ?? j.startedAt
  const isDm = (j: (typeof state.work.jobs)[string]) => getJobDef(j.defId)?.channel !== 'email'
  const jobs = Object.values(state.work.jobs).sort(
    (a, b) => Number(isDm(b)) - Number(isDm(a)) || lastAt(b) - lastAt(a)
  )
  const [jobId, setJobId] = useState('')
  const picked = jobId && state.work.jobs[jobId] ? jobId : (jobs[0]?.id ?? '')
  const { left, log } = state.peeks
  const bankPeeks = log.filter((p): p is Extract<PeekEntry, { tool: 'bank' }> => p.tool === 'bank')
  const mine = bankPeeks.filter((p) => p.by === selfId)
  const intoMine = bankPeeks.filter((p) => p.target === selfId)
  const markOf = (id: string) => {
    const job = state.work.jobs[id]
    return job ? (getPerson(job.markId)?.name ?? 'Unknown') : 'a closed file'
  }
  const partner = Object.keys(state.roles).find((id) => id !== selfId)
  const partnerName = partner ? playerName(players, selfId, partner) : 'your partner'
  return (
    <section className="wf-card wf-peek" aria-label="Peek at your partner’s account">
      <h2>Peek at {partnerName}’s account</h2>
      <p className="wf-muted">
        One free peek shows what a mark has paid into {partnerName}’s personal account so far,
        exactly. It comes out of your {state.peeks.perDay} free peeks a day, and {partnerName} gets
        a note that you looked.{' '}
        <strong>{left === 0 ? 'No free peeks left today.' : `${left} left today.`}</strong>
      </p>
      {partner && jobs.length > 0 && (
        <div className="wf-peek-form">
          <select aria-label="Which mark" value={picked} onChange={(e) => setJobId(e.target.value)}>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {getPerson(j.markId)?.name ?? 'Unknown'} ·{' '}
                {getJobDef(j.defId)?.lead.subject ?? 'Untitled'}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="wf-btn"
            disabled={busy || left === 0 || !picked}
            onClick={() => peek({ tool: 'bank', jobId: picked })}
          >
            Peek
          </button>
        </div>
      )}
      {mine.length > 0 && (
        <ul className="wf-peeks" aria-label="Your peeks">
          {mine.map((p) => (
            <li key={p.id ?? p.at}>
              {p.id && (
                <EvidenceButton evidence={{ kind: 'peek', id: p.id }} className="wf-evidence" />
              )}
              <span className="wf-muted">
                {formatGameStamp(p.at, state.work.now)} · {markOf(p.jobId)} → {partnerName}:
              </span>{' '}
              {p.found && p.found.length > 0 ? (
                p.found.map((f, i) => (
                  <span key={i} className="wf-peek-row">
                    {formatAmount(f.amount)} <span className="wf-muted">({f.memo})</span>
                  </span>
                ))
              ) : (
                <span>nothing from this one.</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {intoMine.length > 0 && (
        <ul className="wf-peeks" aria-label="Peeks at your account">
          {intoMine.map((p) => (
            <li key={p.id ?? p.at}>
              <span className="wf-muted">{formatGameStamp(p.at, state.work.now)} ·</span>{' '}
              {playerName(players, selfId, p.by)} peeked at what {markOf(p.jobId)} paid into your
              account.
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Obligations({ bank }: { bank: BankView }) {
  const owed = bank.quota + bank.debt
  const pct = Math.min(100, Math.round((bank.pot / owed) * 100))
  const last = bank.settlements.at(-1)
  return (
    <section className="wf-card" aria-label="Scheduled payments">
      <h2>Scheduled payments</h2>
      {bank.closesAt !== null ? (
        <>
          <p>
            <strong>{formatAmount(owed)}</strong> to THE BROKER from Operation at{' '}
            {formatGameTime(bank.closesAt)}
            {bank.debt > 0 && ` (includes ${formatAmount(bank.debt)} past due)`}.
          </p>
          <div
            className="wf-meter"
            role="meter"
            aria-label="Operation balance toward today’s payment"
            aria-valuemin={0}
            aria-valuemax={owed}
            aria-valuenow={Math.min(bank.pot, owed)}
          >
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className="wf-muted">
            {bank.pot >= owed
              ? `Covered, with ${formatAmount(bank.pot - owed)} to spare.`
              : `Operation is ${formatAmount(owed - bank.pot)} short.`}{' '}
            At close of business the Broker takes his cut and whatever’s left in Operation splits
            50/50 into your personal accounts.
          </p>
        </>
      ) : (
        <p className="wf-muted">Nothing scheduled. Enjoy it. It won’t last.</p>
      )}
      {last && <SettlementLine s={last} />}
    </section>
  )
}

function SettlementLine({ s }: { s: Settlement }) {
  const { selfId } = useGameRoom()
  const mine = selfId ? s.shares[selfId] : undefined
  return (
    <p className="wf-settled">
      Day {s.day} closed at {formatGameTime(s.at)}: {formatAmount(s.paid)} to the Broker
      {s.shortfall > 0 && `, ${formatAmount(s.shortfall)} short`}
      {mine !== undefined && `, ${formatAmount(mine)} to your account`}
      {s.kept > 0 && `, ${formatAmount(s.kept)} left in Operation`}.
    </p>
  )
}

// ---- Account histories ----

function useAccountLabel() {
  const { players, selfId } = useGameRoom()
  return (a: Account): string => {
    switch (a.kind) {
      case 'pot':
        return `Operation ...${POT_DIGITS}`
      case 'broker':
        return 'THE BROKER'
      case 'outside':
        return a.name.toUpperCase()
      case 'mark':
        return (getPerson(a.personId)?.name ?? 'Unknown').toUpperCase()
      case 'wallet': {
        const who = playerName(players, selfId, a.playerId)
        return who === 'you' ? 'your personal account' : `${who}’s personal account`
      }
    }
  }
}

function PersonalAccount({ bank }: { bank: BankView }) {
  const { selfId } = useGameRoom()
  const digits = useMyDigits()
  if (bank.wallet === null) {
    return <p className="wf-muted">You don’t have an account with us. Lucky you.</p>
  }
  const mine = (a: Account) => a.kind === 'wallet' && a.playerId === selfId
  const rows = bank.transactions.filter((t) => mine(t.from) || mine(t.to))
  return (
    <section className="wf-card">
      <AccountHead
        name={`Everyday Personal Checking ...${digits}`}
        note="Only you can see this account. When you move money to Operation, your partner sees the amount, who it’s for and the memo. Alerts about big deposits go to the shared inbox, though: the Broker set it up that way."
        balance={bank.wallet}
      />
      <Ledger
        rows={rows}
        sign={(t) => (mine(t.to) ? 1 : -1)}
        movable={new Set(waitingPayments(bank).map((w) => w.tx.id))}
        older={bank.olderTransactions}
      />
    </section>
  )
}

function OperationAccount({ bank }: { bank: BankView }) {
  const rows = bank.transactions.filter((t) => t.from.kind === 'pot' || t.to.kind === 'pot')
  return (
    <>
      <section className="wf-card">
        <AccountHead
          name={`Operation (Joint Business Checking) ...${POT_DIGITS}`}
          note="Shared with your partner. Both of you see every dollar in and out."
          balance={bank.pot}
        />
        <Ledger
          rows={rows}
          sign={(t) => (t.to.kind === 'pot' ? 1 : -1)}
          older={bank.olderTransactions}
        />
      </section>
      {bank.settlements.length > 0 && (
        <section className="wf-card" aria-label="Statements">
          <h2>Close-of-business statements</h2>
          {bank.settlements.map((s) => (
            <SettlementLine key={s.day} s={s} />
          ))}
        </section>
      )}
    </>
  )
}

function AccountHead({ name, note, balance }: { name: string; note: string; balance: number }) {
  return (
    <div className="wf-acct-head">
      <div>
        <h1>{name}</h1>
        <p className="wf-muted">{note}</p>
      </div>
      <div className="wf-avail">
        <span className="wf-muted">Available balance</span>
        <strong data-testid="wf-balance">{formatAmount(balance)}</strong>
      </div>
    </div>
  )
}

function describe(t: Transaction, label: (a: Account) => string, outgoing: boolean): string {
  switch (t.kind) {
    case 'payment':
      return t.memo
    case 'deposit':
      return outgoing ? `Transfer to ${label(t.to)}` : `Transfer from ${label(t.from)}`
    case 'quota':
      return `Scheduled payment to THE BROKER`
    case 'split':
      return `Profit share to ${label(t.to)}`
    case 'sale':
      return t.memo
    case 'hr':
      return outgoing ? `HR ruling: paid to ${label(t.to)}` : `HR ruling: from ${label(t.from)}`
  }
}

/** Payments and sales already use their memo as the description. */
function memoShown(t: Transaction): boolean {
  return t.kind !== 'payment' && t.kind !== 'sale'
}

function Ledger({
  rows,
  sign,
  movable,
  older,
}: {
  rows: Transaction[]
  sign: (t: Transaction) => 1 | -1
  /** Incoming payments that can still be moved to Operation (personal account only). */
  movable?: Set<string>
  /** Older transactions the bank didn't send. */
  older: number
}) {
  const label = useAccountLabel()
  const { state, selfId } = useGameRoom()
  if (!rows.length) {
    return <p className="wf-muted wf-empty">No transactions yet. The money is out there.</p>
  }
  return (
    <table className="wf-ledger">
      <thead>
        <tr>
          <th>Time</th>
          <th>Description</th>
          <th className="wf-num">Amount</th>
        </tr>
      </thead>
      <tbody>
        {[...rows].reverse().map((t) => {
          const s = sign(t)
          const job = t.jobId ? state.work.jobs[t.jobId] : undefined
          const forMark = t.kind === 'deposit' && job ? getPerson(job.markId)?.name : undefined
          return (
            <tr key={t.id}>
              <td className="wf-when">{formatGameStamp(t.at, state.work.now)}</td>
              <td>
                <div>{describe(t, label, s < 0)}</div>
                {(memoShown(t) && t.memo) || forMark ? (
                  <div className="wf-memo">
                    {forMark && `For: ${forMark}`}
                    {forMark && memoShown(t) && t.memo && ' · '}
                    {memoShown(t) && t.memo && `Memo: ${t.memo}`}
                  </div>
                ) : null}
                {t.kind === 'deposit' && t.by && t.by !== selfId && (
                  <EvidenceButton evidence={{ kind: 'tx', id: t.id }} className="wf-evidence" />
                )}
                {movable?.has(t.id) && (
                  <a className="wf-row-link" href={href(wellsFargoneTransferRoute(t.id))}>
                    Move to Operation
                  </a>
                )}
              </td>
              <td className={`wf-num ${s > 0 ? 'wf-in' : 'wf-out'}`}>
                {s > 0 ? '+' : '−'}
                {formatAmount(t.amount)}
              </td>
            </tr>
          )
        })}
      </tbody>
      {older > 0 && (
        <tfoot>
          <tr>
            <td colSpan={3} className="wf-muted">
              Older transactions are archived. Statements available by fax.
            </td>
          </tr>
        </tfoot>
      )}
    </table>
  )
}

// ---- Transfer ----

function newNonce(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function Transfer({ bank, paymentTxId }: { bank: BankView; paymentTxId?: string }) {
  const { dispatch, state } = useGameRoom()
  const digits = useMyDigits()
  const waiting = waitingPayments(bank)
  const leftOf = (id: string) => waiting.find((w) => w.tx.id === id)?.left
  const prefill = (id: string) => {
    const left = leftOf(id)
    const n = left === undefined ? 0 : Math.min(left, bank.wallet ?? 0)
    return n > 0 ? String(n) : ''
  }
  const preset = paymentTxId && leftOf(paymentTxId) !== undefined ? paymentTxId : ''
  const [ref, setRef] = useState(preset)
  const [amount, setAmount] = useState(() => (preset ? prefill(preset) : ''))
  const [memo, setMemo] = useState('')
  const [error, setError] = useState<string | null>(null)
  // The transfer in flight (its nonce), and the last one that went through.
  const [sentNonce, setSentNonce] = useState('')
  const [doneNonce, setDoneNonce] = useState('')
  const done = doneNonce ? bank.transactions.find((t) => t.nonce === doneNonce) : undefined
  const commit = useCommit<string>(
    (nonce) => bank.transactions.some((t) => t.nonce === nonce),
    () => {
      setDoneNonce(sentNonce)
      setAmount('')
      setMemo('')
      setRef('')
    }
  )

  if (bank.wallet === null) {
    return <p className="wf-muted">You don’t have an account with us. Lucky you.</p>
  }
  const wallet = bank.wallet

  const pick = (id: string) => {
    setRef(id)
    if (id) setAmount(prefill(id))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (commit.busy) return
    const n = parseDollars(amount)
    if (n === null || n <= 0) return setError('Enter an amount in whole dollars.')
    if (n > wallet) return setError(`You only have ${formatAmount(wallet)}.`)
    if (n < MIN_TRANSFER && n !== wallet) {
      return setError(`The minimum transfer is ${formatAmount(MIN_TRANSFER)}. We have overheads.`)
    }
    const left = ref ? leftOf(ref) : undefined
    if (left !== undefined && n > left) {
      return setError(`Only ${formatAmount(left)} of that payment is left to move.`)
    }
    if (memo.trim().length > MAX_MEMO_LENGTH) return setError('That memo is too long.')
    setError(null)
    setDoneNonce('')
    const nonce = newNonce()
    setSentNonce(nonce)
    commit.start(nonce)
    dispatch({
      type: 'deposit',
      amount: n,
      nonce,
      ...(memo.trim() ? { memo: memo.trim() } : {}),
      ...(ref ? { ref } : {}),
    })
  }

  const markName = (t: Transaction) =>
    getPerson(t.from.kind === 'mark' ? t.from.personId : '')?.name ?? t.memo

  return (
    <section className="wf-card wf-transfer">
      <h1>Transfer to Operation</h1>
      <p className="wf-muted">
        Move money from your personal account to the shared Operation account. Your partner sees the
        amount, who it’s for and the memo. Transfers are final. Like most of your decisions.
      </p>
      {done && (
        <p className="wf-ok" role="status">
          Done. {formatAmount(done.amount)} is in Operation. Confirmation #{done.id.toUpperCase()}.
          Somewhere, a compliance officer sighs.
        </p>
      )}
      <form onSubmit={submit}>
        <label>
          <span>From</span>
          <input
            readOnly
            value={`Everyday Personal Checking ...${digits} (${formatAmount(wallet)})`}
          />
        </label>
        <label>
          <span>To</span>
          <input readOnly value={`Operation (Joint Business Checking) ...${POT_DIGITS}`} />
        </label>
        <label>
          <span>For (optional)</span>
          <select value={ref} onChange={(e) => pick(e.target.value)}>
            <option value="">Nothing in particular</option>
            {waiting.map(({ tx: t, left }) => (
              <option key={t.id} value={t.id}>
                {markName(t)} · {formatAmount(t.amount)} at {formatGameStamp(t.at, state.work.now)}
                {left < t.amount ? ` (${formatAmount(left)} left)` : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Amount</span>
          <input
            inputMode="numeric"
            placeholder="$0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-label="Amount"
          />
        </label>
        <label>
          <span>Memo (optional)</span>
          <input
            value={memo}
            maxLength={MAX_MEMO_LENGTH}
            placeholder="e.g. Doreen, all of it, I swear"
            onChange={(e) => setMemo(e.target.value)}
            aria-label="Memo"
          />
        </label>
        {error && (
          <p className="wf-error" role="alert">
            {error}
          </p>
        )}
        {commit.failed && (
          <p className="wf-error" role="alert">
            That didn’t go through. Check your balance and try again.
          </p>
        )}
        <button className="wf-btn" type="submit" disabled={commit.busy || wallet <= 0}>
          {commit.busy ? 'Processing…' : 'Transfer now'}
        </button>
      </form>
      {bank.closesAt !== null && (
        <p className="wf-muted wf-fine">
          Operation pays THE BROKER {formatAmount(bank.quota + bank.debt)} at{' '}
          {formatGameTime(bank.closesAt)}. Anything left after that splits 50/50.
        </p>
      )}
    </section>
  )
}

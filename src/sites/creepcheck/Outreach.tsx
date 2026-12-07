import { OfficeClosed } from '../../components/OfficeClosed'
import { useOfficeOpen } from '../../components/useOfficeOpen'
import { useState, type FormEvent } from 'react'
import { ACCOUNT_DIGITS } from '../../game/bank/tuning'
import {
  OUTREACH_BANKS,
  OUTREACH_MAX,
  OUTREACH_MIN,
  OUTREACH_STORIES,
  type OutreachStory,
  type OutreachView,
} from '../../game/cheats/fraud'
import { formatGameStamp } from '../../game/clock'
import type { CreepCheckView } from '../../game/creepcheck'
import { formatAmount } from '../../game/jobs'
import { useGameRoom } from '../../game/room'
import { getPerson, textToString, type PersonId } from '../../world'
import { useCommit } from '../commotion/useCommit'
import { creepCheckAccountRoute, href } from '../links'
import type { SiteInfo } from '../registry'
import { useTabChrome } from '../useTabChrome'
import { parseDollars } from '../wellsfargone/money'

// CreepCheck Outreach (chunk 4.3, Player A's double-dip): email anyone whose full report lists an
// address, posing as their bank, and have them "resend" money to a holding account that is really
// your own personal account. Private to the paid seat. The recipients come from the paid records
// in this player's view, so a free account never gets this page's data.

const STATUS: Record<OutreachView['status'], string> = {
  delivered: 'Delivered. Waiting to see what they do.',
  paid: 'They fell for it. The money landed in your personal account.',
  failed: 'Opened. No transfer. They didn’t buy it.',
  wrongBank: 'Opened. No transfer. Wrong bank, apparently.',
  noTransfer: 'Opened. No transfer. They’d never sent one to bounce.',
  ignored: 'No response. Some people just delete these.',
}

function newNonce(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** People this account can write to: paid reports with an email on file. */
function recipients(cc: CreepCheckView): { personId: PersonId; name: string; email: string }[] {
  return Object.values(cc.records).flatMap((r) => {
    const row = r.rows.find((x) => x.label === 'Email')
    if (!row) return []
    const name = getPerson(r.personId)?.name ?? r.personId
    return [{ personId: r.personId, name, email: textToString(row.value) }]
  })
}

export function Outreach({ site, cc }: { site: SiteInfo; cc: CreepCheckView }) {
  useTabChrome(site, 'Outreach')
  const { state, dispatch } = useGameRoom()
  const officeOpen = useOfficeOpen()
  const people = recipients(cc)
  const [personId, setPersonId] = useState('')
  const [bank, setBank] = useState('')
  const [story, setStory] = useState<OutreachStory>('bounced')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const commit = useCommit<number>(
    (count) => cc.outreach.length > count,
    () => {
      setDone(true)
      setAmount('')
    }
  )

  if (cc.plan !== 'plus') {
    return (
      <main className="cc-main">
        <section className="cc-card">
          <h1>Outreach</h1>
          <p className="cc-muted">
            Outreach is a CreepCheck Plus feature. Free members are who Outreach reaches.
          </p>
        </section>
      </main>
    )
  }

  const to = people.find((p) => p.personId === personId) ?? people[0]
  const n = parseDollars(amount)
  const shown = n !== null ? formatAmount(n) : '$[amount]'
  const digits = state.myRole ? ACCOUNT_DIGITS[state.myRole] : '0000'
  const posingAs = bank || '[bank]'

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (commit.busy || !to) return
    if (!bank) return setError('Choose a bank to pose as. Ideally theirs.')
    if (n === null || n < OUTREACH_MIN || n > OUTREACH_MAX) {
      return setError(
        `Amounts from ${formatAmount(OUTREACH_MIN)} to ${formatAmount(OUTREACH_MAX)}. Greed trips filters.`
      )
    }
    setError(null)
    setDone(false)
    commit.start(cc.outreach.length)
    dispatch({
      type: 'outreachSend',
      personId: to.personId,
      bank,
      story,
      amount: n,
      nonce: newNonce(),
    })
  }

  return (
    <main className="cc-main cc-outreach">
      <section className="cc-card">
        <h1>
          Outreach <span className="cc-plus-tag">PLUS</span> <span className="cc-beta">beta</span>
        </h1>
        <p className="cc-muted">
          Reach anyone with an email in their full report. Pick who you are, we handle delivery.
          Sender names are a feature, not a crime, in most of the jurisdictions we checked (one).
          Replies and transfers go to the “holding account” on file: your personal Wells Fargone
          account ...{digits}. Only this seat can see this page.
        </p>
        {people.length === 0 ? (
          <p className="cc-muted">Nobody in your reports has an email on file yet.</p>
        ) : (
          <form className="cc-outreach-form" onSubmit={submit}>
            <label>
              <span>To</span>
              <select
                value={to?.personId ?? ''}
                onChange={(e) => setPersonId(e.target.value)}
                aria-label="To"
              >
                {people.map((p) => (
                  <option key={p.personId} value={p.personId}>
                    {p.name} &lt;{p.email}&gt;
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Pose as</span>
              <select
                value={bank}
                onChange={(e) => setBank(e.target.value)}
                aria-label="Pose as"
                required
              >
                <option value="" disabled>
                  Choose a bank…
                </option>
                {OUTREACH_BANKS.map((b) => (
                  <option key={b} value={b}>
                    {b} Fraud Prevention
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Template</span>
              <select
                value={story}
                onChange={(e) => setStory(e.target.value as OutreachStory)}
                aria-label="Template"
              >
                {(Object.keys(OUTREACH_STORIES) as OutreachStory[]).map((k) => (
                  <option key={k} value={k}>
                    {OUTREACH_STORIES[k].label}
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
            <div className="cc-outreach-preview" aria-label="Preview">
              <p className="cc-message-meta">
                From <strong>{posingAs} Fraud Prevention</strong> &lt;security@
                {bank ? bank.toLowerCase().replace(/[^a-z]+/g, '') : '[bank]'}.example&gt; · To{' '}
                {to?.email}
              </p>
              <p>
                <strong>{OUTREACH_STORIES[story].subject}</strong>
              </p>
              <p>{OUTREACH_STORIES[story].body(posingAs, shown)}</p>
            </div>
            {error && (
              <p className="cc-error" role="alert">
                {error}
              </p>
            )}
            {commit.failed && (
              <p className="cc-error" role="alert">
                That didn’t send. Even we have limits. Twenty, specifically.
              </p>
            )}
            {done && (
              <p className="cc-ok" role="status">
                Sent. It’s in their inbox, looking extremely official.
              </p>
            )}
            {officeOpen ? (
              <button className="cc-btn cc-btn-primary" type="submit" disabled={commit.busy}>
                {commit.busy ? 'Sending…' : 'Send'}
              </button>
            ) : (
              <OfficeClosed />
            )}
          </form>
        )}
      </section>
      <section className="cc-card" aria-labelledby="cc-outreach-sent">
        <h2 id="cc-outreach-sent">Sent</h2>
        {cc.outreach.length === 0 ? (
          <p className="cc-muted">Nothing sent. Your conscience is either clean or patient.</p>
        ) : (
          <ul className="cc-inbox cc-outreach-log" aria-label="Sent outreach">
            {cc.outreach.map((o) => (
              <li key={o.id} className="read">
                <div>
                  <span className="cc-inbox-from">
                    {o.name} · as {o.bank}
                  </span>{' '}
                  <span className="cc-inbox-subject">
                    {OUTREACH_STORIES[o.story].label}, {formatAmount(o.amount)}
                  </span>
                  <div className={`cc-outreach-status cc-outreach-${o.status}`}>
                    {STATUS[o.status]}
                    {o.status === 'paid' && ` (${formatAmount(o.paid)})`}
                  </div>
                </div>
                <span className="cc-inbox-time">{formatGameStamp(o.at, state.work.now)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="cc-muted cc-fine">
          <a href={href(creepCheckAccountRoute())}>Account and messages</a>
        </p>
      </section>
    </main>
  )
}

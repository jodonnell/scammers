import { OfficeClosed } from '../../components/OfficeClosed'
import { useOfficeOpen } from '../../components/useOfficeOpen'
import { useEffect, useState, type FormEvent } from 'react'
import { FactText } from '../../components/FactText'
import { formatGameStamp } from '../../game/clock'
import type { CreepCheckView, PaidRecordView, TipMessageView } from '../../game/creepcheck'
import { lockedRowKeys } from '../../game/creepcheck/records'
import { PEEKS_PER_DAY, type PeekEntry } from '../../game/peeks'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import { usePeek } from '../../game/usePeek'
import { useRoute } from '../../router'
import {
  creepCheckFreeRecord,
  getPerson,
  textToString,
  type CreepCheckRecordPage,
} from '../../world'
import {
  creepCheckAccountRoute,
  creepCheckHomeRoute,
  creepCheckMessageRoute,
  creepCheckOutreachRoute,
  creepCheckPersonRoute,
  creepCheckSearchRoute,
  href,
} from '../links'
import type { SiteInfo } from '../registry'
import '../sites.css'
import { useTabChrome } from '../useTabChrome'
import './creepcheck.css'
import { Outreach } from './Outreach'
import { searchPeople } from './search'

// Routes: #/creepcheck (search), #/creepcheck/search/<name>[/<city>],
// #/creepcheck/people/<personId>, #/creepcheck/account[/messages/<id>], #/creepcheck/outreach.
//
// Free records are public world data. Paid rows and the account's messages come only from the
// player's view (state.creepcheck), which the host fills in for the paid account alone.

/** CreepCheck: a people-search site. Free teasers for everyone, full reports on the paid plan. */
export function CreepCheck({ site }: { site: SiteInfo }) {
  const route = useRoute()
  const cc = useGameRoom().state.creepcheck
  let page
  if (route[1] === 'search' && route[2]?.trim())
    page = <Results site={site} cc={cc} name={route[2]} city={route[3] ?? ''} />
  else if (route[1] === 'people' && route[2])
    page = <Report site={site} cc={cc} personId={route[2]} />
  else if (route[1] === 'account')
    page = (
      <Account site={site} cc={cc} messageId={route[2] === 'messages' ? route[3] : undefined} />
    )
  else if (route[1] === 'outreach') page = <Outreach site={site} cc={cc} />
  else page = <Home site={site} />
  return (
    <div className="site-page cc">
      <TopBar cc={cc} />
      {cc.plan === 'free' && <UpsellBar />}
      {page}
      <footer className="cc-footer">
        <span>CreepCheck is not a consumer reporting agency, a person, or ashamed.</span>
        <span>Opt out (form currently unavailable)</span>
        <span>Terms</span>
      </footer>
    </div>
  )
}

function TopBar({ cc }: { cc: CreepCheckView }) {
  const unread = cc.messages.filter((m) => !m.read).length
  return (
    <header className="cc-topbar">
      <a className="cc-brand" href={href(creepCheckHomeRoute())}>
        <span className="cc-logo-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <circle cx="10" cy="10" r="2.4" fill="currentColor" />
            <path
              d="M15 15l5.5 5.5"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
        </span>
        CreepCheck
      </a>
      <nav className="cc-nav" aria-label="CreepCheck">
        <a href={href(creepCheckHomeRoute())}>People search</a>
        {cc.plan === 'plus' && <a href={href(creepCheckOutreachRoute())}>Outreach</a>}
        {cc.plan === 'plus' ? (
          <a href={href(creepCheckAccountRoute())}>
            Messages
            {unread > 0 && (
              <span className="cc-badge" aria-label={`${unread} unread`}>
                {unread}
              </span>
            )}
          </a>
        ) : (
          <a href={href(creepCheckAccountRoute())}>Upgrade</a>
        )}
        <a
          className={`cc-plan cc-plan-${cc.plan}`}
          href={href(creepCheckAccountRoute())}
          aria-label={cc.plan === 'plus' ? 'Account: CreepCheck Plus' : 'Account: Free plan'}
        >
          {cc.plan === 'plus' ? '★ CreepCheck Plus' : 'Free plan'}
        </a>
      </nav>
    </header>
  )
}

function UpsellBar() {
  return (
    <div className="cc-upsell" role="note">
      <strong>Limited-time offer:</strong> unlock addresses, relatives, salaries and court records
      with <strong>CreepCheck Plus</strong>.{' '}
      <a href={href(creepCheckAccountRoute())}>Upgrade now</a>
    </div>
  )
}

function SearchForm({ name: initialName = '', city: initialCity = '' }) {
  const [name, setName] = useState(initialName)
  const [city, setCity] = useState(initialCity)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (n) window.location.hash = href(creepCheckSearchRoute(n, city.trim()))
  }
  return (
    <form className="cc-search" role="search" onSubmit={submit}>
      <label>
        <span>Name</span>
        <input
          type="search"
          placeholder="First and last name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
        />
      </label>
      <label>
        <span>City</span>
        <input
          type="search"
          placeholder="City (optional)"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          maxLength={60}
        />
      </label>
      <button type="submit" className="cc-btn cc-btn-primary">
        Search records
      </button>
    </form>
  )
}

function Home({ site }: { site: SiteInfo }) {
  useTabChrome(site, 'Instant Public Records')
  return (
    <main className="cc-main cc-home">
      <p className="cc-kicker">Instant Public Records!</p>
      <h1>Find anyone. Feel weird about it.</h1>
      <p className="cc-sub">
        Addresses, relatives, salaries, court records and more, from 2,891,004,117 records and zero
        consent forms.
      </p>
      <SearchForm />
      <ul className="cc-trust" aria-label="Why CreepCheck">
        <li>
          <strong>100% legal-ish.</strong> We checked with a guy.
        </li>
        <li>
          <strong>Totally anonymous.</strong> They’ll never know you looked. We will, though.
        </li>
        <li>
          <strong>Updated daily.</strong> Mostly from people’s own posts. You’d be amazed.
        </li>
      </ul>
      <p className="cc-trending">
        Trending searches: <span>your ex</span> · <span>your landlord</span> ·{' '}
        <span>that one coworker</span> · <span>yourself (don’t)</span>
      </p>
    </main>
  )
}

/** A free record's row value, by label ("Age", "Lives in", ...). */
function freeRow(record: CreepCheckRecordPage, label: string) {
  return record.rows.find((r) => r.label === label)?.value
}

function recordName(record: CreepCheckRecordPage): string {
  const row = freeRow(record, 'Name')
  return row ? textToString(row) : (getPerson(record.personId)?.name ?? 'Unknown')
}

function Results({
  site,
  cc,
  name,
  city,
}: {
  site: SiteInfo
  cc: CreepCheckView
  name: string
  city: string
}) {
  useTabChrome(site, name)
  const hits = searchPeople(name, city)
  return (
    <main className="cc-main">
      <SearchForm key={`${name}/${city}`} name={name} city={city} />
      <h1 className="cc-results-title">
        {hits.length
          ? `We found ${hits.length} ${hits.length === 1 ? 'person' : 'people'} matching “${name}”${city ? ` in ${city}` : ''}`
          : `No records for “${name}”${city ? ` in ${city}` : ''}`}
      </h1>
      {!hits.length && (
        <p className="cc-empty">
          That’s never happened before. Check the spelling, or try without a city. If they really
          aren’t here, they might be a ghost. (Ghost reports coming soon.)
        </p>
      )}
      <ul className="cc-results" aria-label="Search results">
        {hits.map(({ record }) => {
          const full = Boolean(cc.records[record.personId])
          const age = freeRow(record, 'Age')
          const where = freeRow(record, 'Lives in')
          const relatives = freeRow(record, 'Relatives')
          return (
            <li key={record.id} className="cc-result">
              <div className="cc-result-avatar" aria-hidden="true">
                {initials(recordName(record))}
              </div>
              <div className="cc-result-body">
                <a className="cc-result-name" href={href(creepCheckPersonRoute(record.personId))}>
                  {recordName(record)}
                </a>
                <p className="cc-result-meta">
                  {age && (
                    <>
                      Age <FactText text={age} />
                    </>
                  )}
                  {where && (
                    <>
                      {' · '}
                      <FactText text={where} />
                    </>
                  )}
                  {relatives && (
                    <>
                      {' · '}
                      <FactText text={relatives} />
                    </>
                  )}
                </p>
              </div>
              <span
                className={`cc-chip ${cc.plan === 'plus' && full ? 'cc-chip-full' : 'cc-chip-locked'}`}
              >
                {cc.plan === 'plus'
                  ? full
                    ? 'Full report ready'
                    : 'Basic record only'
                  : 'Full report locked'}
              </span>
              <a className="cc-btn" href={href(creepCheckPersonRoute(record.personId))}>
                View report
              </a>
            </li>
          )
        })}
      </ul>
    </main>
  )
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter((p) => /^[A-Za-z]/.test(p) && !p.endsWith('.'))
  return ((parts[0]?.[0] ?? '') + (parts.at(-1)?.[0] ?? '')).toUpperCase() || '?'
}

function Report({ site, cc, personId }: { site: SiteInfo; cc: CreepCheckView; personId: string }) {
  const record = creepCheckFreeRecord(personId)
  const name = record ? recordName(record) : 'Record not found'
  useTabChrome(site, name)
  if (!record) {
    return (
      <main className="cc-main">
        <section className="cc-card cc-missing">
          <h1>No record found</h1>
          <p>Either this person doesn’t exist, or they paid us. Both are rare.</p>
          <a href={href(creepCheckHomeRoute())}>New search</a>
        </section>
      </main>
    )
  }
  const paid = cc.records[personId]
  return (
    <main className="cc-main cc-report">
      <section className="cc-card cc-report-head">
        <div className="cc-result-avatar cc-avatar-lg" aria-hidden="true">
          {initials(name)}
        </div>
        <div>
          <h1>{name}</h1>
          <p className="cc-muted">
            Report generated just now. They have not been notified. Probably.
          </p>
        </div>
      </section>

      <section className="cc-card" aria-labelledby="cc-basic">
        <h2 id="cc-basic">Basic record</h2>
        <dl className="cc-rows">
          {record.rows.map((row) => (
            <div key={row.label} className="cc-row">
              <dt>{row.label}</dt>
              <dd>
                <FactText text={row.value} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="cc-card cc-premium" aria-labelledby="cc-full">
        <h2 id="cc-full">
          Full report <span className="cc-plus-tag">PLUS</span>
        </h2>
        {cc.plan === 'plus' && paid && <PaidRows record={paid} />}
        {cc.plan === 'plus' && !paid && (
          <p className="cc-muted">
            We dug. There’s nothing else on file. This person is either very careful or very boring.
          </p>
        )}
        {cc.plan === 'free' && (
          <LockedRows personId={personId} labels={record.locked ?? []} paid={paid} />
        )}
      </section>
    </main>
  )
}

function PaidRows({ record }: { record: PaidRecordView }) {
  return (
    <dl className="cc-rows" aria-label="Full report">
      {record.rows.map((row) => (
        <div key={row.key} className="cc-row">
          <dt>{row.label}</dt>
          <dd>
            <FactText text={row.value} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

// Placeholder shapes for locked rows. Fixed, never derived from real values (not even their length).
const BLUR = ['████ ██ ███████ ██', '███████ ████', '█████ ███ · ██████', '$███k–$███k']

/**
 * The free plan's locked teaser rows. Each one has a free peek (Player B's daily peeks into the
 * partner's paid seat): spending one reveals that row for this player only, from their view.
 */
function LockedRows({
  personId,
  labels,
  paid,
}: {
  personId: string
  labels: readonly string[]
  paid: PaidRecordView | undefined
}) {
  const { state, selfId } = useGameRoom()
  const { peek, busy } = usePeek()
  const [asked, setAsked] = useState(false)
  const { left, into } = state.peeks
  const canPeek = into === 'creepcheck' && state.phase === 'playing'
  const peeked = (label: string) =>
    state.peeks.log.some(
      (p) =>
        p.tool === 'creepcheck' && p.by === selfId && p.personId === personId && p.field === label
    )
  const stillLocked = labels.filter((l) => !peeked(l)).length
  return (
    <>
      <ul className="cc-locked" aria-label="Locked records">
        {labels.map((label, i) => {
          if (peeked(label)) {
            const keys = lockedRowKeys(label)
            const rows = paid?.rows.filter((r) => keys.includes(r.key)) ?? []
            return (
              <li key={label} className="cc-row cc-row-peeked">
                <span className="cc-locked-label">{label}</span>
                <span className="cc-peeked-value">
                  {rows.length ? (
                    rows.map((row) => (
                      <span key={row.key} className="cc-peeked-line">
                        {rows.length > 1 || !label.startsWith(row.label) ? (
                          <small>{row.label}: </small>
                        ) : null}
                        <FactText text={row.value} />
                      </span>
                    ))
                  ) : (
                    <span className="cc-muted">
                      Nothing on file. You paid a peek to learn that.
                    </span>
                  )}
                </span>
                <span className="cc-peek-tag">Peeked</span>
              </li>
            )
          }
          return (
            <li key={label} className="cc-row cc-row-locked">
              <span className="cc-locked-label">{label}</span>
              <span className="cc-blur" aria-hidden="true">
                {BLUR[i % BLUR.length]}
              </span>
              {canPeek ? (
                <button
                  type="button"
                  className="cc-btn cc-btn-peek"
                  disabled={left <= 0 || busy}
                  onClick={() => peek({ tool: 'creepcheck', personId, field: label })}
                  aria-label={`Peek at ${label} (free)`}
                >
                  Peek (free)
                </button>
              ) : (
                <span className="cc-lock">Locked</span>
              )}
            </li>
          )
        })}
      </ul>
      {canPeek && (
        <p className="cc-peeks-left">
          <PeeksLeft left={left} />{' '}
          <span className="cc-muted">
            A peek uses your partner’s seat for one row. They’ll see that you looked.
          </span>
        </p>
      )}
      <div className="cc-unlock">
        <p>
          <strong>{stillLocked} premium records</strong> may be available for this person. Unlock
          them all with CreepCheck Plus.
        </p>
        <button type="button" className="cc-btn cc-btn-primary" onClick={() => setAsked(true)}>
          Upgrade to CreepCheck Plus
        </button>
        {asked && <UpgradeNote />}
      </div>
    </>
  )
}

function PeeksLeft({ left }: { left: number }) {
  return (
    <strong>
      {left === 0
        ? 'No free peeks left today.'
        : `${left} free ${left === 1 ? 'peek' : 'peeks'} left today.`}
    </strong>
  )
}

/** "Chief peeked at Derek J. Pollard’s Salary estimate". */
function PeekLine({
  entry,
  who,
}: {
  entry: Extract<PeekEntry, { tool: 'creepcheck' }>
  who: string
}) {
  const record = creepCheckFreeRecord(entry.personId)
  const name = record ? recordName(record) : entry.personId
  return (
    <span>
      <span className="cc-peeklog-who">{who === 'you' ? 'You' : who}</span> peeked at{' '}
      <a href={href(creepCheckPersonRoute(entry.personId))}>{name}</a>’s {entry.field}
    </span>
  )
}

/** The account page's peek log: your own peeks (free plan), or peeks into your seat (Plus). */
function PeekLog() {
  const { state, players, selfId } = useGameRoom()
  const { left, into, log } = state.peeks
  const entries = log.filter(
    (p): p is Extract<PeekEntry, { tool: 'creepcheck' }> => p.tool === 'creepcheck'
  )
  const plus = state.creepcheck.plan === 'plus'
  if (!plus && into !== 'creepcheck') return null
  return (
    <section className="cc-card" aria-labelledby="cc-peeks">
      <h2 id="cc-peeks">{plus ? 'Free peeks at this account' : 'Your free peeks'}</h2>
      {plus ? (
        <p className="cc-muted">
          Free members on your team get {PEEKS_PER_DAY} peeks a day at single rows of your reports.
          Every one is logged here. You’re welcome.
        </p>
      ) : (
        <p>
          <PeeksLeft left={left} />{' '}
          <span className="cc-muted">
            Each one shows a single locked row of a report, from your partner’s seat. They get a
            log.
          </span>
        </p>
      )}
      {entries.length ? (
        <ul className="cc-peeklog" aria-label="Peek log">
          {entries.map((e, i) => (
            <li key={i}>
              <PeekLine entry={e} who={playerName(players, selfId, e.by)} />
              <span className="cc-inbox-time">{formatGameStamp(e.at, state.work.now)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cc-muted">{plus ? 'Nobody has peeked. Yet.' : 'No peeks used yet.'}</p>
      )}
    </section>
  )
}

function UpgradeNote() {
  return (
    <p className="cc-upgrade-note" role="status">
      CreepCheck Plus is $39.99 a month, billed to a company card. Your company already bought one
      seat, and it isn’t yours. Ask your partner what’s in the report. Nicely.
    </p>
  )
}

function Account({
  site,
  cc,
  messageId,
}: {
  site: SiteInfo
  cc: CreepCheckView
  messageId?: string
}) {
  const open = messageId ? cc.messages.find((m) => m.id === messageId) : undefined
  useTabChrome(site, open ? open.subject : 'Account')
  const [asked, setAsked] = useState(false)
  return (
    <main className="cc-main cc-account">
      <section className="cc-card cc-plan-card">
        <h1>Your account</h1>
        {cc.plan === 'plus' ? (
          <>
            <p className="cc-plan-name">★ CreepCheck Plus</p>
            <p className="cc-muted">
              One seat, billed to the company card. Unlimited full reports. Unlimited regret.
            </p>
          </>
        ) : (
          <>
            <p className="cc-plan-name">Free plan</p>
            <p className="cc-muted">
              Basic records only: name, age range, city and how many relatives they have.
            </p>
            <button type="button" className="cc-btn cc-btn-primary" onClick={() => setAsked(true)}>
              Upgrade to CreepCheck Plus
            </button>
            {asked && <UpgradeNote />}
          </>
        )}
      </section>

      <PeekLog />

      <section className="cc-card" aria-labelledby="cc-messages">
        <h2 id="cc-messages">Messages</h2>
        {cc.plan === 'free' ? (
          <p className="cc-muted">
            Free members don’t get messages. Free members are what the messages are about.
          </p>
        ) : open ? (
          <MessageView message={open} />
        ) : (
          <MessageList messages={cc.messages} />
        )}
      </section>
    </main>
  )
}

function MessageList({ messages }: { messages: TipMessageView[] }) {
  const { state } = useGameRoom()
  if (!messages.length) return <p className="cc-muted">No messages yet.</p>
  return (
    <ul className="cc-inbox" aria-label="Messages">
      {messages.map((m) => (
        <li key={m.id} className={m.read ? 'read' : 'unread'}>
          <a href={href(creepCheckMessageRoute(m.id))}>
            <span className="cc-inbox-from">{m.from}</span>
            <span className="cc-inbox-subject">{m.subject}</span>
            <span className="cc-inbox-time">{formatGameStamp(m.at, state.work.now)}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}

function MessageView({ message }: { message: TipMessageView }) {
  const { dispatch, state } = useGameRoom()
  const { id, read } = message
  useEffect(() => {
    if (!read) dispatch({ type: 'creepcheckRead', id })
  }, [dispatch, id, read])
  return (
    <article className="cc-message">
      <a className="cc-back" href={href(creepCheckAccountRoute())}>
        ← All messages
      </a>
      <h3>{message.subject}</h3>
      <p className="cc-message-meta">
        From <strong>{message.from}</strong> · {formatGameStamp(message.at, state.work.now)} ·
        Private to your account
      </p>
      {message.body.map((para, i) => (
        <p key={i}>{para}</p>
      ))}
      {message.offer && <OfferActions message={message} />}
    </article>
  )
}

/** A buyer's offer for a mark's file (chunk 4.3): accept it, privately, for cash. */
function OfferActions({ message }: { message: TipMessageView }) {
  const { dispatch } = useGameRoom()
  const officeOpen = useOfficeOpen()
  const [sent, setSent] = useState(false)
  if (message.offer === 'accepted') {
    return (
      <p className="cc-offer cc-offer-done" role="status">
        Accepted. The money went to your personal account. Nobody else got a copy of this message.
      </p>
    )
  }
  if (message.offer === 'closed') {
    return <p className="cc-offer cc-muted">This offer has expired. The file is worthless now.</p>
  }
  if (!officeOpen) return <OfficeClosed />
  return (
    <div className="cc-offer">
      <button
        type="button"
        className="cc-btn cc-btn-primary"
        disabled={sent}
        onClick={() => {
          setSent(true)
          dispatch({ type: 'sellFile', tipId: message.id })
        }}
      >
        {sent ? 'Selling…' : 'Accept: sell the file'}
      </button>
      <span className="cc-muted">
        Paid to your personal account, not the operation’s. Your partner won’t see this message.
      </span>
    </div>
  )
}

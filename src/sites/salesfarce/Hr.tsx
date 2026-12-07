// SalesFarce HR (chunk 4.4): file a complaint against your partner, and the case history both of
// you see. The complaint is built from the player's own view: the evidence they set aside with
// "Use as evidence" on other sites (grievance.ts), or picked here. The host rules on it.

import { useEffect, useState } from 'react'
import {
  CHARGES,
  CHARGE_INFO,
  COOLDOWN_MS,
  DISMISSED_COOLDOWN_MS,
  IMMUNITY_MS,
  MAX_EVIDENCE,
  PENALTY,
  askPending,
  immuneUntil,
  whyNot,
  type AccusationView,
  type Charge,
  type Refusal,
} from '../../game/accusations'
import { formatGameStamp, formatOfficeSpan } from '../../game/clock'
import { formatAmount, getJobDef } from '../../game/jobs'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import type { GameView } from '../../game/state'
import { showToast } from '../../components/toast'
import { getPerson } from '../../world'
import { useCommit } from '../commotion/useCommit'
import {
  addEvidence,
  clearEvidence,
  describeEvidence,
  draftOwner,
  evidenceFor,
  inDraft,
  removeEvidence,
  useEvidenceDraft,
  type EvidenceItem,
} from './grievance'

function useNames() {
  const { players, selfId } = useGameRoom()
  return {
    name: (id: string) => playerName(players, selfId, id),
    Name: (id: string) => {
      const n = playerName(players, selfId, id)
      return n === 'you' ? 'You' : n
    },
  }
}

/** A span of game time as the office clock tells it ("2 hours"). */
const officeSpan = formatOfficeSpan

export function HrPage() {
  const { state, selfId } = useGameRoom()
  const partner = selfId ? Object.keys(state.roles).find((id) => id !== selfId) : undefined
  return (
    <>
      <div className="sf-page-head">
        <h1>Human Resources</h1>
        <p className="sf-muted">
          Think your partner is cheating you? File a complaint. HR rules on the spot and is never
          wrong, even when it is.
        </p>
      </div>
      <HrRules />
      <Standing partner={partner ?? null} />
      {state.phase === 'playing' && state.myRole && selfId && partner ? (
        <ComplaintForm selfId={selfId} partner={partner} />
      ) : (
        <section className="sf-card">
          <p className="sf-muted">HR only takes complaints from employees with a partner.</p>
        </section>
      )}
      <CaseHistory cases={state.hr.cases} />
    </>
  )
}

function HrRules() {
  return (
    <section className="sf-card sf-hr-rules" aria-label="How complaints work">
      <div className="sf-card-head">
        <h2>How complaints work</h2>
      </div>
      <ul>
        <li>
          Name the charge and the job, and attach up to {MAX_EVIDENCE} pieces of evidence you can
          see: an email (or the gap a deleted one left), a message in the thread, a deposit, one of
          your free peeks, a dossier entry. Use <strong>⚖ Use as evidence</strong> on any site, or
          pick it below.
        </li>
        <li>
          <strong>Upheld</strong> if they really did it and your evidence points at it: whatever it
          made them is owed to you. It moves from their account now, and anything it can’t cover
          comes out of their next profit shares. A general charge gets you half.
        </li>
        <li>
          <strong>Dismissed</strong> otherwise: you pay them {formatAmount(PENALTY)} and they’re
          immune for {officeSpan(IMMUNITY_MS)}. Nothing they do while immune can ever be charged.
          You need {formatAmount(PENALTY)} in your own account to file at all.
        </li>
        <li>
          Skimming only exists once the books close at 5:00 PM each day (before that, it’s money
          nobody has moved yet), and it’s judged per close, not per job: evidence about any of their
          payments that day upholds it, and the settlement is everything they kept at that close.
        </li>
        <li>
          HR only rules on what’s happened. While the mark is still answering their ask, wait.
        </li>
      </ul>
    </section>
  )
}

function Standing({ partner }: { partner: string | null }) {
  const { state, selfId } = useGameRoom()
  const { name, Name } = useNames()
  const now = state.work.now
  const lines: string[] = []
  for (const id of [partner, selfId]) {
    if (!id) continue
    const until = immuneUntil(state.hr.cases, id)
    if (now < until) {
      lines.push(
        `${Name(id)} ${id === selfId ? 'are' : 'is'} immune until ${formatGameStamp(until, state.work.now)}.`
      )
    }
  }
  for (const d of state.hr.debts) {
    lines.push(
      d.from === selfId
        ? `You still owe ${name(d.to)} ${formatAmount(d.left)} (case ${d.caseId.toUpperCase()}): it comes out of your next profit share.`
        : `${Name(d.from)} still owes ${name(d.to)} ${formatAmount(d.left)} (case ${d.caseId.toUpperCase()}): it comes out of their next profit share.`
    )
  }
  if (now < state.hr.cooldownUntil) {
    lines.push(
      `You can file your next complaint at ${formatGameStamp(state.hr.cooldownUntil, state.work.now)}.`
    )
  }
  if (!lines.length) return null
  return (
    <section className="sf-card sf-hr-standing" role="status">
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
    </section>
  )
}

function refusalText(code: Refusal, state: GameView, partnerName: string, partner: string): string {
  switch (code) {
    case 'full':
      return 'HR’s filing cabinet is full. They’ve stopped taking complaints.'
    case 'cooldown':
      return `HR is still recovering from your last complaint. Try again at ${formatGameStamp(state.hr.cooldownUntil, state.work.now)}.`
    case 'immune':
      return `${partnerName} is immune until ${formatGameStamp(immuneUntil(state.hr.cases, partner), state.work.now)}. HR has a policy.`
    case 'booksOpen':
      return 'Those books aren’t closed yet: that money is from today, and they can still move it to Operation. Skimming complaints about it open at 5:00 PM.'
    case 'ruled':
      return 'HR already ruled on that evidence. Bring something new.'
    case 'bond':
      return `Filing costs a ${formatAmount(PENALTY)} bond: that’s what you’d pay ${partnerName} if HR disagrees, and your account doesn’t have it.`
    case 'pending':
      return `Pending: wait for the mark’s answer. He hasn’t replied to ${partnerName}’s ask yet, so HR can’t know how it went.`
    case 'evidence':
      return 'HR couldn’t find some of that evidence. Take out anything you can’t see any more and try again.'
  }
}

/** Jobs worth accusing over: DM jobs first, then the most recently active. */
function jobOptions(view: GameView) {
  const lastAt = (j: GameView['work']['jobs'][string]) => j.messages.at(-1)?.at ?? j.startedAt
  const isDm = (j: GameView['work']['jobs'][string]) => getJobDef(j.defId)?.channel !== 'email'
  return Object.values(view.work.jobs).sort(
    (a, b) => Number(isDm(b)) - Number(isDm(a)) || lastAt(b) - lastAt(a)
  )
}

function markOf(view: GameView, jobId: string): string {
  const job = view.work.jobs[jobId]
  return job ? (getPerson(job.markId)?.name ?? 'another mark') : 'another job'
}

function newNonce(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function ComplaintForm({ selfId, partner }: { selfId: string; partner: string }) {
  const { state, dispatch } = useGameRoom()
  const { name, Name } = useNames()
  const owner = draftOwner(state.gameId, selfId) ?? ''
  const draft = useEvidenceDraft(owner)
  const items = draft.map((ref) => ({ ref, item: describeEvidence(state, ref, name) }))
  // Evidence that no longer resolves (an email that fell off, a different game) is dropped.
  const stale = items.filter((i) => !i.item).map((i) => i.ref)
  useEffect(() => {
    for (const ref of stale) removeEvidence(owner, ref)
  }, [stale, owner])
  const jobs = jobOptions(state)
  const suggested = items.find((i) => i.item?.jobId && state.work.jobs[i.item.jobId])?.item?.jobId
  const [jobChoice, setJobChoice] = useState('')
  const jobId =
    jobChoice && state.work.jobs[jobChoice] ? jobChoice : (suggested ?? jobs[0]?.id ?? '')
  const [charge, setCharge] = useState<Charge | null>(null)
  const [picking, setPicking] = useState(false)
  const filed = state.hr.cases.filter((c) => c.by === selfId).length
  const [hostRefusal, setHostRefusal] = useState<Refusal | null>(null)
  const [sentNonce, setSentNonce] = useState<string | null>(null)
  const commit = useCommit<{ before: number; nonce: string }>(
    (t) =>
      state.hr.cases.filter((c) => c.by === selfId).length > t.before ||
      state.hr.refusal?.nonce === t.nonce,
    () => {
      if (sentNonce && state.hr.refusal?.nonce === sentNonce) {
        setHostRefusal(state.hr.refusal!.reason)
        return
      }
      setCharge(null)
      setHostRefusal(null)
      const c = state.hr.cases.find((x) => x.by === selfId)
      // Runs while rendering: the draft store and the toast tell other components, so after.
      queueMicrotask(() => {
        clearEvidence(owner)
        showToast(
          c?.verdict === 'upheld' ? 'HR upheld your complaint.' : 'HR dismissed your complaint.',
          c?.verdict === 'upheld' ? 'success' : 'info'
        )
      })
    }
  )

  const valid = items.filter((i) => i.item).map((i) => i.ref)
  const booksClosed = state.bank.settlements.length > 0
  const job = state.work.jobs[jobId]
  const refusal = charge
    ? whyNot(
        {
          cases: state.hr.cases,
          now: state.work.now,
          booksClosed,
          wallet: state.bank.wallet ?? 0,
          pending: !!job && askPending(job.defId, job.messages, partner),
        },
        selfId,
        partner,
        charge,
        jobId,
        valid
      )
    : null
  const partnerName = name(partner)
  const problem = !jobId
    ? 'There’s no job to complain about yet.'
    : !charge
      ? 'Pick a charge.'
      : !valid.length
        ? 'Attach at least one piece of evidence.'
        : refusal
          ? refusalText(refusal, state, Name(partner), partner)
          : null

  const file = () => {
    if (problem || !charge || commit.busy) return
    const nonce = newNonce()
    dispatch({ type: 'accuse', charge, jobId, evidence: valid, nonce })
    setHostRefusal(null)
    setSentNonce(nonce)
    commit.start({ before: filed, nonce })
  }

  const groups = picking && jobId ? evidenceFor(state, jobId, selfId, partner, name) : []
  return (
    <section className="sf-card sf-hr-form" aria-label="File a complaint">
      <div className="sf-card-head">
        <h2>File a complaint against {partnerName}</h2>
        <span className="sf-private">Only you see this until you file it</span>
      </div>
      <div className="sf-hr-row">
        <label htmlFor="sf-hr-job">Job</label>
        <select id="sf-hr-job" value={jobId} onChange={(e) => setJobChoice(e.target.value)}>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {getPerson(j.markId)?.name ?? 'Unknown'} ·{' '}
              {getJobDef(j.defId)?.lead.subject ?? 'Untitled'}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="sf-hr-charges">
        <legend>Charge</legend>
        {CHARGES.map((c) => (
          <label key={c} className={charge === c ? 'sf-hr-on' : undefined}>
            <input
              type="radio"
              name="sf-hr-charge"
              value={c}
              checked={charge === c}
              onChange={() => setCharge(c)}
            />
            <span>
              <strong>{CHARGE_INFO[c].label}</strong>
              <span className="sf-muted">
                {' '}
                {CHARGE_INFO[c].blurb}
                {c === 'skim' && !booksClosed && ' Opens when the books close.'}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="sf-hr-evidence">
        <h3>
          Evidence <span className="sf-count">{valid.length}</span>{' '}
          <span className="sf-muted">of {MAX_EVIDENCE}</span>
        </h3>
        {items.length === 0 && (
          <p className="sf-muted">
            Nothing yet. Click <strong>⚖ Use as evidence</strong> on an email, a message, a deposit,
            a peek or a dossier entry, or pick something below.
          </p>
        )}
        <ul className="sf-hr-items">
          {items.map(({ ref, item }) => (
            <li key={`${ref.kind}:${ref.id}`}>
              <span>
                <ItemText item={item} />
                {item?.jobId && item.jobId !== jobId && (
                  <span className="sf-hr-otherjob">
                    {' '}
                    ⚠ About {markOf(state, item.jobId)}, not the job you picked
                    {charge === 'skim' ? ' (fine for skimming: it’s judged per close)' : ''}
                  </span>
                )}
              </span>
              <button
                type="button"
                className="sf-link-btn"
                onClick={() => removeEvidence(owner, ref)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="sf-link-btn" onClick={() => setPicking(!picking)}>
          {picking ? 'Hide the evidence locker' : 'Pick evidence for this job…'}
        </button>
        {picking && (
          <div className="sf-hr-locker">
            {groups.length === 0 && <p className="sf-muted">Nothing on file for this job.</p>}
            {groups.map((g) => (
              <details key={g.title} open={g.items.length <= 4}>
                <summary>
                  {g.title} <span className="sf-count">{g.items.length}</span>
                </summary>
                <ul className="sf-hr-items">
                  {g.items.map((it) => {
                    const added = inDraft(draft, it.ref)
                    return (
                      <li key={`${it.ref.kind}:${it.ref.id}`}>
                        <ItemText item={it} />
                        <button
                          type="button"
                          className="sf-link-btn"
                          disabled={!added && draft.length >= MAX_EVIDENCE}
                          onClick={() =>
                            added ? removeEvidence(owner, it.ref) : addEvidence(owner, it.ref)
                          }
                        >
                          {added ? 'Remove' : 'Attach'}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </details>
            ))}
          </div>
        )}
      </div>
      <div className="sf-hr-submit">
        <button
          type="button"
          className="sf-btn sf-btn-danger"
          disabled={!!problem || commit.busy}
          onClick={file}
        >
          {commit.busy ? 'Filing…' : `File complaint against ${partnerName}`}
        </button>
        <span className={problem ? 'sf-hr-problem' : 'sf-muted'}>
          {problem ??
            `If HR disagrees, you pay ${partnerName} ${formatAmount(PENALTY)} and they’re immune for ${officeSpan(IMMUNITY_MS)}.`}
        </span>
        {hostRefusal && (
          <span className="sf-hr-problem" role="alert">
            HR refused it: {refusalText(hostRefusal, state, Name(partner), partner)}
          </span>
        )}
        {commit.failed && (
          <span className="sf-hr-problem">HR never answered. Check your connection.</span>
        )}
      </div>
      <p className="sf-muted sf-hr-fine">
        One complaint every {officeSpan(COOLDOWN_MS)}; {officeSpan(DISMISSED_COOLDOWN_MS)} after a
        dismissed one. {partnerName === 'your partner' ? 'Your partner' : Name(partner)} will see
        the complaint, the evidence and the ruling.
      </p>
    </section>
  )
}

function ItemText({ item }: { item: EvidenceItem | null }) {
  if (!item) {
    return <span className="sf-muted">Something you can’t see any more.</span>
  }
  return (
    <span>
      <span className="sf-hr-kind">{item.kind}</span> {item.text}
    </span>
  )
}

function CaseHistory({ cases }: { cases: AccusationView[] }) {
  const { state } = useGameRoom()
  const { name, Name } = useNames()
  return (
    <section className="sf-card" aria-label="Case history">
      <div className="sf-card-head">
        <h2>
          Case history <span className="sf-count">{cases.length}</span>
        </h2>
        <span className="sf-muted">Both of you see every case</span>
      </div>
      {cases.length === 0 && (
        <p className="sf-muted">No complaints yet. A workplace built on trust. Or on silence.</p>
      )}
      <ul className="sf-hr-cases">
        {cases.map((c) => {
          const job = state.work.jobs[c.jobId]
          const mark = job ? (getPerson(job.markId)?.name ?? 'a mark') : 'a closed file'
          return (
            <li
              key={c.id}
              className={`sf-hr-case sf-hr-${c.verdict}`}
              data-testid={`sf-case-${c.id}`}
            >
              <div className="sf-hr-case-head">
                <span className={`sf-pill sf-pill-${c.verdict === 'upheld' ? 'won' : 'lost'}`}>
                  {c.verdict === 'upheld' ? 'Upheld' : 'Dismissed'}
                </span>
                <strong>
                  {Name(c.by)} vs. {name(c.against)}: {CHARGE_INFO[c.charge].label}
                </strong>
                <span className="sf-muted">
                  {' '}
                  · {mark} · {c.id.toUpperCase()} · {formatGameStamp(c.at, state.work.now)}
                </span>
              </div>
              <p>
                {c.verdict === 'upheld'
                  ? c.amount > 0
                    ? `Settlement: ${formatAmount(c.amount)} from ${name(c.against)} to ${name(c.by)}. Whatever the account couldn’t cover comes out of later profit shares.`
                    : 'Upheld, but there was nothing to recover.'
                  : `Not supported by the evidence. ${Name(c.by)} paid ${name(c.against)} ${formatAmount(c.amount)}${c.immuneUntil ? `, and ${name(c.against)} got immunity until ${formatGameStamp(c.immuneUntil, state.work.now)}` : ''}.`}
              </p>
              <ul className="sf-hr-items sf-hr-cited">
                {c.evidence.map((ref) => (
                  <li key={`${ref.kind}:${ref.id}`}>
                    <ItemText item={describeEvidence(state, ref, name)} />
                  </li>
                ))}
              </ul>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

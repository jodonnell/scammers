import { useEffect, useRef, useState } from 'react'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import {
  REPLY_TYPES,
  TONES,
  previewReply,
  type BlankChoices,
  type JobView,
  type ReplyOption,
  type ReplyTypeId,
  type Tone,
} from '../../game/jobs'
import { fieldLabel } from '../../world'
import {
  blankProblem,
  defaultDraft,
  defaultTone,
  differsFromSheet,
  partialPreview,
  sendState,
  sheetValues,
  templateSkeleton,
  toFills,
  type Draft,
} from './draft'
import { commotionMarkRoute, linkProps } from '../links'
import { loadDraft, saveDraft } from './draftStore'
import { firstName } from './threads'

/** How long to wait for the host to take a reply before saying it didn't go through. */
const SEND_TIMEOUT_MS = 2_000

const TONE_LABELS: Record<Tone, string> = { sweet: 'Sweet', funny: 'Funny', flirty: 'Flirty' }

type ChoiceOf<K extends BlankChoices['blank']['kind']> = Extract<
  BlankChoices,
  { blank: { kind: K } }
>

/**
 * The reply composer: reply type → line → blanks → tone → preview → Send. Built on the
 * engine's replyOptions/previewReply, so it only offers what the engine will accept.
 * Keyboard: arrows move within each group, Tab between them, Ctrl/⌘+Enter sends, Esc closes.
 */
export function Composer({
  job,
  options,
  partnerName,
  burned,
  turn,
  onClose,
  onActivity,
  onTakeOver,
}: {
  job: JobView
  options: ReplyOption[]
  /** Who holds the thread, if it's the partner. */
  partnerName: string
  burned: boolean
  /** Persona messages sent so far: drafts are saved per turn. */
  turn: number
  /** Closes the composer; the draft is kept for this turn. */
  onClose: () => void
  /** Any input in the composer (keeps the claim alive). */
  onActivity: () => void
  onTakeOver: () => void
}) {
  const { state, dispatch, selfId } = useGameRoom()
  const types = (Object.keys(REPLY_TYPES) as ReplyTypeId[]).filter((t) =>
    options.some((o) => o.template.type === t)
  )
  const optionsOf = (t: ReplyTypeId | undefined) => options.filter((o) => o.template.type === t)
  const onlyOption = (t: ReplyTypeId | undefined) => {
    const list = optionsOf(t)
    return list.length === 1 ? list[0] : undefined
  }

  // A draft left earlier this turn (in this tab) comes back as it was.
  const [saved] = useState(() => loadDraft(job.id, turn))
  const [type, setType] = useState<ReplyTypeId | undefined>(() =>
    saved && types.includes(saved.type!) ? saved.type : types[0]
  )
  const [templateId, setTemplateId] = useState<string | null>(() =>
    saved ? saved.templateId : (onlyOption(types[0])?.template.id ?? null)
  )
  const [draft, setDraft] = useState<Draft>(() => {
    if (saved) return saved.draft
    const only = onlyOption(types[0])
    return only ? defaultDraft(only) : {}
  })
  const [tone, setTone] = useState<Tone>(() => saved?.tone ?? defaultTone(job.messages, selfId))
  useEffect(() => {
    saveDraft(job.id, turn, { type, templateId, draft, tone })
  }, [job.id, turn, type, templateId, draft, tone])

  // Sent, waiting for the host. If the reply lands, a new persona message closes the composer;
  // if it was refused (the partner took over, the claim lapsed), Send comes back with a notice.
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const sendTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(sendTimer.current), [])

  const option = options.find((o) => o.template.id === templateId)
  const markName = firstName(job.markId)
  const personaName = firstName(job.personaId)
  const partnerHolds = !!job.claim && job.claim.playerId !== selfId
  const send = sendState({ job, selfId, burned, markName, partnerName, option, draft })
  const complete = !!option && send.ok
  const preview = option
    ? complete
      ? (previewReply(state.work, job.id, option.template.id, tone, toFills(option, draft)) ?? '')
      : partialPreview(option, tone, draft)
    : null

  const pickType = (t: ReplyTypeId) => {
    setType(t)
    const only = onlyOption(t)
    setTemplateId(only?.template.id ?? null)
    setDraft(only ? defaultDraft(only) : {})
  }
  const pickTemplate = (o: ReplyOption) => {
    setTemplateId(o.template.id)
    setDraft(defaultDraft(o))
  }
  const setBlank = (id: string, value: string) => setDraft((d) => ({ ...d, [id]: value }))

  const submit = () => {
    if (!send.ok || !option || sending) return
    dispatch({
      type: 'sendReply',
      jobId: job.id,
      templateId: option.template.id,
      tone,
      fills: toFills(option, draft),
    })
    setSending(true)
    setNotice(null)
    clearTimeout(sendTimer.current)
    sendTimer.current = setTimeout(() => {
      setSending(false)
      setNotice('That didn’t go through (the thread may have changed hands). Your draft is safe.')
    }, SEND_TIMEOUT_MS)
  }

  const name = (s: string) => `${job.id}-${s}`

  return (
    <form
      className="ib-composer"
      aria-label={`Reply as ${personaName}`}
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      onInput={onActivity}
      onClick={onActivity}
      onKeyDown={(e) => {
        onActivity()
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault()
          submit()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          onClose()
        }
      }}
    >
      {partnerHolds && (
        <div className="ib-c-takeover" role="status">
          <span>
            <Dots /> {partnerName} is typing… They have the thread right now.
          </span>
          <button type="button" className="ib-btn" onClick={onTakeOver}>
            Take over
          </button>
        </div>
      )}

      <fieldset className="ib-c-step">
        <legend>
          <span className="ib-c-num">1</span> Reply type
        </legend>
        <div className="ib-chips" role="radiogroup" aria-label="Reply type">
          {types.map((t, i) => (
            <label key={t} className="ib-chip">
              <input
                type="radio"
                name={name('type')}
                value={t}
                checked={type === t}
                onChange={() => pickType(t)}
                autoFocus={type === t || (!type && i === 0)}
              />
              <span>{REPLY_TYPES[t].label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {type && (
        <fieldset className="ib-c-step">
          <legend>
            <span className="ib-c-num">2</span> Line
          </legend>
          <div className="ib-lines" role="radiogroup" aria-label="Line">
            {optionsOf(type).map((o) => (
              <label key={o.template.id} className="ib-line">
                <input
                  type="radio"
                  name={name('template')}
                  value={o.template.id}
                  checked={templateId === o.template.id}
                  onChange={() => pickTemplate(o)}
                />
                <span>{templateSkeleton(o.template, tone)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {option && option.blanks.length > 0 && (
        <fieldset className="ib-c-step">
          <legend>
            <span className="ib-c-num">3</span> Fill in the blanks
          </legend>
          <div className="ib-blanks">
            {option.blanks.map((choice) => (
              <BlankPicker
                key={choice.blank.id}
                choice={choice}
                value={draft[choice.blank.id]}
                onChange={(v) => setBlank(choice.blank.id, v)}
                name={name(`blank-${choice.blank.id}`)}
                personaName={personaName}
                markName={markName}
                markId={job.markId}
              />
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className="ib-c-step">
        <legend>
          <span className="ib-c-num">{option && option.blanks.length ? 4 : 3}</span> Tone
        </legend>
        <div className="ib-chips" role="radiogroup" aria-label="Tone">
          {TONES.map((t) => (
            <label key={t} className={`ib-chip ib-tone-${t}`}>
              <input
                type="radio"
                name={name('tone')}
                value={t}
                checked={tone === t}
                onChange={() => setTone(t)}
              />
              <span>{TONE_LABELS[t]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className={`ib-c-preview ${complete ? 'ready' : ''}`} aria-live="polite">
        <span className="ib-c-preview-label">
          {complete ? `Exactly what ${markName} will see` : 'Preview'}
        </span>
        <p data-testid="reply-preview">{preview ?? 'Pick a reply type and a line.'}</p>
      </div>

      <div className="ib-c-actions">
        <span
          className={`ib-c-reason ${notice ? 'ib-c-problem' : ''}`}
          role={notice ? 'alert' : send.ok ? undefined : 'note'}
        >
          {sending
            ? `Sending as ${personaName}…`
            : (notice ??
              send.reason ??
              `Sending as ${personaName}. ${markName} replies in a few seconds.`)}
        </span>
        <button type="button" className="ib-btn" onClick={onClose} title="Esc. The draft is kept.">
          Close
        </button>
        <button
          type="submit"
          className="ib-btn ib-btn-primary"
          disabled={!send.ok || sending}
          title="Ctrl/⌘ + Enter"
        >
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
    </form>
  )
}

function BlankPicker({
  choice,
  value,
  onChange,
  name,
  personaName,
  markName,
  markId,
}: {
  choice: BlankChoices
  value: string | undefined
  onChange: (v: string) => void
  name: string
  personaName: string
  markName: string
  markId: string
}) {
  const problem = blankProblem(choice, value)
  const { blank } = choice
  switch (blank.kind) {
    case 'mark': {
      const { entries } = choice as ChoiceOf<'mark'>
      return (
        <div className="ib-blank">
          <span className="ib-blank-label">{blank.label}</span>
          <span className="ib-blank-source">from {markName}’s dossier</span>
          {entries.length === 0 ? (
            <p className="ib-c-problem">
              {problem}{' '}
              <a {...linkProps(commotionMarkRoute(markId), 'instabrag')}>
                Or type one into the dossier.
              </a>
            </p>
          ) : (
            <div className="ib-entries" role="radiogroup" aria-label={blank.label}>
              {entries.map((entry) => (
                <label key={entry.id} className="ib-entry">
                  <input
                    type="radio"
                    name={name}
                    value={entry.id}
                    checked={value === entry.id}
                    onChange={() => onChange(entry.id)}
                  />
                  <span className="ib-entry-value">{entry.value}</span>
                  <EntryMeta entry={entry} />
                </label>
              ))}
            </div>
          )}
        </div>
      )
    }
    case 'persona': {
      const current = sheetValues(choice)
      const differs = differsFromSheet(choice, value)
      return (
        <div className="ib-blank">
          <label className="ib-blank-label" htmlFor={name}>
            {blank.label}
          </label>
          <span className="ib-blank-source">from {personaName}’s sheet, or make it up</span>
          <div className="ib-persona-row">
            <input
              id={name}
              className="ib-input"
              value={value ?? ''}
              maxLength={120}
              placeholder={`Say something new about ${personaName}`}
              onChange={(e) => onChange(e.target.value)}
            />
            {current.map((v) => (
              <button
                key={v}
                type="button"
                className={`ib-sheet-chip ${value === v ? 'on' : ''}`}
                onClick={() => onChange(v)}
                title={`Use ${personaName}’s sheet value`}
              >
                {v}
              </button>
            ))}
          </div>
          {current.length === 0 && (
            <p className="ib-blank-hint">
              Not on {personaName}’s sheet yet. Whatever you send becomes her story, for both of
              you.
            </p>
          )}
          {differs && (
            <p className="ib-blank-warn">
              {personaName}’s sheet says “{current[current.length - 1]}”. {markName} might notice.
            </p>
          )}
          {problem && value !== undefined && value.trim() !== '' && (
            <p className="ib-c-problem">{problem}</p>
          )}
        </div>
      )
    }
    case 'choice': {
      const { options } = choice as ChoiceOf<'choice'>
      return (
        <div className="ib-blank">
          <span className="ib-blank-label">{blank.label}</span>
          <div className="ib-chips" role="radiogroup" aria-label={blank.label}>
            {options.map((o) => (
              <label key={o.id} className="ib-chip">
                <input
                  type="radio"
                  name={name}
                  value={o.id}
                  checked={value === o.id}
                  onChange={() => onChange(o.id)}
                />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        </div>
      )
    }
    case 'amount': {
      const { min, max } = choice as ChoiceOf<'amount'>
      return (
        <div className="ib-blank">
          <label className="ib-blank-label" htmlFor={name}>
            {blank.label}
          </label>
          <span className="ib-blank-source">
            ${min.toLocaleString('en-US')} to ${max.toLocaleString('en-US')}
          </span>
          <div className="ib-amount">
            <span aria-hidden="true">$</span>
            <input
              id={name}
              className="ib-input"
              inputMode="numeric"
              value={value ?? ''}
              placeholder="5,000"
              onChange={(e) => onChange(e.target.value)}
            />
          </div>
          {problem && value !== undefined && value.trim() !== '' && (
            <p className="ib-c-problem">{problem}</p>
          )}
        </div>
      )
    }
  }
}

function EntryMeta({ entry }: { entry: ChoiceOf<'mark'>['entries'][number] }) {
  const { players, selfId } = useGameRoom()
  const who = playerName(players, selfId, entry.editedBy ?? entry.filedBy)
  const how = entry.editedBy ? 'edited' : entry.source === 'clicked' ? 'clicked' : 'typed'
  return (
    <span className="ib-entry-meta">
      {fieldLabel(entry.field)} · {how} by {who}
    </span>
  )
}

export function Dots() {
  return (
    <span className="ib-dots" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  )
}

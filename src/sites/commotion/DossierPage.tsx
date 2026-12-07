import { useState, type FormEvent } from 'react'
import { EvidenceButton } from '../../components/EvidenceButton'
import { formatGameStamp } from '../../game/clock'
import {
  MAX_ENTRIES_PER_MARK,
  MAX_TYPED_LENGTH,
  type DossierEntry,
  type JobView,
} from '../../game/jobs'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import { FIELDS, getPerson, type FieldKey, type PersonId } from '../../world'
import { commotionPersonaRoute, href, jobThreadLabel, jobThreadRoute, linkProps } from '../links'
import type { SiteInfo } from '../registry'
import { useTabChrome } from '../useTabChrome'
import { SourceLinks } from './SourceLinks'
import { useCommit } from './useCommit'
import {
  MARK_ICON,
  addProblem,
  addableFields,
  cleanTyped,
  dossierSections,
  editProblem,
  entryHow,
  groupDossier,
  hasConflict,
  isFull,
  jobStatusLabel,
  type FieldGroup,
} from './workspace'

/** A mark's dossier: every entry by field, who wrote it and how, with hand entry and edits. */
export function DossierPage({ site, markId }: { site: SiteInfo; markId: PersonId }) {
  const { state } = useGameRoom()
  const person = getPerson(markId)
  const markName = person?.name ?? markId
  useTabChrome(site, markName)
  const entries = state.work.dossiers[markId] ?? []
  const live = entries.filter((e) => !e.deletedBy)
  const jobs = Object.values(state.work.jobs).filter((j) => j.markId === markId)
  const full = isFull(entries)

  return (
    <main className="cm-page">
      <div className="cm-cover cm-cover-mark" aria-hidden="true" />
      <div className="cm-page-inner">
        <div className="cm-page-icon" aria-hidden="true">
          {MARK_ICON}
        </div>
        <h1 className="cm-title">{markName}</h1>
        <table className="cm-props">
          <tbody>
            {jobs.map((job) => (
              <JobProps key={job.id} job={job} />
            ))}
            <tr>
              <th scope="row">
                <span aria-hidden="true">#</span> Entries
              </th>
              <td>
                {live.length} live · {entries.length}/{MAX_ENTRIES_PER_MARK} used
                {full && <span className="cm-tag cm-tag-red">full</span>}
              </td>
            </tr>
          </tbody>
        </table>
        <p className="cm-callout" role="note">
          <span aria-hidden="true">💡</span>
          <span>
            Clicked facts came straight off a page. Typed ones are whatever somebody typed. Every
            entry says who wrote it, which proves who got it wrong, not whether they meant to.
          </span>
        </p>
        {full && (
          <p className="cm-callout cm-callout-red" role="status">
            <span aria-hidden="true">🧱</span>
            <span>
              This page is full: {MAX_ENTRIES_PER_MARK} entries, deleted ones included. Commotion
              Free doesn’t do more. You can still edit or delete what’s here.
            </span>
          </p>
        )}
        {entries.length === 0 && (
          <p className="cm-muted cm-nothing">
            Nothing filed yet. Click facts on any site to file them here, or add a property by hand.
          </p>
        )}
        {dossierSections(entries).map((section) => (
          <section key={section.title} className="cm-section">
            <h2 className="cm-h2">{section.title}</h2>
            <div className="cm-fields">
              {section.fields.map((field) => (
                <FieldRow
                  key={field}
                  markId={markId}
                  entries={entries}
                  group={groupDossier(entries, field)}
                  full={full}
                />
              ))}
            </div>
          </section>
        ))}
        <div className="cm-add-property">
          <AddEntry
            markId={markId}
            choices={addableFields(entries)}
            entries={entries}
            full={full}
          />
        </div>
      </div>
    </main>
  )
}

function JobProps({ job }: { job: JobView }) {
  const persona = getPerson(job.personaId)
  // No stage: it moves the moment a reply is scored, before the thread shows anything. And no
  // outcome until his last message lands, like InstaBrag.
  const status = jobStatusLabel(job)
  return (
    <>
      <tr>
        <th scope="row">
          <span aria-hidden="true">◉</span> Status
        </th>
        <td>
          <span className={`cm-tag cm-tag-${status.tone}`}>{status.label}</span>
        </td>
      </tr>
      <tr>
        <th scope="row">
          <span aria-hidden="true">↗</span> Persona
        </th>
        <td>
          <a href={href(commotionPersonaRoute(job.personaId))}>{persona?.name}</a>
          {' · '}
          <a {...linkProps(jobThreadRoute(job), 'commotion')}>{jobThreadLabel(job)}</a>
        </td>
      </tr>
    </>
  )
}

function FieldRow({
  markId,
  entries,
  group,
  full,
}: {
  markId: PersonId
  entries: readonly DossierEntry[]
  group: FieldGroup<DossierEntry>
  full: boolean
}) {
  const conflict = hasConflict(group)
  const canAddMore = group.multi || group.live.length === 0
  return (
    <div className="cm-field" data-field={group.field}>
      <div className="cm-field-label">
        <span className="cm-field-kind" aria-hidden="true">
          {group.multi ? '☰' : 'Aa'}
        </span>
        {group.label}
      </div>
      <div className="cm-field-values">
        {group.live.length === 0 && <span className="cm-empty">Empty</span>}
        {group.live.length > 0 && (
          <ul className="cm-entries" aria-label={group.label}>
            {group.live.map((entry) => (
              <EntryRow key={entry.id} entry={entry} />
            ))}
          </ul>
        )}
        {conflict && (
          <p className="cm-conflict" role="note">
            ⚠ {group.live.length} different values for one thing. Somebody’s wrong.
          </p>
        )}
        <AddEntry
          markId={markId}
          field={group.field}
          entries={entries}
          full={full}
          another={!canAddMore}
        />
        {group.deleted.length > 0 && (
          <details className="cm-deleted">
            <summary>
              {group.deleted.length} deleted {group.deleted.length === 1 ? 'entry' : 'entries'}
            </summary>
            <ul aria-label={`Deleted ${group.label}`}>
              {group.deleted.map((entry) => (
                <Tombstone key={entry.id} entry={entry} />
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  )
}

function useWho() {
  const { players, selfId } = useGameRoom()
  return (id: string) => playerName(players, selfId, id)
}

function EntryRow({ entry }: { entry: DossierEntry }) {
  const { dispatch, state } = useGameRoom()
  const who = useWho()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(entry.value)
  // Resolved as soon as the host's copy of the entry changes at all (our edit, or a partner's
  // that got there first): either way the page now shows the host's value, never ours.
  const snapshot = JSON.stringify(entry)
  const edit = useCommit<{ kind: 'edit' | 'delete'; before: string }>(
    (p) => snapshot !== p.before,
    () => setEditing(false)
  )
  const p = edit.pending
  const busy = edit.busy
  const how = entryHow(entry)
  const typed = entry.source === 'typed'
  const problem = editProblem(entry, draft)

  const startEdit = () => {
    edit.reset()
    setDraft(entry.value)
    setEditing(true)
  }
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (problem || busy) return
    dispatch({ type: 'editFact', entryId: entry.id, value: draft })
    edit.start({ kind: 'edit', before: snapshot })
  }
  const remove = () => {
    if (busy) return
    dispatch({ type: 'editFact', entryId: entry.id, value: '' })
    edit.start({ kind: 'delete', before: snapshot })
  }

  return (
    <li className={`cm-entry ${typed ? 'cm-entry-typed' : 'cm-entry-clicked'}`}>
      {editing ? (
        <form className="cm-edit" onSubmit={save} aria-label={`Edit ${entry.value}`}>
          <input
            value={draft}
            maxLength={MAX_TYPED_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="New value"
            autoFocus
            disabled={busy}
          />
          <button type="submit" className="cm-btn cm-btn-primary" disabled={!!problem || busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            className="cm-btn"
            onClick={() => {
              edit.reset()
              setEditing(false)
            }}
          >
            Cancel
          </button>
          {entry.source === 'clicked' && (
            <span className="cm-hint">Editing a clicked fact makes it typed (unverified).</span>
          )}
          {problem && problem !== 'Nothing changed.' && <span className="cm-hint">{problem}</span>}
          {edit.failed && <SaveFailed />}
        </form>
      ) : (
        <>
          <div className="cm-entry-main">
            <span className="cm-value">{entry.value}</span>
            {typed && (
              <span
                className="cm-tag cm-tag-unverified"
                title="Typed by hand. Could be right, could be a typo, could be a lie."
              >
                unverified
              </span>
            )}
            <span className="cm-entry-actions">
              <EvidenceButton evidence={{ kind: 'entry', id: entry.id }} />
              <button type="button" className="cm-link-btn" onClick={startEdit} disabled={busy}>
                Edit
              </button>
              <button type="button" className="cm-link-btn" onClick={remove} disabled={busy}>
                {busy && p?.kind === 'delete' ? 'Deleting…' : 'Delete'}
              </button>
            </span>
          </div>
          <div className="cm-byline">
            {how === 'edited' ? (
              <>
                edited by {who(entry.editedBy!)} ·{' '}
                {formatGameStamp(entry.editedAt ?? 0, state.work.now)}
                <span className="cm-byline-old">
                  {' '}
                  (first filed by {who(entry.filedBy)} ·{' '}
                  {formatGameStamp(entry.filedAt, state.work.now)})
                </span>
              </>
            ) : (
              <>
                {how} by {who(entry.filedBy)} · {formatGameStamp(entry.filedAt, state.work.now)}
              </>
            )}
            {how === 'clicked' && <SourceLinks factId={entry.factId} />}
          </div>
          {edit.failed && <SaveFailed />}
        </>
      )}
    </li>
  )
}

function Tombstone({ entry }: { entry: DossierEntry }) {
  const who = useWho()
  const { state } = useGameRoom()
  return (
    <li className="cm-tombstone">
      <s className="cm-value">{entry.value}</s>{' '}
      <span className="cm-byline">
        deleted by {who(entry.deletedBy!)} at{' '}
        {formatGameStamp(entry.deletedAt ?? 0, state.work.now)} ·{' '}
        {entry.editedBy ? 'edited' : entry.source} by {who(entry.editedBy ?? entry.filedBy)}
      </span>{' '}
      <EvidenceButton evidence={{ kind: 'entry', id: entry.id }} />
    </li>
  )
}

/**
 * Typing a value by hand: for one field ("+ Add"), or with a field picker ("+ Add property")
 * for fields not on the page yet.
 */
function AddEntry({
  markId,
  field: fixedField,
  choices,
  entries,
  full,
  another,
}: {
  markId: PersonId
  field?: FieldKey
  choices?: FieldKey[]
  entries: readonly DossierEntry[]
  full: boolean
  another?: boolean
}) {
  const { dispatch, selfId } = useGameRoom()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [picked, setPicked] = useState<FieldKey | ''>('')
  const field = fixedField ?? (picked || undefined)
  // Saved once the host's dossier has our new entry (beyond where the list was when we sent).
  const add = useCommit<{ from: number; field: FieldKey; value: string }>(
    (p) =>
      entries
        .slice(p.from)
        .some(
          (e) =>
            e.filedBy === selfId &&
            e.source === 'typed' &&
            e.field === p.field &&
            e.value === p.value
        ),
    () => {
      setOpen(false)
      setValue('')
      setPicked('')
    }
  )
  const busy = add.busy
  const problem = field ? addProblem(entries, value) : 'Pick a property.'
  const label = field ? FIELDS[field].label : 'Property'
  const picker = !fixedField

  if (!open) {
    if (picker && !choices?.length) return null
    const text = picker ? 'Add property' : another ? 'Another value' : 'Add'
    return (
      <button
        type="button"
        className={picker ? 'cm-add cm-add-prop' : 'cm-add'}
        disabled={full}
        title={full ? 'This page is full' : undefined}
        aria-label={picker ? 'Add property' : `${another ? 'Add another' : 'Add'} ${label}`}
        onClick={() => {
          add.reset()
          setValue('')
          setPicked('')
          setOpen(true)
        }}
      >
        + {text}
      </button>
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (problem || busy || !field) return
    dispatch({ type: 'fileFact', subject: markId, field, value })
    add.start({ from: entries.length, field, value: cleanTyped(value) })
  }

  return (
    <form
      className="cm-edit cm-add-form"
      onSubmit={submit}
      aria-label={picker ? 'Add property' : `Add ${label}`}
    >
      {picker && (
        <select
          value={picked}
          onChange={(e) => setPicked(e.target.value as FieldKey)}
          aria-label="Property"
          disabled={busy}
          autoFocus
        >
          <option value="">Pick a property…</option>
          {choices?.map((f) => (
            <option key={f} value={f}>
              {FIELDS[f].label}
            </option>
          ))}
        </select>
      )}
      <input
        value={value}
        maxLength={MAX_TYPED_LENGTH}
        placeholder={field ? `Type ${label.toLowerCase()}…` : 'Type a value…'}
        onChange={(e) => setValue(e.target.value)}
        aria-label={picker ? 'Value' : `New ${label}`}
        autoFocus={!picker}
        disabled={busy}
      />
      <button type="submit" className="cm-btn cm-btn-primary" disabled={!!problem || busy}>
        {busy ? 'Saving…' : 'Add'}
      </button>
      <button
        type="button"
        className="cm-btn"
        onClick={() => {
          add.reset()
          setOpen(false)
        }}
      >
        Cancel
      </button>
      <span className="cm-hint">
        Typed entries are marked unverified.
        {value.length > MAX_TYPED_LENGTH - 20 && ` ${MAX_TYPED_LENGTH - value.length} left.`}
      </span>
      {add.failed && <SaveFailed />}
    </form>
  )
}

function SaveFailed() {
  return (
    <span className="cm-hint cm-hint-red" role="alert">
      Didn’t save. The host may have dropped out. Try again.
    </span>
  )
}

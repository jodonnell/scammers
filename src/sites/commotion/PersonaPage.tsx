import { Photo } from '../../components/Photo'
import { formatGameStamp } from '../../game/clock'
import type { PersonaEntry } from '../../game/jobs'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import { FIELDS, getPerson, type PersonId } from '../../world'
import { commotionMarkRoute, href, jobThreadRoute, linkProps, profileRoute } from '../links'
import type { SiteInfo } from '../registry'
import { useTabChrome } from '../useTabChrome'
import { SourceLinks } from './SourceLinks'
import { PERSONA_ICON, groupPersona, unsaidPersonaFields } from './workspace'
import { visiblyBurned } from '../../game/jobs'

/**
 * A persona's sheet: her cover story plus everything she has said in replies, each with who
 * said it and in which message. Read-only: the sheet fills in as she talks (the reducer has no
 * action for typing persona facts).
 */
export function PersonaPage({ site, personaId }: { site: SiteInfo; personaId: PersonId }) {
  const { state } = useGameRoom()
  const person = getPerson(personaId)
  const name = person?.name ?? personaId
  const first = name.split(' ')[0]
  useTabChrome(site, name)
  const sheet = state.work.personaSheets[personaId] ?? []
  const groups = groupPersona(sheet)
  const unsaid = unsaidPersonaFields(state.work, personaId)
  const jobs = Object.values(state.work.jobs).filter((j) => j.personaId === personaId)
  // Not until the block shows up in the thread (InstaBrag waits the same way).
  const burned = visiblyBurned(state.work, personaId)
  const igRoute = profileRoute('instabrag', personaId)

  return (
    <main className="cm-page">
      <div className="cm-cover cm-cover-persona" aria-hidden="true" />
      <div className="cm-page-inner">
        <div className="cm-persona-photo">
          <Photo name={person?.photo} label={name} alt={name} size={112} round />
          <span className="cm-persona-badge" aria-hidden="true">
            {PERSONA_ICON}
          </span>
        </div>
        <h1 className="cm-title">{name}</h1>
        <table className="cm-props">
          <tbody>
            <tr>
              <th scope="row">
                <span aria-hidden="true">◉</span> Status
              </th>
              <td>
                {burned ? (
                  <span className="cm-tag cm-tag-red">Burned</span>
                ) : (
                  <span className="cm-tag cm-tag-green">In use</span>
                )}
              </td>
            </tr>
            {igRoute && (
              <tr>
                <th scope="row">
                  <span aria-hidden="true">@</span> InstaBrag
                </th>
                <td>
                  <a {...linkProps(igRoute, 'commotion')}>@{person?.handles.instabrag}</a>
                </td>
              </tr>
            )}
            <tr>
              <th scope="row">
                <span aria-hidden="true">↗</span> Talking to
              </th>
              <td>
                {jobs.length === 0 && <span className="cm-empty">Nobody</span>}
                {jobs.map((job, i) => (
                  <span key={job.id}>
                    {i > 0 && ', '}
                    <a href={href(commotionMarkRoute(job.markId))}>{getPerson(job.markId)?.name}</a>
                  </span>
                ))}
              </td>
            </tr>
          </tbody>
        </table>
        {burned && (
          <p className="cm-callout cm-callout-red" role="status">
            <span aria-hidden="true">🔥</span>
            <span>
              {state.instabrag.locked.includes(personaId)
                ? `InstaBrag locked ${first}’s account after too many logins from a strange device. This sheet is all that’s left of her.`
                : `${first} got reported and her account is locked. This sheet is all that’s left of her.`}
            </span>
          </p>
        )}
        <p className="cm-callout" role="note">
          <span aria-hidden="true">🔒</span>
          <span>
            Read-only. {first}’s sheet fills in as she talks: anything a reply says about her lands
            here, and every later reply has to agree with it. Tell your partner before you give her
            a new hobby.
          </span>
        </p>
        <section className="cm-section">
          <h2 className="cm-h2">What {first} has said</h2>
          <div className="cm-fields">
            {groups.map((group) => (
              <div key={group.field} className="cm-field" data-field={group.field}>
                <div className="cm-field-label">
                  <span className="cm-field-kind" aria-hidden="true">
                    {group.multi ? '☰' : 'Aa'}
                  </span>
                  {group.label}
                </div>
                <div className="cm-field-values">
                  <ul className="cm-entries" aria-label={group.label}>
                    {group.live.map((entry) => (
                      <PersonaRow key={entry.id} entry={entry} />
                    ))}
                  </ul>
                </div>
              </div>
            ))}
            {unsaid.map((field) => (
              <div key={field} className="cm-field" data-field={field}>
                <div className="cm-field-label">
                  <span className="cm-field-kind" aria-hidden="true">
                    Aa
                  </span>
                  {FIELDS[field].label}
                </div>
                <div className="cm-field-values">
                  <span className="cm-empty">Not said yet. The first reply that does decides.</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}

function PersonaRow({ entry }: { entry: PersonaEntry }) {
  const { state, players, selfId } = useGameRoom()
  const job = entry.jobId ? state.work.jobs[entry.jobId] : undefined
  const message = job?.messages.find((m) => m.id === entry.messageId)
  return (
    <li className="cm-entry cm-entry-clicked">
      <div className="cm-entry-main">
        <span className="cm-value">{entry.value}</span>
        {entry.source === 'start' && <span className="cm-tag">cover story</span>}
      </div>
      <div className="cm-byline">
        {entry.source === 'start' ? (
          <>
            in her cover story since {formatGameStamp(entry.at, state.work.now)}
            <SourceLinks factId={entry.factId} />
          </>
        ) : (
          <>
            said by {entry.addedBy ? playerName(players, selfId, entry.addedBy) : 'someone'} ·{' '}
            {formatGameStamp(entry.at, state.work.now)}
            {job && (
              <>
                {' · to '}
                <a {...linkProps(jobThreadRoute(job), 'commotion')}>
                  {getPerson(job.markId)?.name}
                </a>
              </>
            )}
          </>
        )}
      </div>
      {message && <blockquote className="cm-quote">“{message.text}”</blockquote>}
    </li>
  )
}

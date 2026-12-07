import { factFiling } from '../game/filing'
import { MAX_ENTRIES_PER_MARK } from '../game/jobs'
import { useGameRoom } from '../game/room'
import { playerName } from '../game/players'
import { getFact, type FactRef, type Text } from '../world'
import './factText.css'
import { showToast } from './toast'

interface FactTextProps {
  text: Text
  /** Wrapping element. Defaults to a span, so it can sit inside any line of text. */
  as?: 'span' | 'p' | 'div'
  className?: string
}

/**
 * World text with click-to-file: fact references the player can file show a hover affordance
 * and file into the mark's dossier when clicked. Facts already filed show who filed them.
 * Everything else renders as plain text. Use this for all world text on every site.
 */
export function FactText({ text, as: Tag = 'span', className }: FactTextProps) {
  return (
    <Tag className={className}>
      {text.map((part, i) => (typeof part === 'string' ? part : <FactSpan key={i} part={part} />))}
    </Tag>
  )
}

function FactSpan({ part }: { part: FactRef }) {
  const { state, dispatch, players, selfId } = useGameRoom()
  const label = part.text ?? getFact(part.fact)?.display ?? ''
  const filing = factFiling(state, part.fact)

  if (filing.kind === 'plain') {
    return (
      <span className="fact" data-fact={part.fact}>
        {label}
      </span>
    )
  }

  const dossier = `${filing.subjectName}’s dossier`
  const filedBy = filing.kind === 'filed' ? playerName(players, selfId, filing.entry.filedBy) : null
  const full = filing.kind === 'full'
  const title = filedBy
    ? `In ${dossier} (filed by ${filedBy})`
    : full
      ? `${dossier} is full`
      : `Click to file into ${dossier}`

  const onClick = (e: React.MouseEvent) => {
    // Facts can sit inside links (e.g. a search result title): filing shouldn't navigate.
    e.preventDefault()
    e.stopPropagation()
    if (filedBy) {
      showToast(`Already in ${dossier} · filed by ${filedBy}`, 'info')
      return
    }
    if (full) {
      showToast(`${dossier} is full (${MAX_ENTRIES_PER_MARK} entries)`, 'info')
      return
    }
    dispatch({ type: 'fileFact', factId: part.fact })
    showToast(`Filed to ${dossier}`)
  }

  return (
    <button
      type="button"
      className={`fact fact-clickable ${filedBy ? 'fact-filed' : 'fact-fileable'}`}
      data-fact={part.fact}
      data-tip={title}
      aria-label={`${label}: ${title}`}
      onClick={onClick}
    >
      {label}
      {filedBy && (
        <span className="fact-check" aria-hidden="true">
          ✓
        </span>
      )}
    </button>
  )
}

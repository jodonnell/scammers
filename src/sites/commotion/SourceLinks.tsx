import { useGameRoom } from '../../game/room'
import { linkProps } from '../links'
import { siteName, sourceLinks } from './workspace'

/** " · from WorkedUP, InstaBrag": where a fact can be seen, for this player's role. */
export function SourceLinks({ factId }: { factId: string | undefined }) {
  const { state } = useGameRoom()
  const links = sourceLinks(factId, state.myRole)
  if (!links.length) return <span> · from a page you can’t open</span>
  return (
    <>
      {' · from '}
      {links.map((l, i) => (
        <span key={l.site}>
          {i > 0 && ', '}
          <a {...linkProps(l.route, 'commotion')}>{siteName(l.site)}</a>
        </span>
      ))}
    </>
  )
}

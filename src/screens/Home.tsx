import { useGameRoom } from '../game/room'
import { ROLE_INFO } from '../game/state'
import { routeHref } from '../router'
import { SITES, siteIconDataUrl } from '../sites/registry'
import { HowToPlay } from './HowToPlay'
import { RoomInfo } from './RoomInfo'

/** In game: launcher that opens each fake website in its own tab. */
export function Home() {
  const room = useGameRoom()
  const { myRole } = room.state

  return (
    <>
      <section className="panel">
        <p className="eyebrow">Your desk</p>
        {myRole && (
          <p className="muted">
            You're <strong>{ROLE_INFO[myRole].title}</strong>. {ROLE_INFO[myRole].youPerk}
          </p>
        )}
        <p className="muted">Open the sites in their own tabs and arrange them however you like.</p>
        <div className="site-grid">
          {SITES.map((site) => (
            <a
              key={site.id}
              className="site-card"
              href={routeHref(site.id)}
              target="_blank"
              rel="noopener"
            >
              <img src={siteIconDataUrl(site)} alt="" width={36} height={36} />
              <span>
                <strong>{site.name}</strong>
                <span className="site-card-purpose">{site.purpose}</span>
              </span>
            </a>
          ))}
        </div>
      </section>
      <HowToPlay isHost={room.role === 'host'} isMainTab={room.isMainTab} />
      <RoomInfo />
    </>
  )
}

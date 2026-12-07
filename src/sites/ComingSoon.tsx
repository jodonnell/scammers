import type { SiteInfo } from './registry'
import './sites.css'
import { useTabChrome } from './useTabChrome'

/** Placeholder page for a site that hasn't been built yet. */
export function ComingSoon({ site }: { site: SiteInfo }) {
  useTabChrome(site)
  return (
    <div className="site-page coming-soon">
      <header className="site-topbar" style={{ background: site.color, color: site.onColor }}>
        <span className="site-logo">{site.name}</span>
      </header>
      <main className="coming-soon-body">
        <h1 style={{ color: site.color }}>{site.name}</h1>
        <p className="coming-soon-tagline">{site.tagline}</p>
        <p className="coming-soon-note">Under construction.</p>
      </main>
    </div>
  )
}

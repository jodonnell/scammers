import { useState, type FormEvent } from 'react'
import { FactText } from '../../components/FactText'
import { routeHref, useRoute } from '../../router'
import { colorFor } from '../../world/photos'
import { PUBLIC_ACCESS, canSeePage, getPage, type SnoogleDocPage } from '../../world'
import { href, linkProps, snoogleSearchRoute, snoogleTargetRoute } from '../links'
import { findSite, type SiteInfo } from '../registry'
import '../sites.css'
import { useTabChrome } from '../useTabChrome'
import { Logo } from './Logo'
import { search } from './search'
import './snoogle.css'

// Routes: #/snoogle (home), #/snoogle/search/<query>, #/snoogle/away/<docId>.

/** Snoogle: search over the world's public documents. Results link out to the other sites. */
export function Snoogle({ site }: { site: SiteInfo }) {
  const route = useRoute()
  if (route[1] === 'search' && route[2]?.trim()) return <Results site={site} query={route[2]} />
  if (route[1] === 'away' && route[2]) return <Away site={site} docId={route[2]} />
  return <Home site={site} />
}

function go(query: string) {
  const q = query.trim()
  if (q) window.location.hash = href(snoogleSearchRoute(q))
}

function Home({ site }: { site: SiteInfo }) {
  useTabChrome(site)
  const [query, setQuery] = useState('')

  const nosy = () => {
    const top = search(query)[0]
    const target = top && snoogleTargetRoute(top.doc.target, top.doc.id)
    if (target) window.open(href(target), target[0] === 'snoogle' ? '_self' : '_blank')
    else go(query)
  }

  return (
    <div className="site-page sn sn-home">
      <header className="sn-home-top">
        <span>Snail</span>
        <span>Imagery</span>
        <span className="sn-apps" aria-hidden="true">
          ⋮⋮⋮
        </span>
      </header>
      <main className="sn-home-main">
        <Logo />
        <form
          className="sn-home-form"
          role="search"
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            go(query)
          }}
        >
          <SearchBox value={query} onChange={setQuery} autoFocus />
          <div className="sn-home-buttons">
            <button type="submit" className="sn-btn">
              Snoogle Search
            </button>
            <button type="button" className="sn-btn" onClick={nosy}>
              I’m Feeling Nosy
            </button>
          </div>
        </form>
        <p className="sn-offered">
          Snoogle offered in: <span>English</span> <span>Whispered English</span>
        </p>
      </main>
      <footer className="sn-footer">
        <span>Advertising (yours, to everyone)</span>
        <span>Privacy (lol)</span>
        <span>Terms</span>
        <span>How Search Works: it reads everything you’ve ever posted</span>
      </footer>
    </div>
  )
}

function SearchBox({
  value,
  onChange,
  autoFocus,
}: {
  value: string
  onChange: (v: string) => void
  autoFocus?: boolean
}) {
  return (
    <div className="sn-box">
      <svg className="sn-box-icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M15 15l5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        aria-label="Search"
        placeholder="Search anyone. They’ll never know."
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoFocus={autoFocus}
        maxLength={200}
      />
    </div>
  )
}

function ResultsHeader({ query }: { query: string }) {
  const [value, setValue] = useState(query)
  return (
    <header className="sn-results-top">
      <a href={routeHref('snoogle')} className="sn-results-logo">
        <Logo small />
      </a>
      <form
        className="sn-results-form"
        role="search"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          go(value)
        }}
      >
        <SearchBox value={value} onChange={setValue} />
      </form>
    </header>
  )
}

function Results({ site, query }: { site: SiteInfo; query: string }) {
  useTabChrome(site, query)
  const results = search(query)
  // A believable-looking search time that doesn't jump around between renders.
  const seconds = (0.21 + (query.length % 7) * 0.06).toFixed(2)

  return (
    <div className="site-page sn sn-results">
      {/* Keyed so the box resets when the query in the URL changes. */}
      <ResultsHeader key={query} query={query} />
      <nav className="sn-tabs" aria-label="Search type">
        <span className="active">All</span>
        <span>Imagery</span>
        <span>Gossip</span>
        <span>Snail</span>
        <span>Dossiers</span>
      </nav>
      <main className="sn-results-main">
        {results.length ? (
          <>
            <p className="sn-stats">
              About {results.length} result{results.length === 1 ? '' : 's'} ({seconds} seconds)
            </p>
            <ol className="sn-list" aria-label="Search results">
              {results.map(({ doc }) => (
                <Result key={doc.id} doc={doc} />
              ))}
            </ol>
          </>
        ) : (
          <div className="sn-none">
            <p>
              Your search - <strong>{query}</strong> - did not match any documents.
            </p>
            <p>Suggestions:</p>
            <ul>
              <li>Make sure everyone’s names are spelled correctly.</li>
              <li>Try a username, an employer or a city.</li>
              <li>Try fewer words. Nobody is that interesting.</li>
            </ul>
          </div>
        )}
      </main>
    </div>
  )
}

/** "workedup.com › in › derek" → "workedup.com". */
function domainOf(url: string): string {
  return url.split('›')[0]!.trim()
}

/** The site this domain belongs to, if it's one of ours. */
function siteForDomain(domain: string): SiteInfo | undefined {
  return findSite(domain.split('.')[0])
}

function Result({ doc }: { doc: SnoogleDocPage }) {
  const domain = domainOf(doc.url)
  const ours = siteForDomain(domain)
  const target = snoogleTargetRoute(doc.target, doc.id)
  return (
    <li className="sn-result">
      <div className="sn-crumb">
        <span
          className="sn-favicon"
          style={{ background: ours?.color ?? colorFor(domain), color: ours?.onColor ?? '#fff' }}
          aria-hidden="true"
        >
          {ours?.iconLetter ?? domain[0]!.toUpperCase()}
        </span>
        <span className="sn-crumb-text">
          <span className="sn-crumb-site">{ours?.name ?? domain}</span>
          <span className="sn-crumb-url">{doc.url}</span>
        </span>
      </div>
      {target ? (
        <a className="sn-title" {...linkProps(target, 'snoogle')}>
          {doc.title}
        </a>
      ) : (
        <span className="sn-title">{doc.title}</span>
      )}
      <FactText as="p" className="sn-snippet" text={doc.snippet} />
    </li>
  )
}

/** Where off-world results go: a browser-style error page. */
function Away({ site, docId }: { site: SiteInfo; docId: string }) {
  const page = getPage(docId)
  const doc = page?.kind === 'snoogle' && canSeePage(page, PUBLIC_ACCESS) ? page : undefined
  const domain = doc ? domainOf(doc.url) : 'that site'
  useTabChrome(site, domain)
  return (
    <div className="site-page sn sn-away">
      <main className="sn-away-main">
        <div className="sn-away-icon" aria-hidden="true">
          :(
        </div>
        <h1>This site can’t be reached</h1>
        <p>
          <strong>{domain}</strong> took too long to respond. It might be down, or it might just not
          want to talk to you.
        </p>
        <p>Try:</p>
        <ul>
          <li>Checking the connection</li>
          <li>Looking somewhere they post more carelessly</li>
          <li>Asking your partner what they found</li>
        </ul>
        <p className="sn-away-code">ERR_NONE_OF_YOUR_BUSINESS</p>
        <button className="sn-btn" onClick={() => window.history.back()}>
          Back to results
        </button>
      </main>
    </div>
  )
}

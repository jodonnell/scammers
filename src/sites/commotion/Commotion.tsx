import type { ReactNode } from 'react'
import { formatGameTime } from '../../game/clock'
import { useGameRoom } from '../../game/room'
import { ROLE_INFO } from '../../game/state'
import { useRoute } from '../../router'
import { getPerson } from '../../world'
import { commotionHomeRoute, commotionMarkRoute, commotionPersonaRoute, href } from '../links'
import type { SiteInfo } from '../registry'
import '../sites.css'
import { useTabChrome } from '../useTabChrome'
import './commotion.css'
import { DossierPage } from './DossierPage'
import { Logo } from './Logo'
import { PersonaPage } from './PersonaPage'
import {
  MARK_ICON,
  PERSONA_ICON,
  jobStatusLabel,
  listedPersonaIds,
  markGroups,
  markIds,
  personaIds,
} from './workspace'
import { visiblyBurned } from '../../game/jobs'

// Routes (see src/sites/links.ts):
//   #/commotion                       workspace home
//   #/commotion/mark/<personId>       a mark's dossier (shared, editable)
//   #/commotion/persona/<personId>    a persona sheet (shared, read-only)

const HOME_ICON = '🌪️'

/** Commotion: the shared workspace with every mark's dossier and every persona sheet. */
export function Commotion({ site }: { site: SiteInfo }) {
  const route = useRoute()
  const { state } = useGameRoom()
  const marks = markIds(state.work)
  const groups = markGroups(state.work)
  const personas = personaIds(state.work)
  const listed = listedPersonaIds(state.work)
  const id = route[2]
  const markItem = (m: string): TreeItem => ({
    id: m,
    label: name(m),
    icon: MARK_ICON,
    route: commotionMarkRoute(m),
    active: route[1] === 'mark' && id === m,
  })

  let content: ReactNode
  let crumbs: { label: string; icon: string }[] = []
  if (route[1] === 'mark' && id && route.length === 3) {
    const known = marks.includes(id)
    content = known ? (
      <DossierPage site={site} markId={id} />
    ) : (
      <Missing site={site} what="dossier" />
    )
    crumbs = [
      { label: 'Marks', icon: '' },
      ...(known ? [{ label: name(id), icon: MARK_ICON }] : []),
    ]
  } else if (route[1] === 'persona' && id && route.length === 3) {
    const known = personas.includes(id)
    content = known ? (
      <PersonaPage site={site} personaId={id} />
    ) : (
      <Missing site={site} what="persona sheet" />
    )
    crumbs = [
      { label: 'Personas', icon: '' },
      ...(known ? [{ label: name(id), icon: PERSONA_ICON }] : []),
    ]
  } else if (route.length === 1) {
    content = <Home site={site} marks={[...groups.active, ...groups.closed]} personas={listed} />
  } else {
    // Anything else (#/commotion/mark with no id, #/commotion/whatever) is a missing page.
    content = <Missing site={site} what="page" />
  }

  return (
    <div className="site-page cm">
      <aside className="cm-side" aria-label="Workspace">
        <a className="cm-workspace" href={href(commotionHomeRoute())}>
          <span className="cm-ws-icon" aria-hidden="true">
            $
          </span>
          <span>
            <strong>Scam HQ</strong>
            <small>{state.myRole ? ROLE_INFO[state.myRole].title : 'Guest'} · Free plan</small>
          </span>
        </a>
        <div className="cm-side-search" aria-hidden="true">
          🔍 Search (it’s in here)
        </div>
        <a
          className={`cm-side-item ${route.length === 1 ? 'active' : ''}`}
          href={href(commotionHomeRoute())}
        >
          <span aria-hidden="true">🏠</span> Home
        </a>
        <PageTree
          title={groups.active.length ? `Marks · ${groups.active.length} active` : 'Marks'}
          empty={
            groups.closed.length
              ? 'Nobody in play right now.'
              : 'No marks yet. Leads arrive in GeeMale.'
          }
          items={groups.active.map(markItem)}
        />
        {groups.closed.length > 0 && (
          <details
            className="cm-tree cm-tree-closed"
            open={route[1] === 'mark' && !!id && groups.closed.includes(id)}
          >
            <summary>Closed · {groups.closed.length}</summary>
            <ul>
              {groups.closed.map((m) => (
                <TreeLink key={m} item={markItem(m)} />
              ))}
            </ul>
          </details>
        )}
        <PageTree
          title="Personas"
          empty="No personas yet."
          items={listed.map((p) => ({
            id: p,
            label: name(p),
            icon: PERSONA_ICON,
            route: commotionPersonaRoute(p),
            active: route[1] === 'persona' && id === p,
            burned: visiblyBurned(state.work, p),
          }))}
        />
        <p className="cm-side-foot" aria-hidden="true">
          🗑 Trash (all of it)
        </p>
      </aside>
      <div className="cm-body">
        <header className="cm-topbar">
          <nav className="cm-crumbs" aria-label="Breadcrumb">
            <a href={href(commotionHomeRoute())}>
              <Logo />
            </a>
            {crumbs.map((c) => (
              <span key={c.label}>
                <span className="cm-crumb-sep" aria-hidden="true">
                  /
                </span>
                {c.icon && <span aria-hidden="true">{c.icon} </span>}
                {c.label}
              </span>
            ))}
          </nav>
          <span className="cm-topbar-right">
            <span className="cm-shared">Shared with your partner</span>
            <span className="cm-clock" title="Office time">
              {formatGameTime(state.work.now)}
            </span>
          </span>
        </header>
        {content}
      </div>
    </div>
  )
}

function name(personId: string): string {
  return getPerson(personId)?.name ?? personId
}

interface TreeItem {
  id: string
  label: string
  icon: string
  route: string[]
  active: boolean
  burned?: boolean
}

function PageTree({ title, items, empty }: { title: string; items: TreeItem[]; empty: string }) {
  return (
    <section className="cm-tree">
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="cm-tree-empty">{empty}</p>
      ) : (
        <ul>
          {items.map((item) => (
            <TreeLink key={item.id} item={item} />
          ))}
        </ul>
      )}
    </section>
  )
}

function TreeLink({ item }: { item: TreeItem }) {
  return (
    <li>
      <a
        className={`cm-side-item ${item.active ? 'active' : ''}`}
        href={href(item.route)}
        aria-current={item.active ? 'page' : undefined}
      >
        <span aria-hidden="true">{item.icon}</span> {item.label}
        {item.burned && <span className="cm-tag cm-tag-red">burned</span>}
      </a>
    </li>
  )
}

function Home({ site, marks, personas }: { site: SiteInfo; marks: string[]; personas: string[] }) {
  useTabChrome(site, 'Home')
  const { state } = useGameRoom()
  return (
    <main className="cm-page">
      <div className="cm-cover cm-cover-home" aria-hidden="true" />
      <div className="cm-page-inner">
        <div className="cm-page-icon" aria-hidden="true">
          {HOME_ICON}
        </div>
        <h1 className="cm-title">Scam HQ</h1>
        <p className="cm-lede">
          Everything you and your partner know about everyone you’re lying to, in one tidy place.
          Entries record who wrote them. Nobody is guaranteed to be telling the truth.
        </p>
        <h2 className="cm-h2">Marks</h2>
        {marks.length === 0 && <p className="cm-muted">No marks yet. Leads arrive in GeeMale.</p>}
        <ul className="cm-cards">
          {marks.map((m) => {
            const entries = (state.work.dossiers[m] ?? []).filter((e) => !e.deletedBy)
            const jobs = Object.values(state.work.jobs).filter((j) => j.markId === m)
            const status = jobs.length ? jobStatusLabel(jobs[jobs.length - 1]!) : null
            return (
              <li key={m}>
                <a className="cm-card" href={href(commotionMarkRoute(m))}>
                  <span className="cm-card-icon" aria-hidden="true">
                    {MARK_ICON}
                  </span>
                  <strong>
                    {name(m)}
                    {status && (
                      <span className={`cm-tag cm-tag-${status.tone}`}>{status.label}</span>
                    )}
                  </strong>
                  <span className="cm-muted">
                    Dossier · {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
        <h2 className="cm-h2">Personas</h2>
        {personas.length === 0 && <p className="cm-muted">No personas yet.</p>}
        <ul className="cm-cards">
          {personas.map((p) => (
            <li key={p}>
              <a className="cm-card" href={href(commotionPersonaRoute(p))}>
                <span className="cm-card-icon" aria-hidden="true">
                  {PERSONA_ICON}
                </span>
                <strong>{name(p)}</strong>
                <span className="cm-muted">
                  Persona sheet · {(state.work.personaSheets[p] ?? []).length} facts
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}

function Missing({ site, what }: { site: SiteInfo; what: string }) {
  useTabChrome(site, 'Page not found')
  return (
    <main className="cm-page">
      <div className="cm-page-inner cm-missing">
        <div className="cm-page-icon" aria-hidden="true">
          🫥
        </div>
        <h1 className="cm-title">This page doesn’t exist</h1>
        <p className="cm-lede">
          No {what} here. Either nobody made one, or somebody is very good at covering their tracks.
        </p>
        <a href={href(commotionHomeRoute())}>Back to Scam HQ</a>
      </div>
    </main>
  )
}

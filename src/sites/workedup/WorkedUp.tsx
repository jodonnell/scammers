import { FactText } from '../../components/FactText'
import { Photo } from '../../components/Photo'
import { routeHref, useRoute } from '../../router'
import { colorFor } from '../../world/photos'
import {
  PUBLIC_ACCESS,
  getPerson,
  personByHandle,
  textToString,
  visiblePages,
  workedUpProfile,
  workedUpProfiles,
  type WorkedUpProfilePage,
} from '../../world'
import { href, profileRoute } from '../links'
import type { SiteInfo } from '../registry'
import '../sites.css'
import { useTabChrome } from '../useTabChrome'
import { Logo } from './Logo'
import './workedup.css'

// Routes: #/workedup (people you may know), #/workedup/in/<handle> (a profile).

/** Public WorkedUP profiles, through the shared visibility helper. */
function publicProfiles(): WorkedUpProfilePage[] {
  return visiblePages(workedUpProfiles(), PUBLIC_ACCESS)
}

/** WorkedUP: professional profiles, all public. */
export function WorkedUp({ site }: { site: SiteInfo }) {
  const route = useRoute()
  const handle = route[1] === 'in' ? route[2] : undefined
  const person = handle ? personByHandle('workedup', handle) : undefined
  const found = person && workedUpProfile(person.id)
  const profile = found && visiblePages([found], PUBLIC_ACCESS)[0]

  const title = profile ? (getPerson(profile.personId)?.name ?? 'Profile') : 'Profile not found'
  useTabChrome(site, handle ? title : 'Feed')

  return (
    <div className="site-page wu">
      <TopBar />
      <div className="wu-body">
        {handle ? (
          profile ? (
            <Profile profile={profile} />
          ) : (
            <main className="wu-main">
              <section className="wu-card wu-missing">
                <h1>This profile is not available</h1>
                <p>
                  The member may have deleted their account, or finally achieved work-life balance.
                </p>
                <a href={routeHref('workedup')}>Back to your feed</a>
              </section>
            </main>
          )
        ) : (
          <Feed />
        )}
        <Sidebar current={profile?.id} />
      </div>
    </div>
  )
}

function TopBar() {
  return (
    <header className="wu-topbar">
      <div className="wu-topbar-inner">
        <a href={routeHref('workedup')} className="wu-brand">
          <Logo />
        </a>
        <div className="wu-search" aria-hidden="true">
          Search (for a job you’ll also hate)
        </div>
        <nav className="wu-nav" aria-hidden="true">
          <span>Home</span>
          <span>My Network</span>
          <span>Jobs</span>
          <span>Messaging</span>
          <span>
            Notifications<b className="wu-badge">99+</b>
          </span>
        </nav>
      </div>
    </header>
  )
}

function Profile({ profile }: { profile: WorkedUpProfilePage }) {
  const name = getPerson(profile.personId)?.name ?? 'WorkedUP member'
  return (
    <main className="wu-main">
      <section className="wu-card wu-intro">
        <div className="wu-banner" style={{ background: bannerFor(name) }} />
        <Photo
          name={profile.photo}
          alt={name}
          label={name}
          size={152}
          round
          className="wu-headshot"
        />
        <div className="wu-intro-text">
          <h1 className="wu-name">{name}</h1>
          <FactText as="p" className="wu-headline" text={profile.headline} />
          <p className="wu-location">
            <FactText text={profile.location} /> ·{' '}
            <span className="wu-faux-link">Contact info</span>
          </p>
          <p className="wu-connections">
            {profile.connections >= 500 ? '500+' : profile.connections} connections
          </p>
          <div className="wu-actions">
            <button className="wu-btn wu-btn-primary" disabled title="They’d never accept.">
              Connect
            </button>
            <button className="wu-btn" disabled title="Use a persona for that.">
              Message
            </button>
            <button className="wu-btn" disabled title="There is no more.">
              More
            </button>
          </div>
        </div>
      </section>

      <section className="wu-card">
        <h2>About</h2>
        <FactText as="p" className="wu-about" text={profile.about} />
      </section>

      <section className="wu-card">
        <h2>Experience</h2>
        <ul className="wu-exp-list">
          {profile.experience.map((exp, i) => {
            const company = textToString(exp.company)
            return (
              <li key={i} className="wu-exp">
                <span
                  className="wu-exp-logo"
                  style={{ background: colorFor(company) }}
                  aria-hidden="true"
                >
                  {company[0]}
                </span>
                <div>
                  <FactText as="p" className="wu-exp-title" text={exp.title} />
                  <FactText as="p" className="wu-exp-company" text={exp.company} />
                  <p className="wu-exp-dates">{exp.dates}</p>
                  {exp.description && (
                    <FactText as="p" className="wu-exp-desc" text={exp.description} />
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="wu-card">
        <h2>Education</h2>
        <ul className="wu-plain-list">
          {profile.education.map((ed) => (
            <li key={ed}>{ed}</li>
          ))}
        </ul>
      </section>

      <section className="wu-card">
        <h2>Skills</h2>
        <ul className="wu-skills">
          {profile.skills.map((skill) => (
            <li key={skill}>
              <strong>{skill}</strong>
              <span>{endorsement(skill)}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}

function Feed() {
  return (
    <main className="wu-main">
      <section className="wu-card">
        <h2>People you may know</h2>
        <p className="wu-sub">Based on your search history, which we have opinions about.</p>
        <ul className="wu-pymk">
          {publicProfiles().map((p) => (
            <ProfileLink key={p.id} profile={p} big />
          ))}
        </ul>
      </section>
      <section className="wu-card wu-post">
        <p className="wu-post-author">
          <strong>Brayden Thrust</strong> · Chief Synergy Officer · 2h
        </p>
        <p>I fired my whole team today. Here’s what it taught me about leadership. 🧵 (1/47)</p>
        <p className="wu-post-stats">8,412 reactions · 1,206 comments</p>
      </section>
    </main>
  )
}

function ProfileLink({ profile, big }: { profile: WorkedUpProfilePage; big?: boolean }) {
  const name = getPerson(profile.personId)?.name ?? 'WorkedUP member'
  const route = profileRoute('workedup', profile.personId)
  return (
    <li className={big ? 'wu-person wu-person-big' : 'wu-person'}>
      <Photo name={profile.photo} alt={name} label={name} size={big ? 72 : 48} round />
      <div>
        {route ? (
          <a href={href(route)} className="wu-person-name">
            {name}
          </a>
        ) : (
          <span className="wu-person-name">{name}</span>
        )}
        <p className="wu-person-headline">{textToString(profile.headline)}</p>
      </div>
    </li>
  )
}

function Sidebar({ current }: { current?: string }) {
  const others = publicProfiles().filter((p) => p.id !== current)
  return (
    <aside className="wu-side">
      <section className="wu-card">
        <h2 className="wu-side-title">People also viewed</h2>
        <ul className="wu-people">
          {others.map((p) => (
            <ProfileLink key={p.id} profile={p} />
          ))}
        </ul>
      </section>
      <section className="wu-card wu-ad">
        <p className="wu-ad-label">Promoted</p>
        <p>
          <strong>CreepCheck Premium.</strong> See who someone <em>really</em> is: salary,
          relatives, regrets.
        </p>
      </section>
    </aside>
  )
}

const ENDORSEMENTS = [
  'Endorsed by 3 people who have never met them',
  'Endorsed by a former manager (under duress)',
  'Endorsed by their mom',
  'Endorsed by 41 bots',
  'Endorsed by someone who wants a referral',
  'Endorsed by an ex-coworker, as a threat',
]

/** A silly endorsement line, stable per skill. */
function endorsement(skill: string): string {
  let hash = 0
  for (const ch of skill) hash = (hash * 31 + ch.charCodeAt(0)) | 0
  return ENDORSEMENTS[Math.abs(hash) % ENDORSEMENTS.length]!
}

const BANNERS = [
  'linear-gradient(120deg, #a0b4c8, #d6e2ec)',
  'linear-gradient(120deg, #c9b79c, #efe4d2)',
  'linear-gradient(120deg, #9fb8a5, #dbe8dc)',
  'linear-gradient(120deg, #b3a6c9, #e2dcef)',
]

function bannerFor(name: string): string {
  return BANNERS[name.length % BANNERS.length]!
}

import { useEffect, useRef, useState } from 'react'
import { FactText } from '../../components/FactText'
import { OfficeClosed } from '../../components/OfficeClosed'
import { Photo } from '../../components/Photo'
import { useOfficeOpen } from '../../components/useOfficeOpen'
import { formatDayTime, formatGameStamp } from '../../game/clock'
import { fakebookPersonas } from '../../game/fakebook'
import { visiblyBurned } from '../../game/jobs'
import type { PeekEntry } from '../../game/peeks'
import { playerName } from '../../game/players'
import { useGameRoom } from '../../game/room'
import type { GameView } from '../../game/state'
import { usePeek } from '../../game/usePeek'
import { routeHref, useRoute } from '../../router'
import {
  PUBLIC_ACCESS,
  canSeePage,
  fakebookAllPosts,
  fakebookProfile,
  fakebookTimeline,
  fakebookWallOf,
  getPage,
  getPerson,
  personByHandle,
  visiblePages,
  type Comment,
  type FakebookPostPage,
  type PersonId,
} from '../../world'
import { fakebookPostRoute, href, instaBragInboxRoute, linkProps, profileRoute } from '../links'
import type { SiteInfo } from '../registry'
import '../sites.css'
import { useTabChrome } from '../useTabChrome'
import './fakebook.css'
import { Logo } from './Logo'

// Routes (see src/sites/links.ts):
//   #/fakebook                 news feed: every public post, plus what this player's session shows
//   #/fakebook/u/<handle>      a person's timeline
//   #/fakebook/p/<pageId>      one post
//
// Public pages always render with PUBLIC_ACCESS through the shared visibility helper. Friends-only
// posts come only from the player's view (GameView.fakebook.posts), filled on the host from their
// Fakebook session (src/game/fakebook) and their free peeks, never from the bundled world data.

/** Fakebook: status updates, life events, memes and the personas' friends' private posts. */
export function Fakebook({ site }: { site: SiteInfo }) {
  const route = useRoute()
  const { state } = useGameRoom()
  let content
  if (route[1] === 'u' && route[2]) content = <ProfilePage site={site} handle={route[2]} />
  else if (route[1] === 'p' && route[2]) content = <PostPage site={site} pageId={route[2]} />
  else content = <FeedPage site={site} />

  return (
    <div className="site-page fb">
      <header className="fb-topbar">
        <a href={routeHref('fakebook')} className="fb-brand">
          <Logo />
        </a>
        <div className="fb-search" aria-hidden="true">
          🔍 Search Fakebook (or just ask your aunt)
        </div>
        <nav className="fb-nav" aria-label="Fakebook">
          <a href={routeHref('fakebook')} className={!route[1] ? 'active' : ''}>
            Home
          </a>
          <span className="fb-clock" title="Office time">
            {formatDayTime(state.work.now)}
          </span>
          <SwitchAccount />
        </nav>
      </header>
      <LoginWarning />
      {content}
    </div>
  )
}

// ---- Pages ----

function byDate(a: FakebookPostPage, b: FakebookPostPage): number {
  return b.date.localeCompare(a.date) || a.id.localeCompare(b.id)
}

/** Public posts from the world plus the friends-only posts in this player's view. */
function feedPosts(state: GameView): FakebookPostPage[] {
  return [...visiblePages(fakebookAllPosts(), PUBLIC_ACCESS), ...state.fakebook.posts].sort(byDate)
}

/** A timeline: its public posts plus the friends-only ones this player's view carries. */
function timelinePosts(state: GameView, personId: PersonId): FakebookPostPage[] {
  const pub = visiblePages(fakebookTimeline(personId), PUBLIC_ACCESS)
  const friends = state.fakebook.posts.filter((p) => fakebookWallOf(p) === personId)
  return [...pub, ...friends].sort(byDate)
}

function FeedPage({ site }: { site: SiteInfo }) {
  const { state } = useGameRoom()
  useTabChrome(site, 'News Feed')
  const as = state.fakebook.as
  const asPerson = as ? getPerson(as) : undefined
  const asRoute = as ? profileRoute('fakebook', as) : null
  const posts = feedPosts(state)
  return (
    <main className="fb-columns">
      <aside className="fb-left" aria-label="Shortcuts">
        {asPerson && asRoute ? (
          <a className="fb-shortcut" href={href(asRoute)}>
            <Avatar personId={asPerson.id} size={32} /> {asPerson.name}
          </a>
        ) : (
          <p className="fb-muted">You’re browsing as the public. Switch account to log in.</p>
        )}
        <span className="fb-shortcut fb-shortcut-off">
          👥 Groups (3 invites from someone named Deb)
        </span>
        <span className="fb-shortcut fb-shortcut-off">
          🏪 Marketplace: used treadmill, never used
        </span>
        <span className="fb-shortcut fb-shortcut-off">🎂 Birthdays: you missed 4</span>
        <span className="fb-shortcut fb-shortcut-off">🕰 Memories: you, 2011, regrettable</span>
      </aside>
      <section className="fb-feed" aria-label="News Feed">
        <div className="fb-card fb-composer" aria-hidden="true">
          {asPerson ? (
            <>
              <Avatar personId={asPerson.id} size={36} />
              <span>What’s on your mind, {asPerson.name.split(' ')[0]}? (Please don’t.)</span>
            </>
          ) : (
            <span>Log in to tell 212 people about your lunch.</span>
          )}
        </div>
        {posts.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </section>
      <aside className="fb-right" aria-label="Sidebar">
        <div className="fb-card fb-sponsored">
          <h2>Sponsored</h2>
          <p>
            <strong>Hot Singles In Your Area</strong> are also running scams. Compete on price.
          </p>
          <p>
            <strong>Essential Oils Opportunity</strong>: be your own boss, and your aunt’s boss.
          </p>
        </div>
        <PeekLog />
      </aside>
    </main>
  )
}

function ProfilePage({ site, handle }: { site: SiteInfo; handle: string }) {
  const { state } = useGameRoom()
  const person = personByHandle('fakebook', handle)
  const profile = person ? fakebookProfile(person.id) : undefined
  const visible = profile && canSeePage(profile, PUBLIC_ACCESS) ? profile : undefined
  useTabChrome(site, visible ? visible.displayName : 'Page not found')
  if (!person || !visible) return <NotFound what="This content isn’t available right now." />
  const posts = timelinePosts(state, person.id)
  const jobs = Object.values(state.work.jobs)
  const isPersona = jobs.some((j) => j.personaId === person.id)
  const locked = visiblyBurned(state.work, person.id) || state.instabrag.locked.includes(person.id)
  const as = state.fakebook.as
  const friendList = state.fakebook.friendLists[person.id]
  const first = person.name.split(' ')[0]
  const asFirst = as ? getPerson(as)?.name.split(' ')[0] : null

  return (
    <main className="fb-profile-page">
      <header className="fb-card fb-profile">
        <div className="fb-cover" aria-hidden="true" />
        <div className="fb-profile-head">
          <span className="fb-profile-pic">
            <Avatar personId={person.id} size={128} />
          </span>
          <div>
            <h1>{visible.displayName}</h1>
            <p className="fb-muted">
              {visible.friendCount.toLocaleString('en-US')} friends · on Fakebook since{' '}
              {visible.joined}
            </p>
          </div>
          {isPersona && (
            <a className="fb-btn" {...linkProps(instaBragInboxRoute(), 'fakebook')}>
              {first}’s DMs are on InstaBrag
            </a>
          )}
        </div>
      </header>
      {locked && (
        <p className="fb-locked" role="status">
          {state.instabrag.locked.includes(person.id)
            ? 'This account is locked for suspicious activity, along with its linked InstaBrag. Nobody can log in.'
            : 'This account has been restricted after reports. Its posts stay up while Fakebook reviews them sometime this decade.'}
        </p>
      )}
      <div className="fb-profile-cols">
        <aside className="fb-profile-side">
          <section className="fb-card" aria-labelledby="fb-intro">
            <h2 id="fb-intro">Intro</h2>
            <FactText as="p" className="fb-bio" text={visible.bio} />
            <ul className="fb-intro">
              {visible.intro.map((line, i) => (
                <li key={i}>
                  <FactText text={line} />
                </li>
              ))}
            </ul>
          </section>
          {friendList ? (
            <section className="fb-card fb-friends" aria-label={`${first}’s friends`}>
              <h2>Friends</h2>
              {friendList.length ? (
                <ul>
                  {friendList.map((id) => (
                    <FriendChip key={id} personId={id} />
                  ))}
                </ul>
              ) : (
                <p className="fb-muted">No friends yet. Fakebook is concerned.</p>
              )}
            </section>
          ) : (
            <section className="fb-card fb-private" role="note">
              <span aria-hidden="true">🔒</span>{' '}
              {asFirst
                ? `${first} shares some posts and the friend list with friends only, and ${asFirst} isn’t a friend.`
                : `${first} shares some posts and the friend list with friends only. Switch account to a persona who’s friends with ${first} to see them.`}
              <ProfilePeek personId={person.id} first={first} />
            </section>
          )}
        </aside>
        <section className="fb-timeline" aria-label="Posts">
          {posts.length ? (
            posts.map((post) => <PostCard key={post.id} post={post} />)
          ) : (
            <p className="fb-card fb-muted">No posts to show. Or none you’re allowed to see.</p>
          )}
        </section>
      </div>
    </main>
  )
}

function PostPage({ site, pageId }: { site: SiteInfo; pageId: string }) {
  const { state, selfId } = useGameRoom()
  const page = getPage(pageId)
  // Friends-only posts only ever come from the player's view, never from the world data.
  const post =
    page?.kind === 'fakebookPost' && canSeePage(page, PUBLIC_ACCESS)
      ? page
      : state.fakebook.posts.find((p) => p.id === pageId)
  const author = post ? getPerson(post.authorId) : undefined
  useTabChrome(site, post && author ? `${author.name} on Fakebook` : 'Content not available')
  if (!post) {
    return (
      <NotFound what="This post isn’t available. It may have been deleted, or it’s shared with friends only." />
    )
  }
  const viaPeek = state.peeks.log.some(
    (p) => p.tool === 'fakebook' && p.by === selfId && p.postId === post.id
  )
  return (
    <main className="fb-single">
      {viaPeek && (
        <p className="fb-peek-note">
          <span aria-hidden="true">👁</span> You’re seeing this through a free peek. It’s logged.
        </p>
      )}
      <PostCard post={post} />
    </main>
  )
}

// ---- Pieces ----

function PostCard({ post }: { post: FakebookPostPage }) {
  const wall = post.wallId && post.wallId !== post.authorId ? post.wallId : null
  return (
    <article className="fb-card fb-post" aria-label={`Post by ${nameOf(post.authorId)}`}>
      <header className="fb-post-head">
        <Avatar personId={post.authorId} size={40} />
        <div>
          <p className="fb-post-who">
            <PersonLink personId={post.authorId} />
            {wall && (
              <>
                {' ▸ '}
                <PersonLink personId={wall} />
              </>
            )}
            {post.group && (
              <>
                {' ▸ '}
                <strong>{post.group}</strong>
              </>
            )}
            {post.feeling && <span className="fb-feeling"> is feeling {post.feeling}.</span>}
          </p>
          <p className="fb-post-meta">
            <a href={href(fakebookPostRoute(post.id))}>{formatDate(post.date)}</a> ·{' '}
            {post.access === 'friends' ? (
              <span className="fb-audience" title="Friends">
                <span aria-hidden="true">👥</span> Friends
              </span>
            ) : (
              <span className="fb-audience" title="Public">
                <span aria-hidden="true">🌎</span> Public
              </span>
            )}
          </p>
        </div>
      </header>
      {post.lifeEvent && (
        <p className="fb-life-event">
          <span aria-hidden="true">✨</span> {post.lifeEvent}
        </p>
      )}
      <FactText as="p" className="fb-post-text" text={post.text} />
      {post.meme && (
        <figure className="fb-meme" aria-label={`Meme: ${post.meme.top} ${post.meme.bottom ?? ''}`}>
          <span className="fb-meme-top">{post.meme.top}</span>
          <span className="fb-meme-picture" aria-hidden="true">
            {post.meme.picture}
          </span>
          {post.meme.bottom && <span className="fb-meme-bottom">{post.meme.bottom}</span>}
        </figure>
      )}
      <footer className="fb-post-stats">
        <span>
          <span aria-hidden="true">👍❤️😆</span> {post.reactions}
        </span>
        <span>
          {post.comments.length} {post.comments.length === 1 ? 'comment' : 'comments'}
          {post.shares ? ` · ${post.shares} ${post.shares === 1 ? 'share' : 'shares'}` : ''}
        </span>
      </footer>
      {post.comments.length > 0 && (
        <ul className="fb-comments" aria-label="Comments">
          {post.comments.map((c, i) => (
            <CommentView key={i} comment={c} />
          ))}
        </ul>
      )}
    </article>
  )
}

function CommentView({ comment }: { comment: Comment }) {
  const id = typeof comment.author === 'string' ? comment.author : null
  return (
    <li className="fb-comment">
      {id ? <Avatar personId={id} size={30} /> : <Initials name={nameOfComment(comment)} />}
      <div className="fb-comment-bubble">
        {id ? <PersonLink personId={id} /> : <strong>{nameOfComment(comment)}</strong>}{' '}
        <FactText text={comment.text} />
      </div>
    </li>
  )
}

function PersonLink({ personId }: { personId: PersonId }) {
  const route = profileRoute('fakebook', personId)
  return route ? (
    <a className="fb-name" href={href(route)}>
      {nameOf(personId)}
    </a>
  ) : (
    <strong className="fb-name">{nameOf(personId)}</strong>
  )
}

function FriendChip({ personId }: { personId: PersonId }) {
  return (
    <li>
      <Avatar personId={personId} size={28} />
      <PersonLink personId={personId} />
    </li>
  )
}

function Avatar({ personId, size }: { personId: PersonId; size: number }) {
  const person = getPerson(personId)
  return (
    <Photo
      name={person?.photo}
      label={person?.name ?? personId}
      alt={person?.name ?? personId}
      size={size}
      round
      className="fb-avatar"
    />
  )
}

function Initials({ name }: { name: string }) {
  return <Photo label={name} alt={name} size={30} round className="fb-avatar" />
}

function nameOf(personId: PersonId): string {
  return getPerson(personId)?.name ?? personId
}

function nameOfComment(comment: Comment): string {
  return typeof comment.author === 'string' ? nameOf(comment.author) : comment.author.handle
}

// ---- Free peeks ----

type FbPeek = Extract<PeekEntry, { tool: 'fakebook' }>

function PeeksLeft({ left }: { left: number }) {
  return (
    <strong className="fb-peeks-left">
      {left === 0
        ? 'No free peeks left today'
        : `${left} free ${left === 1 ? 'peek' : 'peeks'} left today`}
    </strong>
  )
}

/**
 * Player A's free peek from a timeline's friends-only note: the newest friends-only post on it
 * that one of the partner's personas can see and A can't yet. Same rules as InstaBrag's: every
 * profile offers it, and it's spent even when there's nothing.
 */
function ProfilePeek({ personId, first }: { personId: PersonId; first: string }) {
  const { state, selfId } = useGameRoom()
  const { peek, busy } = usePeek()
  const { left, into, log } = state.peeks
  if (into !== 'instabrag' || state.phase !== 'playing') return null
  const last = log.find(
    (p): p is FbPeek => p.tool === 'fakebook' && p.by === selfId && p.personId === personId
  )
  return (
    <span className="fb-peek">
      <button
        type="button"
        className="fb-btn fb-btn-peek"
        disabled={left <= 0 || busy}
        onClick={() => peek({ tool: 'fakebook', personId })}
      >
        Peek (free)
      </button>{' '}
      <PeeksLeft left={left} />
      <small>
        A free peek shows the newest friends-only post on {first}’s timeline that one of your
        partner’s personas can see and you can’t. If there isn’t one, the peek is still used. Your
        partner sees the log.
      </small>
      {last && !last.postId && (
        <small className="fb-peek-result" role="status">
          Last peek ({formatGameStamp(last.at, state.work.now)}): nothing new on {first}’s timeline.
        </small>
      )}
    </span>
  )
}

function peekText(entry: FbPeek): string {
  const who = nameOf(entry.personId)
  if (!entry.postId) return `${who}’s friends-only posts, and saw nothing new`
  const post = getPage(entry.postId)
  const date = post?.kind === 'fakebookPost' ? formatDate(post.date) : 'some day'
  return `a friends-only post on ${who}’s timeline (${date})`
}

/** Every Fakebook free peek: A's own, or (for Player B) who looked through the personas. */
function PeekLog() {
  const { state, players, selfId } = useGameRoom()
  const { left, into } = state.peeks
  const log = state.peeks.log.filter((p): p is FbPeek => p.tool === 'fakebook')
  if (into !== 'instabrag' && !log.length) return null
  return (
    <section className="fb-card fb-peeklog" aria-labelledby="fb-peeklog">
      <h2 id="fb-peeklog">Free peeks</h2>
      {into === 'instabrag' ? (
        <p>
          <PeeksLeft left={left} /> (shared with InstaBrag). Use one from the 🔒 note on any
          timeline. Your partner sees this log too.
        </p>
      ) : (
        <p>
          Your partner can spend free peeks to see single friends-only posts through your personas.
          Every one shows up here.
        </p>
      )}
      {log.length ? (
        <ul>
          {log.map((e, i) => {
            const who = playerName(players, selfId, e.by)
            return (
              <li key={i}>
                <span>
                  <strong>{who === 'you' ? 'You' : who}</strong> peeked at{' '}
                  {e.postId ? (
                    <a href={href(fakebookPostRoute(e.postId))}>{peekText(e)}</a>
                  ) : (
                    peekText(e)
                  )}
                </span>{' '}
                <time>{formatGameStamp(e.at, state.work.now)}</time>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="fb-muted">No Fakebook peeks used yet.</p>
      )}
    </section>
  )
}

// ---- Switch account ----

/**
 * Log in as one of the operation's personas, or log out. Its own session, separate from
 * InstaBrag's. Player B's burner phone logs in quietly; anyone else is warned first, since it
 * raises the persona's suspicious-login meter on the host (the same meter InstaBrag uses).
 */
function SwitchAccount() {
  const { state, dispatch } = useGameRoom()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const { as, unrecognized } = state.fakebook
  const playing = state.phase === 'playing' && !!state.myRole
  const officeOpen = useOfficeOpen()

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  if (!playing) return null
  const switchTo = (personaId: PersonId | null) => {
    setOpen(false)
    if (personaId !== as) dispatch({ type: 'fakebookSwitch', personaId })
  }
  const current = as ? getPerson(as) : undefined

  return (
    <div className="fb-switch" ref={box}>
      <button
        type="button"
        className="fb-switch-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        aria-label={`Switch account (now ${current ? current.name : 'logged out'})`}
      >
        {as ? <Avatar personId={as} size={26} /> : <span className="fb-switch-anon">?</span>}
        <span className="fb-switch-name">{current ? current.name : 'Logged out'}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="fb-switch-menu" role="menu" aria-label="Switch account">
          <p className="fb-switch-title">Switch account</p>
          {unrecognized && (
            <p className="fb-switch-warn">
              This computer isn’t the burner phone. Fakebook will see a new device, and it tells
              InstaBrag everything.
            </p>
          )}
          {!officeOpen && <OfficeClosed />}
          {fakebookPersonas().map((p) => {
            const isLocked =
              state.instabrag.locked.includes(p.id) || visiblyBurned(state.work, p.id)
            return (
              <button
                key={p.id}
                type="button"
                role="menuitemradio"
                aria-checked={as === p.id}
                disabled={isLocked || !officeOpen}
                onClick={() => switchTo(p.id)}
              >
                <Avatar personId={p.id} size={28} />
                <span>
                  <strong>{p.name}</strong>
                  <small>{isLocked ? 'Locked' : `fakebook.com/${p.handles.fakebook}`}</small>
                </span>
              </button>
            )
          })}
          <button
            type="button"
            role="menuitemradio"
            aria-checked={as === null}
            onClick={() => switchTo(null)}
          >
            <span className="fb-switch-anon">?</span>
            <span>
              <strong>Public</strong>
              <small>Logged out</small>
            </span>
          </button>
        </div>
      )}
    </div>
  )
}

/** Logged into a persona from an unrecognized device: Fakebook lets you know it noticed. */
function LoginWarning() {
  const { state } = useGameRoom()
  const { as, warning } = state.fakebook
  if (!as || !warning) return null
  const name = nameOf(as)
  return (
    <div className="fb-login-warning" role="alert">
      <strong>
        {warning === 'unusual'
          ? `We’re worried about ${name}’s account.`
          : `New login to ${name}’s account from an unrecognized device.`}
      </strong>{' '}
      {warning === 'unusual'
        ? 'Fakebook Account Safety is one more strange login away from locking it, and her InstaBrag with it.'
        : 'This isn’t her usual phone. Fakebook has emailed the account, and every minute you stay looks worse.'}
    </div>
  )
}

function NotFound({ what }: { what: string }) {
  return (
    <main className="fb-single">
      <section className="fb-card fb-notfound">
        <h1>This content isn’t available right now</h1>
        <p>{what}</p>
        <a href={routeHref('fakebook')}>Go to News Feed</a>
      </section>
    </main>
  )
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/** "2026-11-20" → "November 20, 2026". */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${MONTHS[(m ?? 1) - 1]} ${d}, ${y}`
}

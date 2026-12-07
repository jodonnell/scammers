import { useEffect, useRef, useState } from 'react'
import { FactText } from '../../components/FactText'
import { Photo } from '../../components/Photo'
import { formatGameTime } from '../../game/clock'
import { switchablePersonas } from '../../game/instabrag'
import { visiblyBurned } from '../../game/jobs'
import { useGameRoom } from '../../game/room'
import type { GameView } from '../../game/state'
import { routeHref, useRoute } from '../../router'
import {
  PUBLIC_ACCESS,
  canSeePage,
  getPage,
  getPerson,
  instaBragAllPosts,
  instaBragPosts,
  instaBragProfile,
  personByHandle,
  textToString,
  visiblePages,
  type Comment,
  type InstaBragPostPage,
  type InstaBragProfilePage,
  type PersonId,
} from '../../world'
import {
  href,
  instaBragDmRoute,
  instaBragInboxRoute,
  instaBragPostRoute,
  profileRoute,
} from '../links'
import type { SiteInfo } from '../registry'
import '../sites.css'
import { useTabChrome } from '../useTabChrome'
import './instabrag.css'
import { Avatar } from './Avatar'
import { Logo } from './Logo'
import { Messages } from './Messages'
import { dmJobs, yourMoveCount } from './threads'

// Routes (see src/sites/links.ts):
//   #/instabrag                 explore: every public post
//   #/instabrag/u/<handle>      profile
//   #/instabrag/p/<pageId>      post
//   #/instabrag/dm[/<jobId>]    the personas' DMs (shared by both players)
//
// The public side always renders with PUBLIC_ACCESS through the shared visibility helper.
// Friends-only posts come only from the player's view (GameView.instabrag.posts), which the host
// fills from their switch-user session (src/game/instabrag), never from the bundled world data:
// logged out, or logged in as someone who isn't the author's friend, their routes say "not
// available".

/** InstaBrag: public profiles and posts, plus the personas' shared DMs. */
export function InstaBrag({ site }: { site: SiteInfo }) {
  const route = useRoute()
  const { state } = useGameRoom()
  const waiting = yourMoveCount(state.work, dmJobs(state.work))
  const inDms = route[1] === 'dm'

  let content
  if (route[1] === 'u' && route[2]) content = <ProfilePage site={site} handle={route[2]} />
  else if (route[1] === 'p' && route[2]) content = <PostPage site={site} pageId={route[2]} />
  else if (inDms) content = <Messages site={site} jobId={route[2]} />
  else content = <ExplorePage site={site} />

  return (
    <div className="site-page ib">
      <header className="ib-topbar">
        <a href={routeHref('instabrag')} className="ib-brand">
          <Logo />
        </a>
        <div className="ib-search" aria-hidden="true">
          Search (everyone’s watching)
        </div>
        <nav className="ib-nav" aria-label="InstaBrag">
          <a href={routeHref('instabrag')} className={!inDms ? 'active' : ''}>
            Explore
          </a>
          <a href={href(instaBragInboxRoute())} className={inDms ? 'active' : ''}>
            Messages
            {waiting > 0 && (
              <span className="ib-badge" aria-label={`${waiting} waiting for a reply`}>
                {waiting}
              </span>
            )}
          </a>
          <span className="ib-clock" title="Office time">
            {formatGameTime(state.work.now)}
          </span>
          <SwitchUser />
        </nav>
      </header>
      <LoginWarning />
      {content}
    </div>
  )
}

// ---- Pages ----

/** Public posts from the world, plus the friends-only posts this player's session shows. */
function postsFor(state: GameView, authorId?: PersonId): InstaBragPostPage[] {
  const pub = visiblePages(authorId ? instaBragPosts(authorId) : instaBragAllPosts(), PUBLIC_ACCESS)
  const friends = state.instabrag.posts.filter((p) => !authorId || p.authorId === authorId)
  return [...pub, ...friends].sort(
    (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)
  )
}

function ExplorePage({ site }: { site: SiteInfo }) {
  const { state } = useGameRoom()
  useTabChrome(site, 'Explore')
  const posts = postsFor(state)
  return (
    <main className="ib-main">
      <section className="ib-explore-head">
        <h1>Explore</h1>
        <p>Strangers’ best days, curated by an algorithm that knows you’re lonely.</p>
        <a className="ib-btn ib-btn-primary" href={href(instaBragInboxRoute())}>
          Open your personas’ DMs
        </a>
      </section>
      <PostGrid posts={posts} showAuthor />
    </main>
  )
}

function ProfilePage({ site, handle }: { site: SiteInfo; handle: string }) {
  const { state } = useGameRoom()
  const person = personByHandle('instabrag', handle)
  const profile = person ? instaBragProfile(person.id) : undefined
  const visible = profile && canSeePage(profile, PUBLIC_ACCESS) ? profile : undefined
  useTabChrome(site, visible ? `@${visible.handle}` : 'Page not found')
  if (!person || !visible) {
    return <NotFound what="Sorry, this page isn’t available. Maybe they blocked you. Maybe you." />
  }
  const posts = postsFor(state, person.id)
  const jobs = Object.values(state.work.jobs)
  const markJob = jobs.find((j) => j.markId === person.id)
  const isPersona = jobs.some((j) => j.personaId === person.id)
  const locked = visiblyBurned(state.work, person.id) || state.instabrag.locked.includes(person.id)
  const as = state.instabrag.as
  const friendList = state.instabrag.friendLists[person.id]
  const first = person.name.split(' ')[0]
  const asFirst = as ? getPerson(as)?.name.split(' ')[0] : null

  return (
    <main className="ib-main">
      {locked && (
        <p className="ib-locked" role="status">
          {state.instabrag.locked.includes(person.id)
            ? 'This account is locked for suspicious activity: too many logins from a device InstaBrag didn’t recognize. Its posts stay up. Nobody can log in or send messages from it.'
            : 'This account is locked after multiple reports. Its posts stay up while InstaBrag’s Trust & Vibes team “looks into it”. Messaging is disabled.'}
        </p>
      )}
      <ProfileHeader profile={visible} postCount={posts.length}>
        {markJob && (
          <a className="ib-btn ib-btn-primary" href={href(instaBragDmRoute(markJob.id))}>
            Message
          </a>
        )}
        {isPersona && (
          <a className="ib-btn" href={href(instaBragInboxRoute())}>
            Open {person.name.split(' ')[0]}’s DMs
          </a>
        )}
      </ProfileHeader>
      {friendList ? (
        <section className="ib-friends" aria-label={`${first}’s friends`}>
          <h2>Friends</h2>
          {friendList.length ? (
            <ul>
              {friendList.map((id) => (
                <FriendChip key={id} personId={id} />
              ))}
            </ul>
          ) : (
            <p>Nobody. Yet.</p>
          )}
        </section>
      ) : (
        <p className="ib-private" role="note">
          <span aria-hidden="true">🔒</span>{' '}
          {asFirst
            ? `Some of ${first}’s posts may be for friends only, and ${asFirst} isn’t on the list.`
            : `Some of ${first}’s posts may be for friends only. Switch user to a persona who’s friends with ${first} to see them.`}
        </p>
      )}
      {posts.length ? (
        <PostGrid posts={posts} />
      ) : (
        <p className="ib-empty">No posts yet. Or none you’re allowed to see.</p>
      )}
    </main>
  )
}

function PostPage({ site, pageId }: { site: SiteInfo; pageId: string }) {
  const { state } = useGameRoom()
  const page = getPage(pageId)
  // Friends-only posts only ever come from the player's view, never from the world data.
  const post =
    page?.kind === 'instabragPost' && canSeePage(page, PUBLIC_ACCESS)
      ? page
      : state.instabrag.posts.find((p) => p.id === pageId)
  const author = post ? getPerson(post.authorId) : undefined
  useTabChrome(site, post && author ? `${author.name} on InstaBrag` : 'Post not available')
  if (!post) {
    return (
      <NotFound what="This post isn’t available. It may have been deleted, or it’s for friends only." />
    )
  }
  const authorHandle = author?.handles.instabrag ?? post.authorId
  const authorRoute = profileRoute('instabrag', post.authorId)

  return (
    <main className="ib-main">
      <article className="ib-post-detail">
        <div className="ib-post-media">
          {post.photo ? (
            <Photo name={post.photo} className="ib-post-photo" />
          ) : (
            <TextTile post={post} large />
          )}
        </div>
        <div className="ib-post-side">
          <header className="ib-post-author">
            <Avatar personId={post.authorId} size={36} />
            {authorRoute ? (
              <a href={href(authorRoute)} className="ib-handle">
                {authorHandle}
              </a>
            ) : (
              <span className="ib-handle">{authorHandle}</span>
            )}
            {post.access === 'friends' && <FriendsTag />}
          </header>
          <div className="ib-post-thread">
            <p className="ib-caption">
              <strong className="ib-handle">{authorHandle}</strong> <FactText text={post.caption} />
            </p>
            <ul className="ib-comments" aria-label="Comments">
              {post.comments.map((c, i) => (
                <CommentView key={i} comment={c} />
              ))}
            </ul>
          </div>
          <footer className="ib-post-foot">
            <span className="ib-likes">♥ {post.likes.toLocaleString('en-US')} likes</span>
            <span className="ib-date">{formatDate(post.date)}</span>
          </footer>
        </div>
      </article>
    </main>
  )
}

// ---- Pieces ----

function ProfileHeader({
  profile,
  postCount,
  children,
}: {
  profile: InstaBragProfilePage
  postCount: number
  children?: React.ReactNode
}) {
  return (
    <header className="ib-profile">
      <div className="ib-profile-ring">
        <Avatar personId={profile.personId} size={136} />
      </div>
      <div className="ib-profile-info">
        <div className="ib-profile-top">
          <h1 className="ib-profile-handle">{profile.handle}</h1>
          {children}
        </div>
        <ul className="ib-counts" aria-label="Stats">
          <li>
            <strong>{postCount}</strong> posts
          </li>
          <li>
            <strong>{profile.followers.toLocaleString('en-US')}</strong> followers
          </li>
          <li>
            <strong>{profile.following.toLocaleString('en-US')}</strong> following
          </li>
        </ul>
        <h2 className="ib-profile-name">{profile.displayName}</h2>
        <FactText as="p" className="ib-bio" text={profile.bio} />
      </div>
    </header>
  )
}

function PostGrid({
  posts,
  showAuthor,
}: {
  posts: readonly InstaBragPostPage[]
  showAuthor?: boolean
}) {
  return (
    <ul className="ib-grid" aria-label="Posts">
      {posts.map((post) => {
        const author = getPerson(post.authorId)
        const label = `${author?.handles.instabrag ?? post.authorId}: ${clip(textToString(post.caption), 80)}`
        return (
          <li key={post.id}>
            <a className="ib-tile" href={href(instaBragPostRoute(post.id))} aria-label={label}>
              {post.photo ? (
                <Photo name={post.photo} className="ib-tile-photo" />
              ) : (
                <TextTile post={post} />
              )}
              {post.access === 'friends' && <FriendsTag tile />}
              <span className="ib-tile-hover" aria-hidden="true">
                ♥ {post.likes} · 💬 {post.comments.length}
              </span>
              {showAuthor && (
                <span className="ib-tile-author" aria-hidden="true">
                  @{author?.handles.instabrag}
                </span>
              )}
            </a>
          </li>
        )
      })}
    </ul>
  )
}

/** A post with no photo: its caption on a gradient, like a text story. */
function TextTile({ post, large }: { post: InstaBragPostPage; large?: boolean }) {
  return (
    <div className={`ib-text-tile ${large ? 'ib-text-tile-large' : ''}`}>
      {large ? <FactText text={post.caption} /> : clip(textToString(post.caption), 90)}
    </div>
  )
}

function CommentView({ comment }: { comment: Comment }) {
  const route =
    typeof comment.author === 'string' ? profileRoute('instabrag', comment.author) : null
  const handle =
    typeof comment.author === 'string'
      ? (getPerson(comment.author)?.handles.instabrag ?? comment.author)
      : comment.author.handle
  return (
    <li className="ib-comment">
      {route ? (
        <a href={href(route)} className="ib-handle">
          {handle}
        </a>
      ) : (
        <strong className="ib-handle">{handle}</strong>
      )}{' '}
      <FactText text={comment.text} />
    </li>
  )
}

function FriendsTag({ tile }: { tile?: boolean }) {
  return (
    <span className={`ib-friends-tag ${tile ? 'ib-friends-tag-tile' : ''}`} title="Friends only">
      <span aria-hidden="true">👥</span> Friends only
    </span>
  )
}

function FriendChip({ personId }: { personId: PersonId }) {
  const person = getPerson(personId)
  const route = profileRoute('instabrag', personId)
  const handle = person?.handles.instabrag ?? personId
  return (
    <li>
      <Avatar personId={personId} size={28} />
      {route ? <a href={href(route)}>{handle}</a> : <span>{handle}</span>}
    </li>
  )
}

// ---- Switch user ----

/**
 * The switch user menu: log in as one of the operation's personas, or log out. Player B's
 * burner phone logs in quietly; anyone else gets warned first, since it raises the persona's
 * suspicious-login meter on the host.
 */
function SwitchUser() {
  const { state, dispatch } = useGameRoom()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const { as, unrecognized, locked } = state.instabrag
  const playing = state.phase === 'playing' && !!state.myRole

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
    if (personaId !== as) dispatch({ type: 'instabragSwitch', personaId })
  }
  const current = as ? getPerson(as) : undefined

  return (
    <div className="ib-switch" ref={box}>
      <button
        type="button"
        className="ib-switch-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        aria-label={`Switch user (now ${current ? `@${current.handles.instabrag}` : 'logged out'})`}
      >
        {as ? <Avatar personId={as} size={24} /> : <span className="ib-switch-anon">?</span>}
        <span className="ib-switch-name">{current ? current.handles.instabrag : 'Logged out'}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="ib-switch-menu" role="menu" aria-label="Switch user">
          <p className="ib-switch-title">Switch user</p>
          {unrecognized && (
            <p className="ib-switch-warn">
              This computer isn’t the burner phone. Logging into a persona from here looks like a
              new device, and InstaBrag notices new devices.
            </p>
          )}
          {switchablePersonas().map((p) => {
            const isLocked = locked.includes(p.id) || visiblyBurned(state.work, p.id)
            return (
              <button
                key={p.id}
                type="button"
                role="menuitemradio"
                aria-checked={as === p.id}
                disabled={isLocked}
                onClick={() => switchTo(p.id)}
              >
                <Avatar personId={p.id} size={28} />
                <span>
                  <strong>{p.handles.instabrag}</strong>
                  <small>{isLocked ? 'Locked' : p.name}</small>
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
            <span className="ib-switch-anon">?</span>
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

/** Logged into a persona from an unrecognized device: InstaBrag lets you know it noticed. */
function LoginWarning() {
  const { state } = useGameRoom()
  const { as, warning } = state.instabrag
  if (!as || !warning) return null
  const handle = getPerson(as)?.handles.instabrag ?? as
  return (
    <div className="ib-login-warning" role="alert">
      <strong>
        {warning === 'unusual'
          ? `Unusual activity on @${handle}.`
          : `New login to @${handle} from an unrecognized device.`}
      </strong>{' '}
      {warning === 'unusual'
        ? 'InstaBrag Security is one more bad feeling away from locking this account.'
        : 'This isn’t the phone this account usually uses. InstaBrag Security has been told, and so has the account’s inbox. Every minute you stay looks worse.'}
    </div>
  )
}

function NotFound({ what }: { what: string }) {
  return (
    <main className="ib-main">
      <section className="ib-notfound">
        <h1>Sorry, this page isn’t available.</h1>
        <p>{what}</p>
        <a href={routeHref('instabrag')}>Go back to InstaBrag</a>
      </section>
    </main>
  )
}

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s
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

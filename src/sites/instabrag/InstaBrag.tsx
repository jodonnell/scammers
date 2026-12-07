import { FactText } from '../../components/FactText'
import { Photo } from '../../components/Photo'
import { formatGameTime } from '../../game/clock'
import { visiblyBurned } from '../../game/jobs'
import { useGameRoom } from '../../game/room'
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
// The public side always renders with PUBLIC_ACCESS through the shared visibility helper:
// friends-only posts never render and their routes say "not available", for both players.
// Browsing as a persona (which shows them) arrives in chunk 3.2.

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
        </nav>
      </header>
      {content}
    </div>
  )
}

// ---- Pages ----

function ExplorePage({ site }: { site: SiteInfo }) {
  useTabChrome(site, 'Explore')
  const posts = visiblePages(instaBragAllPosts(), PUBLIC_ACCESS)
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
  const posts = visiblePages(instaBragPosts(person.id), PUBLIC_ACCESS)
  const jobs = Object.values(state.work.jobs)
  const markJob = jobs.find((j) => j.markId === person.id)
  const isPersona = jobs.some((j) => j.personaId === person.id)
  const locked = visiblyBurned(state.work, person.id)

  return (
    <main className="ib-main">
      {locked && (
        <p className="ib-locked" role="status">
          This account is locked after multiple reports. Its posts stay up while InstaBrag’s Trust
          &amp; Vibes team “looks into it”. Messaging is disabled.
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
      {posts.length ? (
        <PostGrid posts={posts} />
      ) : (
        <p className="ib-empty">No posts yet. Or none you’re allowed to see.</p>
      )}
    </main>
  )
}

function PostPage({ site, pageId }: { site: SiteInfo; pageId: string }) {
  const page = getPage(pageId)
  const post = page?.kind === 'instabragPost' && canSeePage(page, PUBLIC_ACCESS) ? page : undefined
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

import { FactText } from '../../components/FactText'
import { routeHref, useRoute } from '../../router'
import {
  PUBLIC_ACCESS,
  THREDDIT_PAGE_SIZE,
  canSeePage,
  getPage,
  paginate,
  thredditAllThreads,
  thredditBoard,
  thredditBoardThreads,
  thredditHandle,
  thredditThreadsByHandle,
  thredditUserExists,
  commentHandle,
  visiblePages,
  type Comment,
  type ThredditBoard,
  type ThredditThreadPage,
} from '../../world'
import {
  href,
  pageFromRoute,
  thredditBoardRoute,
  thredditFrontRoute,
  thredditThreadRoute,
  thredditUserRoute,
  type Route,
} from '../links'
import type { SiteInfo } from '../registry'
import '../sites.css'
import { useTabChrome } from '../useTabChrome'
import { Logo } from './Logo'
import './threddit.css'

// Routes: see src/sites/links.ts. Front page, boards and user histories are paginated at
// THREDDIT_PAGE_SIZE, newest first. There's deliberately no board directory: boards are found
// through posts and Snoogle, so the old crypto post stays buried.

/** Threddit: public forum threads. */
export function Threddit({ site }: { site: SiteInfo }) {
  const route = useRoute()
  let content
  if (route[1] === 't' && route[2]) {
    content =
      route[3] === 'comments' && route[4] ? (
        <ThreadPage site={site} boardId={route[2]} threadId={route[4]} />
      ) : (
        <BoardPage site={site} boardId={route[2]} page={pageFromRoute(route.slice(3))} />
      )
  } else if (route[1] === 'u' && route[2]) {
    content = <UserPage site={site} handle={route[2]} page={pageFromRoute(route.slice(3))} />
  } else {
    content = <FrontPage site={site} page={pageFromRoute(route.slice(1))} />
  }
  return (
    <div className="site-page td">
      <header className="td-topbar">
        <a href={routeHref('threddit')} className="td-brand">
          <Logo />
        </a>
        <div className="td-search" aria-hidden="true">
          Search Threddit (you won’t find closure)
        </div>
        <span className="td-karma" aria-hidden="true">
          Log in to upvote things you didn’t read
        </span>
      </header>
      {content}
    </div>
  )
}

// ---- Pages ----

function FrontPage({ site, page }: { site: SiteInfo; page: number }) {
  useTabChrome(site, page > 1 ? `Front page (page ${page})` : 'Front page')
  return (
    <Layout
      head={
        <div className="td-head">
          <h1>Popular right now</h1>
          <p>Fresh threads from every corner. Mostly the weird corners.</p>
        </div>
      }
      side={<AboutCard />}
    >
      <Listing
        threads={visiblePages(thredditAllThreads(), PUBLIC_ACCESS)}
        page={page}
        pageRoute={thredditFrontRoute}
        show="board"
      />
    </Layout>
  )
}

function BoardPage({ site, boardId, page }: { site: SiteInfo; boardId: string; page: number }) {
  const board = thredditBoard(boardId)
  useTabChrome(site, board ? `t/${board.name}` : 'Board not found')
  if (!board) return <NotFound what="That board doesn’t exist. Yet. Give it a week." />
  return (
    <Layout head={<BoardHead board={board} />} side={<BoardCard board={board} />}>
      <Listing
        threads={visiblePages(thredditBoardThreads(board.id), PUBLIC_ACCESS)}
        page={page}
        pageRoute={(n) => thredditBoardRoute(board.id, n)}
        show="author"
      />
    </Layout>
  )
}

function UserPage({ site, handle, page }: { site: SiteInfo; handle: string; page: number }) {
  const threads = visiblePages(thredditThreadsByHandle(handle), PUBLIC_ACCESS)
  useTabChrome(site, `u/${handle}`)
  if (!thredditUserExists(handle)) {
    return <NotFound what={`Sorry, nobody on Threddit goes by u/${handle}.`} />
  }
  const karma = threads.reduce((sum, t) => sum + t.score, 0)
  return (
    <Layout
      head={
        <div className="td-head td-user-head">
          <span className="td-user-avatar" aria-hidden="true">
            {handle[0]!.toUpperCase()}
          </span>
          <div>
            <h1>u/{handle}</h1>
            <p>Posts, newest first. Everything they ever said, forever.</p>
          </div>
        </div>
      }
      side={
        <section className="td-card">
          <h2 className="td-card-title">u/{handle}</h2>
          <dl className="td-stats">
            <div>
              <dt>Post karma</dt>
              <dd>{karma.toLocaleString('en-US')}</dd>
            </div>
            <div>
              <dt>Posts</dt>
              <dd>{threads.length}</dd>
            </div>
          </dl>
        </section>
      }
    >
      {threads.length ? (
        <Listing
          threads={threads}
          page={page}
          pageRoute={(n) => thredditUserRoute(handle, n)}
          show="board"
        />
      ) : (
        <section className="td-card td-empty-history">
          <p>u/{handle} hasn’t posted anything. Just comments. Lurking, mostly.</p>
        </section>
      )}
    </Layout>
  )
}

function ThreadPage({
  site,
  boardId,
  threadId,
}: {
  site: SiteInfo
  boardId: string
  threadId: string
}) {
  const page = getPage(threadId)
  const board = thredditBoard(boardId)
  const thread =
    page?.kind === 'threddit' && page.board === board?.id && canSeePage(page, PUBLIC_ACCESS)
      ? page
      : undefined
  useTabChrome(site, thread ? thread.title : 'Thread not found')
  if (!thread || !board) {
    return <NotFound what="This thread was deleted. By a moderator, or by shame." />
  }
  return (
    <Layout head={<BoardHead board={board} />} side={<BoardCard board={board} />}>
      <article className="td-post td-post-full">
        <Votes score={thread.score} />
        <div className="td-post-main">
          <PostMeta thread={thread} show="both" />
          <h1 className="td-thread-title">{thread.title}</h1>
          <FactText as="p" className="td-post-body" text={thread.body} />
          <p className="td-post-foot">
            {thread.comments.length} comment{thread.comments.length === 1 ? '' : 's'}
          </p>
        </div>
      </article>
      <section className="td-comments" aria-label="Comments">
        {thread.comments.length === 0 && (
          <p className="td-empty">No comments yet. The silence is deafening.</p>
        )}
        {thread.comments.map((c, i) => (
          <CommentView key={i} comment={c} op={thread.author} />
        ))}
      </section>
    </Layout>
  )
}

// ---- Pieces ----

function Layout({
  head,
  side,
  children,
}: {
  head: React.ReactNode
  side: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <>
      {head}
      <div className="td-body">
        <main className="td-main">{children}</main>
        <aside className="td-side">{side}</aside>
      </div>
    </>
  )
}

function Listing({
  threads,
  page,
  pageRoute,
  show,
}: {
  threads: readonly ThredditThreadPage[]
  page: number
  pageRoute: (page: number) => Route
  show: 'board' | 'author'
}) {
  const shown = paginate(threads, page, THREDDIT_PAGE_SIZE)
  return (
    <>
      <ol className="td-listing" aria-label="Threads">
        {shown.items.map((t) => (
          <li key={t.id} className="td-post">
            <Votes score={t.score} />
            <div className="td-post-main">
              <PostMeta thread={t} show={show} />
              <a className="td-post-title" href={href(thredditThreadRoute(t.board, t.id))}>
                {t.title}
              </a>
              <FactText as="p" className="td-post-body td-post-preview" text={t.body} />
              <a className="td-post-foot" href={href(thredditThreadRoute(t.board, t.id))}>
                {t.comments.length} comment{t.comments.length === 1 ? '' : 's'}
              </a>
            </div>
          </li>
        ))}
      </ol>
      <Pager page={shown.page} pageCount={shown.pageCount} pageRoute={pageRoute} />
    </>
  )
}

function Pager({
  page,
  pageCount,
  pageRoute,
}: {
  page: number
  pageCount: number
  pageRoute: (page: number) => Route
}) {
  if (pageCount <= 1) return null
  return (
    <nav className="td-pager" aria-label="Pages">
      {page > 1 ? (
        <a href={href(pageRoute(page - 1))} rel="prev">
          ‹ prev
        </a>
      ) : (
        <span className="td-pager-off">‹ prev</span>
      )}
      <span className="td-pager-at">
        Page {page} of {pageCount}
      </span>
      {page < pageCount ? (
        <a href={href(pageRoute(page + 1))} rel="next">
          next ›
        </a>
      ) : (
        <span className="td-pager-off">next ›</span>
      )}
    </nav>
  )
}

function Votes({ score }: { score: number }) {
  return (
    <div className="td-votes" aria-label={`${score} points`}>
      <span className="td-arrow" aria-hidden="true">
        ▲
      </span>
      <span className="td-score">{formatScore(score)}</span>
      <span className="td-arrow" aria-hidden="true">
        ▼
      </span>
    </div>
  )
}

function UserLink({ author }: { author: ThredditThreadPage['author'] }) {
  const handle = thredditHandle(author)
  return (
    <a className="td-user" href={href(thredditUserRoute(handle))}>
      u/{handle}
    </a>
  )
}

function BoardLink({ boardId }: { boardId: string }) {
  const board = thredditBoard(boardId)
  return (
    <a className="td-board-link" href={href(thredditBoardRoute(boardId))}>
      t/{board?.name ?? boardId}
    </a>
  )
}

function PostMeta({
  thread,
  show,
}: {
  thread: ThredditThreadPage
  show: 'board' | 'author' | 'both'
}) {
  return (
    <p className="td-meta">
      {show !== 'author' && (
        <>
          <BoardLink boardId={thread.board} /> ·{' '}
        </>
      )}
      Posted by <UserLink author={thread.author} /> · {formatDate(thread.date)}
    </p>
  )
}

function CommentView({ comment, op }: { comment: Comment; op: ThredditThreadPage['author'] }) {
  const isOp = commentHandle(comment) === thredditHandle(op)
  return (
    <div className="td-comment">
      <p className="td-meta">
        <UserLink author={comment.author} />
        {isOp && <span className="td-op">OP</span>}
        {comment.score !== undefined && <> · {formatScore(comment.score)} points</>}
      </p>
      <FactText as="p" className="td-comment-body" text={comment.text} />
    </div>
  )
}

function BoardHead({ board }: { board: ThredditBoard }) {
  return (
    <div className="td-head td-board-head">
      <span className="td-board-icon" aria-hidden="true">
        t/
      </span>
      <div>
        <h1>{board.name}</h1>
        <a href={href(thredditBoardRoute(board.id))} className="td-board-sub">
          t/{board.name}
        </a>
      </div>
    </div>
  )
}

function BoardCard({ board }: { board: ThredditBoard }) {
  return (
    <section className="td-card">
      <h2 className="td-card-title">About community</h2>
      <p>{board.description}</p>
      <p className="td-rules">Rule 1: Be nice. Rule 2: See rule 1. Rule 3: No crypto shilling.</p>
    </section>
  )
}

function AboutCard() {
  return (
    <section className="td-card">
      <h2 className="td-card-title">Home</h2>
      <p>
        Your personal Threddit front page. Come here to check in with your favorite communities, or
        to find out what strangers are mad about today.
      </p>
    </section>
  )
}

function NotFound({ what }: { what: string }) {
  return (
    <div className="td-body">
      <main className="td-main">
        <section className="td-card td-notfound">
          <p>{what}</p>
          <a href={routeHref('threddit')}>Back to the front page</a>
        </section>
      </main>
    </div>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-11-20" → "Nov 20, 2026". */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${MONTHS[(m ?? 1) - 1]} ${d}, ${y}`
}

/** 2210 → "2.2k". */
function formatScore(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n)
}

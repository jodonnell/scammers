// The whole static world, plus lookups. Sites render pages from here and game state refers to
// people, facts and pages by id.

import { DEREK_CREEPCHECK } from './derek/creepcheck'
import { DEREK_FACTS } from './derek/facts'
import { DEREK_FAKEBOOK_POSTS, DEREK_FAKEBOOK_PROFILES } from './derek/fakebook'
import { DEREK_INSTABRAG_POSTS, DEREK_INSTABRAG_PROFILES } from './derek/instabrag'
import { DEREK_JOB, DEREK_PEOPLE } from './derek/people'
import { DEREK_SNOOGLE } from './derek/snoogle'
import { DEREK_THREDDIT_BOARDS, DEREK_THREDDIT_THREADS } from './derek/threddit'
import { DEREK_WORKEDUP } from './derek/workedup'
import { QUICK_CREEPCHECK } from './quick/creepcheck'
import { QUICK_FACTS } from './quick/facts'
import { QUICK_JOBS, QUICK_PEOPLE } from './quick/people'
import { QUICK_SNOOGLE, QUICK_THREDDIT } from './quick/snoogle'
import { factIdsIn, plainText } from './text'
import { PUBLIC_ACCESS, visiblePages } from './visibility'
import {
  ACCESS_LEVELS,
  type Access,
  type Comment,
  type CreepCheckRecordPage,
  type Fact,
  type FactDef,
  type FakebookPostPage,
  type FakebookProfilePage,
  type FactId,
  type InstaBragPostPage,
  type InstaBragProfilePage,
  type Job,
  type Page,
  type PageId,
  type Person,
  type PersonId,
  type SnoogleDocPage,
  type Text,
  type ThredditBoard,
  type ThredditThreadPage,
  type WorkedUpProfilePage,
} from './types'

export const JOBS: Job[] = [DEREK_JOB, ...QUICK_JOBS]
export const PEOPLE: Person[] = [...DEREK_PEOPLE, ...QUICK_PEOPLE]
export const FACT_DEFS: FactDef[] = [...DEREK_FACTS, ...QUICK_FACTS]
export const THREDDIT_BOARDS: ThredditBoard[] = [...DEREK_THREDDIT_BOARDS]
export const PAGES: Page[] = [
  ...DEREK_WORKEDUP,
  ...DEREK_INSTABRAG_PROFILES,
  ...DEREK_INSTABRAG_POSTS,
  ...DEREK_FAKEBOOK_PROFILES,
  ...DEREK_FAKEBOOK_POSTS,
  ...DEREK_THREDDIT_THREADS,
  ...DEREK_CREEPCHECK,
  ...DEREK_SNOOGLE,
  ...QUICK_THREDDIT,
  ...QUICK_SNOOGLE,
  ...QUICK_CREEPCHECK,
]

/** Threads per page on Threddit listings (boards and user histories). */
export const THREDDIT_PAGE_SIZE = 5

/** Every piece of text on a page, including comments. Anything that can show a fact. */
export function pageTexts(page: Page): Text[] {
  switch (page.kind) {
    case 'workedupProfile':
      return [
        page.headline,
        page.location,
        page.about,
        ...page.experience.flatMap((e) => [
          e.title,
          e.company,
          ...(e.description ? [e.description] : []),
        ]),
      ]
    case 'instabragProfile':
      return [page.bio]
    case 'instabragPost':
      return [page.caption, ...page.comments.map((c) => c.text)]
    case 'fakebookProfile':
      return [...page.intro, page.bio]
    case 'fakebookPost':
      return [page.text, ...page.comments.map((c) => c.text)]
    case 'threddit':
      return [page.body, ...page.comments.map((c) => c.text)]
    case 'creepcheck':
      return page.rows.map((r) => r.value)
    case 'snoogle':
      return [page.snippet]
  }
}

/** Fact ids a page shows, without repeats. */
export function factIdsOnPage(page: Page): FactId[] {
  return [...new Set(pageTexts(page).flatMap(factIdsIn))]
}

/** Facts with `pages` and `access` filled in from page text. */
function deriveFacts(defs: FactDef[], pages: Page[]): Fact[] {
  const pagesByFact = new Map<FactId, Page[]>()
  for (const page of pages) {
    for (const id of factIdsOnPage(page)) {
      pagesByFact.set(id, [...(pagesByFact.get(id) ?? []), page])
    }
  }
  return defs.map((def) => {
    const shownOn = pagesByFact.get(def.id) ?? []
    const levels = new Set<Access>(shownOn.map((p) => p.access))
    return {
      ...def,
      pages: shownOn.map((p) => p.id),
      access: ACCESS_LEVELS.filter((a) => levels.has(a)),
    }
  })
}

export const FACTS: Fact[] = deriveFacts(FACT_DEFS, PAGES)

const factsById = new Map(FACTS.map((x) => [x.id, x]))
const peopleById = new Map(PEOPLE.map((x) => [x.id, x]))
const pagesById = new Map(PAGES.map((x) => [x.id, x]))

export function getFact(id: FactId): Fact | undefined {
  return factsById.get(id)
}

export function getPerson(id: PersonId): Person | undefined {
  return peopleById.get(id)
}

export function getPage(id: PageId): Page | undefined {
  return pagesById.get(id)
}

export function getJob(id: string): Job | undefined {
  return JOBS.find((j) => j.id === id)
}

/** Every fact about a person (a mark's dossier facts, or a persona's starting sheet). */
export function factsAbout(personId: PersonId): Fact[] {
  return FACTS.filter((x) => x.subject === personId)
}

/** Page text as a plain string, with facts shown as they read on the page. */
export function textToString(text: Text): string {
  return plainText(text, (id) => getFact(id)?.display ?? '')
}

// ---- Per-site lookups ----

export function workedUpProfile(personId: PersonId): WorkedUpProfilePage | undefined {
  return PAGES.find(
    (p): p is WorkedUpProfilePage => p.kind === 'workedupProfile' && p.personId === personId
  )
}

export function instaBragProfile(personId: PersonId): InstaBragProfilePage | undefined {
  return PAGES.find(
    (p): p is InstaBragProfilePage => p.kind === 'instabragProfile' && p.personId === personId
  )
}

/** A person's InstaBrag posts, newest first. Includes friends-only posts: filter by access. */
export function instaBragPosts(personId: PersonId): InstaBragPostPage[] {
  return newestFirst(
    PAGES.filter(
      (p): p is InstaBragPostPage => p.kind === 'instabragPost' && p.authorId === personId
    )
  )
}

/** Every InstaBrag post, newest first. Includes friends-only posts: filter by access. */
export function instaBragAllPosts(): InstaBragPostPage[] {
  return newestFirst(PAGES.filter((p): p is InstaBragPostPage => p.kind === 'instabragPost'))
}

export function fakebookProfile(personId: PersonId): FakebookProfilePage | undefined {
  return PAGES.find(
    (p): p is FakebookProfilePage => p.kind === 'fakebookProfile' && p.personId === personId
  )
}

/** Whose timeline a Fakebook post is on: its wall owner, or else its author. */
export function fakebookWallOf(post: Pick<FakebookPostPage, 'authorId' | 'wallId'>): PersonId {
  return post.wallId ?? post.authorId
}

/** Every Fakebook post, newest first. Includes friends-only posts: filter by access. */
export function fakebookAllPosts(): FakebookPostPage[] {
  return newestFirst(PAGES.filter((p): p is FakebookPostPage => p.kind === 'fakebookPost'))
}

/** The posts on a person's Fakebook timeline, newest first. Includes friends-only posts. */
export function fakebookTimeline(personId: PersonId): FakebookPostPage[] {
  return fakebookAllPosts().filter((p) => fakebookWallOf(p) === personId)
}

/** A person's Threddit threads, newest first. */
export function thredditThreadsBy(personId: PersonId): ThredditThreadPage[] {
  return newestFirst(
    PAGES.filter((p): p is ThredditThreadPage => p.kind === 'threddit' && p.author === personId)
  )
}

/** A board's threads, newest first. */
export function thredditBoardThreads(boardId: string): ThredditThreadPage[] {
  return newestFirst(
    PAGES.filter((p): p is ThredditThreadPage => p.kind === 'threddit' && p.board === boardId)
  )
}

/** The person with this username on a site, if any. */
export function personByHandle(site: keyof Person['handles'], handle: string): Person | undefined {
  const wanted = handle.toLowerCase()
  return PEOPLE.find((p) => p.handles[site]?.toLowerCase() === wanted)
}

/** How a Threddit author shows: a world person's username, or a noise poster's handle. */
export function thredditHandle(author: ThredditThreadPage['author']): string {
  if (typeof author !== 'string') return author.handle
  const person = getPerson(author)
  return person?.handles.threddit ?? person?.name ?? author
}

/** Threads posted under a Threddit username (a world person's or a noise poster's), newest first. */
export function thredditThreadsByHandle(handle: string): ThredditThreadPage[] {
  const person = personByHandle('threddit', handle)
  if (person) return thredditThreadsBy(person.id)
  return newestFirst(
    PAGES.filter(
      (p): p is ThredditThreadPage =>
        p.kind === 'threddit' && typeof p.author !== 'string' && p.author.handle === handle
    )
  )
}

/**
 * True if anyone on Threddit goes by this username: a world person with that handle, or anyone
 * who posted or commented under it (on public threads only, so private content can't leak a name).
 */
export function thredditUserExists(handle: string): boolean {
  if (personByHandle('threddit', handle)) return true
  return visiblePages(
    PAGES.filter((p): p is ThredditThreadPage => p.kind === 'threddit'),
    PUBLIC_ACCESS
  ).some(
    (t) =>
      thredditHandle(t.author) === handle || t.comments.some((c) => commentHandle(c) === handle)
  )
}

/** How a comment's author shows on Threddit. */
export function commentHandle(comment: Comment): string {
  return typeof comment.author === 'string' ? thredditHandle(comment.author) : comment.author.handle
}

/** Every Threddit thread, newest first (the front page). */
export function thredditAllThreads(): ThredditThreadPage[] {
  return newestFirst(PAGES.filter((p): p is ThredditThreadPage => p.kind === 'threddit'))
}

export function thredditBoard(boardId: string): ThredditBoard | undefined {
  const wanted = boardId.toLowerCase()
  return THREDDIT_BOARDS.find((b) => b.id === wanted)
}

/** Every WorkedUP profile, in world order. */
export function workedUpProfiles(): WorkedUpProfilePage[] {
  return PAGES.filter((p): p is WorkedUpProfilePage => p.kind === 'workedupProfile')
}

/** Every Snoogle document, in world order. */
export function snoogleDocs(): SnoogleDocPage[] {
  return PAGES.filter((p): p is SnoogleDocPage => p.kind === 'snoogle')
}

/**
 * Every CreepCheck record, free and paid, in world order. Includes paid records: only host-side
 * code (src/game/creepcheck) and world tests read it. Sites use creepCheckFreeRecords.
 */
export function allCreepCheckRecords(): CreepCheckRecordPage[] {
  return PAGES.filter((p): p is CreepCheckRecordPage => p.kind === 'creepcheck')
}

/**
 * Free CreepCheck records: what anyone can search. Paid records never come from here: the
 * CreepCheck site renders those from the player's view (src/game/creepcheck), built on the host.
 */
export function creepCheckFreeRecords(): CreepCheckRecordPage[] {
  return visiblePages(allCreepCheckRecords(), PUBLIC_ACCESS).filter((p) => p.tier === 'free')
}

export function creepCheckFreeRecord(personId: PersonId): CreepCheckRecordPage | undefined {
  return creepCheckFreeRecords().find((p) => p.personId === personId)
}

/** One page (1-based) of a list, plus how many pages there are. */
export function paginate<T>(items: readonly T[], page: number, size: number) {
  const pageCount = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount)
  return { items: items.slice((current - 1) * size, current * size), page: current, pageCount }
}

function newestFirst<T extends { date: string; id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
}

export * from './types'
export * from './visibility'
export { FIELDS, fieldLabel, type FieldKey } from './fields'
export { PHOTOS, PHOTO_NAMES, photoUrl, type PhotoName } from './photos'
export { f, factIdsIn, txt } from './text'

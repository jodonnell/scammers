// Types for the static, hand-written game world. Game state refers to these by id and never
// copies their content. Every page is a view of world data; facts are the clickable,
// fileable details that live on those pages.

import type { FieldKey } from './fields'
import type { PhotoName } from './photos'

export type PersonId = string
export type FactId = string
export type PageId = string

/**
 * Who can see something.
 * - `public`: anyone, no special account.
 * - `paid`: only through the paid CreepCheck account (Player A).
 * - `friends`: only when browsing InstaBrag or Fakebook as a persona who's a friend (Player B).
 */
export type Access = 'public' | 'paid' | 'friends'

export const ACCESS_LEVELS: readonly Access[] = ['public', 'paid', 'friends']

// ---- Text with clickable facts ----

/** A fact shown inline in text. `text` overrides how it reads (defaults to the fact's display). */
export interface FactRef {
  fact: FactId
  text?: string
}

export type TextPart = string | FactRef

/** Page text. Plain strings mixed with fact references, so any page can offer click-to-file. */
export type Text = readonly TextPart[]

// ---- People ----

export type PersonKind =
  /** A target the players are working. */
  | 'mark'
  /** One of Player B's fake profiles. */
  | 'persona'
  /** Real (in-world) people around a mark: family, friends. */
  | 'side'
  /** Unrelated people with similar names, so search results have noise. */
  | 'noise'

export interface Person {
  id: PersonId
  name: string
  kind: PersonKind
  age: number
  city: string
  /** Avatar photo, if they have one. Otherwise sites draw initials. */
  photo?: PhotoName
  /**
   * Usernames on the sites they use. An InstaBrag handle has an instabragProfile page in PAGES.
   * Threddit has no profile page: a user's "profile" is their thread history (thredditThreadsBy).
   */
  handles: {
    instabrag?: string
    threddit?: string
    /** WorkedUP vanity URL: #/workedup/in/<handle>. Needs a workedupProfile page in PAGES. */
    workedup?: string
    /** Fakebook vanity URL: #/fakebook/u/<handle>. Needs a fakebookProfile page in PAGES. */
    fakebook?: string
  }
  /** InstaBrag friends (person ids). Not necessarily symmetric in the data; treat as mutual. */
  friends?: PersonId[]
  /** Fakebook friends: a separate graph (older relatives live there). Treated as mutual too. */
  fakebookFriends?: PersonId[]
  /** One line for the dev/debug view and for whoever writes the next job. Never shown in-game. */
  note: string
}

// ---- Facts ----

/** A fact as written in the world data files. */
export interface FactDef {
  /** Stable id, e.g. `derek.petName`. Game state stores this. */
  id: FactId
  /** Who the fact is about. */
  subject: PersonId
  /** Dossier / persona sheet field it files into. */
  field: FieldKey
  /**
   * Canonical value for matching what players put in reply blanks. Strings are compared
   * forgivingly (case, spacing, small typos) by the job engine; numbers are the true amount.
   */
  value: string | number
  /** How it reads in the dossier and, by default, on pages. */
  display: string
  /** Other spellings a typed entry may use and still count as correct. */
  aliases?: string[]
  /**
   * For facts the world only shows approximately (age, salary): the range on the page.
   * `value` stays the truth; the page shows `display`, which describes this range.
   */
  range?: { min: number; max: number }
}

/** A fact with where it appears, derived from page text when the world loads. */
export interface Fact extends FactDef {
  /** Every page that shows this fact (has a FactRef to it). */
  pages: PageId[]
  /** Access levels of those pages: seeing any one of them reveals the fact. Sorted. */
  access: Access[]
}

// ---- Pages ----

export type WorldSiteId =
  'workedup' | 'instabrag' | 'fakebook' | 'threddit' | 'creepcheck' | 'snoogle'

interface PageBase {
  id: PageId
  site: WorldSiteId
  access: Access
}

export interface WorkedUpExperience {
  title: Text
  company: Text
  /** e.g. "2021 – present" */
  dates: string
  description?: Text
}

export interface WorkedUpProfilePage extends PageBase {
  kind: 'workedupProfile'
  site: 'workedup'
  personId: PersonId
  photo?: PhotoName
  headline: Text
  location: Text
  connections: number
  about: Text
  experience: WorkedUpExperience[]
  education: string[]
  skills: string[]
}

export interface InstaBragProfilePage extends PageBase {
  kind: 'instabragProfile'
  site: 'instabrag'
  personId: PersonId
  handle: string
  displayName: string
  bio: Text
  followers: number
  following: number
}

export interface Comment {
  /** A person id for world people, or a bare handle for anonymous commenters. */
  author: PersonId | { handle: string }
  text: Text
  /** Upvotes (Threddit) or likes (InstaBrag). */
  score?: number
}

export interface InstaBragPostPage extends PageBase {
  kind: 'instabragPost'
  site: 'instabrag'
  authorId: PersonId
  photo?: PhotoName
  caption: Text
  /** ISO date, YYYY-MM-DD. */
  date: string
  likes: number
  comments: Comment[]
}

export interface FakebookProfilePage extends PageBase {
  kind: 'fakebookProfile'
  site: 'fakebook'
  access: 'public'
  personId: PersonId
  displayName: string
  /** The intro box: "Works at …", "Lives in …". Public, like the whole profile header. */
  intro: Text[]
  bio: Text
  friendCount: number
  /** Year they joined, e.g. "2009". */
  joined: string
}

export interface FakebookPostPage extends PageBase {
  kind: 'fakebookPost'
  site: 'fakebook'
  authorId: PersonId
  /**
   * Whose timeline it's on, if not the author's (a birthday wall post). A friends-only post shows
   * to the timeline owner's friends.
   */
  wallId?: PersonId
  text: Text
  /** "feeling blessed": shown after the author's name. */
  feeling?: string
  /** A life event banner ("Moved to Portland"). */
  lifeEvent?: string
  /** An image meme, drawn as a captioned picture (no real images, no real characters). */
  meme?: { top: string; bottom?: string; picture: string }
  /** Posted in a group, shown as "Author ▸ Group". */
  group?: string
  /** ISO date, YYYY-MM-DD. */
  date: string
  reactions: number
  shares?: number
  comments: Comment[]
}

export interface ThredditThreadPage extends PageBase {
  kind: 'threddit'
  site: 'threddit'
  /** Board id from THREDDIT_BOARDS. */
  board: string
  /** A person id for world people, or a bare handle for noise posters. */
  author: PersonId | { handle: string }
  title: string
  body: Text
  /** ISO date, YYYY-MM-DD. */
  date: string
  score: number
  comments: Comment[]
}

export interface CreepCheckRow {
  label: string
  value: Text
}

export interface CreepCheckRecordPage extends PageBase {
  kind: 'creepcheck'
  site: 'creepcheck'
  personId: PersonId
  /** Free records are public; paid records need the paid account. */
  tier: 'free' | 'paid'
  rows: CreepCheckRow[]
  /** Free tier only: teaser lines for what the paid tier unlocks. */
  locked?: string[]
}

/** Sites with a profile page per person (a handle in Person.handles). */
export type ProfileSiteId = 'threddit' | 'instabrag' | 'workedup' | 'fakebook'

/** Where a Snoogle result goes when clicked. */
export type SnoogleTarget =
  | { kind: 'page'; pageId: PageId }
  /** A person's profile on a site, e.g. their Threddit user page. */
  | { kind: 'profile'; site: ProfileSiteId; personId: PersonId }
  /** Off-world: the result shows but leads nowhere useful. */
  | { kind: 'none' }

export interface SnoogleDocPage extends PageBase {
  kind: 'snoogle'
  site: 'snoogle'
  access: 'public'
  title: string
  /** The fake URL shown under the title. */
  url: string
  snippet: Text
  /** Extra search terms beyond the title and snippet. Lowercase. */
  keywords: string[]
  target: SnoogleTarget
}

export type Page =
  | WorkedUpProfilePage
  | InstaBragProfilePage
  | InstaBragPostPage
  | FakebookProfilePage
  | FakebookPostPage
  | ThredditThreadPage
  | CreepCheckRecordPage
  | SnoogleDocPage

export interface ThredditBoard {
  id: string
  /** Shown as t/<name>. */
  name: string
  description: string
}

/** A scam job: who's being worked and which persona works them. */
export interface Job {
  id: string
  title: string
  markId: PersonId
  personaId: PersonId
}

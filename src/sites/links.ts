// Routes into each site, in one place so links between sites agree on their shape. Sites
// that aren't built yet get their routes fixed here, so the chunks that build them follow the
// same shape.
//
//   #/workedup/in/<handle>                    WorkedUP profile
//   #/threddit                                 Threddit front page (#/threddit/page/<n>)
//   #/threddit/t/<board>                       board (#/threddit/t/<board>/page/<n>)
//   #/threddit/t/<board>/comments/<threadId>   thread
//   #/threddit/u/<handle>                      post history (#/threddit/u/<handle>/page/<n>)
//   #/instabrag/u/<handle>                     InstaBrag profile
//   #/instabrag/p/<pageId>                     InstaBrag post
//   #/fakebook                                 Fakebook news feed
//   #/fakebook/u/<handle>                      Fakebook profile (timeline)
//   #/fakebook/p/<pageId>                      Fakebook post
//   #/instabrag/dm                             the personas' DM inbox
//   #/instabrag/dm/<jobId>                     one DM thread (dmRoute in src/game/mail.ts)
//   #/geemale/t/<jobId>                        an email job's thread (threadRoute in mail.ts)
//   #/creepcheck                               CreepCheck home (search)
//   #/creepcheck/search/<name>[/<city>]        CreepCheck search results
//   #/creepcheck/people/<personId>             CreepCheck record (free, plus paid for A)
//   #/creepcheck/account                       account: plan and Messages
//   #/creepcheck/account/messages/<id>         one account message (paid account only)
//   #/snoogle/search/<query>                   Snoogle results
//   #/snoogle/away/<docId>                     an off-world result ("site can't be reached")
//   #/commotion                                Commotion workspace home (page tree)
//   #/commotion/mark/<personId>                a mark's dossier
//   #/commotion/persona/<personId>             a persona sheet
//   #/wellsfargone                             Wells Fargone accounts overview
//   #/wellsfargone/account/personal            your personal account's history
//   #/wellsfargone/account/operation           the shared Operation account's history
//   #/wellsfargone/transfer[/<txId>]           transfer to Operation (optionally for a payment)
//   #/salesfarce                               SalesFarce home: quota, your take, highlights
//   #/salesfarce/pipeline                      every job by pipeline stage
//   #/salesfarce/leaderboard                   per-rep and team stats
//   #/salesfarce/hr                            HR: file a complaint, the case history

import { getJobDef, type JobView } from '../game/jobs'
import { dmRoute, threadRoute } from '../game/mail'
import { routeHref } from '../router'
import {
  getPage,
  getPerson,
  type Page,
  type PersonId,
  type ProfileSiteId,
  type SnoogleTarget,
} from '../world'

export type Route = string[]

export function workedUpRoute(handle: string): Route {
  return ['workedup', 'in', handle]
}

export function thredditUserRoute(handle: string, page = 1): Route {
  return withPage(['threddit', 'u', handle], page)
}

export function thredditBoardRoute(boardId: string, page = 1): Route {
  return withPage(['threddit', 't', boardId], page)
}

export function thredditThreadRoute(boardId: string, threadId: string): Route {
  return ['threddit', 't', boardId, 'comments', threadId]
}

export function thredditFrontRoute(page = 1): Route {
  return withPage(['threddit'], page)
}

export function instaBragProfileRoute(handle: string): Route {
  return ['instabrag', 'u', handle]
}

export function instaBragPostRoute(pageId: string): Route {
  return ['instabrag', 'p', pageId]
}

export function fakebookHomeRoute(): Route {
  return ['fakebook']
}

export function fakebookProfileRoute(handle: string): Route {
  return ['fakebook', 'u', handle]
}

export function fakebookPostRoute(pageId: string): Route {
  return ['fakebook', 'p', pageId]
}

export function instaBragInboxRoute(): Route {
  return ['instabrag', 'dm']
}

/** A job's DM thread. Same shape GeeMale's notification links use. */
export function instaBragDmRoute(jobId: string): Route {
  return dmRoute(jobId)
}

/** An email job's conversation in GeeMale. */
export function geeMaleThreadRoute(jobId: string): Route {
  return threadRoute(jobId)
}

/** Where a job's conversation happens: its GeeMale thread (email jobs) or its InstaBrag DMs. */
export function jobThreadRoute(job: Pick<JobView, 'id' | 'defId'>): Route {
  return getJobDef(job.defId)?.channel === 'email' ? threadRoute(job.id) : dmRoute(job.id)
}

/** "Thread in GeeMale" or "DMs on InstaBrag", for links to a job's conversation. */
export function jobThreadLabel(job: Pick<JobView, 'defId'>): string {
  return getJobDef(job.defId)?.channel === 'email' ? 'Thread in GeeMale' : 'DMs on InstaBrag'
}

export function creepCheckHomeRoute(): Route {
  return ['creepcheck']
}

/** Search by name, optionally narrowed to a city. */
export function creepCheckSearchRoute(name: string, city = ''): Route {
  return city ? ['creepcheck', 'search', name, city] : ['creepcheck', 'search', name]
}

export function creepCheckPersonRoute(personId: PersonId): Route {
  return ['creepcheck', 'people', personId]
}

export function creepCheckAccountRoute(): Route {
  return ['creepcheck', 'account']
}

export function creepCheckMessageRoute(id: string): Route {
  return ['creepcheck', 'account', 'messages', id]
}

/** CreepCheck Outreach (Plus only): email anyone in the database, as anyone. */
export function creepCheckOutreachRoute(): Route {
  return ['creepcheck', 'outreach']
}

export function snoogleSearchRoute(query: string): Route {
  return ['snoogle', 'search', query]
}

export function commotionHomeRoute(): Route {
  return ['commotion']
}

/** A mark's dossier page. */
export function commotionMarkRoute(personId: PersonId): Route {
  return ['commotion', 'mark', personId]
}

/** A persona's sheet. */
export function commotionPersonaRoute(personId: PersonId): Route {
  return ['commotion', 'persona', personId]
}

export function wellsFargoneHomeRoute(): Route {
  return ['wellsfargone']
}

/** An account's history: your own personal account, or the shared Operation account. */
export function wellsFargoneAccountRoute(account: 'personal' | 'operation'): Route {
  return ['wellsfargone', 'account', account]
}

/** The transfer-to-Operation form, optionally for one incoming payment transaction. */
export function wellsFargoneTransferRoute(paymentTxId?: string): Route {
  return paymentTxId ? ['wellsfargone', 'transfer', paymentTxId] : ['wellsfargone', 'transfer']
}

export function salesFarceHomeRoute(): Route {
  return ['salesfarce']
}

export function salesFarcePipelineRoute(): Route {
  return ['salesfarce', 'pipeline']
}

export function salesFarceLeaderboardRoute(): Route {
  return ['salesfarce', 'leaderboard']
}

export function salesFarceHrRoute(): Route {
  return ['salesfarce', 'hr']
}

/** Page 1 has no page segment, so every listing has one canonical first page. */
function withPage(route: Route, page: number): Route {
  return page > 1 ? [...route, 'page', String(page)] : route
}

/** Reads the page number from a route tail like ["page", "3"]. Anything else is page 1. */
export function pageFromRoute(tail: readonly (string | undefined)[]): number {
  if (tail[0] !== 'page') return 1
  const n = Number(tail[1])
  return Number.isInteger(n) && n > 0 ? n : 1
}

/** Where a world page lives. */
export function pageRoute(page: Page): Route | null {
  switch (page.kind) {
    case 'workedupProfile':
      return profileRoute('workedup', page.personId)
    case 'instabragProfile':
      return instaBragProfileRoute(page.handle)
    case 'instabragPost':
      return instaBragPostRoute(page.id)
    case 'fakebookProfile':
      return profileRoute('fakebook', page.personId)
    case 'fakebookPost':
      return fakebookPostRoute(page.id)
    case 'threddit':
      return thredditThreadRoute(page.board, page.id)
    case 'creepcheck':
      return creepCheckPersonRoute(page.personId)
    case 'snoogle':
      return snoogleTargetRoute(page.target, page.id)
  }
}

/** A person's profile on a site, or null if they have no account there. */
export function profileRoute(site: ProfileSiteId, personId: PersonId): Route | null {
  const handle = getPerson(personId)?.handles[site]
  if (!handle) return null
  if (site === 'workedup') return workedUpRoute(handle)
  if (site === 'threddit') return thredditUserRoute(handle)
  if (site === 'fakebook') return fakebookProfileRoute(handle)
  return instaBragProfileRoute(handle)
}

/** Where a Snoogle result goes. Off-world results go to a "can't be reached" page. */
export function snoogleTargetRoute(target: SnoogleTarget, docId: string): Route | null {
  switch (target.kind) {
    case 'page': {
      const page = getPage(target.pageId)
      return page ? pageRoute(page) : null
    }
    case 'profile':
      return profileRoute(target.site, target.personId)
    case 'none':
      return ['snoogle', 'away', docId]
  }
}

export function href(route: Route): string {
  return routeHref(...route)
}

/**
 * Link props for a route. Links to another site open in a new tab (players arrange tabs
 * themselves); links within the same site stay in this tab.
 */
export function linkProps(route: Route, fromSite: string) {
  const external = route[0] !== fromSite
  return external ? { href: href(route), target: '_blank', rel: 'noopener' } : { href: href(route) }
}

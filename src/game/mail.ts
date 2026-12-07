// The shared GeeMale inbox: one mailbox both players read. Emails are generated from game
// events on the host (a lead arrives, a mark messages a persona) and kept in game state, so
// opening, archiving and deleting are shared. Generic on purpose: quick scams (2.7) and payment
// notifications (4.3) add their own kinds through addEmail.

import { getPerson, textToString, txt, type Text } from '../world'
import type { JobDef, Message } from './jobs'

/** What an email is about. Later chunks add kinds (quick scams, payments). */
export type EmailKind = 'lead' | 'notification'

export interface EmailAddress {
  name: string
  address: string
}

/** A link in an email: route segments for routeHref (e.g. ['instabrag', 'dm', jobId]). */
export interface EmailLink {
  label: string
  route: string[]
}

export interface Email {
  id: string
  kind: EmailKind
  from: EmailAddress
  subject: string
  /** World text, so facts in it (e.g. the lead's city) stay clickable once click-to-file lands. */
  body: Text
  /** Game time it arrived (or, for a bumped notification, last updated). */
  at: number
  /** The job it belongs to, if any. */
  jobId?: string
  links: EmailLink[]
  /** Notifications only: how many messages it covers (repeat messages bump one email). */
  count?: number
  /** Whoever opened it first. Opening marks it read for both players. */
  openedBy: string | null
  openedAt: number | null
  archived: boolean
  archivedBy?: string
  archivedAt?: number
  /** Deleted emails leave the inbox but stay on record in the host's state (never in views). */
  deletedBy?: string
  deletedAt?: number
}

export interface MailState {
  /** For ids. */
  seq: number
  /** In arrival order. */
  emails: Email[]
}

export const emptyMail: MailState = { seq: 0, emails: [] }

/** Emails kept in state, deleted ones included. Oldest are dropped past this. */
export const MAX_EMAILS = 300

export type MailAction =
  | { type: 'openEmail'; emailId: string }
  /** `archived: false` moves it back to the inbox. */
  | { type: 'archiveEmail'; emailId: string; archived: boolean }
  | { type: 'deleteEmail'; emailId: string }

export const MAIL_ACTIONS = new Set(['openEmail', 'archiveEmail', 'deleteEmail'])

export type NewEmail = Omit<Email, 'id' | 'openedBy' | 'openedAt' | 'archived' | 'at'>

export function addEmail(mail: MailState, email: NewEmail, now: number): MailState {
  const seq = mail.seq + 1
  const full: Email = {
    ...email,
    id: `mail${seq}`,
    at: now,
    openedBy: null,
    openedAt: null,
    archived: false,
  }
  return { seq, emails: [...mail.emails, full].slice(-MAX_EMAILS) }
}

function findLive(mail: MailState, emailId: unknown): Email | undefined {
  if (typeof emailId !== 'string') return undefined
  return mail.emails.find((e) => e.id === emailId && !e.deletedBy)
}

function setEmail(mail: MailState, email: Email): MailState {
  return { ...mail, emails: mail.emails.map((e) => (e.id === email.id ? email : e)) }
}

/** Runs on the host. Validates everything: guest actions arrive over the network. */
export function reduceMail(
  mail: MailState,
  action: MailAction,
  playerId: string,
  now: number
): MailState {
  const email = findLive(mail, action?.emailId)
  if (!email) return mail
  switch (action.type) {
    case 'openEmail':
      if (email.openedBy) return mail
      return setEmail(mail, { ...email, openedBy: playerId, openedAt: now })
    case 'archiveEmail':
      if (typeof action.archived !== 'boolean' || action.archived === email.archived) return mail
      return setEmail(mail, {
        ...email,
        archived: action.archived,
        archivedBy: playerId,
        archivedAt: now,
      })
    case 'deleteEmail':
      return setEmail(mail, { ...email, deletedBy: playerId, deletedAt: now })
    default:
      return mail
  }
}

// ---- Emails from game events ----

export const BROKER_FROM = (def: JobDef): EmailAddress => ({
  name: def.lead.from,
  address: def.lead.fromAddress,
})

/** The Broker's email that brings a job in. */
export function leadEmail(def: JobDef, jobId: string): NewEmail {
  return {
    kind: 'lead',
    from: BROKER_FROM(def),
    subject: def.lead.subject,
    body: def.lead.body,
    jobId,
    links: [],
  }
}

/** Where a job's persona ↔ mark DM thread lives. InstaBrag (2.4) must serve this route. */
export function dmRoute(jobId: string): string[] {
  return ['instabrag', 'dm', jobId]
}

const INSTABRAG_FROM: EmailAddress = {
  name: 'InstaBrag',
  address: 'no-reply@instabrag.example',
}

const SNIPPET_LENGTH = 140

function clip(s: string, max = SNIPPET_LENGTH): string {
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s
}

function notificationContent(
  markName: string,
  personaName: string,
  count: number,
  latest: string
): Pick<NewEmail, 'subject' | 'body'> {
  const what = count === 1 ? 'a message' : `${count} messages`
  return {
    subject: `${markName} sent ${personaName} ${what}`,
    body: txt`Hi ${personaName},

${markName} sent you ${what}. Latest:

“${clip(latest)}”

Don’t leave them on read. Or do. We’re a notification, not a cop.

— The InstaBrag Team
You’re getting this because you have notifications on. You will always have notifications on.`,
  }
}

/**
 * New mark messages in a job's thread → a notification email. If the job's latest notification
 * hasn't been opened, archived or deleted yet, it's bumped (count, time, latest line) instead of
 * adding another, so a chatty mark doesn't bury the inbox.
 */
export function notifyMarkMessages(
  mail: MailState,
  def: JobDef,
  jobId: string,
  messages: readonly Message[],
  now: number
): MailState {
  if (!messages.length) return mail
  const markName = getPerson(def.markId)?.name ?? 'Someone'
  const personaName = getPerson(def.personaId)?.name ?? 'you'
  const latest = messages[messages.length - 1]!.text
  const last = [...mail.emails]
    .reverse()
    .find((e) => e.kind === 'notification' && e.jobId === jobId)
  if (last && !last.openedBy && !last.archived && !last.deletedBy) {
    const count = (last.count ?? 1) + messages.length
    return setEmail(mail, {
      ...last,
      ...notificationContent(markName, personaName, count, latest),
      count,
      at: now,
    })
  }
  return addEmail(
    mail,
    {
      kind: 'notification',
      from: INSTABRAG_FROM,
      ...notificationContent(markName, personaName, messages.length, latest),
      jobId,
      links: [{ label: 'Reply on InstaBrag', route: dmRoute(jobId) }],
      count: messages.length,
    },
    now
  )
}

// ---- Views and UI helpers ----

/** Both players see the same inbox, minus deleted emails (those stay in host state only). */
export interface MailView {
  emails: Email[]
}

export function viewMail(mail: MailState): MailView {
  return { emails: mail.emails.filter((e) => !e.deletedBy) }
}

const newestFirst = (a: Email, b: Email) => b.at - a.at || b.id.localeCompare(a.id)

export function inboxEmails(view: MailView): Email[] {
  return view.emails.filter((e) => !e.archived).sort(newestFirst)
}

export function archivedEmails(view: MailView): Email[] {
  return view.emails.filter((e) => e.archived).sort(newestFirst)
}

export function unreadCount(emails: readonly Email[]): number {
  return emails.filter((e) => !e.openedBy).length
}

export function emailSnippet(email: Email): string {
  return clip(textToString(email.body).replace(/\s+/g, ' ').trim(), 100)
}

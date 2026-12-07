// The shared GeeMale inbox: one mailbox both players read. Emails are generated from game
// events on the host (a lead arrives, a mark messages a persona) and kept in game state, so
// opening, archiving and deleting are shared. Generic on purpose: payment notifications (4.3)
// add their own kinds through addEmail.
//
// Email jobs (2.7) are one `thread` email each: the mark's lead starts it, and the rest of the
// conversation is the job's own thread (rendered from the job, never copied into mail), so a
// busy inbox stays small. A new message from the mark bumps the thread back to unread.

import { getPerson, textToString, txt, type Text } from '../world'
import { getJobDef, type JobDef, type JobView, type Message } from './jobs'

/**
 * What an email is about: a DM job's Broker lead, an InstaBrag notification, an email job's
 * conversation thread, an InstaBrag follow-back (`social`) or login warning (`security`, 3.2),
 * the Broker's close-of-business note (`statement`, 4.1), or a bank or PocketPigeon notice of
 * money arriving in someone's personal account (`payment`, 4.3), or HR's ruling on an
 * accusation (`hr`, 4.4).
 */
export type EmailKind =
  'lead' | 'notification' | 'thread' | 'social' | 'security' | 'statement' | 'payment' | 'hr'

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
  /**
   * World text, so facts in it (e.g. the lead's city) stay clickable. Thread emails leave it
   * empty: their body is the job's lead (see emailBody), so it isn't copied into every broadcast.
   */
  body: Text
  /** Game time it arrived (or, for a bumped notification, last updated). */
  at: number
  /** The job it belongs to, if any. */
  jobId?: string
  /** Thread emails: the job's definition (where the lead text lives). */
  defId?: string
  links: EmailLink[]
  /**
   * Notifications: how many messages it covers (repeat messages bump one email). Threads: how
   * many emails from the mark it holds, the lead included.
   */
  count?: number
  /**
   * Whoever opened it first. Opening marks it read for both players. A thread goes back to
   * unopened when the mark writes again.
   */
  openedBy: string | null
  openedAt: number | null
  archived: boolean
  archivedBy?: string
  archivedAt?: number
  /**
   * HR rulings: the players it's about, by id. Its subject and body say {accuser}, {Accused},
   * {accused’s} and so on, filled in per reader by personalize ("you", "your", a name).
   */
  people?: { accuser: string; accused: string }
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

/** Live emails kept in state. The oldest are dropped past this. */
export const MAX_EMAILS = 300
/**
 * Deleted emails kept on record (host state only), counted separately so a flood of new mail
 * can never push out a deletion record that cheats (4.3) and accusations (4.4) rely on.
 */
export const MAX_DELETED_EMAILS = 300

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
  return { seq, emails: capEmails([...mail.emails, full]) }
}

/** Drops the oldest live emails past MAX_EMAILS and the oldest deleted past MAX_DELETED_EMAILS. */
export function capEmails(emails: Email[]): Email[] {
  let liveOver = emails.filter((e) => !e.deletedBy).length - MAX_EMAILS
  let deletedOver = emails.filter((e) => e.deletedBy).length - MAX_DELETED_EMAILS
  if (liveOver <= 0 && deletedOver <= 0) return emails
  // Oldest first (arrival order): drop from the front of each kind.
  return emails.filter((e) => (e.deletedBy ? deletedOver-- <= 0 : liveOver-- <= 0))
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

/**
 * The email that brings a job in: the Broker's tip-off for a DM job, or for an email job the
 * mark's own first email, which starts the job's thread.
 */
export function leadEmail(def: JobDef, jobId: string): NewEmail {
  if (def.channel === 'email') return threadEmail(def, jobId, 1)
  return {
    kind: 'lead',
    from: BROKER_FROM(def),
    subject: def.lead.subject,
    body: def.lead.body,
    jobId,
    links: [],
  }
}

function threadEmail(def: JobDef, jobId: string, count: number): NewEmail {
  return {
    kind: 'thread',
    from: { name: def.lead.from, address: def.lead.fromAddress },
    subject: def.lead.subject,
    body: [],
    jobId,
    defId: def.id,
    links: [],
    count,
  }
}

/** Where an email job's conversation lives in GeeMale: `#/geemale/t/<jobId>`. */
export function threadRoute(jobId: string): string[] {
  return ['geemale', 't', jobId]
}

/**
 * New mark messages in an email job → its thread comes back to the top of the inbox, unread.
 * Only a real reply (to something the players sent) brings a thread back out of the archive, or
 * starts a new one if the players deleted it. A nudge or a "gave up" line, which the mark sends
 * on his own, stays where the players put it: it's counted in an archived thread and dropped for
 * a deleted one.
 */
export function bumpThread(
  mail: MailState,
  def: JobDef,
  jobId: string,
  messages: readonly Message[],
  now: number
): MailState {
  if (!messages.length) return mail
  const reply = messages.some((m) => !m.unprompted)
  const last = [...mail.emails]
    .reverse()
    .find((e) => e.kind === 'thread' && e.jobId === jobId && !e.deletedBy)
  if (!last) return reply ? addEmail(mail, threadEmail(def, jobId, 1 + messages.length), now) : mail
  const count = (last.count ?? 1) + messages.length
  if (last.archived && !reply) return setEmail(mail, { ...last, count })
  return setEmail(mail, {
    ...last,
    count,
    at: now,
    openedBy: null,
    openedAt: null,
    archived: false,
  })
}

/** An email's body: its own text, or for a thread, the lead that started it. */
export function emailBody(email: Email): Text {
  if (email.kind !== 'thread' || !email.defId) return email.body
  return getJobDef(email.defId)?.lead.body ?? email.body
}

/** The live thread email for a job (the newest one, if it was deleted and restarted). */
export function threadEmailFor(view: MailView, jobId: string): Email | undefined {
  return [...view.emails].reverse().find((e) => e.kind === 'thread' && e.jobId === jobId)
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

/**
 * A deleted email as both players see it: a gap in the inbox saying who deleted something and
 * when, and nothing about what it was (not even the sender or kind).
 */
export interface DeletedEmailView {
  id: string
  /** When it arrived (where the gap sits in the list). */
  at: number
  deletedBy: string
  deletedAt: number
  /** Which folder it was deleted from. */
  archived: boolean
}

/**
 * Gaps sent in the view for ordinary emails, newest deletions first (the host keeps every
 * record). Gaps left by money emails (payment notices, bank alerts and statements) and HR
 * rulings are always sent: a deleted one is the trace of a cheat.
 */
export const VIEW_DELETED = 40

const keepsGap = (e: Email) => e.kind === 'payment' || e.kind === 'statement' || e.kind === 'hr'

/** Both players see the same inbox. Deleted emails leave only a gap (the record stays on the host). */
export interface MailView {
  emails: Email[]
  deleted: DeletedEmailView[]
}

export function viewMail(mail: MailState): MailView {
  const emails: Email[] = []
  const deleted: DeletedEmailView[] = []
  const kept = new Set<string>()
  for (const e of mail.emails) {
    if (!e.deletedBy) emails.push(e)
    else {
      if (keepsGap(e)) kept.add(e.id)
      deleted.push({
        id: e.id,
        at: e.at,
        deletedBy: e.deletedBy,
        deletedAt: e.deletedAt ?? e.at,
        archived: e.archived,
      })
    }
  }
  deleted.sort((a, b) => b.deletedAt - a.deletedAt || b.id.localeCompare(a.id))
  let others = 0
  return { emails, deleted: deleted.filter((d) => kept.has(d.id) || others++ < VIEW_DELETED) }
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

/** One line of an email for the inbox. A thread shows its latest message (job given). */
export function emailSnippet(email: Email, job?: JobView): string {
  const latest = email.kind === 'thread' ? job?.messages[job.messages.length - 1] : undefined
  const text = latest ? latest.text : textToString(emailBody(email))
  return clip(text.replace(/\s+/g, ' ').trim(), 100)
}

/**
 * An email as one player reads it: an HR ruling's {accuser} and {accused} placeholders become
 * names, as `name` gives them ("you" for the reader). Other emails come back as they are.
 */
export function personalize(email: Email, name: (playerId: string) => string): Email {
  if (!email.people) return email
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  const fill = (text: string) =>
    text.replace(/\{(accuser|accused|Accuser|Accused)(’s)?\}/g, (_, who: string, poss?: string) => {
      const n = name(email.people![who.toLowerCase() as 'accuser' | 'accused'])
      const out = poss ? (n === 'you' ? 'your' : `${n}’s`) : n
      return who[0] === 'A' ? cap(out) : out
    })
  return {
    ...email,
    subject: fill(email.subject),
    body: email.body.map((part) => (typeof part === 'string' ? fill(part) : part)),
  }
}

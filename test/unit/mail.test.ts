import { DEREK_JOB_DEF } from '../../src/game/jobs'
import {
  MAX_DELETED_EMAILS,
  MAX_EMAILS,
  VIEW_DELETED,
  addEmail,
  viewMail,
  reduceMail,
  archivedEmails,
  emailSnippet,
  emptyMail,
  inboxEmails,
  leadEmail,
  unreadCount,
} from '../../src/game/mail'
import {
  initialGameState,
  reduceGame,
  viewGame,
  type GameAction,
  type GameState,
} from '../../src/game/state'
import { SYSTEM_PLAYER_ID } from '../../src/net/protocol'
import { factIdsIn } from '../../src/world'

const A = 'player-a'
const B = 'player-b'

function started(): GameState {
  let s = reduceGame(initialGameState, { type: 'pickRole', role: 'A' }, A)
  s = reduceGame(s, { type: 'pickRole', role: 'B' }, B)
  return reduceGame(s, { type: 'start' }, A)
}

const act = (s: GameState, action: GameAction, player = A) => reduceGame(s, action, player)
const tick = (s: GameState, ms: number) => reduceGame(s, { type: 'tick', ms }, SYSTEM_PLAYER_ID)
const lead = (s: GameState) => s.mail.emails.find((e) => e.kind === 'lead')!
const notifications = (s: GameState) => s.mail.emails.filter((e) => e.kind === 'notification')

/** Get Derek talking: file a fact, send the opener, and wait for his answer. */
function derekReplies(s: GameState): GameState {
  s = act(s, { type: 'fileFact', factId: 'derek.petName' })
  const entry = s.work.dossiers.derek!.at(-1)!
  const opener = DEREK_JOB_DEF.templates.find(
    (t) => t.type === 'opener' && t.blanks.length === 1 && t.blanks[0]!.kind === 'mark'
  )!
  const next = act(
    s,
    {
      type: 'sendReply',
      jobId: 'derek',
      templateId: opener.id,
      tone: 'funny',
      fills: { [opener.blanks[0]!.id]: entry.id },
    },
    B
  )
  expect(next).not.toBe(s)
  return next
}

describe('GeeMale: the shared inbox', () => {
  it("drops the Broker's lead in the inbox when the game starts", () => {
    const s = started()
    expect(s.mail.emails).toHaveLength(1)
    const email = lead(s)
    expect(email).toMatchObject({
      kind: 'lead',
      jobId: 'derek',
      from: { name: 'The Broker' },
      subject: DEREK_JOB_DEF.lead.subject,
      openedBy: null,
      archived: false,
      at: 0,
    })
    // The body is world text, so the city stays a clickable fact for 2.3.
    expect(factIdsIn(email.body)).toContain('derek.city')
    expect(emailSnippet(email)).toMatch(/^New one for you\. Derek P\., software guy in Portland/)
  })

  it('gives both players the same inbox', () => {
    const s = started()
    expect(viewGame(s, A).mail).toEqual(viewGame(s, B).mail)
    expect(unreadCount(inboxEmails(viewGame(s, B).mail))).toBe(1)
  })

  it('opening an email marks it read for both players, and remembers who opened it first', () => {
    let s = started()
    s = tick(s, 2500)
    const id = lead(s).id
    s = act(s, { type: 'openEmail', emailId: id }, B)
    expect(lead(s)).toMatchObject({ openedBy: B, openedAt: 2500 })
    for (const p of [A, B]) {
      expect(unreadCount(inboxEmails(viewGame(s, p).mail))).toBe(0)
      expect(viewGame(s, p).mail.emails[0]!.openedBy).toBe(B)
    }
    // A second open changes nothing.
    expect(act(s, { type: 'openEmail', emailId: id }, A)).toBe(s)
  })

  it('archives and un-archives', () => {
    let s = started()
    const id = lead(s).id
    s = act(s, { type: 'archiveEmail', emailId: id, archived: true }, B)
    const view = viewGame(s, A).mail
    expect(inboxEmails(view)).toHaveLength(0)
    expect(archivedEmails(view).map((e) => e.id)).toEqual([id])
    expect(lead(s)).toMatchObject({ archived: true, archivedBy: B })
    expect(act(s, { type: 'archiveEmail', emailId: id, archived: true }, A)).toBe(s)
    s = act(s, { type: 'archiveEmail', emailId: id, archived: false }, A)
    expect(inboxEmails(viewGame(s, B).mail)).toHaveLength(1)
  })

  it('deleting hides an email from both views but keeps the record on the host', () => {
    let s = started()
    s = tick(s, 1000)
    const id = lead(s).id
    s = act(s, { type: 'deleteEmail', emailId: id }, A)
    expect(lead(s)).toMatchObject({ deletedBy: A, deletedAt: 1000 })
    for (const p of [A, B]) expect(viewGame(s, p).mail.emails).toEqual([])
    // Gone for good: no opening, archiving or deleting it again.
    expect(act(s, { type: 'openEmail', emailId: id }, B)).toBe(s)
    expect(act(s, { type: 'archiveEmail', emailId: id, archived: true }, B)).toBe(s)
    expect(act(s, { type: 'deleteEmail', emailId: id }, B)).toBe(s)
  })

  it('ignores malformed, unknown and out-of-game mail actions', () => {
    const s = started()
    const id = lead(s).id
    const bad = [
      { type: 'openEmail' },
      { type: 'openEmail', emailId: 42 },
      { type: 'openEmail', emailId: 'nope' },
      { type: 'openEmail', emailId: '__proto__' },
      { type: 'archiveEmail', emailId: id },
      { type: 'archiveEmail', emailId: id, archived: 'yes' },
      { type: 'deleteEmail', emailId: null },
    ] as unknown as GameAction[]
    for (const action of bad) expect(act(s, action)).toBe(s)
    // Spectators (no role) and the system can't touch mail.
    expect(act(s, { type: 'openEmail', emailId: id }, 'stranger')).toBe(s)
    expect(reduceGame(s, { type: 'openEmail', emailId: id }, SYSTEM_PLAYER_ID)).toBe(s)
    // Nothing to do in the lobby.
    expect(act(initialGameState, { type: 'openEmail', emailId: 'mail1' })).toBe(initialGameState)
  })

  it('sends a notification with a link to the DM thread when Derek messages Mila', () => {
    let s = derekReplies(started())
    expect(notifications(s)).toHaveLength(0) // he's still typing
    s = tick(s, DEREK_JOB_DEF.tuning.replyDelayMs)
    const [note] = notifications(s)
    expect(note).toMatchObject({
      kind: 'notification',
      jobId: 'derek',
      subject: 'Derek Pollard sent Mila Reyes a message',
      links: [{ label: 'Reply on InstaBrag', route: ['instabrag', 'dm', 'derek'] }],
      count: 1,
      at: s.work.now,
      openedBy: null,
    })
    const latest = s.work.jobs.derek!.thread.messages.at(-1)!.text
    expect(emailSnippet(note!)).toContain(latest.slice(0, 20))
  })

  it('bumps an unopened notification instead of piling up new ones', () => {
    let s = derekReplies(started())
    for (let i = 0; i < 20 && s.work.jobs.derek!.thread.pending.length; i++) s = tick(s, 1000)
    const markMessages = s.work.jobs.derek!.thread.messages.filter((m) => m.from === 'mark')
    expect(markMessages.length).toBeGreaterThan(1)
    const all = notifications(s)
    expect(all).toHaveLength(1)
    expect(all[0]).toMatchObject({
      count: markMessages.length,
      subject: `Derek Pollard sent Mila Reyes ${markMessages.length} messages`,
    })
  })

  it('starts a fresh notification once the last one has been opened', () => {
    let s = derekReplies(started())
    s = tick(s, DEREK_JOB_DEF.tuning.replyDelayMs)
    s = act(s, { type: 'openEmail', emailId: notifications(s)[0]!.id }, A)
    // Leave him waiting until he nudges: that's another message.
    for (let i = 0; i < 400 && notifications(s).length < 2; i++) s = tick(s, 1000)
    const all = notifications(s)
    expect(all).toHaveLength(2)
    expect(all[1]).toMatchObject({ openedBy: null, count: 1 })
    expect(inboxEmails(viewGame(s, B).mail)[0]!.id).toBe(all[1]!.id) // newest first
  })

  it('caps how many emails are kept', () => {
    let mail = emptyMail
    for (let i = 0; i < MAX_EMAILS + 5; i++) mail = addEmail(mail, leadEmail(DEREK_JOB_DEF, 'x'), i)
    expect(mail.emails).toHaveLength(MAX_EMAILS)
    expect(mail.emails[0]!.id).toBe('mail6')
  })

  it('caps live and deleted emails separately, so new mail never pushes out a deletion record', () => {
    let mail = emptyMail
    for (let i = 0; i < 10; i++) mail = addEmail(mail, leadEmail(DEREK_JOB_DEF, 'x'), i)
    // Somebody deletes the first three (the evidence).
    for (const id of ['mail1', 'mail2', 'mail3']) {
      mail = reduceMail(mail, { type: 'deleteEmail', emailId: id }, B, 10)
    }
    // A flood of leads afterwards.
    for (let i = 0; i < MAX_EMAILS * 2; i++) mail = addEmail(mail, leadEmail(DEREK_JOB_DEF, 'x'), i)
    const deleted = mail.emails.filter((e) => e.deletedBy)
    expect(deleted.map((e) => e.id)).toEqual(['mail1', 'mail2', 'mail3'])
    expect(deleted.every((e) => e.deletedBy === B)).toBe(true)
    expect(mail.emails.filter((e) => !e.deletedBy)).toHaveLength(MAX_EMAILS)

    // Deleted records have their own cap: the oldest go first.
    for (let i = 0; i < MAX_DELETED_EMAILS + 2; i++) {
      const live = mail.emails.find((e) => !e.deletedBy)!
      mail = reduceMail(mail, { type: 'deleteEmail', emailId: live.id }, A, 20)
      mail = addEmail(mail, leadEmail(DEREK_JOB_DEF, 'x'), 20)
    }
    expect(mail.emails.filter((e) => e.deletedBy)).toHaveLength(MAX_DELETED_EMAILS)
    expect(mail.emails.some((e) => e.id === 'mail1')).toBe(false)
    expect(mail.emails.filter((e) => !e.deletedBy)).toHaveLength(MAX_EMAILS)
  })
})

describe('deleted-email gaps in the view', () => {
  it('always sends the gaps money emails leave; ordinary gaps only the newest', () => {
    const note = (kind: 'payment' | 'notification', i: number) => ({
      kind,
      from: { name: 'X', address: 'x@x.example' },
      subject: `s${i}`,
      body: ['b'],
      links: [],
    })
    let mail = addEmail(emptyMail, note('payment', 0), 0)
    mail = reduceMail(mail, { type: 'deleteEmail', emailId: 'mail1' }, 'p', 1)
    for (let i = 1; i <= VIEW_DELETED + 5; i++) {
      mail = addEmail(mail, note('notification', i), i)
      mail = reduceMail(mail, { type: 'deleteEmail', emailId: `mail${i + 1}` }, 'p', i + 1)
    }
    const gaps = viewMail(mail).deleted
    expect(gaps).toHaveLength(VIEW_DELETED + 1)
    expect(gaps.some((g) => g.id === 'mail1')).toBe(true)
    expect(gaps.some((g) => g.id === 'mail2')).toBe(false) // the oldest ordinary gap
  })
})

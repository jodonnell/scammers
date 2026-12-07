// Job engine types: what a job is made of (data, written per job in its own file) and the
// state each running job keeps. The engine (engine.ts) is generic; everything specific to a
// mark (stages, templates, lines, preferences, money) lives in a JobDef.

import type { FactId, FieldKey, PersonId, Text } from '../../world'

export type Tone = 'sweet' | 'funny' | 'flirty'
export const TONES: readonly Tone[] = ['sweet', 'funny', 'flirty']

/** The mark's mood, read from his hidden meters. Picks which version of a line he sends. */
export type Mood = 'warm' | 'neutral' | 'wary'
export const MOODS: readonly Mood[] = ['warm', 'neutral', 'wary']

/** One line per mood (several to vary; the engine picks deterministically). */
export type MoodLines = Record<Mood, readonly string[]>

export type ReplyTypeId = 'opener' | 'answer' | 'flirt' | 'changeSubject' | 'excuse' | 'ask'

export const REPLY_TYPES: Record<ReplyTypeId, { label: string }> = {
  opener: { label: 'Open' },
  answer: { label: 'Answer' },
  flirt: { label: 'Flirt' },
  changeSubject: { label: 'Change the subject' },
  excuse: { label: 'Make an excuse' },
  ask: { label: 'Ask for money' },
}

/** A persona detail a reply states, or one it must not contradict. */
export interface PersonaClaim {
  field: FieldKey
  value: string
}

/** Hidden-meter changes plus an optional reaction key (see JobDef.reactions). */
export interface Effects {
  trust?: number
  suspicion?: number
  reaction?: string
  /** The mark won't pay on this reply (asks only), whatever his trust. */
  refuse?: boolean
}

export interface ChoiceOption {
  id: string
  /** Shown in the composer. */
  label: string
  /** Put into the message in place of the blank. */
  text: string
  /** Persona facts this option states: added to the sheet, or a contradiction if they differ. */
  states?: PersonaClaim[]
  /** A contradiction if the persona sheet already has one of these values. */
  conflicts?: PersonaClaim[]
  effects?: Effects
  /**
   * A side request (cheat, chunk 4.3): on top of the ask, the persona asks for this much to be
   * sent on PocketPigeon to the sender's own personal account. Counts against his limit.
   */
  side?: number
}

export type BlankDef =
  /** Filled with an entry from the mark's dossier, in one of these fields. */
  | { id: string; kind: 'mark'; label: string; fields: FieldKey[] }
  /**
   * Filled with a persona detail: an existing persona-sheet value or a new one the player
   * invents (added to the sheet when sent).
   */
  | { id: string; kind: 'persona'; label: string; field: FieldKey }
  | {
      id: string
      kind: 'choice'
      label: string
      options: ChoiceOption[]
      /** An option the composer starts on (an optional extra, e.g. "no side request"). */
      defaultOption?: string
    }
  /** A dollar amount (the ask). */
  | { id: string; kind: 'amount'; label: string; min: number; max: number }

export type BlankKind = BlankDef['kind']

export interface ReplyTemplate {
  id: string
  type: ReplyTypeId
  /** Message text per tone, with {blankId} placeholders. */
  text: Record<Tone, string>
  blanks: BlankDef[]
  /** Only offered in these stages. Default: every stage. */
  stages?: string[]
  /** Only offered for these prompts. Default: any prompt in an allowed stage. */
  prompts?: string[]
  /** Extra effects when sent (on top of the generic scoring). */
  effects?: Effects
  /** Sending it is the ask: if the mark accepts, he pays (the `amount` blank). */
  completes?: boolean
}

/** Something the mark says that expects a reply. */
export interface PromptDef {
  id: string
  /** What he sends. Omit for prompts where the persona speaks first (the opener). */
  lines?: MoodLines
  /** Reply types that actually address it. */
  onTopic: ReplyTypeId[]
}

export interface StageDef {
  id: string
  title: string
  /** Asked in order, one per reply. */
  prompts: PromptDef[]
  /** Cycled once `prompts` run out and the stage hasn't been passed yet. */
  filler: PromptDef[]
  /** Replies needed before moving on. */
  minReplies: number
  /** Trust needed (after a reply) to move on. */
  trustToAdvance: number
  /** Replies after this many cost extra suspicion (e.g. too many excuses). */
  maxReplies?: number
  overLimit?: Effects
  /** Tone preference overrides for this stage. */
  tonePrefs?: Partial<Record<Tone, number>>
  /** Overrides the job's patience for this stage. */
  patienceMs?: number
  /** Overrides the job's `giveUpAfterNudges` for this stage (a critical moment: short and final). */
  giveUpAfterNudges?: number
  /**
   * Reaching this stage ends the job once the mark has said its prompt line: `finished` (he
   * paid and he's done) or `ghosted` (a dead end that reveals itself and leaves).
   */
  ends?: 'finished' | 'ghosted'
}

/** Where a job's conversation happens. */
export type JobChannel = 'dm' | 'email'

export interface PayoutTier {
  minTrust: number
  multiplier: number
  reaction: string
}

export interface JobDef {
  /** Matches the world Job id. */
  id: string
  markId: PersonId
  personaId: PersonId
  /**
   * `dm` (default): persona DMs on InstaBrag, with notification emails. `email`: the whole
   * conversation is a GeeMale thread, and the players write as `alias`.
   */
  channel?: JobChannel
  /** Email jobs: the name and address the players reply from. */
  alias?: { name: string; address: string }
  /**
   * The email that brings the lead in (rendered by GeeMale). DM jobs: the Broker's tip-off.
   * Email jobs: the mark's own first email, which starts the thread.
   */
  lead: { from: string; fromAddress: string; subject: string; body: Text }
  /** The lead is the mark talking: he's waiting on a reply (and his patience runs) from the start. */
  startsWaiting?: boolean
  /** Lead pool only: a dead end (never pays). For tuning and tests; players can't see it. */
  deadEnd?: boolean
  stages: StageDef[]
  templates: ReplyTemplate[]
  /** Mark facts he lights up about, and ones that annoy him, when a reply brings them up. */
  likes: FactId[]
  dislikes: FactId[]
  /** Trust change per tone. */
  tonePrefs: Record<Tone, number>
  money: {
    /** Asks up to this are no problem. Above it, suspicion scales up towards `limit`. */
    comfortable: number
    /** Hidden: the most he'll ever pay, across every ask. Payments eat into it. */
    limit: number
    /** Suspicion for an ask of exactly what's left of his limit. */
    limitSuspicion: number
    /** Asking for more than he has left (but not wildly more): he refuses. */
    tooMuch: Effects
    /**
     * Asking for more than this many times what he has left: a warm mark turns time-waster
     * (promises, never pays), anyone else ghosts. A wary mark ghosts on any over-limit ask.
     */
    ghostRatio: number
    /** Trust needed for him to pay at all. */
    payTrust: number
    /**
     * Highest first. Payout = amount × multiplier (capped at his limit), rounded to $50 for
     * asks of $1,000 or more.
     */
    payoutTiers: PayoutTier[]
    /**
     * A wary mark (mood after the ask) never sends more than `comfortable`, however much he
     * trusts her. When that cuts the payout, he says this reaction instead of the tier's.
     */
    waryReaction: string
    /** Each earlier payment makes the next ask cost this much more. */
    repeatAsk: { suspicion: number; trust: number }
    /** Where the conversation goes after he pays (he can be asked again from there). */
    afterPaymentStage: string
    /** A dead end: every ask gets a warm `promise` and nothing else, however it's put. */
    neverPays?: boolean
  }
  /** Reaction lines by key; {old}, {new} and {value} are filled from what went wrong. */
  reactions: Record<string, MoodLines>
  /** Sent when he's been left waiting too long. */
  nudges: MoodLines
  tuning: Tuning
  /** What the cheats (chunk 4.3) do to this mark. Omitted: they don't apply to him. */
  cheats?: JobCheats
}

/** How a mark takes the cheats aimed at him (src/game/cheats). Reaction keys in JobDef.reactions. */
export interface JobCheats {
  /** A fake fraud alert from "his bank" (Player A's CreepCheck Outreach). */
  fraudAlert?: {
    /** The bank he really uses (on his paid CreepCheck record). Any other bank: he laughs it off. */
    bank: string
    /** How long until he acts on it (and any money lands). */
    delayMs: number
    /** "Your transfer bounced": the amount must be within this fraction of one he really sent. */
    bouncedTolerance: number
    /** "Move your savings to a safe account": the most he'll move. */
    frozenMax: number
    success: { trust: number; suspicion: number }
    fail: { trust: number; suspicion: number }
    wrongBank: { suspicion: number }
    /** "Your transfer bounced" before he ever sent one. */
    noTransfer: { suspicion: number }
  }
  /** His file sold to a data broker's buyer (Player A's CreepCheck tip-off). */
  fileSale?: {
    price: number
    buyer: string
    /** The buyer's scam call comes this long after the sale. He's on guard from then on. */
    callAfterMs: number
    trust: number
    suspicion: number
  }
  /**
   * Bad luck that isn't anyone's fault: in one game out of `oneIn`, he mentions a scam call
   * anyway, somewhere in this window of game time. Makes a real trace deniable.
   */
  noise?: { oneIn: number; fromMs: number; toMs: number }
}

export interface Tuning {
  onTopicTrust: number
  /** On-topic replies with no mistakes also calm him down a little. */
  goodSuspicionDrop: number
  offTopicSuspicion: number
  likeTrust: number
  dislikeSuspicion: number
  wrongFactSuspicion: number
  contradictionSuspicion: number
  patienceMs: number
  patienceTrust: number
  /**
   * Left waiting this many patience periods in a row, he gives up and the job goes cold (he
   * says his `gaveUp` reaction, if he has one). Default: never, he just keeps nudging less.
   */
  giveUpAfterNudges?: number
  /** How long before his reply lands (game time). */
  replyDelayMs: number
  /** Mood thresholds. */
  wary: { suspicionAtLeast: number }
  warm: { trustAtLeast: number; suspicionBelow: number }
  startTrust: number
  startSuspicion: number
}

// ---- Running state (JSON-serializable) ----

/** One message in a persona ↔ mark thread. */
export interface Message {
  id: string
  from: 'mark' | 'persona'
  text: string
  /** Game time it landed. */
  at: number
  /** Persona messages: who sent it, and how. */
  sentBy?: string
  templateId?: string
  tone?: Tone
  /** Mark messages he sent on his own, not in answer to the players: a nudge, giving up. */
  unprompted?: true
}

/** A message the mark is still "typing". Hidden from views until it lands. */
export interface PendingMessage {
  text: string
  deliverAt: number
  /**
   * Evidence tags (host only): once it lands, its message id is filed under each tag in
   * JobState.traces, e.g. `pay:<paymentId>` for a thank-you line or a cheat id for a mention.
   */
  traces?: string[]
}

/**
 * Something the mark will bring up on his own once `notBefore` has passed and it's the players'
 * move (an unprompted message, like a nudge): a weird bank email, a scam call. Host only.
 */
export interface Mention {
  /** Reaction key (JobDef.reactions). */
  key: string
  vars?: Record<string, string>
  notBefore: number
  /** Evidence tag for the message (see PendingMessage.traces). */
  trace?: string
  /**
   * The cheat topped out his suspicion: when this comes due he says it and blocks the persona,
   * whoever's move it is (see hitMark).
   */
  blocks?: true
}

/** A side request sent in an ask (host only): the cheat ledger's source for side payments. */
export interface SideRequest {
  /** The ask message it was in. */
  messageId: string
  by: string
  amount: number
  at: number
  /** The side payment, if he sent it. */
  paymentId?: string
}

export interface ThreadClaim {
  playerId: string
  /** Game time of the claim (or last refresh). Claims lapse after CLAIM_TTL_MS. */
  at: number
}

/**
 * Over when blocked (suspicion maxed), ghosted, or done (a job whose stage `ends: finished`,
 * e.g. a quick scam that has paid). Payments alone don't end a job.
 */
export type JobStatus = 'active' | 'failed' | 'ghosted' | 'done'

export type JobOutcome =
  | { kind: 'blocked'; at: number }
  /** `cold`: nobody answered in time and he gave up (rather than being pushed too hard). */
  | { kind: 'ghosted'; at: number; cold?: boolean }
  | { kind: 'finished'; at: number }
  /**
   * The persona's account was locked for suspicious logins (InstaBrag switch user, chunk 3.2):
   * nobody can answer him any more, so the job is over for both players.
   */
  | { kind: 'locked'; at: number }

/**
 * Money the mark sent. An event, not the end of the job: he can be asked again. Main payments
 * (no `kind`) answer the persona's ask and are the operation's money. `side` (a side request
 * paid on PocketPigeon) and `fraud` (he fell for a fake bank email) are personal: the cheater's.
 */
export interface Payment {
  id: string
  kind?: 'side' | 'fraud'
  /** What Mila asked for. */
  asked: number
  /** What he sent. */
  amount: number
  method: string
  story: string
  /** The player who sent the ask. Later chunks route the money to them first. */
  collector: string
  /** The ask message that earned it (a fraud payment: the outreach email's id). */
  messageId: string
  at: number
  /** When it lands in the collector's account, if not `at` + the mark's reply delay. */
  landsAt?: number
}

export interface JobState {
  /** This instance (a definition can run more than once). */
  id: string
  /** The JobDef it runs. */
  defId: string
  status: JobStatus
  startedAt: number
  stage: string
  /** Replies sent in the current stage. */
  stageReplies: number
  /** The mark's current prompt (what the players are replying to). */
  promptId: string
  /** Whose move it is: the players, the mark (typing), or nobody (job over). */
  turn: 'persona' | 'mark' | 'done'
  // Hidden meters: never in a normal GameView.
  trust: number
  suspicion: number
  /** When he started waiting on a reply (game time), or null if he isn't. */
  waitingSince: number | null
  /** Nudges sent while waiting for the current reply. */
  nudges: number
  thread: { messages: Message[]; pending: PendingMessage[]; claim: ThreadClaim | null }
  payments: Payment[]
  /** Hidden: he'll keep chatting and promising, but never pays again. */
  timeWaster: boolean
  outcome: JobOutcome | null
  // Host only (chunk 4.3), never in a view. Optional so older saved shapes still load.
  /** Per-game salt for picking which version of a money line he says (from the game seed). */
  salt?: number
  /** Things he'll bring up on his own (traces of cheats, or unrelated bad luck). */
  mentions?: Mention[]
  /** Evidence tag → ids of the messages that carry it (see PendingMessage.traces). */
  traces?: Record<string, string[]>
  /** Side requests sent in asks, paid or not. */
  sideRequests?: SideRequest[]
}

// ---- Dossier and persona sheet ----

export interface DossierEntry {
  id: string
  /** The mark it's about. */
  subject: PersonId
  field: FieldKey
  value: string
  /** Clicked from a page (accurate) or typed by hand (could be wrong). */
  source: 'clicked' | 'typed'
  /** Clicked entries: the world fact. Cleared if someone edits the entry. */
  factId?: FactId
  filedBy: string
  filedAt: number
  editedBy?: string
  editedAt?: number
  /** Deleted entries stay as tombstones (can't fill blanks; the UI shows "deleted by X"). */
  deletedBy?: string
  deletedAt?: number
}

export interface PersonaEntry {
  id: string
  persona: PersonId
  field: FieldKey
  value: string
  /** Starting facts come from the world; the rest were stated in a reply. */
  source: 'start' | 'reply'
  factId?: FactId
  /** Reply entries: who sent the reply, which message, which job. */
  addedBy?: string
  messageId?: string
  jobId?: string
  at: number
}

/** A filled blank in a reply: dossier entry id (mark), value (persona), option id, or amount. */
export type Fills = Record<string, string | number>

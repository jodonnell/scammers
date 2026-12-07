# Build Plan: Fake Websites

## Sites

| #   | Site          | Parody of                 | What it's for                                                                               | Who can use it                             |
| --- | ------------- | ------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | GeeMale       | Gmail                     | Shared inbox, customer emails, social notifications                                         | Both                                       |
| 2   | Commotion     | Notion                    | Customer dossiers, persona sheets                                                           | Both                                       |
| 3   | Wells Fargone | Wells Fargo               | Balances, transactions, payouts                                                             | Both                                       |
| 4   | SalesFarce    | Salesforce                | Goals, stats, earnings                                                                      | Both                                       |
| 5   | Snoogle       | Google                    | Basic lookups that lead to the other sites                                                  | Both                                       |
| 6   | CreepCheck    | Whitepages / BeenVerified | Free tier: city, age range, teasers. Paid tier: addresses, relatives, salary, court records | Free: both. Paid: Player A                 |
| 7   | WorkedUP      | LinkedIn                  | Professional profiles                                                                       | Both                                       |
| 8   | InstaBrag     | Instagram                 | Photos, posts, shared persona DMs, switch user                                              | Public + DMs: both. Friends-only: Player B |
| 9   | Fakebook      | Facebook                  | Status updates, friends                                                                     | Public: both. Friends-only: Player B       |
| 10  | Threddit      | Reddit                    | Forum posts                                                                                 | Both                                       |

Logos and layouts are our own, just obviously inspired by the real sites. Later ideas: Venmoney, PayPall, CoinFlop, Zoomed Out.

## Core idea: one fake world, many websites

Every site is a view of the same underlying data. Each fictional customer is one record (name, email, employer, salary, relatives, pets, posts, friends, ...). Search results, profiles, people-search pages and emails are all generated from it.

- **Clues stay consistent** across sites.
- **Access control uses the networking's `view()` function.** Paid or friends-only fields only reach the player who has access. A peek unlocks one field for one player.
- **New customers are cheap.** Hand-write the first few; add a generator later.

## Architecture notes for implementers

Read `CLAUDE.md`, `design.md`, `scams/01-catfish-derek.md` and `questions.md` (answered questions override earlier defaults) before starting a chunk.

- **Networking is done; don't rewrite it.** `src/net/` holds `RoomClient` (host-authoritative rooms over PeerJS), `SharedRoom` (multi-tab sync over BroadcastChannel) and `useRoom`.
- **Many jobs at once:** the game runs several scams simultaneously (`design.md` "Workload"). Job state is a collection keyed by job id; dossiers are per mark, persona sheets per persona.
- **The game clock:** only the host advances game time, via system ticks sent from the host's main tab. Other UIs must never send ticks.
- **Game state:** `src/game/state.ts`. The host holds the full `GameState`. `reduceGame(state, action, playerId)` runs only on the host and must validate actions, since guest actions arrive over the network. `viewGame(state, playerId)` builds what each player receives.
  - **Anything private to one player (paid CreepCheck fields, friends-only posts, tip-offs, peeks) must be left out of the other player's view.** Access is enforced there, not in the UI.
  - State must stay JSON-serializable and immutable (return new objects).
- **Screens and sites:** `useGameRoom()` (in `src/game/room.ts`) gives any component the room snapshot, `state` (the player's `GameView`) and `dispatch`.
  - Sites are listed in `src/sites/registry.ts` and rendered by `SitePage` in `src/App.tsx`. Put each site in its own folder, `src/sites/<id>/`, with its own CSS. Routes are `#/<id>/...`: use `useRoute()` and `routeHref()` from `src/router.ts`.
  - `useTabChrome(site, subtitle)` sets the tab title and icon.
- **World data:** static, hand-written content lives in `src/world/` (from chunk 1.1). Game state refers to world data by id; don't copy world content into state.
  - World data, including paid and friends-only pages, is bundled into every browser. `viewGame` decides what each player is _allowed_ to see (their access levels, peeks), and **every site must render world content through one shared visibility helper** (e.g. `canSeeFact` / a `visiblePages(access)` helper in `src/world/`) rather than filtering pages itself.
  - Friends-only visibility: `Person.friends` is not used yet. Decide in 3.2 whether visibility follows the friend graph.
- **Photos:** real images are in `public/photos/<name>.jpg` (names listed in chunk 1.1). Always render through the `Photo` component, which falls back to a drawn placeholder when the file is missing.
- **Writing:** all in-game text (emails, posts, Derek's lines) is written by Claude and pre-baked into data files. Dark comedy tone, entirely fictional, no real people or brands.
- **Tests:** unit tests in `test/unit/`. Prefer testing pure logic (reducers, scoring, views). Every chunk must pass `pnpm lint && pnpm test && pnpm build && pnpm format`.

## Build chunks

Work through these in order. Each chunk is small enough for one focused session and ends in a commit. When a chunk forces a design decision the docs don't cover, pick a sensible default, record it under "Decisions made" below, and keep going.

### Phase 0: Shell

- [x] **0.1 Shell:** routing, home screen, per-site tab titles and icons, lobby role picking.

### Phase 1: World model

- [x] **1.1 World data for the Derek job.** Types in `src/world/` for people (marks, personas, side characters), facts, posts and pages, and the hand-written Derek job data: Derek, Mila, Karen, the friend Mila knows through, a few unrelated people so search has noise.
  - Every fact from the scam doc's clue table, each with a stable id, a dossier field key (e.g. `petName`), its value, which page(s) show it, and its access level: `public`, `paid` (CreepCheck paid) or `friends` (InstaBrag friends-only).
  - Content for every page the job needs: WorkedUP profile, InstaBrag profiles and posts, Threddit posts (keyboard posts plus the crypto post buried on page 3), CreepCheck free and paid records, Snoogle-searchable documents.
  - A `Photo` component that shows `public/photos/<name>.jpg` and falls back to a simple drawn placeholder (initials or icon on a color) if the image fails to load. Photo names: `derek-profile`, `derek-headshot`, `derek-cat`, `derek-keyboard`, `derek-house`, `derek-boardgame`, `mila-profile`, `mila-hiking`, `mila-dog`, `mila-cozy`.
  - **Done when:** tests check that every fact in the scam doc's table exists with the right access level, every fact appears on at least one page, and ids are unique.

### Phase 2: Smallest playable version

- [x] **2.1 Job engine and reply scoring (logic only, no UI).** Add to game state: the Derek job's stage, his hidden trust, suspicion and patience, Mila's DM thread, the dossier and persona sheet.
  - **Dossier:** facts filed per mark, recording who filed them and whether they were clicked from a page (accurate) or typed by hand (could be wrong).
  - **Replies:** reply types, templates with blanks, tones. Scoring follows `design.md` "Responding to customers": on topic, correct facts, persona consistency, tone preferences.
    - A reply that states a new persona fact adds it to the persona sheet.
    - Typed facts match forgivingly (case, whitespace, small typos).
  - **Derek's replies** are picked from pre-baked lines by stage and mood (warm, neutral, wary). Write all lines for every stage in the scam doc.
  - **Outcomes:** suspicion reaching 100 blocks Mila and fails the job. A successful ask records a payment (with its collector) and the job continues, so the mark can be asked again; pushing past his hidden limit makes him ghost or become a time-waster. Money UI comes later.
  - **Actions:** file fact, edit fact, claim thread, release thread, send reply, plus a time tick for patience.
  - **Done when:** tests cover a full successful playthrough, a failure from wrong facts, a persona contradiction, and the crypto trap.
- [x] **2.2 GeeMale.** Gmail-parody inbox.
  - The shared inbox: opening an email marks it read for both players.
  - The Broker's lead email, and notification emails whenever Derek messages Mila ("Derek Pollard sent Mila Reyes a message"), with a link to the InstaBrag thread.
  - Email view, read/unread state, archive/delete.
- [x] **2.3 Snoogle, WorkedUP and Threddit.**
  - **Snoogle:** search over world documents with results linking to other sites.
  - **WorkedUP:** Derek's professional profile.
  - **Threddit:** keyboard forum threads with pagination, the crypto post on page 3.
  - **Click-to-file:** a shared component that lets a player click a fact on any page to file it into the dossier. Use it on all three sites.
- [x] **2.4 InstaBrag public side and DMs.**
  - Public profiles and posts for Derek and Mila.
  - Mila's DM thread with Derek. Both players can send as Mila.
  - The reply composer: pick a reply type, fill blanks from the dossier and persona sheet, pick a tone.
  - Thread claiming, with "Chief is typing…" for the partner.
  - Click-to-file on posts. Friends-only posts stay hidden until 3.2.
- [x] **2.5 Commotion.** Notion-parody pages for Derek's dossier and Mila's persona sheet. Shows who filed each fact and how (clicked or typed). Players can type in or edit facts by hand.
- [x] **2.6 Debug panel and full playthrough.**
  - A dev-only panel (shown with `?debug` in the URL) with Derek's hidden meters and job stage.
  - Check the game clock keeps running when the host's main tab sits in the background for 5+ minutes (Chrome timer throttling).
  - Play the Derek job end to end in two real browsers (e.g. puppeteer-core in the scratchpad driving system Chrome) and fix whatever breaks or reads badly.
  - Add a short "How to play" section to the home screen.

- [x] **2.7 Lead pipeline and quick scams.** Leads arrive over time so players juggle 6–10 threads at once (see `design.md` "Workload"), instead of just Derek.
  - Hand-write a pool of quick scams (about 20 seconds to a minute each, run over email with the same templates-with-blanks reply system, so GeeMale needs a reply composer), critical time-sensitive moments, and dead-end leads that waste time.
  - Tune the arrival rate so two players can only handle three or four threads properly.
  - **Done when:** tests cover leads arriving over time, a quick scam completing over email, and a dead end that never pays.

### Phase 3: Split access

- [x] **3.1 CreepCheck.**
  - The free tier for both players.
  - The paid tier only in Player A's view, enforced in `viewGame`. Salary shows as a range.
  - Player A's private tip-off messages in their CreepCheck account (the "sell Derek's file" offer, without the payout logic yet).
- [x] **3.2 InstaBrag friends-only and switch user.**
  - Browsing as a persona shows friends-only posts. Only Player B's view includes them by default.
  - The switch user button lists personas.
  - If Player A logs in or switches into a persona, a suspicious-login meter rises. At max the persona is locked.
- [x] **3.3 Free peeks.**
  - Each player gets 3 peeks per day into their partner's tool: a peek button on locked fields reveals that one field to that player only.
  - Peeks are logged, and the remaining count is shown.

### Phase 4: Money and cheating

- [x] **4.1 Wells Fargone.**
  - A shared pot and personal wallets, with a transaction history.
  - Payments land in the collector's account (whoever made the ask), and the collector deposits them into the pot. End of day: pay the quota, split the rest 50/50.
- [x] **4.2 SalesFarce.** Dashboard with quota progress, jobs in progress and done, earnings and stats.
- [x] **4.3 Cheats for the Derek job.**
  - **Skimming:** payments land in the collector's account; depositing to the pot is a separate step where they can report less. Traces: the mark's message, the payment notification email, peeks.
  - **Side payment:** the ask can include a personal payment request, which triggers a Venmoney notification email. Deleting that email leaves a visible gap in the inbox.
  - **Under-report and double-dip:** Player A can send Derek a fake fraud-alert email for personal profit.
  - **Selling Derek's file:** accepting the tip-off.
  - Derek reacts to each cheat with lines that act as traces. Personal earnings go to the cheater's wallet.
- [x] **4.4 Accusations.**
  - Accuse your partner, pointing at evidence (a peek, a dossier entry, an email).
  - A correct accusation moves the cheater's side earnings to the accuser. A wrong one costs a penalty and gives the accused temporary immunity.

### Phase 5: Depth

- [x] **5.1 Workday loop.** A day timer, an end-of-day summary (quota, splits, accusations), the next day starting with peeks reset.
- [x] **5.2 Fakebook.** Status-feed parody with Derek's and Karen's profiles. Friends-only content follows the same access rules as InstaBrag.
- [ ] **5.3 Password sharing.** Either player can log into the partner's tool, at the suspicious-login risk. Logging in exposes the account's private messages and tip-offs.
- [ ] **5.4 Upgrades.** A shop (in Wells Fargone or SalesFarce) for buying upgrades from the pot, e.g. a second CreepCheck seat or extra peeks.
- [ ] **5.5 A second job.** A second hand-written scam (a different scam type, using email instead of DMs) to prove the engine isn't Derek-specific. Write it up in `scams/02-*.md` first.

## Decisions made

Defaults chosen while building, so they're easy to revisit:

- Players pick their role (A or B) in the waiting room; picking a taken role takes it over.
- (1.1) A fact's pages and access level are worked out from the fact references in page text, not written by hand. `access` is a list (e.g. sister is `[paid, friends]`).
- (1.1) Combined clue-table rows are split into separate facts (employer/title, city/age, salary/house/debt, sports dislike/board games). Extra facts: `derek.sisterProtective` (friends-only), and `derek.address`, `email`, `bank`, `mother` (paid) for the fraud-alert cheat.
- (1.1) Salary: true value 190000, shown as "$150k–$230k". Age: true 38, shown as "35–40".
- (1.1) "Page 3" means page 3 of Derek's Threddit post history at 5 per page. The crypto post is also on page 2 of its board, t/GotRugged.
- (1.1) Only Derek has a paid CreepCheck record. Mila has a WorkedUP profile to back up her cover story, but no CreepCheck record.
- (1.1) Karen has no public posts and nothing public ties her to Derek, so the sister trap stays private.
- (2.1) Job logic lives in `src/game/jobs/`: a generic engine plus one data file per job. State holds `work: { now, seq, jobs, dossiers, personaSheets, burnedPersonas }`; job instances have their own id plus a `defId`.
- (2.1) Game time only moves on system ticks from the host's main tab (`dispatchSystem`, reserved player id `''`); ticks over 60s are clamped. Derek's replies arrive after 4s of game time.
- (2.1) Hidden meters are only visible in dev builds, per player (`setDebug`), and debug never includes payment records.
- (2.1) Click-to-file only accepts facts the player's role can see (A: public + paid; B: public + friends-only). Editing a clicked entry makes it typed; deleting leaves a tombstone (`deletedBy`). Max 100 entries per mark.
- (2.1) The persona sheet only records what the persona has actually said; a contradiction adds +30 suspicion and keeps the original value. New persona fields: `trail`, `camera`, `getaway`, `livesWith`.
- (2.1) Thread claims lapse after 45s of game time; `force` takes a thread over; sending a reply clears the claim.
- (2.1) Derek: comfortable up to $12k, hidden limit $30k total. Crypto: +75 suspicion and refused; gift cards +5. Over-limit asks ghost him if he was wary, or turn him into a time-waster if he was warm. Payout ×1.1 at trust ≥85, ×1 at ≥60, ×0.5 at ≥40.
- (2.1) Payments don't end a job (Derek moves to an "after" stage and can be asked again). Each player's view only lists payments they collected; Derek's thank-you line names the amount.
- (2.1) Naming the sister in the sister reply (+12 trust) beats generic charm (+2); a wrong name is a wrong fact.
- (2.2) The inbox is a `mail` slice in `GameState`, generated in `reduceGame`: lead emails via `startJobWithLead`, notifications from new mark messages after each tick. Email subject and body are copied into state (fine for now; revisit with 2.7's lead volume, since every tick rebroadcasts state).
- (2.2) Opening an email records the first opener, shown to both players as "Opened by X". No mark-as-unread.
- (2.2) Deleting keeps a record in host state (`deletedBy`, `deletedAt`) and removes the email from both views. The 300-email cap can drop old deletion records; revisit in 2.7.
- (2.2) Notifications bump: new messages update the job's latest notification while nobody has opened, archived or deleted it; otherwise a new one is added.
- (2.2) InstaBrag DM route: `#/instabrag/dm/<jobId>` (`dmRoute` in `src/game/mail.ts`).
- (2.2) Game time 0 is 9:00 AM and runs at real speed. The host's main tab ticks once a second from real elapsed time (`useHostClock`, `SharedRoom.isMainTab()`).
- (2.2) Site pages call `useTabChrome` themselves.
- (2.2) All emails are shared; a future private email type (e.g. tip-offs) needs a recipient and per-player filtering in `viewMail`.
- (2.3) Public sites (Snoogle, WorkedUP, Threddit) always render with `PUBLIC_ACCESS` through `src/world/visibility.ts`, whatever the player's role. Role access only decides which facts are clickable.
- (2.3) Route shapes live in `src/sites/links.ts`: `#/instabrag/u/<handle>`, `#/instabrag/p/<pageId>`, `#/creepcheck/people/<personId>`, `#/workedup/in/<handle>`, `#/threddit/t/<board>[/page/n]`, `#/threddit/t/<board>/comments/<id>`, `#/threddit/u/<handle>[/page/n]`, `#/snoogle/search/<q>`, `#/snoogle/away/<docId>`. Page 1 has no page segment.
- (2.3) Links to another site open in a new tab; links within a site stay in the tab.
- (2.3) Snoogle: a result must match at least half the query terms; 3+ letter terms match word prefixes; title beats keywords beats snippet/URL. Docs with no target lead to a fake "site can't be reached" page.
- (2.3) Clickable facts get a faint dotted underline; filing shows a toast immediately; already-filed facts show who filed them.
- (2.3) Threddit has a front page but no board directory, so the crypto post stays buried. WorkedUP URLs use `Person.handles.workedup`.
- (2.3) A Portland "Karen Pollard" appears in public Snoogle results without anything saying she's Derek's sister or protective (see questions.md #12); this partly supersedes the (1.1) Karen decision.
- (2.4) InstaBrag home is an Explore grid of public posts. The DM inbox (`#/instabrag/dm`) lists every job whose persona has an InstaBrag handle; the DMs are a shared tool, not "logged in as Mila". The public side renders with `PUBLIC_ACCESS` for both roles.
- (2.4) The composer opens with "Reply as Mila" (claims the thread), refreshes the claim every 15s of game time while open, and closes when a new persona message arrives. Drafts survive leaving and reopening the thread.
- (2.4) Composer defaults: first reply type; a line is auto-picked only if there's one; persona blanks start with the sheet's latest value; a dossier blank is preselected only when exactly one entry fits; story, method and amount start empty; tone is the player's last-used tone. The default never hints at the on-topic reply.
- (2.4) A persona value that differs from the sheet shows a warning but is never blocked (see questions.md #13).
- (2.4) The block or ghost banner appears only after Derek's final message lands.
- (2.5) Commotion routes: `#/commotion`, `#/commotion/mark/<personId>`, `#/commotion/persona/<personId>` (helpers in `src/sites/links.ts`). The sidebar lists marks with a dossier or job and personas with a sheet or job.
- (2.5) The dossier shows only fields with entries plus an "add property" picker, and field labels are generic so the field list doesn't spoil the traps. Commotion never shows the job stage, and shows outcomes only after the mark's last message lands.
- (2.5) A clicked entry links to the fact's source pages the viewer can open (max 3); typed entries are tagged "unverified"; deleted entries stay visible as struck-through tombstones.
- (2.5) Saves only show as done once the host's state reflects them ("Saving…", then "Didn't save" after 4s).
- (2.5) The persona sheet is read-only and quotes the message behind each fact; it lists only persona details asked about at the current stage.
- (2.6) The debug panel exists only in dev builds with `?debug` in the URL (lazy-loaded; not in production bundles), and shows only to the player who enabled it. Fast-forward is host-only, sent as system ticks from the main tab (site tabs ask it over a dev-only BroadcastChannel).
- (2.6) No Worker clock needed: the host's open WebRTC connection keeps background timers running (measured: no time lost over 7 minutes hidden, about 2s ticks when minimised).
- (2.6) Reaction lines can be overridden per stage (`<stage>:<key>` in `JobDef.reactions`). When a mark blocks, he first says what tipped him over, then the block line.
- (2.6) A clicked common-noun fact is lower-cased mid-sentence; names, acronyms and typed values are untouched. Scoring is unaffected.
- (2.6) A burned persona's profile shows a locked notice, only after the mark's last line lands. A wary mark pays at most his comfortable amount (questions.md #16).
- (2.6) How to play sits on the in-game home screen; only the host's main tab is told it runs the clock.
- (2.6) Pacing: a full Derek job should take real players about 5–8 minutes.
- (2.7) Leads arrive on system ticks from a seeded PRNG whose state lives in game state (seed chosen at start, validated, with a fixed fallback); never sent in views. Tuning numbers are all in `src/game/jobs/quick/tuning.ts`.
- (2.7) Quick scams run over email: the mark writes first (answering the operation's mass email), players reply from a per-scam business alias that has no handles and is never burned. One GeeMale thread per email job; message bodies are rendered from the job, not copied into mail. Email jobs get no notification emails.
- (2.7) The reply composer is shared (`src/components/composer/`) by InstaBrag and GeeMale.
- (2.7) Quick scams end after one payment. Ignored leads go cold after 3 minutes. Critical moments use short per-stage patience. Derek never gives up.
- (2.7) Dead ends behave like real marks at first and never pay. Their ids and stage names don't reveal them.
- (2.7) Live and deleted emails are capped separately (300 each), so deletion records survive. Only a real mark reply brings an archived or deleted thread back.
- (2.7) Views carry full messages only for active and recently closed jobs, so the per-tick broadcast stays bounded. Host state keeps everything for later cheat evidence.
- (2.7) In-game copy uses American English to match the US setting.
- (3.1) CreepCheck paid rows reach the page only through `GameView.creepcheck.records`, built on the host for the paid account (role A). Fact references carry their display text. B's state, network traffic and page never contain paid values; the static bundle still does (questions.md #5).
- (3.1) Paid visibility is a per-player reveal set: 'all' for the paid account, otherwise a list of row ids (empty until 3.3's peeks). Filing still checks access by role; 3.3 must also accept facts a player peeked. 3.3 needs a mapping from locked-row labels to paid row keys.
- (3.1) Every free record shows the same locked teasers with fixed-shape blur placeholders, so B can't tell who has a paid record or how long a value is.
- (3.1) Every quick-scam mark has a free record; some have paid records. Some dead ends' paid records give them away and some are subtle, and one real mark has a scary-but-harmless record.
- (3.1) The paid account's private messages are game state (`creepcheck.inbox`/`read`), arriving on host ticks: welcome at start, the "sell Derek's file" offer at Derek's video stage or 6 minutes in while his job is active, a follow-up 3 minutes later, a billing joke at 12 minutes. No accept button until 4.3.
- (3.1) Search matches name words (record name or person name) by exact word, prefix or sound-alike, ignoring initials; city is optional.
- (3.2) InstaBrag sessions (which persona each player browses as) are host state. Friends-only posts reach the page only through `GameView.instabrag.posts`, built for the player's current session: a post shows if the persona wrote it or is a direct friend of its author (`Person.friends`, two-way) or was followed back in play. No friend-of-friend access. Filing uses `canFileFact` (role tiers plus what the session shows).
- (3.2) Player B starts logged in as Mila and B's logins are free (the burner phone). A mark with an InstaBrag handle follows the persona back when his first DM lands (email to the shared inbox); before that even B sees the lock.
- (3.2) Switch user lists personas with an InstaBrag handle plus Public. Brenda Kowalski (no job) is friends with Karen.
- (3.2) Player A switching in raises a hidden per-persona meter (`src/game/instabrag/tuning.ts`). Every switch-in emails the shared inbox; "unusual activity" at 70; lock at 100. A sees only vague warnings, plus a "logged in as" indicator on every site; disconnecting logs A out.
- (3.2) Host clock ticks carry the connected player ids, so a disconnected player is logged out of InstaBrag (B's burner phone excepted). Commotion links friends-only posts only when the player's view shows them.
- (3.2) A lock is permanent: everyone is logged out, the persona is burned, her active jobs fail with outcome `locked` (lines the mark was typing are delivered first), and both players get an email. It's a sabotage route for A.
- (3.3) Peeks are host state per player (`peeks.used`, `peeks.log`, `PEEKS_PER_DAY = 3`); the whole game counts as one day until 5.1 resets `used`. Reveals derive from the log and last the whole game. Peek actions carry the player's used count, so double clicks and mirror tabs can't spend twice.
- (3.3) B peeks a CreepCheck locked teaser row; `LOCKED_ROW_LABELS` maps it to one or more paid rows. A peek is spent even if nothing is on file, so nobody can probe for free.
- (3.3) A peeks from a mark's InstaBrag profile: it reveals the newest friends-only post some unlocked persona can currently see that A can't (so nothing before the follow-back), or is spent on "nothing new". No per-post peeks, so post existence never leaks. Peeking never logs A in or raises the meter.
- (3.3) Both players see the full peek log (labels and post dates only, never values); only your own remaining count is in your view. Peeked facts are fileable.
- (4.1) Bank state is `GameState.bank` (pot, wallets by player, debt, transactions, settlements), whole dollars, tuning in `src/game/bank/tuning.ts`. A payment lands in the collector's wallet on the host tick when the mark's "Sent $X" line lands, exactly once.
- (4.1) Deposits to the Operation pot are any amount (minimum $10) up to the balance, with an optional memo and an optional "for" payment; a client nonce stops double clicks. The partner sees the deposit's amount, who it's for and the memo, never the depositor's wallet or incoming payments. Transaction ids are namespaced so visible ids never reveal hidden transactions.
- (4.1) Each view carries your own balance, the pot, debt, and the newest visible transactions.
- (4.1) The daily quota is $15,000 to the Broker. Day 1's books close at 5:00 PM game time on a host tick (dev builds also have "Close the books now"). The pot pays quota plus carried debt; a shortfall becomes debt (no interest); the rest splits 50/50, odd dollar stays in the pot; the Broker emails the shared inbox. Undeposited money stays in the player's wallet. `closeBooks` is reusable by 5.1.
- (4.2) SalesFarce (`#/salesfarce`, `/pipeline`, `/leaderboard`) is built only from each player's own view: shared threads, the pot, settlements and deposits, plus your own payments and wallet ("Your take"). No revenue by rep; the leaderboard ranks "Moved to Operation" (shared deposits), which doubles as a betrayal tell.
- (4.2) Pipeline stages: Your Move, New Leads, In Progress (claimed), Waiting on Mark, Closed Won (credited to whoever sent the winning ask), Closed Lost, Went Cold — using visibleOutcome timing. Derek stays open after paying. Waiting times are measured only from visible messages, never from hidden patience.
- (4.2) Dead ends use the same patience and give-up timing as real quick scams, so timing never gives them away.
- (4.2) New view data: `JobView.repliesBy`/`lastReplyBy` (whole thread) and `BankView.deposits` (totals by depositor and job over the full history).
- (4.3) Skimming traces: Derek's thank-you names the exact amount, a vague "sent it" or a rounded figure (seeded per game), and his later lines recall the money roughly; a Wells Fargone large-deposit alert (≥$5k, account last-4 digits and a bracket) goes to the shared inbox; a bank peek (same 3 a day, both roles) shows one job's money into the partner's account; SalesFarce shows deposits per job.
- (4.3) Side requests are an optional blank on Derek's ask (+$300/$600/$1,200, PocketPigeon, paid to the sender's wallet). They cost trust and count toward his limit. A PocketPigeon notice with the exact amount goes to the shared inbox. Deleting any email leaves a "Deleted by X" gap (payment and alert gaps are never dropped); archiving shows who archived.
- (4.3) Player A's fake fraud alert is sent from CreepCheck Outreach (private to A): it works once, needs Derek's real bank and a plausible amount, and failure raises suspicion and can get Mila blocked. Derek's later line about it, matched to what actually happened, is the trace.
- (4.3) Selling Derek's file pays A $800 privately; Derek later mentions a scam call, and in about 1 game in 3 he mentions an unrelated one anyway for deniability.
- (4.3) Every cheat is recorded in host-only `GameState.cheats` with evidence ids (messages, emails, transactions, payments, peeks). A payment only counts as skimmed if money from it is still undeposited when the books close.
- (4.4) Complaints are filed in SalesFarce → HR (`#/salesfarce/hr`) with 1–3 pieces of evidence gathered via "Use as evidence" buttons across the sites (draft kept per game in the browser; the host re-checks everything). HR rules instantly.
- (4.4) Upheld if the ledger has an uncaught cheat by the accused on that job, of the charged kind (or "General cheating", which recovers half), not committed while immune, linked to at least one attached item. Skim charges are judged against everything the accused kept at that close. Dismissals never reveal whether some other cheat exists.
- (4.4) Refused at no cost: skimming before the books close, a side request the mark hasn't answered yet, immune accused, cooldown, evidence already won with, too few funds for the $500 bond. A wrong accusation costs a flat $500 paid to the accused and gives them 5 game minutes of immunity (cheats committed in it, skims judged at close, can never be charged).
- (4.4) Upheld recovery moves what the cheater's wallet holds now and garnishes the rest from their next settlement share; rulings never reveal balances. Both players see every case, its evidence and the ruling; HR emails the shared inbox. A complaint about a fraud alert still pending is ruled normally (refusing would reveal it exists) but doesn't forgive it. Tuning in `src/game/accusations/tuning.ts`.
- (5.1) A workday is 9:00 AM–5:00 PM on an office clock over `DAY_LENGTH_MS` = 20 real minutes (`src/game/day/tuning.ts`). `work.now` stays real elapsed time for every mechanic (reply delays, patience, claims, leads, meters, immunity, cooldowns, tips); only displayed times and durations use the office clock (24×), with weekday prefixes for other days. Day 1 is Monday; days are back to back in game time.
- (5.1) Ticks never pass 5:00 PM. At the close: waiting email leads go cold, claims are released, the books settle, skims are judged, and a shared recap is written (each player also gets their own private take). Between days game time stands still; the next day starts when both are ready or 60s after the first one is.
- (5.1) Between days only deposits, reading, filing facts, peeks and HR complaints are allowed; they count toward the next day's recap. The morning resets peeks, sends the Broker's bill (with debt) and ramps leads up quickly. Derek and other DM jobs carry over.
- (5.1) A game is 3 days (`GAME_DAYS`). Game over freezes everything and reveals both wallets and the cheat ledger to both players, only then.
- (5.2) Fakebook has its own per-player sessions (`GameState.fakebook.sessions`) and friend graph (`Person.fakebookFriends`), but the suspicious-login meter and lock belong to the persona: a login on either site raises the same meter, and a lock locks both accounts. Security emails are branded for the site that triggered them.
- (5.2) A friends-only Fakebook post shows to the timeline owner's direct friends (wall owner or author), built in `GameView.fakebook.posts`. Derek accepts Mila's Fakebook friend request when his first DM lands. A's peeks work on Fakebook timelines from the same 3 a day.
- (5.2) Linda Pollard (Derek's mother) is a Fakebook-only side person. No new facts; Fakebook adds sources for existing ones, and `derek.mother` becomes `[paid, friends]`. No public page ties Karen or Linda to Derek, so the sister trap stays private.

## Before Phase 2

- [x] Write one job from start to finish: `scams/01-catfish-derek.md`
- [x] Decide how players respond to customers: templates with blanks, see `design.md`
- [x] Decide who is Player A vs. Player B: players pick their role in the lobby
- [x] Name the sites: silly parodies (see table above)

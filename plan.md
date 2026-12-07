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

Read `CLAUDE.md`, `design.md` and `scams/01-catfish-derek.md` before starting a chunk.

- **Networking is done; don't rewrite it.** `src/net/` holds `RoomClient` (host-authoritative rooms over PeerJS), `SharedRoom` (multi-tab sync over BroadcastChannel) and `useRoom`.
- **Game state:** `src/game/state.ts`. The host holds the full `GameState`. `reduceGame(state, action, playerId)` runs only on the host and must validate actions, since guest actions arrive over the network. `viewGame(state, playerId)` builds what each player receives.
  - **Anything private to one player (paid CreepCheck fields, friends-only posts, tip-offs, peeks) must be left out of the other player's view.** Access is enforced there, not in the UI.
  - State must stay JSON-serializable and immutable (return new objects).
- **Screens and sites:** `useGameRoom()` (in `src/game/room.ts`) gives any component the room snapshot, `state` (the player's `GameView`) and `dispatch`.
  - Sites are listed in `src/sites/registry.ts` and rendered by `SitePage` in `src/App.tsx`. Put each site in its own folder, `src/sites/<id>/`, with its own CSS. Routes are `#/<id>/...`: use `useRoute()` and `routeHref()` from `src/router.ts`.
  - `useTabChrome(site, subtitle)` sets the tab title and icon.
- **World data:** static, hand-written content lives in `src/world/` (from chunk 1.1). Game state refers to world data by id; don't copy world content into state.
- **Photos:** real images will arrive later in `public/photos/` (names listed in chunk 1.1). Always render through the `Photo` component, which falls back to a drawn placeholder when the file is missing.
- **Writing:** all in-game text (emails, posts, Derek's lines) is written by Claude and pre-baked into data files. Dark comedy tone, entirely fictional, no real people or brands.
- **Tests:** unit tests in `test/unit/`. Prefer testing pure logic (reducers, scoring, views). Every chunk must pass `pnpm lint && pnpm test && pnpm build && pnpm format`.

## Build chunks

Work through these in order. Each chunk is small enough for one focused session and ends in a commit. When a chunk forces a design decision the docs don't cover, pick a sensible default, record it under "Decisions made" below, and keep going.

### Phase 0: Shell

- [x] **0.1 Shell:** routing, home screen, per-site tab titles and icons, lobby role picking.

### Phase 1: World model

- [ ] **1.1 World data for the Derek job.** Types in `src/world/` for people (marks, personas, side characters), facts, posts and pages, and the hand-written Derek job data: Derek, Mila, Karen, the friend Mila knows through, a few unrelated people so search has noise.
  - Every fact from the scam doc's clue table, each with a stable id, a dossier field key (e.g. `petName`), its value, which page(s) show it, and its access level: `public`, `paid` (CreepCheck paid) or `friends` (InstaBrag friends-only).
  - Content for every page the job needs: WorkedUP profile, InstaBrag profiles and posts, Threddit posts (keyboard posts plus the crypto post buried on page 3), CreepCheck free and paid records, Snoogle-searchable documents.
  - A `Photo` component that shows `public/photos/<name>.png` and falls back to a simple drawn placeholder (initials or icon on a color) if the image fails to load. Photo names: `derek-profile`, `derek-headshot`, `derek-cat`, `derek-keyboard`, `derek-house`, `derek-boardgame`, `mila-profile`, `mila-hiking`, `mila-dog`, `mila-cozy`.
  - **Done when:** tests check that every fact in the scam doc's table exists with the right access level, every fact appears on at least one page, and ids are unique.

### Phase 2: Smallest playable version

- [ ] **2.1 Job engine and reply scoring (logic only, no UI).** Add to game state: the Derek job's stage, his hidden trust, suspicion and patience, Mila's DM thread, the dossier and persona sheet.
  - **Dossier:** facts filed per mark, recording who filed them and whether they were clicked from a page (accurate) or typed by hand (could be wrong).
  - **Replies:** reply types, templates with blanks, tones. Scoring follows `design.md` "Responding to customers": on topic, correct facts, persona consistency, tone preferences.
    - A reply that states a new persona fact adds it to the persona sheet.
    - Typed facts match forgivingly (case, whitespace, small typos).
  - **Derek's replies** are picked from pre-baked lines by stage and mood (warm, neutral, wary). Write all lines for every stage in the scam doc.
  - **Outcomes:** suspicion reaching 100 blocks Mila and fails the job. A successful ask completes the job and records the payout amount in state; money UI comes later.
  - **Actions:** file fact, edit fact, claim thread, release thread, send reply, plus a time tick for patience.
  - **Done when:** tests cover a full successful playthrough, a failure from wrong facts, a persona contradiction, and the crypto trap.
- [ ] **2.2 GeeMale.** Gmail-parody inbox.
  - The shared inbox: opening an email marks it read for both players.
  - The Broker's lead email, and notification emails whenever Derek messages Mila ("Derek Pollard sent Mila Reyes a message"), with a link to the InstaBrag thread.
  - Email view, read/unread state, archive/delete.
- [ ] **2.3 Snoogle, WorkedUP and Threddit.**
  - **Snoogle:** search over world documents with results linking to other sites.
  - **WorkedUP:** Derek's professional profile.
  - **Threddit:** keyboard forum threads with pagination, the crypto post on page 3.
  - **Click-to-file:** a shared component that lets a player click a fact on any page to file it into the dossier. Use it on all three sites.
- [ ] **2.4 InstaBrag public side and DMs.**
  - Public profiles and posts for Derek and Mila.
  - Mila's DM thread with Derek. Both players can send as Mila.
  - The reply composer: pick a reply type, fill blanks from the dossier and persona sheet, pick a tone.
  - Thread claiming, with "Chief is typing…" for the partner.
  - Click-to-file on posts. Friends-only posts stay hidden until 3.2.
- [ ] **2.5 Commotion.** Notion-parody pages for Derek's dossier and Mila's persona sheet. Shows who filed each fact and how (clicked or typed). Players can type in or edit facts by hand.
- [ ] **2.6 Debug panel and full playthrough.**
  - A dev-only panel (shown with `?debug` in the URL) with Derek's hidden meters and job stage.
  - Play the Derek job end to end in two real browsers (e.g. puppeteer-core in the scratchpad driving system Chrome) and fix whatever breaks or reads badly.
  - Add a short "How to play" section to the home screen.

### Phase 3: Split access

- [ ] **3.1 CreepCheck.**
  - The free tier for both players.
  - The paid tier only in Player A's view, enforced in `viewGame`. Salary shows as a range.
  - Player A's private tip-off messages in their CreepCheck account (the "sell Derek's file" offer, without the payout logic yet).
- [ ] **3.2 InstaBrag friends-only and switch user.**
  - Browsing as a persona shows friends-only posts. Only Player B's view includes them by default.
  - The switch user button lists personas.
  - If Player A logs in or switches into a persona, a suspicious-login meter rises. At max the persona is locked.
- [ ] **3.3 Free peeks.**
  - Each player gets 3 peeks per day into their partner's tool: a peek button on locked fields reveals that one field to that player only.
  - Peeks are logged, and the remaining count is shown.

### Phase 4: Money and cheating

- [ ] **4.1 Wells Fargone.**
  - A shared pot and personal wallets, with a transaction history.
  - Job payouts go into the pot. End of day: pay the quota, split the rest 50/50.
- [ ] **4.2 SalesFarce.** Dashboard with quota progress, jobs in progress and done, earnings and stats.
- [ ] **4.3 Cheats for the Derek job.**
  - **Side payment:** the ask can include a personal payment request, which triggers a Venmoney notification email. Deleting that email leaves a visible gap in the inbox.
  - **Under-report and double-dip:** Player A can send Derek a fake fraud-alert email for personal profit.
  - **Selling Derek's file:** accepting the tip-off.
  - Derek reacts to each cheat with lines that act as traces. Personal earnings go to the cheater's wallet.
- [ ] **4.4 Accusations.**
  - Accuse your partner, pointing at evidence (a peek, a dossier entry, an email).
  - A correct accusation moves the cheater's side earnings to the accuser. A wrong one costs a penalty and gives the accused temporary immunity.

### Phase 5: Depth

- [ ] **5.1 Workday loop.** A day timer, an end-of-day summary (quota, splits, accusations), the next day starting with peeks reset.
- [ ] **5.2 Fakebook.** Status-feed parody with Derek's and Karen's profiles. Friends-only content follows the same access rules as InstaBrag.
- [ ] **5.3 Password sharing.** Either player can log into the partner's tool, at the suspicious-login risk. Logging in exposes the account's private messages and tip-offs.
- [ ] **5.4 Upgrades.** A shop (in Wells Fargone or SalesFarce) for buying upgrades from the pot, e.g. a second CreepCheck seat or extra peeks.
- [ ] **5.5 A second job.** A second hand-written scam (a different scam type, using email instead of DMs) to prove the engine isn't Derek-specific. Write it up in `scams/02-*.md` first.

## Decisions made

Defaults chosen while building, so they're easy to revisit:

- Players pick their role (A or B) in the waiting room; picking a taken role takes it over.

## Before Phase 2

- [x] Write one job from start to finish: `scams/01-catfish-derek.md`
- [x] Decide how players respond to customers: templates with blanks, see `design.md`
- [x] Decide who is Player A vs. Player B: players pick their role in the lobby
- [x] Name the sites: silly parodies (see table above)

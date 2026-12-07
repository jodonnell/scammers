# Two-Player Scam Simulator — Game Design

## Concept

A two-player, real-time multiplayer dark comedy game where both players operate a scam business. The game combines the communication and multitasking of Spaceteam and Overcooked with the document processing and attention to detail of Papers, Please.

The central twist is that cooperation is generally the most profitable strategy, but occasionally one player has a financial incentive to deceive the other. Neither player should ever completely trust their partner.

## Interface

The entire game takes place in actual browser tabs rather than a traditional game environment or simulated desktop.

Players have access to several fictional web applications. Each one is a silly parody of a popular website: the name and feel are obviously inspired by the real site, but the logos and layouts are our own.

- **GeeMale** (email, parody of Gmail): communicating with fictional customers.
- **Commotion** (database, parody of Notion): customer dossiers and persona sheets.
- **Wells Fargone** (banking, parody of Wells Fargo): transactions, balances and payouts.
- **SalesFarce** (dashboard, parody of Salesforce): business performance, objectives and statistics.
- **Snoogle** (search engine, parody of Google): snooping on customers by name, email, employer or other details found elsewhere.
- **CreepCheck** (people-search, parody of Whitepages/BeenVerified): free and paid tiers of personal records.
- **Social media**, where customers have profiles, posts and friends:
  - **WorkedUP** (parody of LinkedIn): professional profiles.
  - **InstaBrag** (parody of Instagram): photos, posts and DMs.
  - **Fakebook** (parody of Facebook): status updates and friends.
  - **Threddit** (parody of Reddit): forum posts.

Later ideas: Venmoney and PayPall (payments), CoinFlop (crypto exchange), Zoomed Out (video calls).

Players can arrange their tabs however they want, including using multiple windows or monitors. The applications synchronize their state and update in real time.

Players communicate verbally using Discord or another external voice chat service. The game does not need built-in voice chat.

## Snooping

Customers leave traces across the fictional internet. Searching a name or email surfaces social media profiles, old forum posts, news mentions and business listings. Those pages reveal details (pet names, birthdays, hometowns, relatives, employers, recent life events) that fill in dossier fields and unlock more convincing responses.

Research is deliberately open-ended: following a link from a search result to a profile, then to a tagged friend, can turn up a crucial detail, or waste a minute on a dead end. Some details only make sense when combined with something from an email or the database, which encourages players to cross-reference and talk to each other.

Snooping also creates natural room for distrust: a player can claim a search turned up nothing, or report a detail that isn't on the page.

## Tool access

Each player owns access the other doesn't have, which gives them a reason to rely on each other. Players choose their role in the lobby before the game starts.

- **Player A: people-search subscription.** The business pays for one seat on CreepCheck, a shady data-broker site: home addresses, relatives, phone numbers, employment history, salary estimates, court records.
- **Player B: fake social media profiles.** Fake personas (e.g. "Brenda, 54, loves cruises") that have spent months befriending targets. Browsing as a persona (friends-only posts, photos, friend lists) requires logging into it, which only Player B can do safely. **Messaging as a persona is shared**: both players can send DMs as any persona (see "Where conversations happen").

### Basic vs. advanced information

Both players can do a basic search, see public social profiles and use the people-search site's free tier without any special access. This turns up names, a city, an age range, a public profile photo, maybe an employer, plus teasers like "3 relatives found: unlock to view". Advanced information is only visible from the paid account or the fake profiles. Either player can work a customer alone, but the valuable details are on their partner's side.

### Free peeks

Each player gets **3 free peeks per day** into their partner's tool. A peek reveals one advanced field (e.g. a customer's salary, or whether a friends-only post exists) without asking the partner.

Peeks are mainly for verification: when a partner reports something important, a player can spend a peek to check it. Because they are scarce, players have to choose which claims are worth checking, and a partner who knows the peeks are spent has more room to lie.

### Why not just share passwords?

Players can log into their partner's tool, but it is risky and revealing:

- **Suspicious logins.** Accounts are tied to devices (the fake profiles use 2FA on a burner phone on Player B's desk). Logging in from the other workstation raises a suspicious-login meter. If it maxes out, the account is locked or banned, losing a fake persona that took months to build or the data-broker subscription.
- **Exposure.** Each account also holds that player's private information: tip-offs and secret side opportunities. Logging a partner in shows them everything.

Sharing access becomes another trust decision rather than a loophole.

## Responding to customers

Players reply using **templates with blanks**, not free typing or multiple choice.

1. **Pick a reply type:** answer, flirt, change the subject, make an excuse, ask for money, etc.
2. **Fill in the blanks** with facts from the dossier or persona sheet, e.g. "Omg is that **[pet's name]**?? I'm obsessed".
3. **Pick a tone:** sweet, funny or flirty. Customers have preferences that research can reveal.

The customer reacts based on whether the reply:

- **Stays on topic:** actually addresses what they asked or said.
- **Uses correct facts:** the wrong pet name, or a sister they don't have, raises suspicion.
- **Keeps the persona consistent:** any new fact a reply states about the persona (e.g. Mila's favorite hiking trail) is **added to the persona sheet automatically**, and every later reply must agree with it. Both players write as the same persona, so they have to keep each other informed.

### Facts flow through the dossier

Blanks can only be filled from the dossier and persona sheet, so a player who sees private information must enter it there for it to be usable. That's where honest mistakes and deliberate lies get in.

- **Clicking a fact** on any site files it into the dossier: fast and accurate.
- **Typing a fact by hand** works for anything, including made-up facts, but it's slower.

### Hidden meters

Customers' trust and suspicion meters are **hidden**. Players read them from the customer's tone: warmer, longer replies versus short, wary ones.

### Where conversations happen

- **Catfish jobs** happen in social media DMs, as the persona. Other job types use email.
- **Both players can message as any persona.** Persona DMs are shared: either player can open the conversation and reply as Mila, and both see the full message history. Keeping the persona's story straight is a team effort.
- **Social notifications arrive by email.** When a mark messages or friend-requests a persona, the shared inbox gets a notification email ("Derek Pollard sent Mila Reyes a message") with a link to reply.
- **Browsing as a persona is Player B's.** Seeing friends-only posts and friend lists means logging into the persona's account. The social app has a "switch user" button for moving between personas. If Player A logs in or switches into a persona, that counts as a login from another device and raises the suspicious-login meter (see "Why not just share passwords?").
- **Claiming a thread:** whoever opens a conversation to reply claims it while drafting, and their partner sees "Chief is typing…".

## Workload

**Attention is the game's main scarce resource.** Individual tasks should be easy; the difficulty comes from deciding which ones deserve your attention, especially when your partner is competing for the same opportunities.

Multiple simultaneous scams are essential. With only one, both players would focus on the same thread and the game would become a straightforward conversation simulator. Instead, the workload is always shifting:

- **New leads:** incoming emails that might turn into profitable scams.
- **Active scams:** conversations needing replies, research and admin work.
- **Critical moments:** time-sensitive openings that need attention right now.
- **Dead ends:** conversations that waste time and never pay.

Players might have **6–10 active threads at once, but only enough time to handle three or four properly.**

Scams vary a lot in complexity, length and payout. Some take 20 seconds; others, like Derek, develop over five minutes.

### Competing for attention

A shared inbox plus multitasking creates chances for both cooperation and betrayal. For example: your partner is juggling three promising conversations, and one of them reaches a lucrative stage. You can take it over before they get to it, but only by neglecting your own threads.

## Core gameplay loop

Both players are simultaneously managing multiple ongoing email conversations and jobs.

1. Incoming emails arrive in a shared inbox.
2. Players open and interpret messages.
3. Players snoop on customers using search and social media.
4. Relevant information is entered into structured customer dossiers.
5. Players complete paperwork, small puzzles and administrative tasks.
6. Players select or compose responses to fictional customers.
7. Conversations progress over multiple exchanges.
8. Completed jobs generate money.

As more correspondence arrives, players must prioritize tasks and divide their workload efficiently.

## Shared inbox

Both players have access to the same inbox.

When either player opens an email, it becomes read for both players. The other player can still open and read it, but doing so duplicates work and costs valuable time.

This encourages players to trust each other's verbal summaries rather than independently verifying everything.

## Customer dossiers

Customers have structured records rather than entirely free-form notes.

Players populate fields as they discover information throughout the game. These records become a shared source of information, but entries are not necessarily guaranteed to be accurate.

Players can make genuine mistakes, intentionally enter incorrect information or omit discoveries.

## Cooperation

Both players should generally be capable of completing tasks independently, but certain tasks are significantly faster when their partner helps.

For example, one player might have a tool or reference that allows them to solve an abstract puzzle in three seconds that would otherwise take the other player thirty seconds.

This creates natural verbal communication without making cooperation mechanically mandatory.

Helping your partner means temporarily abandoning your own work. Players must constantly decide whether helping is worth the interruption.

## Money

- **Collecting:** when a mark pays, the money lands in the account of the player who made the ask (the collector). The collector then deposits it into the shared pot, and can deposit less than they received (see "Skimming" below).
- **Shared pot:** deposited job payouts. Each day the pot pays a quota to the Broker. Missing the quota is a loss for both players, which keeps cooperation the default.
- **Personal wallets:** whatever's left in the pot after the quota is split 50/50 into each player's personal wallet. Side earnings (see below) go straight into the earner's wallet and are never shared.
- **The goal of a session** is to keep the operation alive by hitting the quota, while ending with as much money in your personal wallet as possible.

### Pushing too hard

Each mark has a hidden limit on how much they'll pay. Gentle repeat asks can work on a gullible mark, so a good one can be milked over time, but every ask eats into the limit. Push past it and the mark doesn't just get suspicious:

- **Ghosts:** stops replying. The thread is dead.
- **Time-waster:** keeps chatting warmly and promising money "next week", but never pays again. Telling a slow payer from a time-waster is hard, so knowing when to cut a mark loose is a skill.
- **Reverse-scammer** (possible comedy variant): starts asking the persona for money.

Juicy, gullible marks are therefore valuable and worth protecting from a partner who might push them too hard, or skim them.

## Betrayal and distrust

The game should have elements of the prisoner's dilemma, but betrayal should not be a choice presented on every interaction.

- Cooperation is normally the most profitable strategy.
- Occasionally, only one player receives a private opportunity for additional personal profit.
- Lying should happen through ordinary gameplay interactions rather than a dedicated betrayal button.
- Genuine mistakes and deliberate deception should be difficult to distinguish.
- Players can verify information themselves, but doing so consumes valuable time.
- Getting caught lying can result in lost earnings.

The goal is to create an ongoing tension between productivity, trust and personal financial gain.

### How players cheat

Each player's private access gives them a different way to profit at their partner's expense. Common patterns:

- **Under-report and double-dip (information edge).** The player with the paid data sees a mark's real wealth, under-reports it so the shared ask is small, then runs their own side scam on the mark for personal profit.
- **Side payments.** Either player, while replying as a persona, slips in an extra request that pays their personal account. The message stays in the shared history, so it only works if the partner doesn't read back through the thread.
- **Selling out.** The Broker sometimes offers to buy a mark's file. The seller gets cash, but the buyer's own scam puts the mark on guard.

Every cheat leaves traces: things the mark says in later messages, payment notification emails in the shared inbox, and data the partner can check with a free peek.

- **Skimming.** The collector deposits less than the mark actually paid ("he only sent $2k"). This is why players want to keep lucrative, gullible marks to themselves: whoever works the thread controls how much of the money the partner hears about. Traces: the mark mentions the real amount in the shared thread ("Sent the $5k, hope your grandma's ok ❤️"), the payment notification email in the shared inbox, and a peek into the collector's bank account.

### Plausible deniability

Lies should be hard to tell apart from honest mistakes:

- CreepCheck shows some values as ranges (e.g. salary "$150k–$230k"), so a low report can be technically true.
- Marks sometimes get hit by unrelated scams anyway, so a mark mentioning "a weird bank email" isn't proof.
- Every dossier entry records who wrote it. That proves who entered a wrong value, but not whether it was on purpose.
- Opening an email marks it read for both players, so deleting an incriminating notification is possible but can leave a noticeable gap.

### Accusations

A player can formally **accuse** their partner by pointing at evidence (e.g. a peek result next to the partner's dossier entry).

- **Correct:** the cheater's side earnings from that job go to the accuser.
- **Wrong:** the accuser pays a penalty, and the accused is immune to accusations for a while.

Accusing is a gamble, so players should only do it when they're fairly sure.

## Progression

Potential progression mechanics include:

- Increasing email volume.
- More simultaneous customers and conversations.
- Additional fictional business software.
- More complicated administrative tasks.
- Software upgrades purchased with earnings.
- Increasingly valuable but difficult jobs.

The difficulty should come primarily from multitasking, communication and competing priorities rather than complicated controls.

## Technical architecture

The game should be a desktop-first browser game with no installation and ideally no dedicated gameplay backend.

Proposed stack:

- React
- TypeScript
- Vite
- Zustand
- PeerJS / WebRTC DataChannels
- BroadcastChannel API
- GitHub Pages or equivalent static hosting

One player's browser acts as the authoritative game host. The other connects through WebRTC. A signaling service establishes the initial connection, and a relay may be necessary in some network environments.

BroadcastChannel synchronizes the applications across each player's local browser tabs.

A game engine is unnecessary because the gameplay primarily consists of conventional web interfaces.

Initially, fictional customer correspondence should use authored or procedurally generated branching dialogue rather than requiring an LLM.

## Design principles

- Exactly two players.
- Small, self-contained scope.
- Communication-heavy gameplay.
- Simple individual interactions that become difficult when performed simultaneously.
- Cooperation as the default strategy.
- Rare, financially motivated betrayal.
- Authentic-looking office software.
- Minimal infrastructure and development overhead.

## Unresolved design questions

- What specific recurring tasks and minigames make up the bulk of gameplay?
- Beyond search and social media access, what other differences exist between the two players' tools and capabilities?
- What determines whether a job succeeds or fails, in general? (The Derek job uses hidden trust and suspicion meters.)
- How big is the daily quota, and what happens across days? Workdays seem likely given the quota, but campaign or endless play are still open.
- How big is the accusation penalty, and how long does immunity last?

The biggest remaining design challenge is defining the individual tasks that players perform repeatedly and making those tasks inherently satisfying, even before introducing multiplayer communication and betrayal.

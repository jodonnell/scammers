# Two-Player Scam Simulator — Game Design

## Concept

A two-player, real-time multiplayer dark comedy game where both players operate a scam business. The game combines the communication and multitasking of Spaceteam and Overcooked with the document processing and attention to detail of Papers, Please.

The central twist is that cooperation is generally the most profitable strategy, but occasionally one player has a financial incentive to deceive the other. Neither player should ever completely trust their partner.

## Interface

The entire game takes place in actual browser tabs rather than a traditional game environment or simulated desktop.

Players have access to several fictional web applications:

- **Email:** A Gmail-style interface for communicating with fictional customers.
- **Database:** Customer dossiers containing structured information.
- **Banking:** Fictional transactions, balances and payouts.
- **Dashboard:** Business performance, objectives and statistics.
- **Search engine:** A Google-style search for snooping on customers by name, email, employer or other details found elsewhere.
- **Social media:** Several fictional social networks (e.g. a photo-sharing site, a professional networking site, a status-update feed) where customers have profiles, posts and friends.

## Snooping

Customers leave traces across the fictional internet. Searching a name or email surfaces social media profiles, old forum posts, news mentions and business listings. Those pages reveal details (pet names, birthdays, hometowns, relatives, employers, recent life events) that fill in dossier fields and unlock more convincing responses.

Research is deliberately open-ended: following a link from a search result to a profile, then to a tagged friend, can turn up a crucial detail, or waste a minute on a dead end. Some details only make sense when combined with something from an email or the database, which encourages players to cross-reference and talk to each other.

Snooping also creates natural room for distrust: a player can claim a search turned up nothing, or report a detail that isn't on the page.

Players can arrange their tabs however they want, including using multiple windows or monitors. The applications synchronize their state and update in real time.

Players communicate verbally using Discord or another external voice chat service. The game does not need built-in voice chat.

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

## Betrayal and distrust

The game should have elements of the prisoner's dilemma, but betrayal should not be a choice presented on every interaction.

- Cooperation is normally the most profitable strategy.
- Occasionally, only one player receives a private opportunity for additional personal profit.
- Lying should happen through ordinary gameplay interactions rather than a dedicated betrayal button.
- Genuine mistakes and deliberate deception should be difficult to distinguish.
- Players can verify information themselves, but doing so consumes valuable time.
- Getting caught lying can result in lost earnings.

The goal is to create an ongoing tension between productivity, trust and personal financial gain.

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
- What concrete differences exist between the two players' tools and capabilities?
- How exactly are personal and shared earnings calculated?
- How does a player profit from misleading their partner?
- How are players penalized when deception is discovered?
- What determines whether a job succeeds or fails?
- What is the overarching objective of a session?
- Is the game structured around workdays, campaigns or endless play?

The biggest remaining design challenge is defining the individual tasks that players perform repeatedly and making those tasks inherently satisfying, even before introducing multiplayer communication and betrayal.

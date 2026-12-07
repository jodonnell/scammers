# Build Plan: Fake Websites

## Sites

| #   | Site          | What it's for                                                                               | Who can use it                       |
| --- | ------------- | ------------------------------------------------------------------------------------------- | ------------------------------------ |
| 1   | Email         | Shared inbox, customer conversations                                                        | Both                                 |
| 2   | Database      | Customer dossiers, persona sheets                                                           | Both                                 |
| 3   | Banking       | Balances, transactions, payouts                                                             | Both                                 |
| 4   | Dashboard     | Goals, stats, earnings                                                                      | Both                                 |
| 5   | Search engine | Basic lookups that lead to the other sites                                                  | Both                                 |
| 6   | People-search | Free tier: city, age range, teasers. Paid tier: addresses, relatives, salary, court records | Free: both. Paid: Player A           |
| 7   | Social media  | Profiles, posts, friends                                                                    | Public: both. Friends-only: Player B |

The design doc suggests three social networks (photo-sharing, professional, status feed), plus a forum for search results to lead to. Start with fewer and add more once the core loop is fun.

## Core idea: one fake world, many websites

Every site is a view of the same underlying data. Each fictional customer is one record (name, email, employer, salary, relatives, pets, posts, friends, ...). Search results, profiles, people-search pages and emails are all generated from it.

- **Clues stay consistent** across sites.
- **Access control uses the networking's `view()` function.** Paid or friends-only fields only reach the player who has access. A peek unlocks one field for one player.
- **New customers are cheap.** Hand-write the first few; add a generator later.

## Technical approach

- **One app, many URLs.** Each site is a route (`#/mail`, `#/search`, `#/social/u/derek`). Opening one in a new tab gives a separate tab with its own title and icon. The tab sync in `src/net/SharedRoom.ts` keeps all tabs in the game.
- **The lobby becomes a home screen** that links to each site.
- **Each site has its own look** (colors, logo, layout) but shares basic building blocks underneath.
- **Made-up names only.** No real brands.

## Build order

0. **Shell:** routing, home screen, per-site tab titles and icons, shared building blocks.
1. **World model:** the customer record and persona sheet, plus the Derek job (`scams/01-catfish-derek.md`) as hand-written data.
2. **Smallest playable version:** Email + Search + Database. Play the Derek job from start to finish, then test it with Chief before building more.
3. **Split access:** people-search + one social network, basic vs. detailed info, private views, 3 daily peeks.
4. **Money:** Banking + Dashboard, payouts, shared vs. personal earnings, daily goals.
5. **Depth:** more social networks, suspicious-login meter, password sharing, random customer generation, upgrades.

## Before Phase 2

- [x] Write one job from start to finish: `scams/01-catfish-derek.md`
- [x] Decide how players respond to customers: templates with blanks, see `design.md`
- [ ] Decide who is Player A vs. Player B (lobby choice or automatic)

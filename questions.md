# Questions for Jacob

Questions that came up while building. Each one already has a default in place so work could keep going; answer or change any of them and the code will be updated.

Format: **question**, the default chosen, and where it matters.

## Open

1. **The keyboard photo (`public/photos/derek-keyboard.jpg`) shows a can that looks like a real energy-drink brand.** Regenerate it with a made-up can, or keep it? Default: kept for now. _(chunk 1.1)_
2. **Should Mila start with a home city on her persona sheet?** Default: left blank, so the first player who mentions one to Derek decides it (and both are stuck with it). The alternative is giving her one up front. _(chunk 1.1)_
3. **Mila's favorite films are "Studio Nibbli films"** (a parody of Studio Ghibli, to avoid real brands). Fine, or rename? _(chunk 1.1)_
4. **The friend Mila knows Derek through is Theo Nakamura,** his college roommate who hosts game night. Fine? _(chunk 1.1)_
5. **All world content ships to both browsers.** Paid CreepCheck records and friends-only posts are part of the game's code, so a player who opens the browser's developer tools could read them. The game only _shows_ each player what they have access to. Making it airtight would mean the host sends private content over the network instead of bundling it. Default: accept it for now, since it's a game between friends (the host can already see everything anyway). _(chunk 1.1)_
6. **When should multiple simultaneous scams arrive?** Default: right after the first playable Derek job (new chunk 2.7, before the CreepCheck/peeks work), since the design calls them essential and your first playtest with Chief should include them. The alternative is leaving them for the end of the plan. _(plan order)_
7. **Should players be able to close or walk away from a job?** After Derek pays, his thread stays open (he can be asked again) until he blocks Mila or ghosts. Default: no close button; a mark you stop answering just goes quiet. _(chunk 2.1)_
8. **Should Derek always say the amount when he pays?** His thank-you message in the shared thread names the amount ("Sent $11,000 ❤️"). The design treats that as a trace that can catch a skimming partner, but if he _always_ says it, skimming is always easy to catch by reading the thread. Default (since chunk 4.3): per game he names the exact amount, says a vague "sent it", or gives a rounded figure, and his later lines remember the money roughly. _(chunks 2.1, 4.3)_
9. **Should a chatty mark's messages bump one notification email, or send one email each?** Default: while a notification is unopened, new messages update it ("sent 3 messages"); once someone opens it, the next message makes a new one. One email per message would be noisier but leave more of a trail. _(chunk 2.2)_
10. **How fast should the game clock run?** Default: real time, starting at 9:00 AM, so a full workday would be 8 real hours. Since chunk 5.1: a workday (9 AM–5 PM) lasts 20 real minutes, while marks' reply and patience timings still run in real seconds. _(chunks 2.2, 5.1)_
11. **How visible should clickable facts be before you hover?** Default: a faint dotted underline, so you can spot them if you look. The alternative is invisible until hover, which makes research harder and more like real snooping. _(chunk 2.3)_
12. **Searching "Derek Pollard" on Snoogle also shows a Karen Pollard in Portland** (her PTA page and InstaBrag). Nothing public says she's his sister or that she's protective, but a sharp player could guess "Karen" and use it in the sister reply. Default: keep it as a gamble for clever players; the protective detail stays private. The alternative is giving her a different surname in public results. _(chunk 2.3)_
13. **How much should the reply composer help you?** Current defaults, each easy to flip:
    - It warns when a persona detail contradicts Mila's sheet ("Mila's sheet says Denver. Derek might notice."). Catching that is arguably the players' job.
    - It preselects a dossier fact when only one fits a blank, which is quick but could auto-pick a bad fact like "hates sports".
    - InstaBrag's Messages link shows a badge when Derek is waiting, so you don't depend only on GeeMale notifications.
    - Commotion warns "Somebody's wrong" when a single-value dossier field holds two different values. _(chunk 2.5)_

    _(chunks 2.4, 2.5)_

14. **Should players be able to type facts onto Mila's persona sheet by hand** (e.g. agree on her city before anyone tells Derek)? Default: no; the sheet only records what Mila has actually said. _(chunks 2.1, 2.5)_
15. **Should the persona sheet show contradictions** ("Chief told Derek Denver at 9:12, but the sheet says Seattle")? Default: no, they aren't recorded, so players have to notice from the thread. _(chunk 2.5)_
16. **Should a suspicious mark still pay in full?** The playthrough found a wary Derek (suspicion over 40) paying a $25k gift-card ask in full, since payout only depended on trust. Default: fixed so a wary mark now pays at most his comfortable amount (about $12k for Derek). Say if you'd rather suspicion only affect blocking. _(chunk 2.6)_
17. **Lead pipeline tuning** (all numbers in `src/game/jobs/quick/tuning.ts`). Current defaults:
    - A new lead every 25–45 seconds after the first few, with at most 10 jobs open. That works out to about 27 leads in 15 minutes, with 5–9 open at once.
    - An ignored lead goes cold after 3 minutes.
    - A quarter of leads are dead ends: a stringing-along colonel, a scam-baiter, another scammer, and a "pays Monday" bankrupt.
    - Once every scam has run, they start repeating with the same marks (after 4 minutes).
    - Quick scams end after one payment, with no second ask.

    Tell me if any of these feel off after playing. _(chunk 2.7)_

18. **CreepCheck's paid tier is strong.**
    - It shows Derek's salary as "$150k–$230k (est.)".
    - For the four dead ends, the paid report gives them away: a scam-baiter alias, a fraud record, bankruptcies. That makes Player A a dead-end detector.
    - Default: kept, since it's a reason for B to depend on A, and for A to stay quiet about which leads are dead ends.
    - Should the salary range be narrower, or the dead-end tells subtler? _(chunk 3.1)_
19. **Timing of the "sell Derek's file" offer:** it reaches Player A's CreepCheck messages when Derek's job hits the video-call stage, or 6 minutes in, with a follow-up 3 minutes later. OK? _(chunk 3.1)_
20. **When does Derek let Mila see his friends-only posts?** Default: he follows her back when his first DM reply lands, so B has a full turn to find the sister's name before he brings her up. The scam doc had them visible from the start (via a friend, Theo). _(chunk 3.2)_
21. **Brenda Kowalski, a second persona with no job yet.** She's friends with Karen, so Karen's friends-only posts can only be seen by switching to Brenda. Default: kept. _(chunk 3.2)_
22. **Player A logging into personas.** Each login from "an unrecognized device" raises a hidden meter. Defaults:
    - Every login sends a security email to the shared inbox, so B can notice.
    - A third login locks the persona for good, and her active job fails on the spot. That makes it a sabotage route for A.

    Too harsh or too lenient? _(chunk 3.2)_

23. **Free peeks.** Defaults:
    - A peek that finds nothing still costs one, so nobody can probe for free.
    - Both players see the full peek log, so peeking openly is a trust signal. It could be a secret instead.
    - A's peek on Derek's private posts finds nothing until he has followed Mila back.
    - A profile peek shows the newest unseen friends-only post rather than letting A pick, since stubs would reveal how many exist.
    - One of B's peeks can expose a dead end (Gil's court records, for example).

    Any of these you'd change? _(chunk 3.3)_

24. **The daily quota and missing it.**
    - The quota is $15,000 a day to the Broker. Derek pays about $11k and quick scams pay $100–$2,000, so it's tight.
    - The books close at 5:00 PM game time. That's 8 real hours until 5.1 compresses the day.
    - If you're short, the shortfall becomes debt on tomorrow's bill and the Broker sends a scary email. There's no interest and no game over.

    Right numbers and consequence? _(chunk 4.1)_

25. **Cheat balance (chunk 4.3).** Defaults:
    - **Large-deposit alert:** big deposits (≥$5k) to a personal account send the shared inbox a bank alert. It shows the account's last four digits and a bracket ("more than $10,000"), not the sender.
    - **Side payments:** these send an exact-amount PocketPigeon notice to the shared inbox. Deleting any email leaves a visible "Deleted by X" gap.
    - **Side-request option:** it shows on every Derek ask, so the composer advertises the cheat.
    - **Fake fraud alert:** it works once, only with Derek's real bank, and only for an amount near a real payment ("bounced") or up to $5k ("savings"). Failing can get Mila blocked.
    - **Selling Derek's file:** it pays A $800 and makes Derek mention a scam call later. In about 1 game in 3 he mentions an unrelated scam call anyway, for deniability.
    - **Bank peek:** a new peek, available to both players, shows what one job paid into the partner's account.

    Too easy, too hard, too noisy? _(chunk 4.3)_

26. **Accusation stakes.** Defaults:
    - **Wrong accusation:** the accuser pays the accused a flat $500 (you need $500 in your account to file). The accused then gets 5 game minutes of immunity, and any cheats they commit in that window can never be charged.
    - **"General cheating" charge:** for when you're sure but not sure how; it recovers half.
    - **Failed cheat attempt:** spotting one, like a refused side request, is upheld for $0 instead of fining the accuser.
    - **What both players see:** every case, its evidence and the ruling.

    Bigger penalty? Shorter immunity? _(chunk 4.4)_

27. **Workday loop.** Defaults:
    - **Game length:** 3 workdays of 20 real minutes each.
    - **Starting the next day:** it begins when both players click ready, or 60 seconds after the first one does.
    - **Overnight:** unanswered email leads go cold; Derek carries over.
    - **Game over:** reveals both wallets and every cheat, caught or not.
    - **Immunity:** "immune for 2 hours" (office time) is 5 real minutes, a quarter of the day.

    Right length and pacing? _(chunk 5.1)_

28. **Lead supply on days 2 and 3.** There are 16 quick scams, and on day 1 every one of them arrives once. After that only leads that went cold come back, 4 minutes after going cold. So mornings after day 1 are thin, even with a faster start. Default: unchanged. More hand-written scams (or letting finished ones repeat with new marks) would fix it. Want more scams written? _(chunk 5.1)_

## Resolved

- **If you take over a thread your partner was working, who gets credit?** Answered: payments land in the account of whoever made the ask, and they deposit to the shared pot, possibly skimming. Marks pushed too hard ghost or become time-wasters, so keeping juicy marks to yourself pays off. See `design.md` "Pushing too hard" and "Skimming".

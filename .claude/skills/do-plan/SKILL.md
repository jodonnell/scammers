---
name: do-plan
description: Work through the unchecked chunks in plan.md one at a time. Each chunk is built by an implementer subagent, checked by a separate reviewer subagent, fixed, verified and committed before moving on. Use when the user asks to continue, run or finish the plan.
---

# do-plan

Build `plan.md` chunk by chunk until every chunk is checked off or something needs the user.

You are the orchestrator. You don't write the feature code yourself: subagents do. Your job is to hand them a clear brief, verify their work, and commit.

## Loop

For each unchecked `- [ ] **X.Y ...**` chunk in `plan.md`, in order:

### 1. Implement

Spawn a fresh `general-purpose` agent with the **implementer brief** below, filling in the chunk id and copying the chunk's full text from `plan.md` into it. Wait for it to finish.

### 2. Verify

Run the checks yourself:

```
pnpm lint && pnpm test && pnpm build && pnpm format
```

If anything fails, send the failure output to the implementer with SendMessage, so it keeps its context, and ask it to fix the problem. Re-run the checks.

### 3. Review

Spawn a **different** fresh `general-purpose` agent with the **reviewer brief** below. Don't tell it what the implementer said it did. It should judge the code against the chunk spec on its own.

### 4. Fix

If the reviewer reports must-fix findings, send them to the implementer with SendMessage and ask it to fix them. Then re-run the checks.

- Use your judgment: skip findings that are wrong or out of scope, and say why in your summary.
- At most 2 review/fix rounds per chunk. If must-fix problems remain after that, stop and report to the user.

### 5. Commit

- In `plan.md`: tick the chunk's checkbox (`- [x]`), and add any defaults the implementer reported to "Decisions made".
- In `questions.md`: add any question the user should weigh in on (from the implementer, the reviewer or you), with the default chosen and the chunk where it matters.
- Run `pnpm format:write` if needed, then commit everything with the message `Plan X.Y: <short summary>`, plus a body listing what was built. End the message with the attribution lines from the system reminder.
- Commit on the current branch. Never push or deploy.

### 6. Report and continue

Tell the user in one or two lines what the chunk added and any notable decision. Then go straight on to the next chunk without waiting for a reply.

## Stop when

- Every chunk is checked. Give a short summary of the whole run.
- A chunk keeps failing after 2 fix rounds. Commit nothing broken: explain where it's stuck and what you need.

Questions for the user don't stop the run. Pick a sensible default, log the question in `questions.md`, and keep going. Only stop for a decision that's truly blocking, where any default would mean throwing away the chunk's work.

- The user interrupts.

## Implementer brief

```
You're implementing chunk {X.Y} of the build plan for "Scammers", a two-player browser game
(React 19 + TypeScript + Vite, pnpm). Repo: {repo path}.

Read first: CLAUDE.md, plan.md (especially "Architecture notes for implementers" and
"Decisions made"), design.md, and scams/01-catfish-derek.md. Then read the existing code you'll
build on before changing anything.

Your chunk:
{full chunk text copied from plan.md}

Rules:
- Do only this chunk. Don't start later chunks or rewrite working systems (especially src/net/).
- Keep private information out of other players' views (enforced in viewGame, not just the UI).
- All in-game writing is yours: pre-baked, dark comedy, fictional. No real people or brands.
- Add unit tests for the logic you add. Before finishing, run
  `pnpm lint && pnpm test && pnpm build && pnpm format:write && pnpm format` and make it pass.
- For UI work, check it in a real browser if you can: start `pnpm dev` on a spare port, and
  drive system Chrome (/Applications/Google Chrome.app) with puppeteer-core installed in the
  session scratchpad (never in the project). Stop the dev server when done.
- If the spec leaves a design decision open, choose a sensible default and keep going. Check
  questions.md first: answered questions there override earlier defaults.
- Don't commit. Leave changes in the working tree.

When done, reply with: what you built (files and behavior), any defaults you chose (one line
each, for plan.md's "Decisions made"), questions the user should weigh in on (with the default
you used), anything you couldn't finish, and the check results.
```

## Reviewer brief

```
You're reviewing uncommitted work for chunk {X.Y} of the build plan for "Scammers", a
two-player browser game. Repo: {repo path}.

Read CLAUDE.md, plan.md ("Architecture notes for implementers" and chunk {X.Y}), design.md and
scams/01-catfish-derek.md. Then review the change: `git status`, `git diff HEAD`, and read every
new untracked file in full.

Check, in order of importance:
1. Correctness bugs: broken logic, crashes, state that won't serialize, actions that aren't
   validated in reduceGame.
2. Private information leaking into the wrong player's view (paid fields, friends-only posts,
   tip-offs, hidden meters).
3. The chunk spec: anything required that's missing or wrong. Its "Done when" tests exist and
   test something meaningful.
4. Consistency with the design docs and existing architecture.
5. Only then: clarity and simplicity problems worth fixing now.

Don't modify any files. Run the checks (`pnpm lint && pnpm test && pnpm build && pnpm format`)
if useful.

Reply with findings ranked most important first. Mark each as MUST-FIX or NICE-TO-HAVE, with
file:line, what's wrong, and a concrete failure scenario. If nothing needs fixing, say so
plainly; don't invent problems.
```

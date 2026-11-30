---
id: 0003
title: Reviewed delete flow, read-only by default
status: accepted
date: 2026-11-30
---

# 0003: Reviewed delete flow, read-only by default

## Context

`specs/constraints.md` says no code path deletes anything. Every comparable tool deletes, so users find tweets here and then delete them by hand. Users asked for deletion, but a bad delete is irreversible and X can rate-limit or flag an account that automates it.

## Options considered

1. **Stay read-only.** Safest, but leaves the main job to the user.
2. **Delete through the X API.** Needs developer keys and paid access, and breaks "no credentials".
3. **Delete through the same logged-in Chrome**, only for tweets the user reviewed and marked, with a dry run, typed confirmation, rate limiting and a log.

## Decision

We will add deletion as an explicit, separate command (`cleantwit delete`) and UI step, option 3.

- **Read-only stays the default.** `search`, `import`, `doctor` and the Results page never delete. Only `delete --execute` and the Delete page's confirmation can.
- **Only tweets the user picked.** Targets are tweets ticked or removed one by one in the UI, passed with `--id`, or marked `remove` in the review state (`reviews.json`). Nothing is deleted because a query matched it.
- **Dry run first.** `delete` without `--execute` prints the plan and changes nothing.
- **Confirmation.** The CLI asks for `delete N` (N = tweet count) unless `--yes`. The UI always opens a confirmation dialog, adds a warning about rate limits and blocks above 5 tweets, and asks for the typed phrase at that size.
- **Rate limited.** A random 6 to 15 second pause between deletions, a per-session cap (default 50, `--limit`), and an immediate stop after 3 consecutive failures.
- **Logged.** Every attempt is appended to `~/.cleantwit/delete-log.ndjson` with the full tweet text, so the user keeps a record to repost from. Already deleted ids are skipped, which makes a re-run safe.
- **Own posts only.** The command acts only when X offers a Delete item on the tweet, which X shows only for the logged-in account's own posts.
- The delete command is the only place that clicks anything on x.com, and it lives in its own module (`deleter.py`).

## Consequences

- Positive: closes the main gap with competing tools, still local and credential-free.
- Negative: automation can violate X's Terms of Service and the delete selectors cannot be tested without a live account, so they need a manual check after every X redesign.
- Follow-ups: constraints.md reworded to "read-only by default"; spec 0010 defines the flow.

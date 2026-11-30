---
id: 0010
title: Reviewed delete
status: in-progress
owner: Andrew Devito Aryo
targets: [cli, web]
created: 2026-11-30
updated: 2026-11-30
related: [ADR 0003, 0008]
---

# 0010: Reviewed delete

## Summary

Delete the tweets you marked `remove`, with a dry run, a typed confirmation, rate limiting and a log. Read-only stays the default; see ADR 0003.

## Acceptance criteria

- [x] **AC1**: Given no `--execute`, then `delete` prints the plan, touches no browser and writes no log entry. (`test_plan_is_dry_run_and_only_marked`)
- [x] **AC2**: Given tweets marked `remove` and others not, then only the marked ones are in the plan. (`test_plan_is_dry_run_and_only_marked`)
- [x] **AC3**: Given an id already `deleted` in the log, then it is skipped. (`test_plan_skips_already_deleted`)
- [x] **AC4**: Given `--limit 2`, then at most 2 deletions run. (`test_plan_limit`)
- [x] **AC5**: Given confirmation text that is not exactly `delete N`, then nothing runs. (`test_confirmation_phrase`)
- [x] **AC6**: Every attempt appends one line with the text to `delete-log.ndjson`. (`test_log_appends`)
- [x] **AC7**: Given 3 consecutive failures, then the run aborts. (`test_failure_streak_aborts`)
- [ ] **AC8**: Given a tweet with no Delete menu item, then it is logged `no_delete_option` and never clicked further. (manual, needs x.com)
- [ ] **AC9**: A real deletion removes the tweet. (manual, throwaway account)

## UX

CLI: `cleantwit delete RUN_ID [--execute] [--yes] [--limit N] [--json]`.

Web: a Delete step in Results: summary sheet (count, estimated time, "this cannot be undone"), dry-run list, typed confirmation, live progress, Stop, link to the log.

## Data

`~/.cleantwit/delete-log.ndjson`: `{at, id, url, text, result}`; result is `deleted | not_found | no_delete_option | failed | skipped`.

## Constraints check

- [x] Fits `specs/constraints.md` via ADR 0003 (read-only by default)
- [x] No new dependency

## Out of scope

- Unliking, unretweeting, deleting from the archive, deleting other people's tweets.

## Implementation notes

Filled by `codebase-sync` once built.

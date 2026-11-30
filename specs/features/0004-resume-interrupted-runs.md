---
id: 0004
title: Resume interrupted runs
status: in-progress
owner: Andrew Devito Aryo
targets: [cli, web]
created: 2026-11-30
updated: 2026-11-30
related: [ADR 0004]
---

# 0004: Resume interrupted runs

## Summary

A run is checkpointed after every finished query. `search --resume RUN_ID` loads the saved queries, skips the ones already finished, keeps the rows already collected and continues in the same run folder. Long runs that die (closed Chrome, Stop, crash, Windows kill) no longer start from zero or re-scrape pages, which also means fewer requests to X.

## Acceptance criteria

- [x] **AC1**: Given a query finishes, then `results.csv` and `run.json.completed_queries` are on disk before the next query starts. (`test_checkpoint_writes_after_each_query`)
- [x] **AC2**: Given a run with 3 of 5 queries completed, when `search --resume ID` runs, then only queries 4 and 5 are searched and earlier rows are kept. (`test_resume_plan_skips_completed`)
- [x] **AC3**: Given a resumed run sees a tweet id already in the CSV, then it is not duplicated. (`test_resume_plan_seeds_seen_ids`)
- [x] **AC4**: Given a run is `done` with every query completed, then resuming it exits 1 with "nothing to resume". (`test_resumable`)
- [x] **AC5**: Given a run left in `running` by a hard kill and no process owns it, then `runs` reports it as `stopped`. (`test_stale_running_run_becomes_stopped`)
- [x] **AC6**: Given an older `run.json` without the new fields, then it still loads. (`test_old_run_json_loads`)
- [ ] **AC7**: Run page shows a Resume button for a stopped or errored run; it starts the same run folder. (manual)

## UX

CLI: `cleantwit search --resume RUN_ID [--json]`. The `run_start` event gains `resumed: true`, `skipped: N` and `total`.

Web: Results lists a Resume action on stopped and errored runs; the Run page shows "Resuming, 3 of 5 queries already done".

## Data

`run.json` gains `completed_queries: string[]`, `source: "search" | "archive"`. No other change.

## Constraints check

- [x] Fits `specs/constraints.md`
- [x] No new dependency

## Out of scope

- Resuming inside a single query (the in-progress query restarts; dedupe covers the overlap).

## Implementation notes

Filled by `codebase-sync` once built.

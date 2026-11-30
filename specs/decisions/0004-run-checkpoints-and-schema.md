---
id: 0004
title: Checkpoint runs after every query and extend the run schema additively
status: accepted
date: 2026-11-30
---

# 0004: Checkpoint runs after every query and extend the run schema additively

## Context

`results.csv` is written only when a run ends, so a crash, a closed Chrome or a killed process (SIGTERM does not exist on Windows) loses every tweet. Resume, archive import, review state and kind filters also need new fields on `run.json` and `results.csv`.

## Options considered

1. **Write at the end** (today): simple, loses data.
2. **SQLite per run**: robust but a new storage format and no more CSV-by-hand.
3. **Rewrite `results.csv` and `run.json` after each finished query**: the files stay the source of truth, and a run loses at most the query in progress.

## Decision

Option 3. After each `query_done` the CLI rewrites `results.csv` and records `completed_queries` in `run.json`. New fields are additive: `RunMeta` gets defaults, unknown keys in `run.json` are ignored, and new CSV columns (`kind`) are appended at the end, so older runs still load. Review state lives outside runs in `~/.cleantwit/reviews.json`, keyed by tweet id, so decisions carry across runs.

## Consequences

- Positive: interrupted runs keep their data and can resume; old runs keep working.
- Negative: rewriting a CSV after each query is O(n) per query, which is fine at the 3000-tweet default.
- Follow-ups: `RunMeta` in `web/src/lib/types.ts` mirrors the new fields.

---
id: 0008
title: Keep or remove review state
status: in-progress
owner: Andrew Devito Aryo
targets: [web, cli]
created: 2026-11-30
updated: 2026-11-30
related: [0004, 0010]
---

# 0008: Keep or remove review state

## Summary

Each result can be marked `keep` or `remove`. Decisions are stored once per tweet id in `~/.cleantwit/reviews.json`, so they survive reruns, resumes and overlapping queries. `remove` marks are the only input the delete flow accepts.

## Acceptance criteria

- [x] **AC1**: Given a mark, then it persists in `reviews.json` and is read back. (`test_reviews_roundtrip`)
- [ ] **AC2**: Given the same tweet in a later run, then it shows the earlier decision. (manual)
- [x] **AC3**: Given a corrupt `reviews.json`, then reads return empty and the file is not overwritten until the next explicit mark. (`test_reviews_corrupt_file`)
- [ ] **AC4**: Keep and Remove are real buttons with `aria-pressed`, reachable by keyboard. (manual)

## UX

Web: per-row Keep / Remove buttons, filter All · Undecided · Keep · Remove, a count in the header, bulk "Mark visible as remove". CLI: `cleantwit review RUN_ID [--json]` lists decisions; `--mark ID:remove`.

## Data

`~/.cleantwit/reviews.json`: `{ "<tweet id>": { "decision": "keep"|"remove", "at": ISO } }`. Routes: `GET/PUT /api/reviews`.

## Constraints check

- [x] Fits `specs/constraints.md`
- [x] No new dependency

## Out of scope

- Sharing decisions between machines.

## Implementation notes

Filled by `codebase-sync` once built.

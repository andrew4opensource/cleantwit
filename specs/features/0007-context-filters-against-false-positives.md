---
id: 0007
title: Context filters against false positives
status: implemented
owner: Andrew Devito Aryo
targets: [cli, web]
created: 2026-11-30
updated: 2026-11-30
related: [0001, 0003]
---

# 0007: Context filters against false positives

## Summary

Whole-word matching still flags ordinary tweets (`gay rights`, `not racist`). A small `safe_contexts` list per language marks phrases that make a match benign. A tweet whose only matches sit inside a safe phrase is skipped by default (or kept with `--keep-safe`), and the results viewer says why a tweet matched.

## Acceptance criteria

- [x] **AC1**: Given the term `racist` and a tweet "that is not racist at all", then the tweet is judged safe. (`test_is_safe_context`)
- [x] **AC2**: Given a tweet with an unsafe match and a safe phrase of another term, then it is kept. (`test_matches_outside_safe_phrases`)
- [x] **AC3**: Given `--keep-safe`, then safe tweets are kept and flagged `safe`. (`test_import_safe_context`)
- [x] **AC4**: Safe phrases load from `safe_phrases.json` and users can extend them with `--safe-phrase`. (`test_load_safe_phrases_with_extras`)
- [x] **AC5**: Results shows the matched word chips ("why matched") on each tweet. (manual)

## UX

CLI: `--safe-phrase PHRASE` (repeatable) and `--keep-safe` on `search` and `import`.

Web: each result shows the words that matched as chips and the highlight; a Safe filter shows tweets the filter would have dropped.

## Data

`safe_phrases.json`; CSV gains a `matched_terms` column (comma separated).

## Constraints check

- [x] Fits `specs/constraints.md`
- [x] No new dependency

## Out of scope

- Machine-learned or sentiment filters.

## Implementation notes

Filled by `codebase-sync` once built.

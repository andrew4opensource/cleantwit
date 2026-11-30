---
id: 0003
title: Word-list presets
status: implemented
owner: Andrew Devito Aryo
targets: [cli, web]
created: 2026-11-30
updated: 2026-11-30
related: [0001, 0002]
---

# 0003: Word-list presets

## Summary

Bundled, editable word lists (English and Bahasa Indonesia) that turn into `from:handle (w1 OR w2 …)` queries, so users don't have to know X search syntax.

## User stories

- As a **cautious poster**, I want to tick "Profanity" and "Work & oversharing", so that I find those tweets without writing queries.

## Acceptance criteria

- [x] **AC1**: Presets load from `cli/src/cleantwit/wordlists/*.json`, one file per language. (`test_presets_load_both_languages`)
- [x] **AC2**: Built queries dedupe words, quote multi-word phrases, add `since:`/`until:`, and split so no query exceeds 450 characters. (`test_build_queries_*`)
- [x] **AC3**: The web preview builds identical queries (`web/src/lib/queries.ts` mirrors `presets.build_queries`). (manual)

## UX

`cleantwit presets` lists them; `cleantwit presets --handle me --language en --category profanity` prints queries. The Queries page shows them as toggles with word counts.

## Data

`wordlists/<lang>.json`: `{ language, label, categories: [{ id, label, words[] }] }`.

## Constraints check

- [x] No new dependency

## Out of scope

- Per-user custom presets saved as files (use Extra words / custom queries).

## Open questions

- The query builder exists in both Python and TypeScript. If they drift, move the web preview to call the CLI.

## Implementation notes

- `cli/src/cleantwit/presets.py`, `web/src/lib/queries.ts`, `web/src/lib/saved-queries.ts`.

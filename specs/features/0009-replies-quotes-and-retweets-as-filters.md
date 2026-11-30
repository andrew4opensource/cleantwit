---
id: 0009
title: Replies, quotes and retweets as filters
status: in-progress
owner: Andrew Devito Aryo
targets: [cli, web]
created: 2026-11-30
updated: 2026-11-30
related: [0005]
---

# 0009: Replies, quotes and retweets as filters

## Summary

Searches can include or exclude replies, quote tweets and retweets using X's own operators (`-filter:replies`, `-filter:quote`, `include:nativeretweets`). Rows carry a `kind`. Archive imports classify exactly. Likes come from the archive's `like.js` (X offers no reliable live likes search).

## Acceptance criteria

- [x] **AC1**: Given `exclude replies`, then each query gets `-filter:replies`; operators are never added twice. (`test_apply_kind_filters`)
- [x] **AC2**: Given `only quotes`, then each query gets `filter:quote`. (`test_apply_kind_filters_only_and_retweets`)
- [x] **AC3**: Given a result with a nested quoted tweet, then `kind` is `quote`. (`test_build_row_kind_and_matched_terms`)
- [x] **AC4**: Given conflicting options, then the CLI exits 2 with a message. (`test_kind_filter_conflict`)
- [ ] **AC5**: Results can be filtered by kind. (manual)

## UX

CLI: `search --exclude replies --exclude retweets`, `--only quotes`. Web: a Tweet types group on Queries (Posts, Replies, Quotes, Retweets) and a kind filter on Results.

## Data

CSV `kind` column; saved queries gain `kinds`.

## Constraints check

- [x] Fits `specs/constraints.md`
- [x] No new dependency

## Out of scope

- Live scraping of a profile's Likes tab; unliking.

## Implementation notes

Filled by `codebase-sync` once built.

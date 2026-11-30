---
id: 0005
title: Import an X data archive
status: in-progress
owner: Andrew Devito Aryo
targets: [cli, web]
created: 2026-11-30
updated: 2026-11-30
related: [0001]
---

# 0005: Import an X data archive

## Summary

`cleantwit import PATH` reads an X data archive (the `.zip`, the extracted folder, or `tweets.js` / `like.js` directly), filters it with the same terms as a search and saves a normal run. It reaches very old tweets and works when X changes its markup, with no browser at all.

## Acceptance criteria

- [x] **AC1**: Given the `window.YTD.tweets.part0 = [...]` wrapper, then the JSON is parsed and tweets are returned with id, text, date. (`test_parse_archive_js`)
- [x] **AC2**: Given a zip, a folder or a bare file, then every `tweets*.js` part is found. (`test_find_archive_files_zip_and_dir`)
- [x] **AC3**: Given query terms, then only tweets containing a term as a whole word are kept, `matched_keyword` is the query, and dates in X's archive format become ISO UTC. (`test_import_filters_by_terms`, `test_parse_archive_date`)
- [x] **AC4**: Given the archive's `account.js`, then the author handle fills `author` and `url`. (`test_archive_handle_from_account`)
- [x] **AC5**: Each row has a `kind` of `reply`, `quote`, `retweet` or `post`. (`test_archive_kind`)
- [x] **AC6**: Given `--likes`, then `like.js` entries become rows with `kind` `like`. (`test_parse_likes`)
- [ ] **AC7**: Import creates a run with `source: archive` that Results shows like any other. (manual)

## UX

CLI: `cleantwit import PATH [-q QUERY]... [-k FILE] [--handle H] [--since D] [--until D] [--likes] [--json]`. With no queries, every tweet is kept (useful for a full review).

Web: an Import page takes a local path and shows progress; the run then opens in Results.

## Data

Archive files are only read, never copied. Result is a normal `runs/<id>/`.

## Constraints check

- [x] Fits `specs/constraints.md`
- [x] No new dependency

## Out of scope

- Direct messages, media, and any archive file other than tweets and likes.

## Implementation notes

Filled by `codebase-sync` once built.

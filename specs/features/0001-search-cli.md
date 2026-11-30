---
id: 0001
title: Search CLI
status: implemented
owner: Andrew Devito Aryo
targets: [cli]
created: 2026-11-30
updated: 2026-11-30
related: [0001-cdp-attach-dedicated-profile, 0002-web-cli-bridge-via-ndjson]
---

# 0001: Search CLI

## Summary

The `cleantwit` command runs X searches in the user's debug Chrome, collects matching tweets, and saves each run under `~/.cleantwit/runs/`. It replaces the original single `scrape.py` script.

## User stories

- As a **developer**, I want `cleantwit search -q "from:me (word OR word)"`, so that I get a CSV of matching tweets without a separate login.
- As **any user**, I want `cleantwit doctor` to tell me what's missing, so that I can fix setup without reading code.

## Acceptance criteria

- [x] **AC1**: Given queries from `--query`, `--keywords FILE`, `--stdin` or `./keywords.txt`, when search runs, then each query is searched once, in order, deduplicated. (`test_parse_keywords_skips_comments_and_blanks`)
- [x] **AC2**: Given Chrome isn't reachable on 9222, when search runs, then it exits 1 with a hint to run `cleantwit chrome`, and creates no run folder. (manual)
- [x] **AC3**: Given a run is interrupted (Ctrl+C or SIGTERM), when it stops, then tweets collected so far are written and the run status is `stopped`. (manual)
- [x] **AC4**: Given `--json`, when search runs, then stdout is NDJSON events only. (manual, exercised by the web UI)
- [x] **AC5**: Given a run finishes, then `runs/<id>/` holds `results.csv`, `queries.txt` and `run.json`. (`test_create_list_finish_read`)
- [x] **AC6**: `cleantwit chrome` starts Chrome with `--user-data-dir=~/.cleantwit/chrome-profile`, and `doctor` reports Chrome found, port reachable, open tab count and x.com login. (manual)
- [x] **AC7**: Given the debug Chrome is running with no windows, when `cleantwit chrome` runs, then it opens an x.com tab in that instance instead of reporting it's already running. (manual, throwaway instance on port 9333)
- [x] **AC8**: `doctor` never attaches Playwright to the browser, so polling doesn't disturb a sign-in in progress. (`test_cdp.py` for the WebSocket client; manual Google sign-in)
- [x] **AC9**: Given a search result that quotes another tweet, then only the quoting tweet is saved, with its own text, and every row has a `created_at`. (`test_build_row_*`, `test_snowflake_*`; live check: 30/30 rows own-author, 0 missing dates)

## UX

```
cleantwit search [-q QUERY]... [-k FILE] [--stdin] [-o OUT.csv] [--max-tweets N] [--live] [--json]
cleantwit chrome | doctor [--json] | runs [ID] [--json] | presets [--handle H ...] | ui
```

CSV columns: `id, author, created_at, text, url, matched_keyword`.

## Data

`~/.cleantwit/runs/<YYYYMMDD-HHMMSS>/{results.csv,queries.txt,run.json}`. Login is detected from the `auth_token` cookie on x.com.

## Constraints check

- [x] Read-only, local-only
- [x] Only dependency is `playwright`

## Out of scope

- Resuming a run; deleting tweets.

## Open questions

-

## Implementation notes

- `cli/src/cleantwit/__main__.py` (argparse subcommands), `cdp.py` (stdlib browser-level CDP client), `scraper.py` (search loop; `EXTRACT_JS` reads top-level articles and `div[lang]` text because X dropped `data-testid`/`<time>` from search results in 2026-11; dates decoded from the tweet id), `chrome.py`, `runs.py`, `paths.py`.
- Tests: `cli/tests/test_scraper.py`, `test_runs.py`.

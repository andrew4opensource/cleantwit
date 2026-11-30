---
id: 0006
title: Selector health check
status: in-progress
owner: Andrew Devito Aryo
targets: [cli, web]
created: 2026-11-30
updated: 2026-11-30
related: [0001]
---

# 0006: Selector health check

## Summary

DOM scraping is the main long-term risk. All selectors stay in `scraper.py` (`EXTRACT_JS`). A pure `diagnose_items` function turns extraction output into a clear verdict, `cleantwit doctor --selectors` runs it against a live search, and fixture HTML pages exercise `EXTRACT_JS` in tests, so a markup change fails loudly with the field that broke.

## Acceptance criteria

- [x] **AC1**: Given items where no article has a permalink, then the verdict names `permalink` as broken. (`test_diagnose_items_flags_missing_fields`)
- [x] **AC2**: Given healthy items, then the verdict is ok with counts. (`test_diagnose_items_ok`)
- [x] **AC3**: Given the fixture pages (current markup, legacy `data-testid` markup, quoted tweet), then `EXTRACT_JS` returns the expected id, text and no nested-quote row. Skipped when no Chrome is installed. (`test_extract_js_current_markup`, `test_extract_js_legacy_markup`, `test_extract_js_quote_is_one_row`)
- [ ] **AC4**: `doctor --selectors` exits 1 and prints which field failed when the live page is unhealthy. (manual, needs x.com)
- [x] **AC5**: Plain `doctor` and the web Setup poll never attach Playwright. (unchanged, `test_cdp.py`)

## UX

CLI: `cleantwit doctor --selectors [--json]` adds a `selectors` object `{ok, articles, with_permalink, with_text, broken: []}`.

Web: Setup gets an optional "Check scraper" button (never runs automatically).

## Data

Fixtures under `cli/tests/fixtures/*.html`. New field `selectors` on the doctor report.

## Constraints check

- [x] Fits `specs/constraints.md`
- [x] No new dependency

## Out of scope

- Auto-repair of selectors.

## Implementation notes

Filled by `codebase-sync` once built.

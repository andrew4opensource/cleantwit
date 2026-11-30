---
id: 0002
title: Local web companion
status: implemented
owner: Andrew Devito Aryo
targets: [web, cli]
created: 2026-11-30
updated: 2026-11-30
related: [0001, 0003, 0002-web-cli-bridge-via-ndjson]
---

# 0002: Local web companion

## Summary

`cleantwit ui` starts a Next.js app on `127.0.0.1:4177` that guides non-developers through setup, query building, running and reviewing, on top of the same CLI.

## User stories

- As a **cautious poster**, I want a guided page that tells me when Chrome is ready, so that I don't need to understand CDP.
- As a **cautious poster**, I want to see progress while it searches and review results in a table, so that I can open and delete tweets one by one.

## Acceptance criteria

- [x] **AC1**: Setup polls `doctor` every 3 s (15 s once ready) and shows Chrome found / debug port / logged-in states. The button reads Launch Chrome when it isn't running and Open window when it is, including the macOS case where every window was closed. (manual)
- [x] **AC2**: Queries saves handle, categories, extra words, dates, custom queries and run options to `~/.cleantwit/queries.json`, and previews the exact query lines. (manual)
- [x] **AC3**: Run starts one run at a time, streams events over SSE, shows per-query counts, and Stop sends SIGTERM so partial results are kept. (manual; error path verified with Chrome down)
- [x] **AC4**: Results lists past runs and shows a searchable, sortable, filterable table with links to each tweet and CSV export of filtered or selected rows. (manual, demo data)
- [x] **AC5**: Animations are skipped under `prefers-reduced-motion`. (code review: `gsap.matchMedia`)
- [x] **AC6**: Results bolds the words from each row's query (whole words, phrases kept together, negations and operators ignored) and the search-box text. (manual, demo data)
- [x] **AC7**: A 700-row run opens in well under a second: rows render in batches of 100 as you scroll. (manual: 233 ms on demo data)
- [x] **AC8**: Runs can be deleted one at a time or all at once, with a second click to confirm; a run that's still going can't be deleted. (`test_delete_run_and_all`, manual)

## UX

| Page | Empty | Loading | Error |
|---|---|---|---|
| Setup | n/a | spinners per check | red check + fix hint |
| Queries | prompt to add handle | "Loading presets…" | toast |
| Run | "No queries yet" + link | live rows | inline error with link to Setup |
| Results | "No runs yet" + link | "Loading tweets…" | toast |

## Data

API routes under `web/src/app/api/`: `doctor`, `chrome`, `presets`, `queries`, `runs`, `runs/[id]`, `runs/current`, `runs/current/stream`.

## Constraints check

- [x] Binds to 127.0.0.1; no remote calls
- [x] Dependencies: next, shadcn/ui (Base UI), tailwind, gsap

## Out of scope

- Deleting tweets from the table; hosted deployment.

## Open questions

-

## Implementation notes

- Bridge: `web/src/lib/cli.server.ts` (spawn, `CLEANTWIT_PYTHON` or `uv run --project ../cli`), `run-manager.server.ts` (single active run on `globalThis`).
- Pages: `web/src/app/{setup,queries,run,results}/page.tsx`. Animation helpers: `components/reveal.tsx`, `components/sweep-headline.tsx`.
- Demo data for screenshots: `scripts/demo_data.py` + the `cleantwit-ui-demo` launch config.

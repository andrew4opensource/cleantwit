---
id: 0002
title: Web UI drives the CLI over NDJSON
status: accepted
date: 2026-11-30
---

# 0002: Web UI drives the CLI over NDJSON

## Context

The web UI needs to start runs, show progress and read results. Scraping logic lives in Python.

## Options considered

1. **Reimplement scraping in Node** with Playwright for Node: two scrapers to maintain.
2. **Python HTTP server** (FastAPI) behind Next.js: a second server process and more dependencies.
3. **Spawn the CLI** from Next.js route handlers and parse `--json` NDJSON events: one implementation, the CLI stays the source of truth.

## Decision

We will spawn `cleantwit` (via `CLEANTWIT_PYTHON -m cleantwit`, or `uv run --project ../cli` in development) and stream its NDJSON events to the browser as SSE. Stop is SIGTERM, which the CLI treats like Ctrl+C.

## Consequences

- Positive: one scraper; the CLI is fully usable on its own; easy to test.
- Negative: event schema is a contract between `cli/` and `web/src/lib/types.ts`; changing it means changing both.
- Follow-ups: keep `RunEvent` in sync with `__main__.py` / `scraper.py` events.

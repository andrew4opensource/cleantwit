# CLAUDE.md

Guidance for Claude Code (claude.ai/code) in this repository.

## Project overview

**cleantwit** finds the tweets you'd regret. It runs X searches in a dedicated, logged-in Chrome profile over the Chrome DevTools Protocol (CDP), collects matching tweets, and saves each run as CSV under `~/.cleantwit/runs/`. It is **read-only by default**: it never posts, likes or follows, and deletes only through the reviewed delete flow (ADR 0003: `deleter.py`, `cleantwit delete --execute`, tweets marked `remove`). A local Next.js UI walks users through setup, query building, running and reviewing.

Product, constraints and decisions live in `specs/`. Read `specs/constraints.md` before changing behaviour.

## Architecture

```
Chrome (--remote-debugging-port=9222, ~/.cleantwit/chrome-profile)
   ▲ CDP (Playwright connect_over_cdp)
cli/  Python package `cleantwit`  ── search --json ──► NDJSON events
   ▲ spawn (CLEANTWIT_PYTHON -m cleantwit, or uv run --project ../cli)
web/  Next.js route handlers ── SSE ──► React pages (Setup · Queries · Run · Results)
```

- `cli/src/cleantwit/`
  - `__main__.py`: argparse subcommands `search`, `chrome`, `doctor`, `runs`, `presets`, `ui`. `--json` prints one JSON object per line.
  - `scraper.py`: search loop. Extraction is one in-page script (`EXTRACT_JS`): top-level `article`s only (a quoted tweet is a nested `article`), the tweet's own `/user/status/ID` link, and its first `div[lang]` for text (falling back to the longest `div[dir=auto]` outside links/buttons, for text X didn't tag with a language). As of 2026-11 X search results carry no `data-testid` and no `<time>`; those old selectors remain as fallbacks. `created_at` comes from the tweet id (snowflake), not the DOM. This is the first place to look when scraping breaks. Each result must contain one of the query's own terms as a whole word (`query_terms` mirrors `lib/highlight.ts`), because X also returns replies whose match is in the thread; non-matching or still-empty text is skipped and can come back on a later scroll. Dedup by tweet id (text captured empty is backfilled on later scrolls); a query ends after 6 stalled scrolls or `--max-tweets`. Media-only tweets legitimately have empty text.
  - `chrome.py`: find/launch Chrome, `/json/version` reachability, open tab count (`/json/list`), `open_window` (`PUT /json/new`) for a Chrome that's running with every window closed (macOS keeps the app alive).
  - `cdp.py`: tiny stdlib WebSocket client for browser-level CDP calls. The login check uses it (`Storage.getCookies`, looks for `auth_token`) instead of Playwright: Playwright's `connect_over_cdp` attaches to every tab and pauses popups, which made Google sign-in reload while the Setup page polled. Only `search` may attach Playwright.
  - `runs.py`: `runs/<id>/{results.csv,queries.txt,run.json}`, checkpointed after every query (`checkpoint`, `plan_resume`, `resumable`; ADR 0004). `run.json` has `completed_queries`, `source` (`search`|`archive`) and `pid`; a `running` run whose pid is dead reads as `stopped`. `paths.py` honours `CLEANTWIT_HOME`.
  - `archive.py`: `import` reads an X archive (zip, folder, `tweets.js`, `like.js`, `account.js`) and applies the same query terms, `since:`/`until:` and kind operators as a search. `kinds.py`: `--exclude/--only/--include` become X operators (`-filter:replies`, `filter:quote`, `include:nativeretweets`).
  - `context.py` + `safe_phrases.json`: whole-word matching (`find_matches`) and the safe-phrase filter. `reviews.py`: keep/remove decisions in `~/.cleantwit/reviews.json`, keyed by tweet id. `deleter.py`: plan, typed confirmation phrase, `delete-log.ndjson`, failure-streak abort; the only code that clicks on x.com.
  - `scraper.py` also has `diagnose_items` and `check_selectors` (`doctor --selectors`); fixture pages in `cli/tests/fixtures/` run `EXTRACT_JS` in headless Chrome and skip when Chrome is missing.
  - `presets.py` + `wordlists/{en,id}.json`: word lists → `from:handle (a OR b)` queries, chunked at 450 chars. `web/src/lib/queries.ts` mirrors `build_queries`; keep them identical.
  - SIGTERM is turned into KeyboardInterrupt so the web Stop button keeps partial results.
- `web/src/`
  - `lib/cli.server.ts` spawns the CLI; `lib/run-manager.server.ts` holds the single active run on `globalThis` and fans events out to SSE subscribers.
  - `app/api/*`: `doctor` (`?selectors` runs the live check), `chrome`, `presets`, `queries` (reads/writes `~/.cleantwit/queries.json`), `runs` (GET list, POST start or `{resume}`, DELETE all finished), `runs/[id]` (GET, DELETE), `runs/current`, `runs/current/stream`, `reviews` (via `cleantwit review`), `delete` (GET dry-run plan, POST executes only when the typed `delete N` matches), `import`. `run-manager.server.ts` holds one job at a time, `kind` `search` or `delete`.
  - Pages are client components that fetch those routes. Results renders rows in batches of 100 (IntersectionObserver) and animates only the first 12; rendering every row at once made big runs take seconds to show. Matched query words are bolded via `lib/highlight.ts` (word-boundary, like X; the search box highlights substrings). `lib/types.ts` `RunEvent` must match the CLI's events (ADR 0002). The delete confirmation is a native `<dialog>` (`components/delete-sheet.tsx`); Results has per-tweet Keep/Remove, decision and type filters and a Resume banner; `/import` takes an archive path.
  - shadcn/ui on Base UI (no `asChild`), Tailwind v4 tokens in `app/globals.css`, GSAP via `components/reveal.tsx`.
  - `web/AGENTS.md` is generated by Next.js: this Next version's APIs differ from older docs, so read `web/node_modules/next/dist/docs/` before using unfamiliar APIs.
- CSV columns: `id, author, created_at, text, url, matched_keyword, kind, matched_terms, safe` (older runs lack the last three).

## Common commands

```bash
./install.sh                                  # uv sync, uv tool install -e ./cli, pnpm install + build
uv run --project cli cleantwit --help
uv run --project cli ruff check && uv run --project cli ruff format
uv run --project cli pytest
uv run --project cli cleantwit doctor --selectors   # live check that X's markup is still readable
pnpm -C web dev                                # UI dev server (spawns the CLI through uv)
pnpm -C web lint && pnpm -C web exec tsc --noEmit && pnpm -C web build
python3 scripts/demo_data.py .demo-home        # fake runs for UI work and screenshots
```

`.claude/launch.json` has `cleantwit-ui` (real data) and `cleantwit-ui-demo` (`CLEANTWIT_HOME=.demo-home`) for the preview browser.

Env vars: `CLEANTWIT_HOME` (default `~/.cleantwit`), `CLEANTWIT_CHROME` (browser binary), `CLEANTWIT_PYTHON` (set by `cleantwit ui` for the web bridge), `CLEANTWIT_WEB` (web folder for `cleantwit ui`).

## Personal data

Never commit `*.csv`, `keywords.txt`, `.demo-home/` or anything from `~/.cleantwit/`. They're gitignored, and `.claude/hooks/guard-personal-data.sh` (PreToolUse on Bash) blocks git add/commit that would stage them. Never test against the maintainer's real account data.

## Spec-driven development

- Specs: `specs/README.md` explains the layout, flow, numbering and statuses. No feature code before its spec is `approved`.
- Skills: `new-feature` (spec → CLI → bridge → UI), `commit` (microcommits), `codebase-sync` (refresh CLAUDE.md, specs and skills, then `.claude/hooks/sync-state.sh record`).
- Rules: `.claude/rules/commits.md` (conventional commits), `python.md`, `web.md`.

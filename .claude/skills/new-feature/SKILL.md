---
name: new-feature
description: Spec-first recipe for adding a feature to cleantwit (CLI command, flag, preset, web page or flow). Use when the user asks for a new feature. Starts from specs/, then builds CLI first and web second, following CLAUDE.md.
---

# New feature (spec-driven)

## 1. Spec before code

- **Pick the targets**: `cli`, `web`, or both. If unclear, ask.
- **Find or write the spec.**
  - Look in `specs/features/`.
  - If there's none, copy `specs/templates/feature.md` there as `NNNN-<kebab-name>.md`. Numbers are global (see `specs/README.md`).
  - Fill it in with the user and set `status: draft`.
- **Check it** against `specs/constraints.md` (read-only, local-only, no personal data in the repo) and `specs/product.md`. Raise conflicts as Open questions.
- **Wait for approval.** Write no code until the user approves and the spec is at `status: approved`. Then commit the spec: `docs(specs): add NNNN-<name> spec`.
- **Start**: set `status: in-progress` when you begin.

## 2. Decide where the code goes

| The code is… | Put it in |
|---|---|
| scraping, DOM selectors, scroll loop | `cli/src/cleantwit/scraper.py` |
| Chrome launch / detection / login check | `cli/src/cleantwit/chrome.py` |
| run folders, run metadata | `cli/src/cleantwit/runs.py` |
| word lists | `cli/src/cleantwit/wordlists/<lang>.json` (+ query building in `presets.py` and `web/src/lib/queries.ts`) |
| a CLI command or flag | `cli/src/cleantwit/__main__.py` (`build_parser` + `cmd_*`) |
| a new NDJSON event | emit in the CLI, add to `RunEvent` in `web/src/lib/types.ts` |
| anything that spawns the CLI | `web/src/lib/*.server.ts`, exposed via `web/src/app/api/**/route.ts` |
| a page | `web/src/app/<page>/page.tsx`, add it to `STEPS` in `components/site-header.tsx` if it's a step |

## 3. Build in microcommits (see the `commit` skill)

1. **CLI**: logic and a `--json` output if the web needs it. Add pytest tests for pure helpers.
2. **Bridge**: route handler(s) calling the CLI.
3. **UI**: shadcn components, theme tokens, `data-reveal` for entrances.
4. **Verify**:
   - `uv run --project cli ruff check` and `uv run --project cli pytest`
   - `pnpm -C web lint`, `pnpm -C web exec tsc --noEmit`, `pnpm -C web build`
   - Run the UI with demo data (`python3 scripts/demo_data.py .demo-home`, then the `cleantwit-ui-demo` launch config) and click through the change.
   - Anything that needs a live x.com session: write the manual check in the spec's Implementation notes.

## 4. Close the loop

Run `codebase-sync`: tick the criteria, set `status: implemented`, and update CLAUDE.md.

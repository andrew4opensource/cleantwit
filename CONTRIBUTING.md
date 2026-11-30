# Contributing to cleantwit

Thanks for helping. cleantwit is small on purpose: a Python CLI that does the work, and a local web UI on top of it.

## Ground rules

- **Read-only.** No code path may post, like, delete or change anything on X. A delete feature needs a spec and an ADR first (see `specs/constraints.md`).
- **Local-only.** No telemetry, analytics or remote services.
- **No personal data in the repo.** Never commit scraped CSVs, `keywords.txt` or anything from `~/.cleantwit/`. Use `scripts/demo_data.py` for fake data.

## Dev setup

```bash
./install.sh                         # or step by step:
uv sync --project cli
pnpm -C web install
```

Run things:

```bash
uv run --project cli cleantwit --help
pnpm -C web dev                       # UI on :3000, spawns the CLI through uv
python3 scripts/demo_data.py .demo-home && CLEANTWIT_HOME="$PWD/.demo-home" pnpm -C web dev   # UI with fake runs
```

Checks (CI runs the same):

```bash
uv run --project cli ruff check
uv run --project cli ruff format --check
uv run --project cli pytest
pnpm -C web lint
pnpm -C web exec tsc --noEmit
pnpm -C web build
```

Anything that needs a live, logged-in x.com session can't run in CI. Describe how you checked it manually in the PR.

## Spec-first workflow

Features start as a spec in `specs/features/` (copy `specs/templates/feature.md`). Open a PR or issue with the spec first. Once a maintainer marks it `approved`, build it. Architectural choices get an ADR in `specs/decisions/`. See `specs/README.md`.

Small fixes, preset additions and docs don't need a spec.

## Adding a preset language

1. Copy `cli/src/cleantwit/wordlists/en.json` to `<language-code>.json`.
2. Set `language`, `label` and `note`, then translate the categories. Include common slang, abbreviations and misspellings people actually type.
   - Slur categories are for words used *as* slurs. Neutral identity, religion or ethnicity words that may appear in heated tweets go in the sensitive-topics category instead, never alongside slurs.
3. Run `uv run --project cli pytest` and `cleantwit presets` to check it loads.

## Commits

Conventional commits, lowercase, imperative, ≤ 72 chars: `feat(cli): add --resume flag`, `fix(scraper): handle missing time element`. Scopes: `cli`, `web`, `scraper`, `presets`, `runs`, `install`, `specs`, `claude`. One logical change per commit. Full rules: `.claude/rules/commits.md`.

## Working with Claude Code

The repo ships an agent kit: `CLAUDE.md`, rules in `.claude/rules/`, skills (`new-feature`, `commit`, `codebase-sync`) and a hook that blocks committing personal data. It follows the same workflow described here.

## When X changes its markup

Scraping depends on X's DOM. If searches return nothing, or rows come back without text, check `EXTRACT_JS` in `cli/src/cleantwit/scraper.py` against the current x.com search page. It reads top-level `article` elements (quoted tweets are nested ones), the tweet's own `/user/status/ID` link and its first `div[lang]`. Dates come from the tweet id, so they don't depend on markup. Open an issue with what changed.

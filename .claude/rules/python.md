# Python (cli/)

- Python ≥ 3.10, src layout: `cli/src/cleantwit/`. Run everything through uv: `uv run --project cli ...`.
- `ruff` is the linter and formatter (line length 100). Run `ruff check` and `ruff format` before committing.
- Only runtime dependency is `playwright`. Import it lazily inside functions that need a browser so `--help`, `presets` and `runs` stay fast and testable.
- Pure helpers (parsing, query building, run folders) get pytest tests in `cli/tests/`. Don't write tests that need a live browser or x.com.
- Paths under the user's home go through `paths.py` so `CLEANTWIT_HOME` keeps working.
- `search --json` output is a contract with the web UI (ADR 0002). Add event fields freely; renaming or removing one is a breaking change that also updates `web/src/lib/types.ts`.
- DOM selectors live only in `scraper.py` (`EXTRACT_JS`). If X changes markup, fix them there. Never take the date from the DOM: decode it from the tweet id.

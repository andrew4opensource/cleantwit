# Glossary

| Term | Meaning | In code |
|---|---|---|
| Query | One X search string, same syntax as the x.com search box | `keywords`, `queries` |
| Keywords file | Text file with one query per line, `#` for comments | `load_keywords`, `keywords.txt` |
| Preset | A language's set of word-list categories | `presets.py`, `wordlists/*.json` |
| Category | A named word list inside a preset (e.g. `en:profanity`) | `Category` |
| Run | One execution of `cleantwit search`, saved under `~/.cleantwit/runs/<id>/` | `runs.py`, `RunMeta` |
| Debug Chrome | Chrome started with `--remote-debugging-port=9222` and the cleantwit profile | `chrome.py` |
| CDP | Chrome DevTools Protocol, how Playwright attaches to the debug Chrome during a search, and how `doctor` reads cookies without attaching | `connect_over_cdp`, `cdp.py` |
| Stall | A scroll that found no new tweets; 6 in a row ends a query | `MAX_STALLS` |
| Event | One NDJSON line from `search --json` (`run_start`, `query_start`, `progress`, `query_done`, `interrupted`, `error`, `done`) | `RunEvent` |
| Bridge | The Next.js route handlers that spawn the CLI | `cli.server.ts`, `run-manager.server.ts` |

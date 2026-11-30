<div align="center">

# cleantwit

**Find the tweets you'd regret, before someone else does.**

cleantwit searches your own X history through the Chrome you're logged into and hands you a clean, reviewable list of tweets worth deleting.
Local. Read-only by default. No passwords, no API keys, no servers.

[![License: MIT](https://img.shields.io/badge/license-MIT-6ee7b7.svg)](LICENSE)
![Python 3.10+](https://img.shields.io/badge/python-3.10%2B-3776ab.svg)
![Node 20+](https://img.shields.io/badge/node-20%2B-5fa04e.svg)
![macOS | Linux | Windows](https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-lightgrey.svg)

[![Watch the 60-second cleantwit video](docs/screenshots/promo.jpg)](docs/cleantwit-promo.mp4)

![cleantwit home](docs/screenshots/home.jpg)

</div>

<!-- TODO: record a short demo GIF (setup → queries → run → results) and save it as docs/demo.gif -->

## Why

Years of posting leave tweets that don't represent you anymore: profanity, slurs you'd never say now, 2 a.m. drunk posts, complaints about your boss. X has no way to search your history for "things I'd want gone", and most cleanup services want your password or API access.

cleantwit runs on your machine and uses your own browser session. It reads by default. You review every tweet, and deletion only happens for tweets you marked, after a dry run and a typed confirmation.

## Features

- **Word-list presets** in English and Bahasa Indonesia: profanity, insults, sensitive topics, drinking, oversharing. Tick categories, add your own words, set a date range.
- **Raw X search** for anything else: `from:you "exact phrase"`, `until:2018-01-01`, and so on.
- **Live progress** while it scrolls each search, with Stop that keeps what it found so far.
- **Resume**: runs are checkpointed after every query. A stopped or crashed run continues where it left off (`search --resume`, or the Resume button).
- **Import your X archive** (`tweets.js`, `like.js`, the zip or the folder) to search very old tweets without scraping.
- **Fewer false positives**: whole-word matching, a "why matched" list on each tweet, harmless phrases like "not racist" filtered out (and shown as "likely safe" if you want them), and a Keep / Remove decision per tweet that is remembered across runs.
- **Tweet types**: include or exclude replies, quote tweets and retweets.
- **Reviewed delete** (off until you ask): delete only the tweets you marked Remove, with a dry run, typed confirmation, rate limiting and a log of every attempt.
- **Selector health check**: `cleantwit doctor --selectors` tells you when an X redesign breaks scraping, and which part broke.
- **Results viewer**: matched words in bold, search, sort, filter by query, decision and type, export the rows you pick to CSV, delete old runs.
- **Every run is saved** in `~/.cleantwit/runs/` so you can come back to it.
- **CLI first**: everything the UI does is a `cleantwit` command with JSON output.

| Build queries | Review results |
|---|---|
| ![Queries](docs/screenshots/queries.jpg) | ![Results](docs/screenshots/results.jpg) |

## How it works

```
┌────────────────────────────┐                ┌───────────────┐              ┌─────────────────┐
│ Chrome (cleantwit profile) │ ◄────────────► │ cleantwit CLI │ ◄─────────── │ local web UI    │
│ logged into x.com          │   Playwright   │ (Python)      │    spawn     │ (Next.js :4177) │
└────────────────────────────┘                └───────────────┘              └─────────────────┘
                                                      ▼
                                          ~/.cleantwit/runs/*.csv
```

cleantwit starts Chrome with remote debugging and its **own profile** (`~/.cleantwit/chrome-profile`), so your everyday browser is untouched. You log into x.com there once. The CLI attaches with Playwright, runs each search on x.com, scrolls until results stop coming, and records each tweet's id, author, date, text and link.

## Install

Requirements: Google Chrome (or Chromium, Brave, or Edge on Windows). Node.js 20+ only for the web UI.

**Just the CLI, from PyPI:**

```bash
pipx install cleantwit     # or: uv tool install cleantwit
cleantwit chrome
cleantwit search -q 'from:you (drunk OR hungover)'
```

The web UI is not in the PyPI package yet (see [ADR 0005](specs/decisions/0005-pypi-ships-cli-first.md)); use the checkout below for it.

**CLI and web UI, from a checkout.** [uv](https://docs.astral.sh/uv/) is installed for you if missing:

```bash
git clone https://github.com/<your-username>/cleantwit.git
cd cleantwit
./install.sh
```

The installer syncs the Python package, puts a `cleantwit` command on your PATH (`uv tool install -e ./cli`), and builds the web UI. Use `./install.sh --cli-only` to skip Node.js.

**Windows**, in PowerShell:

```powershell
git clone https://github.com/<your-username>/cleantwit.git
cd cleantwit
.\install.ps1          # add -CliOnly to skip Node.js
```

cleantwit finds Chrome or Edge. If neither is found, set `CLEANTWIT_CHROME` to the browser's `.exe`. Windows can't send the polite stop signal, so **Stop** ends the run abruptly, but results are checkpointed after every query and **Resume** picks up from there.

## Quick start

```bash
cleantwit ui
```

This opens `http://127.0.0.1:4177` and walks you through it:

1. **Setup**: launch the cleantwit Chrome and log into x.com in it (once).
2. **Queries**: enter your handle, tick word lists, add words or raw queries.
3. **Run**: watch it search. Keep the Chrome window open.
4. **Results**: mark each tweet Keep or Remove, export a CSV, or delete the ones you marked.

Already have your X archive? Use the **Import** page and skip steps 1 to 3.

## CLI

```bash
cleantwit chrome                     # start Chrome with remote debugging + its own profile
cleantwit doctor                     # check Chrome, debug port and x.com login
cleantwit presets                    # list word lists
cleantwit presets --handle you --language en --category profanity   # print the queries
cleantwit search -q 'from:you (drunk OR hungover)' -q 'from:you until:2016-01-01'
cleantwit search -k keywords.txt -o mine.csv --max-tweets 500 --live
cleantwit runs                       # list saved runs
cleantwit search -q 'from:you rant' --exclude replies --include retweets
cleantwit search --resume 20261130-081500     # continue an interrupted run
cleantwit import ~/Downloads/twitter-archive.zip -q 'from:you (drunk OR hungover)'
cleantwit import ./data/like.js --likes -q 'rant'
cleantwit doctor --selectors         # also check the scraper against a live search
cleantwit review --mark 1234567890:remove   # keep / remove decisions
cleantwit delete 20261130-081500             # dry run: lists what would go
cleantwit delete 20261130-081500 --execute   # type "delete N" to confirm
cleantwit runs 20261130-081500       # show one
cleantwit runs 20261130-081500 --delete   # delete one run folder (or --delete-all)
cleantwit ui                         # start the web UI
```

| `search` flag | Default | Description |
|---|---|---|
| `-q, --query` | | Search query, repeatable |
| `-k, --keywords` | `./keywords.txt` if present | File with one query per line (`#` comments) |
| `--stdin` | off | Read queries from stdin |
| `-o, --out` | | Also write results to this CSV |
| `--max-tweets` | `3000` | Stop after this many tweets in total |
| `--live` | off | Use the Latest tab instead of Top |
| `--json` | off | Print NDJSON progress events |

Start from [`keywords.example.txt`](keywords.example.txt). Output columns: `id, author, created_at, text, url, matched_keyword, kind, matched_terms, safe`. Tweets matched by several queries are kept once.

## Deleting tweets

Deleting is a separate step and never happens by accident:

1. In Results, tick the tweets you want gone and press **Delete N**, or press **Remove** on a single tweet. Every deletion opens a confirmation dialog. Only tweets you picked are ever deleted.
2. On the command line, `cleantwit delete RUN_ID --id TWEET_ID` (or the tweets marked with `cleantwit review --mark ID:remove`) is a **dry run**. It lists what would be deleted and touches nothing.
3. `--execute` asks you to type `delete N`. In the UI the typed confirmation and a block-risk warning appear when you delete more than 5 tweets at once. It pauses 6 to 15 seconds between tweets, does at most 50 per session (`--limit`), and stops after 3 failures in a row.
4. Every attempt, with the full tweet text, is appended to `~/.cleantwit/delete-log.ndjson`. Tweets already deleted are skipped on re-runs.

It acts only on tweets X offers a Delete option for, which are your own. Deleting is permanent. Automated deletion can break X's terms; start with a small batch. The delete click path can't be tested without a live account, so confirm it on a throwaway tweet first. See [ADR 0003](specs/decisions/0003-reviewed-delete-flow.md).

Likes can be reviewed (from the archive) but not removed: X offers no safe bulk unlike.

## Presets

Word lists live in [`cli/src/cleantwit/wordlists/`](cli/src/cleantwit/wordlists), one JSON file per language. Adding a language is a great first contribution. See [CONTRIBUTING.md](CONTRIBUTING.md).

> **Content note:** the word lists contain profanity. They exist only so cleantwit can *find* that content in your own tweets. Listing a word is not an endorsement, and not a judgement of the people it refers to.
>
> Words that often show up in heated tweets (for example `racist`) live in a **Sensitive topics** category. Expect it to flag ordinary tweets too, though phrases like "not racist" are filtered out (`cli/src/cleantwit/safe_phrases.json`, or `--safe-phrase`). Nothing is selected by default.

## Privacy

- Everything runs on your computer. There is no cleantwit server, telemetry or analytics.
- cleantwit never sees your password. It uses the session in its own Chrome profile.
- Results, saved queries and the Chrome profile live in `~/.cleantwit/` (override with `CLEANTWIT_HOME`). Delete that folder to remove everything.
- The web UI listens on `127.0.0.1` only.

## Disclaimer

cleantwit is an independent open-source project and is **not affiliated with, endorsed by, or sponsored by X Corp**. It automates a browser you control to read pages you can already see. Automated browsing may conflict with X's Terms of Service; use it on your own account, at a gentle pace, and at your own risk. It reads the x.com page structure, so an X redesign can break it until the selectors are updated.

cleantwit is **read-only by default**. It never posts, likes or follows. It deletes only through the reviewed delete flow above, only the tweets you marked.

## Contributing

Issues and PRs are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for dev setup, the spec-first workflow and commit conventions.

## License

[MIT](LICENSE) © 2026 Andrew Devito Aryo

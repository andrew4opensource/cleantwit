<div align="center">

# cleantwit

**Find the tweets you'd regret, before someone else does.**

cleantwit searches your own X history through the Chrome you're logged into and hands you a clean, reviewable list of tweets worth deleting.
Local. Read-only. No passwords, no API keys, no servers.

[![License: MIT](https://img.shields.io/badge/license-MIT-6ee7b7.svg)](LICENSE)
![Python 3.10+](https://img.shields.io/badge/python-3.10%2B-3776ab.svg)
![Node 20+](https://img.shields.io/badge/node-20%2B-5fa04e.svg)
![macOS | Linux](https://img.shields.io/badge/platform-macOS%20%7C%20Linux-lightgrey.svg)

![cleantwit home](docs/screenshots/home.jpg)

</div>

<!-- TODO: record a short demo GIF (setup → queries → run → results) and save it as docs/demo.gif -->

## Why

Years of posting leave tweets that don't represent you anymore: profanity, slurs you'd never say now, 2 a.m. drunk posts, complaints about your boss. X has no way to search your history for "things I'd want gone", and most cleanup services want your password or API access.

cleantwit runs on your machine and uses your own browser session. It only reads. You decide what to delete.

## Features

- **Word-list presets** in English and Bahasa Indonesia: profanity, insults, slurs, sensitive topics, NSFW, drinking, oversharing. Tick categories, add your own words, set a date range.
- **Raw X search** for anything else: `from:you "exact phrase"`, `until:2018-01-01`, and so on.
- **Live progress** while it scrolls each search, with Stop that keeps what it found so far.
- **Results viewer**: matched words in bold, search, sort, filter by query, open each tweet on X, export the rows you pick to CSV, delete old runs.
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

Requirements: macOS or Linux, Google Chrome (or Chromium/Brave), Node.js 20+ for the web UI. [uv](https://docs.astral.sh/uv/) is installed for you if missing.

```bash
git clone https://github.com/<your-username>/cleantwit.git
cd cleantwit
./install.sh
```

The installer syncs the Python package, puts a `cleantwit` command on your PATH (`uv tool install -e ./cli`), and builds the web UI. Use `./install.sh --cli-only` to skip Node.js.

<details>
<summary>Windows (best effort)</summary>

```powershell
# in the repo folder, with uv, Node 20+ and pnpm installed
uv tool install --editable .\cli
pnpm -C web install
pnpm -C web build
cleantwit ui
```

If Chrome isn't found, set `CLEANTWIT_CHROME` to the full path of `chrome.exe`.
</details>

## Quick start

```bash
cleantwit ui
```

This opens `http://127.0.0.1:4177` and walks you through it:

1. **Setup**: launch the cleantwit Chrome and log into x.com in it (once).
2. **Queries**: enter your handle, tick word lists, add words or raw queries.
3. **Run**: watch it search. Keep the Chrome window open.
4. **Results**: review, open tweets on X to delete them, export a CSV.

## CLI

```bash
cleantwit chrome                     # start Chrome with remote debugging + its own profile
cleantwit doctor                     # check Chrome, debug port and x.com login
cleantwit presets                    # list word lists
cleantwit presets --handle you --language en --category profanity   # print the queries
cleantwit search -q 'from:you (drunk OR hungover)' -q 'from:you until:2016-01-01'
cleantwit search -k keywords.txt -o mine.csv --max-tweets 500 --live
cleantwit runs                       # list saved runs
cleantwit runs 20261130-081500       # show one
cleantwit runs 20261130-081500 --delete   # delete one run (or --delete-all)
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

Start from [`keywords.example.txt`](keywords.example.txt). Output columns: `id, author, created_at, text, url, matched_keyword`. Tweets matched by several queries are kept once.

## Presets

Word lists live in [`cli/src/cleantwit/wordlists/`](cli/src/cleantwit/wordlists), one JSON file per language. Adding a language is a great first contribution. See [CONTRIBUTING.md](CONTRIBUTING.md).

> **Content note:** the word lists contain profanity, slurs and explicit terms. They exist only so cleantwit can *find* that content in your own tweets. Listing a word is not an endorsement, and not a judgement of the people it refers to.
>
> Neutral words that often show up in heated tweets (for example `gay` or `racist`) are kept apart in a **Sensitive topics** category, so they're never lumped in with slurs. Expect it to flag ordinary tweets too. Nothing is selected by default.

## Privacy

- Everything runs on your computer. There is no cleantwit server, telemetry or analytics.
- cleantwit never sees your password. It uses the session in its own Chrome profile.
- Results, saved queries and the Chrome profile live in `~/.cleantwit/` (override with `CLEANTWIT_HOME`). Delete that folder to remove everything.
- The web UI listens on `127.0.0.1` only.

## Disclaimer

cleantwit is an independent open-source project and is **not affiliated with, endorsed by, or sponsored by X Corp**. It automates a browser you control to read pages you can already see. Automated browsing may conflict with X's Terms of Service; use it on your own account, at a gentle pace, and at your own risk. It reads the x.com page structure, so an X redesign can break it until the selectors are updated.

cleantwit is **read-only** today. It never posts, likes, follows or deletes. A reviewed delete flow is on the [roadmap](specs/roadmap.md).

## Contributing

Issues and PRs are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for dev setup, the spec-first workflow and commit conventions.

## License

[MIT](LICENSE) © 2026 Andrew Devito Aryo

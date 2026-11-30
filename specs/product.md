# Product

## One-liner

cleantwit finds the tweets you'd regret, by searching your own X history through the Chrome you're already logged into, and hands you a reviewable list.

## Problem

Years of posting leave old tweets that no longer represent you: profanity, slurs, drunk posts, work complaints, takes that aged badly. X has no good way to search your own history by "things I'd want gone", and third-party cleaners ask for your password or API access and run on someone else's server.

## Who it's for

- **The cautious poster**: job hunting, going public, or just growing up. Wants to find the bad stuff without handing their account to a service.
- **The developer**: comfortable with a terminal, wants a scriptable CLI and CSV output.

## What it does (v1)

- Runs X searches (`from:you (word OR word …)`) in a dedicated Chrome profile over the Chrome DevTools Protocol.
- Ships editable word-list presets in English and Bahasa Indonesia.
- Saves every run locally (`~/.cleantwit/runs/`) as CSV.
- A local web UI walks through setup, query building, live runs and reviewing results.

## Out of scope for v1

- Deleting, unliking or editing anything. cleantwit is read-only (see `roadmap.md`).
- Hosted or multi-user use. The web UI binds to localhost only.
- Scraping other people's accounts at scale.

## Targets

| Target | Folder | What ships |
|---|---|---|
| cli | `cli/` | `cleantwit` command: search, chrome, doctor, runs, presets, ui |
| web | `web/` | Next.js app started by `cleantwit ui`: Setup, Queries, Run, Results |

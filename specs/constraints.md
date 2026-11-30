# Constraints

Every change follows these. A spec that needs to break one adds an ADR first.

## Safety and privacy

- **Read-only.** No code path posts, likes, retweets, deletes, follows or changes account settings. A delete feature needs its own spec and ADR.
- **Local-only.** No telemetry, no analytics, no remote calls other than the user's own Chrome talking to x.com. The web server binds to `127.0.0.1`.
- **No credentials.** cleantwit never asks for or stores a password or token. It reuses the session in its dedicated Chrome profile.
- **Personal data stays out of the repo.** Runs, saved queries and the Chrome profile live in `~/.cleantwit/` (override with `CLEANTWIT_HOME`). `*.csv` and `keywords.txt` are gitignored, and a Claude hook blocks staging them.
- **Polite scraping.** Human-like random delays between scrolls and searches. No parallel tabs.

## Stack

- CLI: Python ≥ 3.10, managed with uv. Runtime dependency: `playwright` only (connect over CDP, no bundled browser download).
- Web: Next.js (App Router), TypeScript, Tailwind CSS v4, shadcn/ui (Base UI), GSAP. Package manager: pnpm.
- The web app never scrapes on its own. It shells out to the CLI and reads its NDJSON events (ADR 0002).
- New runtime dependencies need an ADR.

## Platforms

- macOS and Linux are supported. Windows is best-effort (manual install steps, Chrome path detection).

## UX

- Dark-first, one accent colour. Animations are subtle and respect `prefers-reduced-motion`.
- Every icon-only control has an accessible label.

## Quality gates

- `uv run --project cli ruff check` and `uv run --project cli pytest`
- `pnpm -C web lint`, `pnpm -C web exec tsc --noEmit`, `pnpm -C web build`
- CI runs all of the above on every PR.

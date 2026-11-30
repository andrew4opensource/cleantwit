# Commit convention

## Format

```
<type>(<optional-scope>)!?: <summary>

<optional body: why, not what>
```

- **type**: `feat` `fix` `refactor` `chore` `docs` `test` `style` `perf` `build` `ci` `revert`
- **scope**: optional, lowercase kebab-case: a target or area (`cli`, `web`, `scraper`, `presets`, `runs`, `install`, `specs`, `claude`)
- **`!`**: breaking change (CLI flag removed, NDJSON event or CSV column changed)
- **summary**: lowercase, imperative mood ("add", not "added"), no trailing period, whole subject ≤ 72 chars

## Never

- No `--no-verify`.
- No commits that mix unrelated concerns.
- Never stage the user's unrelated uncommitted edits; stage only the files for the step.
- Never stage scraped data: `*.csv`, `keywords.txt`, anything from `~/.cleantwit/` or `.demo-home/`.

## Microcommits

One commit = one logical change that passes its checks on its own. Split by concern, not by file count.

Good sequence for a new feature:

```
docs(specs): add 0004-resume-runs spec
feat(runs): record last finished query in run.json
feat(cli): add search --resume flag
feat(web): add resume button to run page
docs: sync claude.md and spec status
```

Bad: `feat: resume + refactor + fixes`, `feat: WIP`.

Before each code commit, run the checks for the target you touched (see CLAUDE.md Commands). Docs-only commits skip them.

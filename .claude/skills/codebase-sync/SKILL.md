---
name: codebase-sync
description: Keep the agent's knowledge of this codebase current. Run after any change to cli/, web/src/, install.sh or scripts/. Updates CLAUDE.md, feature spec status and skills, then records a new sync baseline.
---

# Codebase sync

`.claude/hooks/sync-state.sh in-sync` compares a fingerprint of the watched files (`cli/src`, `cli/pyproject.toml`, `web/src`, `web/package.json`, `install.sh`, `scripts`) with the one recorded in `.claude/sync-state`.
The fingerprint is a git tree hash of the files' *contents*, including uncommitted and untracked files. Squash merges and rebases rewrite commit SHAs but not contents, so the baseline stays valid after a PR is squashed.

This skill reviews what changed since the last baseline and makes the repo's own docs and skills match the code.

## 0. Commit code first

Code changes must already be committed as microcommits (see the `commit` skill). Sync commits are `docs:` or `chore(claude):` only, and never contain source.

## 1. Collect the delta

```bash
base="$(git log -1 --format=%H -- .claude/sync-state)"   # last commit that recorded a baseline
.claude/hooks/sync-state.sh changed                        # watched files changed since then, plus untracked ones
git log --oneline "$base"..HEAD
git diff "$base" -- cli/src cli/pyproject.toml web/src web/package.json install.sh scripts
```

If no commit has touched `.claude/sync-state` yet, treat the whole tree as new: read `CLAUDE.md`, `cli/src/cleantwit/`, and `web/src/`.

## 2. Update only what the delta made stale

| Target | Update when | How |
|---|---|---|
| `CLAUDE.md` | commands, folders, CLI flags, API routes, env vars or dependencies changed, or you hit a non-obvious gotcha | Edit the relevant section. Keep it a map, not a history. |
| `README.md` | user-facing commands, flags or install steps changed | Update Install / Usage / CLI reference. |
| `specs/features/*.md` | an acceptance criterion is now met, or scope moved | Tick `- [x]`, set `status:`, add an Implementation notes bullet. Never rewrite requirements to match the code. If they diverged, add an Open question and tell the user. |
| `specs/constraints.md`, `specs/decisions/` | a new rule or architectural choice was made | Write an ADR from `specs/templates/adr.md`, then update the constraints. |
| `specs/glossary.md` | a new domain term appeared | Edit in place. |
| `.claude/rules/*`, `.claude/skills/*` | the same multi-step pattern was done twice, or a step is now wrong | Fix the existing file first. Keep each skill under ~80 lines. |

Don't touch anything the delta didn't make stale. No speculative docs.

## 3. Record the baseline and commit

```bash
.claude/hooks/sync-state.sh record
```

Commit as separate microcommits, for example:

```
docs: sync claude.md with resume flag
docs(specs): mark 0004-resume-runs as implemented
chore(claude): record codebase sync baseline
```

`sync-state` goes in the last commit. Never hand-edit it: run `record`, and run it again if source changes afterwards.

## 4. Report

Tell the user in two or three lines what you updated and anything that needs their decision.

---
id: NNNN                 # global across the repo, see specs/README.md
title: TODO feature name
status: draft            # draft | approved | in-progress | implemented | deprecated
owner: TODO
targets: []              # cli | web
created: YYYY-MM-DD
updated: YYYY-MM-DD
related: []              # other spec ids, ADRs
---

# NNNN: TODO feature name

## Summary

One paragraph: what it is and why now. Link to the product goal it serves.

## User stories

- As a **TODO persona**, I want to …, so that …

## Acceptance criteria

Each one is testable and maps to at least one test (name the test when implemented).
Behaviour that needs a live x.com session gets a written manual check instead.

- [ ] **AC1**: Given …, when …, then …
- [ ] **AC2**: Given …, when …, then …

## UX

CLI: commands, flags, output (human and `--json` NDJSON events).

Web:

| State | What the user sees |
|---|---|
| Empty | |
| Loading | |
| Content | |
| Error | |

Accessibility notes: keyboard order and focus, labels for icon-only controls, contrast on the dark theme, `prefers-reduced-motion` for any GSAP animation.

## Data

New or changed files under `~/.cleantwit/`, CSV columns, NDJSON event types, API routes. Write "none" if none.

## Constraints check

- [ ] Fits `specs/constraints.md` (read-only, local-only, no personal data in the repo)
- [ ] No new dependency, or an ADR is linked

## Out of scope

-

## Open questions

-

## Implementation notes

Filled during and after build by the `codebase-sync` skill: main modules, files, tests.

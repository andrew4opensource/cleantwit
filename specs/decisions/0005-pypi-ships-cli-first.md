---
id: 0005
title: The PyPI package ships the CLI; the web UI stays in the repo for now
status: accepted
date: 2026-11-30
---

# 0005: The PyPI package ships the CLI; the web UI stays in the repo for now

## Context

Users expect `pipx install cleantwit`. The web UI is a Next.js app that needs Node and a build step, and it is the larger half of the product.

## Options considered

1. **Bundle a Next.js standalone build in the wheel.** One install, but a large wheel, a Node requirement at runtime and a build step in release CI.
2. **Publish the CLI only** and make `cleantwit ui` explain how to get the UI.
3. **Rewrite the UI as static files served by Python.** Large rewrite.

## Decision

Option 2 for the first release. Everything works from the terminal after `pipx install cleantwit`: `chrome`, `doctor`, `search`, `import`, `delete`, `runs`. `cleantwit ui` keeps working from a git checkout and otherwise prints the clone and install steps. Releases are built and published from a tag by GitHub Actions using PyPI trusted publishing (no stored token). Bundling the UI is a follow-up.

## Consequences

- Positive: discoverable on PyPI, small, no new runtime dependency.
- Negative: people who want the UI still clone the repo.
- Follow-ups: spec 0011.

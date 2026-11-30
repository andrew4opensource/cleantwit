---
id: 0011
title: Distribution: PyPI, Windows, demo
status: in-progress
owner: Andrew Devito Aryo
targets: [cli]
created: 2026-11-30
updated: 2026-11-30
related: [ADR 0005]
---

# 0011: Distribution: PyPI, Windows, demo

## Summary

Make cleantwit installable with `pipx install cleantwit`, give Windows a real path (PowerShell installer, Windows-safe stop, Chrome detection incl. Edge) and a demo asset.

## Acceptance criteria

- [x] **AC1**: `uv build` produces an sdist and wheel whose metadata lists Windows, macOS and Linux. (manual: `uv build`)
- [ ] **AC2**: A `v*` tag runs `.github/workflows/release.yml`, which builds and publishes through trusted publishing. (manual, needs PyPI setup)
- [x] **AC3**: Given Windows, then `find_chrome` also checks Edge and `launch` does not use `start_new_session`. (`test_windows_chrome_paths`, `test_launch_kwargs`)
- [ ] **AC4**: CI runs the CLI tests on Windows. (CI)
- [x] **AC5**: `cleantwit ui` outside a checkout prints the clone steps. (`test_ui_help_when_web_missing`)
- [x] **AC6**: README documents pipx, Windows and the demo. (manual)

## UX

`install.ps1` for Windows, README sections, release workflow.

## Data

none

## Constraints check

- [x] Fits `specs/constraints.md`
- [x] No new dependency

## Out of scope

- Bundling the web UI in the wheel (ADR 0005); signing releases.

## Implementation notes

Filled by `codebase-sync` once built.

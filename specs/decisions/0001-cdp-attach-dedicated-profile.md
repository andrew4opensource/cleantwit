---
id: 0001
title: Attach over CDP to a dedicated Chrome profile
status: accepted
date: 2026-11-30
---

# 0001: Attach over CDP to a dedicated Chrome profile

## Context

cleantwit must search as the logged-in user without asking for credentials or using the paid X API. The original script attached to the user's main Chrome profile, which meant closing every Chrome window first. Recent Chrome versions also refuse remote debugging on the default profile.

## Options considered

1. **Main profile over CDP**: no extra login; disruptive, and blocked by newer Chrome.
2. **Dedicated profile over CDP** (`--user-data-dir=~/.cleantwit/chrome-profile`): one-time login, doesn't touch normal browsing.
3. **Playwright-launched headless browser**: needs a login flow and a browser download, and is more likely to trip bot detection.
4. **X API**: paid, rate-limited, needs app credentials.

## Decision

We will launch Chrome with `--remote-debugging-port=9222` and a dedicated profile, and attach with Playwright `connect_over_cdp`.

## Consequences

- Positive: no credentials handled; session persists; no Playwright browser download.
- Negative: users log in once more; port 9222 must be free.
- Follow-ups: `cleantwit chrome`, `doctor`, Setup page.

#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
ok() { printf '  \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*"; }
fail() { printf '  \033[31m✗\033[0m %s\n' "$*"; exit 1; }

SKIP_WEB=0
for arg in "$@"; do
  case "$arg" in
    --cli-only) SKIP_WEB=1 ;;
    -h|--help)
      echo "Usage: ./install.sh [--cli-only]"
      echo "  --cli-only  skip the web UI (Node.js not required)"
      exit 0 ;;
  esac
done

bold "cleantwit installer"

bold "1. Python tooling (uv)"
if ! command -v uv >/dev/null 2>&1; then
  warn "uv is not installed. It manages Python and cleantwit's dependencies."
  read -r -p "  Install uv now from https://astral.sh/uv? [y/N] " reply
  if [[ "$reply" =~ ^[Yy]$ ]]; then
    curl -LsSf https://astral.sh/uv/install.sh | sh
    export PATH="$HOME/.local/bin:$PATH"
  else
    fail "uv is required. See https://docs.astral.sh/uv/getting-started/installation/"
  fi
fi
ok "uv $(uv --version | awk '{print $2}')"

bold "2. cleantwit CLI"
uv sync --project cli --quiet
# Editable install keeps `cleantwit ui` pointed at this checkout's web/ folder.
uv tool install --editable ./cli --force --quiet
ok "installed the cleantwit command ($(command -v cleantwit || echo "$HOME/.local/bin/cleantwit"))"
if ! command -v cleantwit >/dev/null 2>&1; then
  warn "cleantwit isn't on your PATH yet. Run: uv tool update-shell, then open a new terminal."
fi

if [[ "$SKIP_WEB" -eq 0 ]]; then
  bold "3. Web UI (Node.js + pnpm)"
  if ! command -v node >/dev/null 2>&1; then
    fail "Node.js 20+ is required for the web UI. Install it from https://nodejs.org or rerun with --cli-only."
  fi
  NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
  [[ "$NODE_MAJOR" -ge 20 ]] || fail "Node.js 20+ is required (found $(node -v))."
  ok "node $(node -v)"

  if ! command -v pnpm >/dev/null 2>&1; then
    if command -v corepack >/dev/null 2>&1; then
      corepack enable pnpm
    else
      npm install -g pnpm
    fi
  fi
  ok "pnpm $(pnpm -v)"

  pnpm -C web install --frozen-lockfile --silent
  pnpm -C web build >/dev/null
  ok "built the web UI"
fi

bold "4. Chrome"
CHROME="$(uv run --project cli --quiet python -c 'from cleantwit.chrome import find_chrome; print(find_chrome() or "")')"
if [[ -n "$CHROME" ]]; then
  ok "found $CHROME"
else
  warn "Chrome not found. Install Google Chrome, or set CLEANTWIT_CHROME to a Chromium-based browser."
fi

echo
bold "Done. Next steps:"
if [[ "$SKIP_WEB" -eq 0 ]]; then
  echo "  cleantwit ui        open the web UI (it walks you through the rest)"
fi
echo "  cleantwit chrome    start Chrome with remote debugging, then log into x.com"
echo "  cleantwit doctor    check everything is connected"
echo "  cleantwit search -q 'from:yourhandle (word1 OR word2)'"

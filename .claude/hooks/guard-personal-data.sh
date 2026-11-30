#!/usr/bin/env bash
# PreToolUse hook (Bash): refuse git add/commit that would put scraped tweets or personal
# queries into history. Exit 2 blocks the tool call and shows stderr to the agent.
set -uo pipefail

cmd="$(python3 -c 'import json,sys; print(json.load(sys.stdin).get("tool_input",{}).get("command",""))' 2>/dev/null)"
[[ -z "$cmd" ]] && exit 0

if ! grep -qE '(^|[;&| (])git( -C [^ ]+)? (add|commit|stage)( |$)' <<<"$cmd"; then
  exit 0
fi

pattern='(\.csv([^a-zA-Z]|$)|(^|/| )keywords\.txt|\.demo-home|\.cleantwit/)'

block() {
  echo "Blocked by .claude/hooks/guard-personal-data.sh: $1" >&2
  echo "Scraped tweets (*.csv), keywords.txt, .demo-home/ and ~/.cleantwit/ are personal data and must never be committed." >&2
  exit 2
}

# Commit messages may mention these paths in prose; only unquoted words can be paths to stage.
unquoted="$(sed -E "s/\"[^\"]*\"//g; s/'[^']*'//g" <<<"$cmd")"
if grep -qE "$pattern" <<<"$unquoted"; then
  block "the command names a personal-data path."
fi

root="$(git rev-parse --show-toplevel 2>/dev/null)" || exit 0
cd "$root"

if grep -qE 'git( -C [^ ]+)? (add|stage) .*(-f|--force)( |$)' <<<"$cmd"; then
  hits="$(git status --porcelain --ignored 2>/dev/null | awk '{print $NF}' | grep -E "$pattern" || true)"
  [[ -n "$hits" ]] && block "a forced add would stage ignored personal data: $(tr '\n' ' ' <<<"$hits")"
fi

if grep -qE 'git( -C [^ ]+)? commit( |$)' <<<"$cmd"; then
  staged="$(git diff --cached --name-only 2>/dev/null | grep -E "$pattern" || true)"
  [[ -n "$staged" ]] && block "these staged files are personal data: $(tr '\n' ' ' <<<"$staged")"
fi

exit 0

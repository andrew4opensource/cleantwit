#!/usr/bin/env bash
# The baseline is a content fingerprint, not a commit SHA: squash merges and rebases rewrite
# commits, so a SHA recorded on a feature branch is unreachable from main afterwards.
# Written for macOS's stock bash 3.2 (no mapfile, no empty "${array[@]}" under set -u).
set -eo pipefail

root="$(git rev-parse --show-toplevel)"
cd "$root"

state_file=".claude/sync-state"
paths=()
for path in cli/src cli/pyproject.toml web/src web/package.json install.sh scripts; do
  [[ -e "$path" ]] && paths+=("$path")
done

if [[ ${#paths[@]} -eq 0 ]]; then
  echo "sync-state: none of the watched paths exist" >&2
  exit 2
fi

fingerprint() {
  local tmp tree
  tmp="$(mktemp -d)"
  if git rev-parse --verify -q HEAD >/dev/null; then
    GIT_INDEX_FILE="$tmp/index" git read-tree HEAD
  else
    GIT_INDEX_FILE="$tmp/index" git read-tree --empty
  fi
  GIT_INDEX_FILE="$tmp/index" git add -A -- "${paths[@]}"
  tree="$(GIT_INDEX_FILE="$tmp/index" git write-tree)"
  rm -rf "$tmp"
  git ls-tree "$tree" -- "${paths[@]}" | git hash-object --stdin
}

recorded() {
  tr -d '[:space:]' 2>/dev/null < "$state_file" || true
}

changed() {
  local base=""
  if git rev-parse --verify -q HEAD >/dev/null; then
    base="$(git log -1 --format=%H -- "$state_file")"
  fi
  {
    if [[ -n "$base" ]]; then
      git diff --name-only "$base" -- "${paths[@]}"
    else
      git ls-files -- "${paths[@]}"
    fi
    git ls-files --others --exclude-standard -- "${paths[@]}"
  } | sort -u
}

case "${1:-}" in
  fingerprint) fingerprint ;;
  recorded) recorded ;;
  in-sync) [[ "$(recorded)" == "$(fingerprint)" ]] ;;
  changed) changed ;;
  record) fingerprint > "$state_file" && cat "$state_file" ;;
  *)
    echo "usage: $0 fingerprint|recorded|in-sync|changed|record" >&2
    exit 2
    ;;
esac

#!/usr/bin/env bash
set -euo pipefail

# test-vale-commit-exit.sh - Test the exit code of vale-commit.
#
# A temp git repo gets one good and one bad commit. vale-commit must exit 0
# for the good commit and non-zero for the bad one.
#
# Usage: nix/vale/tests/test-vale-commit-exit.sh
# Exit code: 1 when an assertion fails, else 0.

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TOOL="${VALE_COMMIT_BIN:-$HERE/../../bin/vale-commit}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cd "$WORK"
git init -q
git config user.email t@example.com
git config user.name t
git config commit.gpgsign false

git commit -q --allow-empty -m "fix(auth): handle expired tokens

Users lost their session when a token expired. A silent refresh keeps them signed in."
good="$(git rev-parse HEAD)"
git commit -q --allow-empty -m "Fixed stuff."
bad="$(git rev-parse HEAD)"

FAIL=0
expect() {
  local want="$1" rev="$2" rc=0
  "$TOOL" "$rev" >/dev/null 2>&1 || rc=$?
  if { [ "$want" = zero ] && [ "$rc" -eq 0 ]; } || { [ "$want" = nonzero ] && [ "$rc" -ne 0 ] && [ "$rc" -ne 2 ]; }; then
    echo "PASS $want ($rc) $rev"
  else
    echo "FAIL expected $want, got $rc for $rev"; FAIL=1
  fi
}
expect zero "$good"
expect nonzero "$bad"
exit "$FAIL"

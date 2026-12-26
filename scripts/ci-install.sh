#!/usr/bin/env bash
# `bun install --frozen-lockfile` for CI, tried up to five times when a download failed: GitHub sometimes answers
# 5xx for our `github:` packages (5 of 12 asks on 2026-12-24), and one is enough to turn a whole PR red. Any other
# failure (a lockfile that moved) fails at once, as before.
#   bash scripts/ci-install.sh [--filter <workspace> ...]
set -uo pipefail
log=$(mktemp)
trap 'rm -f "$log"' EXIT
for wait in ${CI_INSTALL_WAITS:-10 20 40 60} last; do
  bun install --frozen-lockfile "$@" 2>&1 | tee "$log"
  code=${PIPESTATUS[0]}
  [ "$code" = 0 ] && exit 0
  { [ "$wait" = last ] || ! grep -qE 'failed to download|HTTP 5|ECONNRESET|ETIMEDOUT|ConnectionClosed' "$log"; } && exit "$code"
  echo "::warning::a package download failed; trying the install again in ${wait} s"
  sleep "$wait"
done

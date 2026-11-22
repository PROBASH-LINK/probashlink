#!/bin/bash
# Session helper: run repository node tests that need the local PostgreSQL 17 binaries (outside the Bash sandbox).
# Usage: pgtest.sh <log-name> <node --test args...>
SP="$(cd "$(dirname "$0")" && pwd)"
name="$1"; shift
export PROBASH_TEST_PG_BIN=/Users/miraj/.local/state/probashlink-five-agency-demo-20261120/node_modules/@embedded-postgres/darwin-arm64/native/bin
export PROBASH_TEST_PG_CLIENT=/Users/miraj/.local/state/probashlink-five-agency-demo-20261120/node_modules/pg/lib/index.js
cd /Users/miraj/probashlink || exit 2
log="$SP/$name.log"
rm -f "$SP/$name.done"
PROBE_EXTRA="${PROBE_EXTRA:-}" node --test "$@" > "$log" 2>&1
code=$?
echo "EXIT=$code" >> "$log"
echo "$code" > "$SP/$name.done"
tail -n 25 "$log"

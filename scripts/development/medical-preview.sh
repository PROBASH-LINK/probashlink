#!/bin/sh
# Dedicated synthetic preview. Keep the primary workspace's auth relay separate.
set -eu
cd "$(dirname "$0")/../.."
scratch=$(mktemp -d "${TMPDIR:-/tmp}/probash-medical-preview.XXXXXXXX")
trap 'rmdir "$scratch" 2>/dev/null || true' EXIT
profile='(version 1)(allow default)(deny network-outbound)(allow network-outbound (remote ip "localhost:3021") (remote unix-socket))(deny file-read* (regex #"/[.]env([.][^/]*)?$") (with errno ENOENT))'
env -i PATH="$PATH" HOME="$scratch" TMPDIR="${TMPDIR:-/tmp}" \
  NEXT_TELEMETRY_DISABLED=1 APP_ENV=isolated PL_MEDICAL_LOCAL_PREVIEW=1 \
  APP_ORIGIN=http://127.0.0.1:3021 \
  /usr/bin/sandbox-exec -p "$profile" node ./node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3021

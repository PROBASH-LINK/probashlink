#!/usr/bin/env bash
# PROBASH LINK — production Supabase Edge Functions পুনঃস্থাপন (2026-11-22)
# Source: git HEAD (reviewed commit 32102d93) — working-tree-এর uncommitted edit বাদ,
# শুধু official-meta-inbox ও thawabet-inbox-snapshot (git-এ নেই) working tree থেকে।
set -euo pipefail
REF=qxuxaymcsrjpzjserwzd
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d /tmp/edge-head.XXXX)"
mkdir -p "$WORK/supabase"
git -C "$REPO" archive HEAD supabase/functions | tar -x -C "$WORK"
for f in official-meta-inbox thawabet-inbox-snapshot; do cp -R "$REPO/supabase/functions/$f" "$WORK/supabase/functions/$f"; done
cp -R "$REPO/supabase/functions/_shared/official-meta" "$WORK/supabase/functions/_shared/" 2>/dev/null || true
echo "Source ready: $WORK"
command -v supabase >/dev/null || { echo "supabase CLI নেই: brew install supabase/tap/supabase"; exit 1; }
supabase projects list >/dev/null 2>&1 || { echo "login লাগবে: supabase login"; exit 1; }
cd "$WORK"
# verify_jwt=true (browser session JWT লাগে)
JWT="mahmuda-workspace ayman-workspace srp-workspace company-workspace central-mahmuda-workspace central-ayman-workspace central-srp-workspace central-company-workspace company-inbox-readonly thawabet-inbox-snapshot"
# verify_jwt=false (Meta webhook / HMAC signature নিজেরা যাচাই করে)
NOJWT="ai-channel company-messenger marketplace-channel official-meta-inbox company-principal-business"
FAILED=""
dep(){ local n=$1; shift; echo "---- deploy $n $*"; supabase functions deploy "$n" --project-ref "$REF" --use-api "$@" || supabase functions deploy "$n" --project-ref "$REF" "$@" || FAILED="$FAILED $n"; }
for n in $JWT; do dep "$n"; done
for n in $NOJWT; do dep "$n" --no-verify-jwt; done
echo; echo "==== Live status (200/401/403 = চলছে, 404 = নেই)"
for n in $JWT $NOJWT; do printf '%-28s %s\n' "$n" "$(curl -s -o /dev/null -w '%{http_code}' "https://$REF.supabase.co/functions/v1/$n")"; done
echo; [ -z "$FAILED" ] && echo "সব deploy হয়েছে।" || echo "ব্যর্থ:$FAILED — উপরের log দেখুন।"

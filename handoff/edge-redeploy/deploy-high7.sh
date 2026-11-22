#!/usr/bin/env bash
# PROBASH LINK — redeploy the 7 high-confidence non-repo Edge Functions deleted on 2026-11-22 (owner approved "শুধু high").
# Sources (iCloud workspace, verified against live in Oct 2026 manifests):
#   messenger x3 : output/master-user-access-20261026/candidate-supabase-functions/<slug>  (exact live match 26 Oct 03:33)
#   ai x4        : output/model-sol-upgrade-20261026/workers-candidate/<slug>              (deploy-final 26 Oct 07:33)
# verify_jwt preserved from the 26 Oct deployment records (deployment-actions.json / worker-versions-before.json):
#   false: mahmuda-messenger ayman-messenger company-ai mahmuda-ai srp-ai ayman-ai   true: srp-messenger
set -euo pipefail
REF=qxuxaymcsrjpzjserwzd
B="/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT"
M="$B/output/master-user-access-20261026/candidate-supabase-functions"
A="$B/output/model-sol-upgrade-20261026/workers-candidate"
ALL="mahmuda-messenger ayman-messenger company-ai mahmuda-ai srp-ai ayman-ai srp-messenger"
SLUGS="${*:-$ALL}"   # optional: pass a subset of slugs
WORK="$(mktemp -d /tmp/edge-high7.XXXX)"
mkdir -p "$WORK/supabase/functions"
for s in $SLUGS; do case "$s" in *-messenger) cp -R "$M/$s" "$WORK/supabase/functions/$s";; *-ai) cp -R "$A/$s" "$WORK/supabase/functions/$s";; *) echo "unknown slug $s"; exit 1;; esac; done
if ls -lRO "$WORK/supabase/functions" | grep -q dataless; then echo "iCloud placeholder files still present — run download-high7.sh first"; exit 1; fi
echo "Source ready: $WORK"; (cd "$WORK/supabase/functions" && shasum -a 256 */*.ts | tee "$WORK/SHA256SUMS" | wc -l)
export PATH="/Users/miraj/probashlink/handoff/edge-redeploy/bin:$PATH"
supabase projects list >/dev/null 2>&1 || { echo "login লাগবে: supabase login"; exit 1; }
cd "$WORK"
FAILED=""
dep(){ local n=$1; shift; echo "---- deploy $n $*"; supabase functions deploy "$n" --project-ref "$REF" --yes --use-api "$@" || supabase functions deploy "$n" --project-ref "$REF" --yes "$@" || FAILED="$FAILED $n"; }
for n in $SLUGS; do if [ "$n" = srp-messenger ]; then dep "$n"; else dep "$n" --no-verify-jwt; fi; done
echo; echo "==== Live status (200/400/401/403/405 = চলছে, 404 = নেই)"
for n in $SLUGS; do printf '%-20s %s\n' "$n" "$(curl -s -o /dev/null -w '%{http_code}' "https://$REF.supabase.co/functions/v1/$n")"; done
echo; [ -z "$FAILED" ] && echo "সব deploy হয়েছে ($SLUGS)। Checksums: $WORK/SHA256SUMS" || echo "ব্যর্থ:$FAILED — উপরের log দেখুন।"

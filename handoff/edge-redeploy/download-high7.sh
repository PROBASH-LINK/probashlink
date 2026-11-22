#!/usr/bin/env bash
# Fetch the 7 high-confidence candidate folders + the 18 Nov secrets-set records from iCloud (dataless placeholders on this Mac).
set -u
B="/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT"
M="$B/output/master-user-access-20261026/candidate-supabase-functions"
A="$B/output/model-sol-upgrade-20261026/workers-candidate"
R="$B/output/routing-release-prep-20261118"
ITEMS=("$M/mahmuda-messenger" "$M/srp-messenger" "$M/ayman-messenger" "$A/company-ai" "$A/mahmuda-ai" "$A/srp-ai" "$A/ayman-ai"
  "$R/logs/cli-secrets-set.txt" "$R/logs/source-secrets.json" "$R/logs/cli-functions-list.txt" "$R/RESULT.md" "$R/PRODUCTION_APPROVAL.md")
for p in "${ITEMS[@]}"; do brctl download "$p"; done
for i in $(seq 1 100); do
  left=0
  for p in "${ITEMS[@]}"; do n=$(ls -ldO "$p"/* "$p" 2>/dev/null | grep -c dataless); left=$((left+n)); done
  echo "waiting... dataless left: $left"
  [ "$left" -eq 0 ] && break
  sleep 3
done
for p in "${ITEMS[@]}"; do ls -ldO "$p"/* "$p" 2>/dev/null | awk '{print $5, $6, $NF}'; done
echo DONE

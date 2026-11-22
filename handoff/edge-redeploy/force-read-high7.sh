#!/usr/bin/env bash
# Force iCloud to materialise the candidate files by reading them (works outside the sandbox).
B="/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT"
M="$B/output/master-user-access-20261026/candidate-supabase-functions"
A="$B/output/model-sol-upgrade-20261026/workers-candidate"
R="$B/output/routing-release-prep-20261118"
for d in "$M/mahmuda-messenger" "$M/srp-messenger" "$M/ayman-messenger" "$A/company-ai" "$A/mahmuda-ai" "$A/srp-ai" "$A/ayman-ai"; do
  for f in "$d"/*; do printf '%s ' "${f##*/}"; cat "$f" > /dev/null && printf 'ok(%s) ' "$(stat -f %z "$f")"; done; echo " <- ${d##*/}"
done
for f in "$R/logs/cli-secrets-set.txt" "$R/logs/source-secrets.json" "$R/logs/cli-functions-list.txt" "$R/RESULT.md" "$R/PRODUCTION_APPROVAL.md"; do cat "$f" > /dev/null && echo "ok ${f##*/}"; done
echo "remaining dataless: $(ls -lRO "$M" "$A" "$R/logs" | grep -c dataless)"
echo FORCE-DONE

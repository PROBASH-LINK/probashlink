#!/usr/bin/env bash
# Step A1 finish: keep exactly one valid OFFICIAL_META_WHATSAPP_TOKEN line, set all secrets, probe the dispatcher. No values printed.
set -u
REF=qxuxaymcsrjpzjserwzd
F="${1:-$HOME/Desktop/central-secrets-restore.env}"
S="npx --yes supabase@3.2.0"
# drop malformed token lines (several tokens pasted into one prompt → length > 300)
awk -F= '!($1=="OFFICIAL_META_WHATSAPP_TOKEN" && length($2)>300)' "$F" > "$F.tmp" && mv "$F.tmp" "$F" && chmod 600 "$F"
n=$(grep -c '^OFFICIAL_META_WHATSAPP_TOKEN=.' "$F"); len=$(grep -m1 '^OFFICIAL_META_WHATSAPP_TOKEN=' "$F" | cut -d= -f2- | tr -d '\r\n' | wc -c | tr -d ' ')
echo "token lines: $n, length: $len"
[ "$n" = "1" ] || { echo "expected exactly one token line"; exit 1; }
$S secrets set --yes --env-file "$F" --project-ref $REF 2>&1 | tail -1
$S secrets list --project-ref $REF -o json 2>/dev/null | grep -oE '"name": *"[A-Z0-9_]+"' | grep -oE '[A-Z0-9_]+"$' | tr -d '"' | sort > /Users/miraj/probashlink/handoff/edge-redeploy/secrets-names-after.txt
echo "OFFICIAL_META_* now: $(grep -E '^OFFICIAL_META' /Users/miraj/probashlink/handoff/edge-redeploy/secrets-names-after.txt | tr '\n' ' ')"
sleep 20
W="$(grep -m1 '^OFFICIAL_META_WORKER_TOKEN=' "$F" | cut -d= -f2- | tr -d '\r\n')"
URL="https://$REF.supabase.co/functions/v1/official-meta-inbox/dispatch"
echo "dispatch with worker token (expect 503 while SEND_ENABLED unset): $(curl -s -o /dev/null -w '%{http_code}' -X POST -H "Authorization: Bearer $W" -H 'Content-Type: application/json' -d '{}' "$URL")"
echo "dispatch with wrong token   (expect 503 now, 403 after enable):  $(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Authorization: Bearer wrong' -H 'Content-Type: application/json' -d '{}' "$URL")"
unset W
echo STEP-A1-DONE

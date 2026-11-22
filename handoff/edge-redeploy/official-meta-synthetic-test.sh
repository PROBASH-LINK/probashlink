#!/usr/bin/env bash
# Receive-only verification of official-meta-inbox with SYNTHETIC WhatsApp events.
# Reads OFFICIAL_META_APP_SECRET / OFFICIAL_META_VERIFY_TOKEN from the owner's env file; never prints them.
# No Meta subscription, no live sending. Produces rows in lead_routing.official_meta_event (peer 8800000000001, cleaned up by Claude after review).
set -u
ENV_FILE="${1:-$HOME/Desktop/central-secrets-restore.env}"
URL="https://qxuxaymcsrjpzjserwzd.supabase.co/functions/v1/official-meta-inbox"
val(){ grep -m1 -E "^$1=" "$ENV_FILE" | cut -d= -f2-; }
SECRET="$(val OFFICIAL_META_APP_SECRET)"; VERIFY="$(val OFFICIAL_META_VERIFY_TOKEN)"
[ -n "$SECRET" ] && [ -n "$VERIFY" ] || { echo "env file lacks OFFICIAL_META_APP_SECRET / OFFICIAL_META_VERIFY_TOKEN"; exit 1; }
code(){ curl -s -o /dev/null -w '%{http_code}' "$@"; }
TS=$(date +%s); MID="wamid.SYNTHETIC.$TS"
BODY=$(printf '{"object":"whatsapp_business_account","entry":[{"id":"1124770890155238","changes":[{"field":"messages","value":{"messaging_product":"whatsapp","metadata":{"display_phone_number":"0000","phone_number_id":"1495328603655136"},"contacts":[{"profile":{"name":"Synthetic"},"wa_id":"8800000000001"}],"messages":[{"from":"8800000000001","id":"%s","timestamp":"%s","type":"text","text":{"body":"SYNTHETIC receive-only test %s"}}]}}]}]}' "$MID" "$TS" "$TS")
SIG="sha256=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$SECRET" | sed 's/^.* //')"
echo "1 GET challenge (expect 200 + echo):      $(curl -s -w ' %{http_code}' "$URL?hub.mode=subscribe&hub.verify_token=$VERIFY&hub.challenge=ok-$TS")"
echo "2 GET wrong token (expect 403):           $(code "$URL?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1")"
echo "3 POST unsigned (expect 401):             $(code -X POST -H 'Content-Type: application/json' --data-binary "$BODY" "$URL")"
echo "4 POST bad signature (expect 401):        $(code -X POST -H 'Content-Type: application/json' -H "x-hub-signature-256: sha256=$(printf '%064d' 0)" --data-binary "$BODY" "$URL")"
echo "5 POST signed (expect 200):               $(code -X POST -H 'Content-Type: application/json' -H "x-hub-signature-256: $SIG" --data-binary "$BODY" "$URL")"
echo "6 POST same event again (expect 200, no new row): $(code -X POST -H 'Content-Type: application/json' -H "x-hub-signature-256: $SIG" --data-binary "$BODY" "$URL")"
OTHER=$(printf '%s' "$BODY" | sed 's/"phone_number_id":"1495328603655136"/"phone_number_id":"999"/')
echo "7 POST other phone id (expect 200, ignored): $(code -X POST -H 'Content-Type: application/json' -H "x-hub-signature-256: sha256=$(printf '%s' "$OTHER" | openssl dgst -sha256 -hmac "$SECRET" | sed 's/^.* //')" --data-binary "$OTHER" "$URL")"
echo "MID=$MID"

#!/usr/bin/env bash
# GET-only probe: reads OFFICIAL_META_VERIFY_TOKEN from the owner's env file (never printed) and calls the webhook challenge.
F="${1:-$HOME/Desktop/central-secrets-restore.env}"; URL="https://qxuxaymcsrjpzjserwzd.supabase.co/functions/v1/official-meta-inbox"
V="$(grep -m1 '^OFFICIAL_META_VERIFY_TOKEN=' "$F" | cut -d= -f2-)"
echo "verify token present in file: $([ -n "$V" ] && echo yes || echo no)"
echo "GET right token  (200 + echo if APP_SECRET set server-side; 503 if empty): $(curl -s -w ' %{http_code}' "$URL?hub.mode=subscribe&hub.verify_token=$V&hub.challenge=probe-ok")"
echo "GET wrong token  (expect 403): $(curl -s -o /dev/null -w '%{http_code}' "$URL?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1")"
echo "POST unsigned    (expect 401): $(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' --data '{"object":"whatsapp_business_account","entry":[]}' "$URL")"

#!/usr/bin/env bash
# Add the receive-only flags + a fresh verify token to the owner's env file (values never printed), then set + list names.
set -u
F="${1:-$HOME/Desktop/central-secrets-restore.env}"
grep -q '^OFFICIAL_META_VERIFY_TOKEN=.' "$F" || echo "OFFICIAL_META_VERIFY_TOKEN=$(openssl rand -hex 24)" >> "$F"
grep -q '^OFFICIAL_META_INGRESS_ENABLED=' "$F" || echo "OFFICIAL_META_INGRESS_ENABLED=true" >> "$F"
grep -q '^OFFICIAL_META_ENABLED_CHANNELS=' "$F" || echo "OFFICIAL_META_ENABLED_CHANNELS=whatsapp" >> "$F"
secret_len=$(grep -m1 '^OFFICIAL_META_APP_SECRET=' "$F" | cut -d= -f2- | tr -d '\r\n' | wc -c | tr -d ' ')
echo "APP_SECRET value length: $secret_len (Meta app secrets are 32 hex chars)"
npx --yes supabase@3.2.0 secrets set --yes --env-file "$F" --project-ref qxuxaymcsrjpzjserwzd 2>&1 | tail -1
OUT=/Users/miraj/probashlink/handoff/edge-redeploy/secrets-names-after.txt
npx --yes supabase@3.2.0 secrets list --project-ref qxuxaymcsrjpzjserwzd -o json 2>/dev/null | grep -oE '"name": *"[A-Z0-9_]+"' | grep -oE '[A-Z0-9_]+"$' | tr -d '"' | sort > "$OUT"
echo "OFFICIAL_META_* now set: $(grep -E '^OFFICIAL_META' "$OUT" | tr '\n' ' ')"
echo "total secrets: $(grep -c . "$OUT")"

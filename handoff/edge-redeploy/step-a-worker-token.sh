#!/usr/bin/env bash
# Step A2: dispatcher worker token + Graph version. Token is generated here, written to the owner's env file,
# stored in Supabase Vault (for the pg_cron job) and set as an Edge secret. Nothing prints the value.
set -u
REF=qxuxaymcsrjpzjserwzd
F="${1:-$HOME/Desktop/central-secrets-restore.env}"
S="npx --yes supabase@3.2.0"
grep -q '^OFFICIAL_META_GRAPH_VERSION=' "$F" || echo "OFFICIAL_META_GRAPH_VERSION=v27.0" >> "$F"
have_vault=$($S db query --remote=$REF --read-only -o json "select count(*) as n from vault.secrets where name='official_meta_worker_token'" 2>/dev/null | grep -oE '"n": *"?[0-9]+' | grep -oE '[0-9]+$')
echo "vault already has official_meta_worker_token: ${have_vault:-?}"
if ! grep -q '^OFFICIAL_META_WORKER_TOKEN=.' "$F"; then
  if [ "${have_vault:-0}" != "0" ]; then echo "Vault has a token but the env file does not — stop; rotate deliberately."; exit 1; fi
  echo "OFFICIAL_META_WORKER_TOKEN=$(openssl rand -hex 24)" >> "$F"
fi
T="$(grep -m1 '^OFFICIAL_META_WORKER_TOKEN=' "$F" | cut -d= -f2- | tr -d '\r\n')"
[ ${#T} -ge 24 ] || { echo "token too short"; exit 1; }
if [ "${have_vault:-0}" = "0" ]; then
  $S db query --remote=$REF --yes "select vault.create_secret('$T','official_meta_worker_token','Official Meta dispatcher worker token (Step A 2026-11-22)')" > /dev/null 2>&1 && echo "vault: created" || { echo "vault: create FAILED"; exit 1; }
fi
unset T
$S secrets set --yes --env-file "$F" --project-ref $REF 2>&1 | tail -1
$S secrets list --project-ref $REF -o json 2>/dev/null | grep -oE '"name": *"[A-Z0-9_]+"' | grep -oE '[A-Z0-9_]+"$' | tr -d '"' | sort > /Users/miraj/probashlink/handoff/edge-redeploy/secrets-names-after.txt
echo "OFFICIAL_META_* now: $(grep -E '^OFFICIAL_META' /Users/miraj/probashlink/handoff/edge-redeploy/secrets-names-after.txt | tr '\n' ' ')"
echo "vault check: $($S db query --remote=$REF --read-only -o json "select name from vault.secrets where name='official_meta_worker_token'" 2>/dev/null | grep -c official_meta_worker_token)"
echo STEP-A2-DONE

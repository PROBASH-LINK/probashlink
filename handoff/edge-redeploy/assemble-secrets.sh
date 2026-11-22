#!/usr/bin/env bash
# Assemble a restore .env for Central Edge secrets from the values already saved in the owner's private workspace.
# Prints ONLY key names. Values are copied file-to-file and never shown. Output: ~/Desktop/central-secrets-restore.env
set -u
P="/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/.private"
OUT="$HOME/Desktop/central-secrets-restore.env"
pick(){ # pick <file> <KEY>... : copy KEY=value lines from file (first match wins)
  local f="$1"; shift; for k in "$@"; do grep -m1 -E "^${k}=" "$f" >> "$OUT.tmp" 2>/dev/null; done; }
: > "$OUT.tmp"
# AL ISLAH call bridge (Edge-only, saved 26 Oct)
pick "$P/alislah-calling-edge-20261026.env" ALISLAH_AI_CALLS_ENABLED ALISLAH_CALL_BRIDGE_SECRET ALISLAH_CALL_BRIDGE_URL
# WhatsApp Cloud API system-user token as saved 26 Oct (may have been rotated since — verify in Meta Business settings)
pick "$P/alislah-calling-provision-20261026.env" WHATSAPP_ACCESS_TOKEN
# Shared with the website's production env (newest Vercel pull, 2026-11): keys the Edge functions also read
pick "$P/assignment-meta-runtime/production.env" OPENAI_API_KEY COMPANY_WORKSPACE_WRITES_ENABLED
# Per-company data-project wiring (19 Nov preview env): same names the company gateways read
pick "$P/destination-preview-20261119-7vRBQ9/preview.env" \
  MAHMUDA_DATA_URL MAHMUDA_DATA_WRITES_ENABLED MAHMUDA_WORKSPACE_DATA_MODE \
  SRP_DATA_URL SRP_DATA_WRITES_ENABLED SRP_WORKSPACE_DATA_MODE \
  AYMAN_DATA_URL AYMAN_DATA_WRITES_ENABLED AYMAN_WORKSPACE_DATA_MODE \
  THAWABET_DATA_URL THAWABET_DATA_WRITES_ENABLED THAWABET_WORKSPACE_DATA_MODE
# Public identifiers given by the owner in chat (not secrets)
echo "PROBASHLINK_MARKETPLACE_PAGE_ID=1444015505466912" >> "$OUT.tmp"   # official Facebook Page (Meta Phase 2 handoff, 20 Nov)
# de-duplicate by key, drop empty values
awk -F= '!seen[$1]++ && $2!=""' "$OUT.tmp" > "$OUT"; rm -f "$OUT.tmp"; chmod 600 "$OUT"
echo "written: $OUT ($(wc -l < "$OUT" | tr -d ' ') keys)"; cut -d= -f1 "$OUT"
echo; echo "NOTE: WHATSAPP_ACCESS_TOKEN is the 26 Oct value; replace it in this file with the current token before/after set. Edit the file, then run:"; echo "  npx --yes supabase@3.2.0 secrets set --env-file $OUT --project-ref qxuxaymcsrjpzjserwzd"

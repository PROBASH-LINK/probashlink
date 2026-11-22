# Official Meta — পরের release-এর পরিকল্পনা: WhatsApp Staff Reply → Messenger Reply → Click-to-WhatsApp/Messenger Ads

তারিখ: 2026-11-22 09:00 Asia/Dhaka · লেখক: Claude (Fable 5.1) · অবস্থা: খসড়া, owner অনুমোদনের অপেক্ষায়
ভিত্তি: আজ receive-only path live (Meta → `official-meta-inbox` → `official_meta_accept` → triage/inbox), আসল বার্তা "Test 2" event id 4 হিসেবে জমা।

## আজকের অবস্থা (যাচাই করা)
- আছে: queue table + RPC `official_meta_queue_reply` (authenticated grant ইচ্ছাকৃত বন্ধ), `official_meta_claim_reply` / `official_meta_finish_reply` / `official_meta_recover_replies` (service_role), dispatcher `official-meta-inbox/dispatch` (`send.ts`: WhatsApp text/location/media, Messenger text, receipt reconcile), UI composer (`OfficialMetaHistory.tsx` → `official_meta_queue_reply`), page gate `OFFICIAL_META_STAFF_REPLY_ENABLED`, 24-ঘণ্টা window + stop-word check (`official_meta_reply_window`)।
- নেই: dispatcher-কে ডাকার trigger (কোনো cron/route নেই), `OFFICIAL_META_WHATSAPP_TOKEN`, `OFFICIAL_META_WORKER_TOKEN`, `OFFICIAL_META_GRAPH_VERSION`, `OFFICIAL_META_SEND_ENABLED`; triage bind করার operator UI (RPC service_role-only); production website-এ নতুন customer-chat UI (এই checkout-এ uncommitted, PR হয়নি)।
- Central-এ pg_cron 1.6.4 + pg_net 0.20.4 সক্রিয়; একই pattern-এ ৯টি job ইতিমধ্যে চলে (যেমন ai-channel-recovery)।

## ধাপ A — WhatsApp Staff Reply (এক দিকের থেকে দুই দিকের)
A1. **Meta credentials (owner):** Business Settings → System users → permanent token, permission `whatsapp_business_messaging` + `whatsapp_business_management`, asset: WABA 1124770890155238 + App 1712145657110928। Chat-এ paste নয়; Terminal prompt (`read -rs`) দিয়ে `~/Desktop/central-secrets-restore.env`-এ `OFFICIAL_META_WHATSAPP_TOKEN=` লাইনে।
A2. **Secrets (Claude, env-file path দিয়ে):** `OFFICIAL_META_GRAPH_VERSION=v27.0`, `OFFICIAL_META_WORKER_TOKEN` (openssl random, দেখা হবে না), সবশেষে `OFFICIAL_META_SEND_ENABLED=true`।
A3. **DB migration (আলাদা অনুমোদন):** `2026112209xxxx_official_meta_staff_reply_enable.sql` = `grant execute on public.official_meta_queue_reply(text,uuid,uuid,text) to authenticated;` + rollback (revoke)। catalog (template/media) পরে।
A4. **Dispatcher trigger (DB, আলাদা অনুমোদন):** pg_cron job প্রতি মিনিটে `net.http_post` → `/functions/v1/official-meta-inbox/dispatch`, Authorization: Bearer worker token; token `vault.secrets`-এ রেখে cron command-এ `vault.decrypted_secrets` থেকে পড়া (command text-এ token থাকবে না)। Rollback: `cron.unschedule`।
A5. **Triage operator path:** আপাতত Claude/Codex SQL দিয়ে `official_meta_resolve_triage` (operator uuid + evidence); পরের UI item: master-only Next route + ছোট triage প্যানেল (service role, audit সহ)।
A6. **Website/Vercel (release process অনুযায়ী):** উন্মুক্ত worklist item-গুলোর সাথে এক release-এ: customer-chat UI, env `OFFICIAL_META_INBOX_ENABLED=true`, `OFFICIAL_META_ENABLED_CHANNELS=whatsapp`, `OFFICIAL_META_STAFF_REPLY_ENABLED=true`। PR → main → Vercel build → manual promote → domain verify।
A7. **যাচাই:** (1) owner-এর নিজের নম্বরের triage row → inquiry-তে bind; (2) assigned staff login করে composer থেকে text → `official_meta_reply` queued → cron → Graph 200 → owner-এর ফোনে বার্তা; (3) `statuses` webhook → receipt rows → UI-তে sent/delivered/read; (4) window-এর বাইরে `REPLY_WINDOW_CLOSED`; (5) অন্য staff/agency → `INQUIRY_ACCESS_REQUIRED`; (6) duplicate request_id → একবারই পাঠায়; (7) Graph timeout → `uncertain`, `recover_replies` দিয়ে reconcile।
A8. **Rollback ক্রম:** `OFFICIAL_META_SEND_ENABLED=false` → cron unschedule → grant revoke। Receive অক্ষুণ্ণ থাকে।
A9. **Go-live-এর আগে বাধ্যতামূলক:** chat-এ আসা App Secret ও user token Meta-তে Reset; নতুন App Secret Central-এ set (নইলে webhook 401)।
আকার: Claude ১ session (A2–A5, A7), owner ~২০ মিনিট (A1, Reset), website release আলাদা।

## ধাপ B — Messenger Reply
B1. Page token: System user token-এ `pages_messaging` + `pages_manage_metadata`, asset Page 1444015505466912 → `OFFICIAL_META_PAGE_TOKEN`।
B2. Meta App → Messenger use case → Page subscription fields: `messages`, `messaging_postbacks`, `message_deliveries`, `message_reads`, `message_echoes` (handoff অনুযায়ী ৫টি field আগে যোগ ছিল; যাচাই)।
B3. `OFFICIAL_META_ENABLED_CHANNELS=whatsapp,messenger`; same dispatcher, same UI।
B4. বাধা: `pages_messaging` Advanced Access (App Review draft 4355489631373011 submit হয়নি) — অনুমোদনের আগে শুধু app role (admin/tester) ব্যবহারকারীর বার্তা আসবে/যাবে।
আকার: আধা session + App Review অপেক্ষা (৩–৭ দিন)।

## ধাপ C — Click-to-WhatsApp / Click-to-Messenger Paid Ads
C1. পূর্বশর্ত: Business verification (Meta Step 3, এখনো pending), ad account + payment, WhatsApp display name approval।
C2. Ads Manager: Engagement → Messaging apps → WhatsApp/Messenger destination; CTWA বার্তায় `referral` object আসে, webhook payload-এ সংরক্ষিত হয় (payload jsonb পুরো রাখা হয়)।
C3. কোড: `referral.source_id/ctwa_clid/headline` থেকে lead source attribution → `lead_routing` (বিদ্যমান `marketplace_lead_ads` migration-এর সাথে সমন্বয়), triage-এ "Ad lead" ট্যাগ।
C4. যাচাই: test ad (ছোট budget) → নিজের ফোন থেকে click → বার্তা → attribution দেখা।
আকার: owner ads setup + Claude ছোট migration/UI।

## ক্রম ও অনুমোদন
A (এখন শুরু করা যায়) → website release (owner go-live নির্দেশে, সব item একসাথে) → B → C। প্রতিটি production DB/secret পরিবর্তনের আগে আলাদা "হ্যাঁ"।

## অগ্রগতি 2026-11-22 09:40 Dhaka — ধাপ A সম্পন্ন (প্রমাণসহ)
- A2–A4 applied: migration `20261122025158_official_meta_staff_reply_enable` (queue_reply grant + pg_cron `official-meta-dispatch`, worker token Vault `official_meta_worker_token`), Edge secrets GRAPH_VERSION=v27.0, WORKER_TOKEN, WHATSAPP_TOKEN, SEND_ENABLED=true।
- A7: test inquiry 28 (mahmuda/11 = owner) ← event 4 bind → reply queued as staff 11 → dispatcher → Graph accepted 03:06:08Z → receipts sent/delivered। Inquiry 28 closed after test।
- পাওয়া গেছে: `lead_routing.marketplace_member` ফাঁকা ছিল; `official_meta_claim_reply` member role 'staff' চায় → প্রথম reply failed। mahmuda/11-এর জন্য row দেওয়া হয়েছে (verified_until +7 দিন)। **Release-এর আগে প্রতিটি agency staff-এর membership provisioning নীতি/স্ক্রিপ্ট লাগবে** (role, verified_until renewal)।
- বাকি (owner): system-user token regenerate + re-paste; App Secret reset + Central secret পুনরায় set; website release (composer UI + env) এক release-এ।

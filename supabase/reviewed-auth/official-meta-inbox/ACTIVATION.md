# Official Meta production activation checklist

## Release record

- Draft PR #12, tested head `6571bf2e093594430a6408d6c4f1f03bfd605bf0`. Protected Preview `dpl_2VBzXPqR7boCS4gDEE4FCbEY2sz3`.
- Signed-in MAHMUDA Staff confirmed their own Chat, query-preserving legacy redirect, wrong Staff route rejection and the disconnected state without mock controls or a reply composer.
- Production rollback target `dpl_9KqwYeGYq2QRhhNnMa4Tq61BX1KE`. Keep this deployment available before any promotion.

## Independent channel gates

| Channel | Evidence required before activation | First-release handling |
| --- | --- | --- |
| WhatsApp messaging | Effective scoped owner-side App–WABA access for app 1712145657110928 and WABA 1124770890155238. Read-only confirmation that phone 1495328603655136 is registered and usable by this app for Cloud API messaging, with Business App coexistence status understood. | First eligible release. Use only `whatsapp` in the Edge and Staff allowlists. The account UI shows the phone Connected. Effective app access and coexistence remain unverified. |
| Messenger | Effective grant on Page 1444015505466912, usable Page token and sufficient `pages_messaging` and webhook access for the intended audience. | Separate opt-in. Page shows zero partners and the app shows Standard access. |
| Page Comments | Effective Page grant, subscribed `feed` field and sufficient `pages_manage_metadata`, `pages_read_engagement`, `pages_read_user_content` and `pages_manage_engagement` access for actual operations. | Separate opt-in. Confirm comments and public replies independently of Messenger. |
| WhatsApp Calling | Calling settings enabled, provider eligibility confirmed and isolated inbound call test passed. Outbound requires its own call-permission checks and implementation. | Disabled. The official phone currently shows Allow voice calls Off. |

For WhatsApp, use app-owned or owner-authorized delegated access and an existing scoped server identity to read back the WABA and phone mapping. A phone status or a Standard access label alone does not establish access for this app. Where Meta makes verification mandatory, keep that channel pending.

## Owner-side App mapping

| Asset | ID |
| --- | --- |
| Owner portfolio | 1779374780136478 |
| Official Meta App | 1712145657110928 |
| Owner System User | 61591740698975 |
| WhatsApp phone account asset | 1637663038100799 |
| WABA | 1124770890155238 |
| Phone number | 1495328603655136 |
| Facebook Page | 1444015505466912 |

The former cross-portfolio app is superseded for this candidate. The ingress account allowlist stays the same. Scope any future WhatsApp credentials and webhook signature secret to the new App and confirm that identity before use. Verify the messaging health of the WhatsApp business, app and exact phone with an existing authorized read-only identity. Check coexistence for the existing number, without registration or onboarding changes. The dashboard's Registered label is registration evidence only. Messenger, Comments and Calling stay outside the WhatsApp-only allowlist.

## WhatsApp credential and health gates

- Owner System User 61591740698975 has Full access on the App, phone account and WABA. Its Installed apps tab showed no installed apps. The existing Graph Explorer credential showed only `pages_messaging`; read-only WABA and Phone GETs returned unsupported request, subcode 33. This credential cannot establish WhatsApp access. The error does not identify a fault in the registered assets or their endpoint.
- In the official App both WhatsApp permissions show Ready for testing. In the Owner System User 60-day token wizard the App is selectable and `whatsapp_business_management` is offered, but `whatsapp_business_messaging` is absent from the displayed choices. Keep messaging blocked until Meta makes that permission available. Confirm app and identity associations and applicable access requirements before requesting generation. Never use additional scopes as a substitute.
- Once separately approved and selectable, obtain the shortest practical expiring App-bound credential with only the required WhatsApp scopes using Meta's secure flow. Keep it outside logs, chat, source and Production until separately authorized. Use GET-only WABA and Phone verification with the authorized identity; inspect messaging health at the App, WABA/business and phone levels. Record error codes and evidence without credential values. Verify Business App coexistence independently of Registered status.
- Keep the three other channels outside the allowlist during the WhatsApp-only rollout.

## Phase 19 permission diagnosis

- The App is Unpublished. Publish is disabled and lists a Privacy policy URL requirement. This is a visible publishing blocker. Meta did not link it to the missing token scope.
- The owner System User has Full access on App 1712145657110928, phone account 1637663038100799 and WABA 1124770890155238, but Installed apps is empty. Asset assignment and app installation are separate checks. The supported System User token wizard explicitly installs the selected app when Generate Token is submitted. Do not treat that installation as an already authorized action.
- The WhatsApp use case lists `whatsapp_business_messaging` as Ready for testing and offers Add to App Review. Meta did not state which prerequisite filters it from the System User token wizard. Confirm with Meta whether the app's access tier, publication or another eligibility gate controls that option. Prepare privacy policy and permission review separately where required. Keep owner/asset assignment and App Mode unchanged until explicitly approved.
- After Meta makes both required scopes available, obtain separate approval to use the supported app installation/token flow. If an existing authorized credential for this App is available, use it before creating one. Read WABA `health_status` and verify the exact Phone ID with `is_on_biz_app` and `platform_type`. Keep all sends, subscriptions and other channels disabled through verification.

## Order after separate approvals

1. Rehearse on an isolated hosted Supabase stack. Confirm baseline schema, Auth with assigned and unassigned Staff, tenant-scoped Realtime, duplicate/retried webhook delivery and scheduler behavior. Confirm the Meta webhook reaches its own signature/token checks and the scheduler reaches the worker's dedicated token validation. Supabase's gateway JWT check must be configured for these non-Supabase callers on this function only. Confirm Staff interactions still require the user's JWT, authenticated RPC scope and the exact approved origin. Preserve the existing legacy sender and routes.
2. Apply approved additive migrations in order: `20261121204909`, `20261121205756`, `20261121214348`. Check grants, RLS, `supabase_realtime` publication and a single Inquiry/Agency/Staff owner for each approved provider binding. Keep transport and UI switches off.
3. Deploy the approved Edge function and stage scoped secrets. Edge requires `OFFICIAL_META_APP_SECRET`, `OFFICIAL_META_VERIFY_TOKEN`, `OFFICIAL_META_GRAPH_VERSION` and the approved channel token. Dispatch requires `OFFICIAL_META_WORKER_TOKEN`. Template lookups require `OFFICIAL_META_WABA_MANAGEMENT_TOKEN`; keep the Bengali Utility template in draft until approval. Page channels use `OFFICIAL_META_PAGE_TOKEN`. Browser interactions use `OFFICIAL_META_STAFF_ORIGIN`. Vercel uses the official WhatsApp token and Graph version server-side for authorized media access. Store the scheduler URL and matching dedicated token in Vault as `official_meta_dispatch_origin` and `official_meta_dispatch_token`.
4. For the WhatsApp-only cutover, configure `OFFICIAL_META_ENABLED_CHANNELS=whatsapp` on Edge and Vercel. Enable `OFFICIAL_META_INGRESS_ENABLED` and subscribe only the approved WABA `messages` field. Reconcile the signed webhook receipt, official account IDs, dedupe and assigned Inquiry data before enabling the Staff UI. Keep `OFFICIAL_META_INTERACTIONS_ENABLED` off.
5. After deployment approval, merge the reviewed candidate, check Vercel Git build SHA and Ready state, then promote. Activate `OFFICIAL_META_INBOX_ENABLED` once ingress and read scope pass. Verify Staff history and legacy sender behavior. After separate dispatch/live-test approval, enable `OFFICIAL_META_SEND_ENABLED` and install `dispatch-schedule.sql`. Verify one approved test recipient end-to-end, including audit and delivery receipt. Check ambiguous results before any retry.
6. On regression or misrouting, turn off send and affected channel switches, run `dispatch-unschedule.sql`, pause the affected webhook subscription if separately approved, and restore the rollback deployment. Confirm workers are no longer dispatching. Preserve events and audits and reconcile in-flight or uncertain sends. Use existing SQL rollbacks only with separate approval, in reverse migration order.

Reference: [Supabase Edge Function configuration](https://supabase.com/docs/guides/functions/function-configuration).

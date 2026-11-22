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

## Phase 22–24 rollout after separate approvals

1. Compare hosted schema to the existing preflight, and rehearse in an isolated Supabase project using `official-meta-staging.mjs apply-receive` and `pause-receive`. Use fixture Auth users to check signed challenge, POST HMAC, storage/retry, staff/agency isolation and actual Realtime delivery. The receive-only path uses Inbox and triage migrations `20261121204909` and `20261121205756`; defer Comments/Calling migration `20261121214348`. If either original migration was previously installed, run the reviewed `replies-pause.sql` to close any existing queue grant before opening the Inbox.
2. After separate production migration and Edge deployment approvals, use the unchanged `official-meta-inbox` at `https://qxuxaymcsrjpzjserwzd.supabase.co/functions/v1/official-meta-inbox`. Use `verify_jwt=false` for this Function alone, with its exact GET challenge, signed raw POST and server-side service role. Reuse the approved `OFFICIAL_META_APP_SECRET` and `OFFICIAL_META_VERIFY_TOKEN` for App `1712145657110928`, after confirming presence and identity without exposing values. No WhatsApp access token or Graph version is needed for receive-only.
3. Set the Edge and Staff allowlists to `whatsapp`. After approved ingress and hosted signed persistence, ask separately to subscribe App `1712145657110928` and WABA `1124770890155238` to `messages`. Verify Phone `1495328603655136`, dedupe, owner visibility, secure triage and Realtime. Vercel preview gates stay off. After separate website approval, merge and promote the tested commit, then enable `OFFICIAL_META_INBOX_ENABLED` for Staff read-only use. Keep `OFFICIAL_META_STAFF_REPLY_ENABLED`, `OFFICIAL_META_SEND_ENABLED`, interactions and dispatch scheduling off. The two queue RPCs are denied by default. Approved WhatsApp-scoped media credentials on Vercel are needed before the attachment proxy can retrieve WhatsApp bytes.
4. Only after stable receive-only and independent permissions/send approval, verify the effective App/user scopes, WABA/phone, approved templates, window, provider/worker secret and exact scheduler target. Review existing queued work before enabling replies. Use `replies-enable.sql`, the Staff reply flag, Edge send flag and existing `dispatch-schedule.sql` under the approved rollout. Confirm delivery and audit with an explicitly approved recipient. Do not replay uncertain or pre-release jobs blindly.
5. To pause replies, disable the Edge send flag, run `dispatch-unschedule.sql` and `replies-pause.sql`, and disable the Staff reply flag. Keep ingress and stored history available. For ingress rollback, disable ingress, verify Meta subscription changes separately, and use reviewed DB pause scripts in reverse order. Preserve collected data. Keep Vercel rollback `dpl_9KqwYeGYq2QRhhNnMa4Tq61BX1KE` and legacy sender `1316430438228100` intact.

Reference: [Supabase Edge Function configuration](https://supabase.com/docs/guides/functions/function-configuration).

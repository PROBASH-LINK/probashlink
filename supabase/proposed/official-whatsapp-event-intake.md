# Official WhatsApp stored-event intake — local review candidate

Target: PROBASH LINK Central `qxuxaymcsrjpzjserwzd`. Not applied or deployed.

Existing `app_marketplace_whatsapp` and its legacy Phone ID contract remain unchanged. Simply widening its guard is unsafe: the underlying ledger, cursor and other functions use the legacy central account. The proposed Master-only RPC instead consumes a verified durable official event and reuses `marketplace_open`/`marketplace_save` in that existing ledger with an explicit provider-scoped peer/event namespace. Canonical Phone ID and sender remain in `official_meta_event`/`official_meta_thread`.

The HTTP entry remains `/api/admin/meta-triage`, POST with `kind: intake`, a stored event `id` and `evidence`. It uses the existing real Master session, Central project check and preview/write restrictions. No client-supplied body, phone, account, agency or staff is accepted. No service credential is added. Apply `official-whatsapp-event-intake.sql` only through a separately authorized backend release after owner review; this candidate is deliberately outside automatic migrations. No table/constraint/RLS, receiver v19, secret, receiving or routing setting is changed.

Plain messages with no verified country/work context create/reuse the EXISTING `clarification / inquiry_context_required` state. This is an audited Central intake binding, not an approved/assigned inquiry, and grants no staff visibility. A verified legacy/contact identity requires existing reviewed matching instead of duplicating the customer. Multiple open official matches fail closed. Unsupported/non-text payloads require review. Existing routing/approval and contextualization still apply later; no automatic assignment or outbound worker is invoked by this intake path.

## Evidence

Command: `node --test tests/lead-routing/official-whatsapp-event-intake.test.mjs`
Result: 8 PASS, 0 FAIL. Disposable PGlite and synthetic event ID 17, not a hosted lead. Covers stored identity validation, non-Master/expired-session denial, write pause, atomic pending binding/audit, replay and same-customer reuse, legacy identity collision, no allocation/send and unchanged legacy intake. Focused ESLint on the two changed TypeScript files: PASS. No old suite/build rerun.

Read-only hosted evidence: Event 17 has canonical account, sender and provider ID match; text length 2 and no prior binding/audit. Existing verified customer linkage was absent. The new RPC is not installed. No hosted create/bind was attempted; no live inquiry ID is claimed.

## Release / rollback boundary

Needs owner approval for the proposed database routine deployment and an authorized executor, then a real Master POST for Event 17 with reviewed evidence. Verify returned inquiry/thread and `official_meta_triage_audit` using read-only evidence. Do not enable receiving, approve, assign or send. Emergency pause of only the new entry is `revoke execute on function public.app_master_official_whatsapp_intake(uuid,bigint,text) from authenticated`; it requires separate authorization and retains all data. Legacy intake and receiver remain intact. Do not delete created records as rollback.

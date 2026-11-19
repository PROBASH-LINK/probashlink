# PROBASH LINK — Public Site Spec (v1 · 19 Nov 2026)

Audience: coding agents (Codex / Claude Code) and the owner. Language: English for precision; the owner's decisions were taken in Bangla and are recorded in `README.md`.

Source-of-truth order when documents disagree:
1. The owner's latest live instruction in the session.
2. This spec.
3. Business Brief (live doc, "PROBASH LINK — Business Brief", 19 Nov 2026, final, Policy A).
4. Business Brief v2 (PDF, 19 Nov 2026) — use it for Inquiry/Ref/publication/ownership rules; its "open decision" on agency selection is now closed (Policy A).

---

## 1. Purpose

A public website (Bangla default + English) that helps a work-visa job seeker in Bangladesh:

1. understand which **countries** and **jobs** are available through PROBASH LINK's **government-licensed** recruiting and travel agencies,
2. verify an agency's licence and office,
3. start a WhatsApp conversation on PROBASH LINK's **single central WhatsApp number**, with an **optional agency preference**.

Everything after the first message (costs, documents, medical, visa, status) happens in WhatsApp through the assigned agency's staff. The website is the front door of an operation that already runs on probashlink.com (companies/agencies, staff, chat inbox, processing workflows, admin/management).

## 2. Non-goals for the first public version

- No customer login, registration, application form, document upload, tracking portal or online payment on the public site. (Existing `/apply` and `ApplicationGateway` are NOT to be deleted by default — their fate is an owner decision in Change 00.)
- No prices or cost amounts anywhere on the public site (WhatsApp only).
- No ratings, review counts, testimonials, success rates, "trusted"/"verified" ornaments beyond displaying the agency's actual licence data and PROBASH LINK's own publication status.
- No claims of specific current vacancies unless a separate, approved vacancy record with validity exists (not in scope).
- No deletion of existing backend features, admin/management flows, Supabase data or AL-only scope behaviour.
- No deployment, no migrations applied to the live project, no real WhatsApp messages sent.

## 3. Decisions (owner, 19 Nov 2026)

| ID | Decision |
| --- | --- |
| D1 | **Agency selection — Policy A.** Customer picks country + job; may optionally pick one **eligible** agency; if none picked, the centre assigns by **round robin among eligible agencies**. If the chosen agency is ineligible/unavailable: explain the reason and offer an alternative; **never reassign silently or without consent**. (Replaces the earlier same-night Policy B answer.) |
| D2 | Customer channel: **WhatsApp only**, one number (WhatsApp Business API). |
| D3 | Agency onboarding: public **application form**. Submission creates nothing public. |
| D4 | Languages: **Bangla (default) + English**, same structure, one-tap switch. |
| D5 | Catalog data: agencies **submit** their country-job offerings; owner **approves/edits/publishes**; owner can also edit centrally. Public site shows **published** rows only. |
| D6 | **AL ISLAH** is shown exactly like any other agency (same template, no extra prominence). |
| D7 | Costs: WhatsApp only. |
| D8 | Recruiting and travel agencies: **same profile template**; type shown as a badge. |

Rules adopted from Business Brief v2:
- **Customer ≠ Lead.** One person can have several separate Inquiries; a new country-job need = a **new Inquiry** with its own Inquiry ID. A follow-up message on the same Inquiry stays in its history (no new round robin).
- **Ref ≠ Inquiry ID.** The Ref in the prefilled message only describes the need (country-job, optional agency). It is a hint to be validated server-side, never proof of identity or permission.
- **Assigned Lead** = exactly one agency and exactly one staff owner; ownership is permanent; escalation on delay, never silent agency swap.
- **Publication lifecycle:** submitted → review → correction/approval → published; paused/archived when needed; history of who changed what; an application never auto-creates a public listing.
- Agency/staff only see their own approved inquiries; other agencies' data stays private.

Still open (owner to decide later; do not implement assumptions): same country-job with a different agency = new Inquiry or transfer; income/commission model; service SLAs (first reply, follow-up deadlines).

## 4. Pages (mobile-first; wireframes in `wireframes/png/`)

| # | Page | Proposed route (confirm in Change 00 against existing routes) | Wireframe | Primary action |
| --- | --- | --- | --- | --- |
| 1 | Home | `/` | `01-home.png` | Choose a country or a job |
| 2 | Country page | `/countries/[slug]` (existing `/companies/[country]` must be mapped) | `02-country-page.png` | Pick job (+ optional agency) → WhatsApp |
| 3 | Job page | `/jobs/[slug]` | `03-job-page.png` | Pick country (+ optional agency) → WhatsApp |
| 4 | Agency profile | `/agencies/[slug]` (existing `/srp`, `/mahmuda`, `/ayman` must be mapped) | `04-agency-page.png` | Verify; pick this agency's country-job → WhatsApp (agency in Ref) |
| 5 | How it works / steps | `/how-it-works` | `05-steps-page.png` | Read; link back to country/job pages |
| 6 | Agency application | `/agencies/apply` | `06-agency-apply.png` | Submit application |
| — | Flow overview (for engineers) | — | `00-flow.png` | — |

Also simple index pages: `/countries`, `/jobs`, `/agencies`.

Shared shell: top bar (logo, language toggle বাংলা | EN, menu), breadcrumbs on inner pages, footer (how it works, agencies, for agencies, contact, language).

Page-specific rules:
- **Home:** no WhatsApp button (no Ref yet). Trust proof (licensed agency list) on the first screen. Agency list links to profiles.
- **Country / Job pages:** selection rows (radio); sticky bottom handoff bar: current selection, optional agency preference (default "PROBASH LINK ঠিক করুক"), one primary WhatsApp button, the exact prefilled message preview. Agency list for verification with links.
- **Agency profile:** licence block (number, issuer, valid-until, "verify in government list" link when available), office address (no phone — all contact via the central number), offerings table, CTA box "talk to this agency" (offering radio + WhatsApp button with agency code in the Ref) and the unavailable/alternative notice. Same template for all agencies.
- **How it works:** 7 example steps with per-step flags "money: yes/no/unknown" (no amounts), "what happens", "what you need"; broker-warning checklist; PROBASH LINK rules; CTA back to home. All copy is placeholder until the owner supplies the real process.
- **Agency application:** fields: agency name, type (recruiting/travel), licence number, licence copy upload (image/PDF), office address, contact person, phone/WhatsApp, email, country-job rows (add more), truthfulness consent; acknowledgement after submit; "what happens next" 3 steps.

## 5. Public catalog content model

```
countries         slug, iso2, name_bn, name_en, flag_asset, published
jobs              slug, code, name_bn, name_en, icon_asset, published
agencies          slug, code, display_name, type (recruiting|travel), license_no, license_issuer,
                  license_valid_until, license_verify_url, office_address_bn, office_address_en,
                  logo_url, status, published_at
agency_offerings  agency, country, job, status (submitted|review|approved|published|paused|archived),
                  valid_until, notes, updated_by, updated_at
agency_applications submitted payload (as above + contact), status, reviewer_notes, created_at
*_history         who changed what, when (for agencies and offerings)
```

Current network (identities only, not a statement of licence status): AL ISLAH INTERNATIONAL, SRP INTERNATIONAL, THAWABET RECRUITING AGENCY, MAHMUDA GLOBAL, FLYAYMAN. Never invent licence numbers, validity dates or offerings — leave NULL/placeholder until the owner supplies them.

Public readers see **published** rows only (RLS or server-only helpers). Storage choice (Supabase tables vs typed content) is made in Change 00/01.

## 6. WhatsApp handoff

- Number: `NEXT_PUBLIC_PROBASHLINK_WA_NUMBER` (digits, E.164 without `+`). Missing in dev → visible warning, button disabled.
- Link: `https://wa.me/<number>?text=<URL-encoded message>`.
- **Ref grammar:** `<COUNTRY_ISO2>-<JOB_CODE>` or `<COUNTRY_ISO2>-<JOB_CODE>-<AGENCY_CODE>` — uppercase ASCII, codes from the catalog (e.g. `SA-DRV`, `SA-DRV-ALISLAH`). Language-neutral.
- Message (bn): `আমি {country_bn} – {job_bn} কাজে আগ্রহী। {পছন্দ: PROBASH LINK ঠিক করুক | Agency: {agency_name}}। Ref: {REF}`
- Message (en): `I am interested in {job_en} work in {country_en}. {Preference: let PROBASH LINK assign | Agency: {agency_name}}. Ref: {REF}`
- The button exists only where a complete Ref exists (country + job chosen). Home and how-it-works link to country/job pages instead.
- A click is an interest signal only. **No Lead/Inquiry is created on click.** Leads are created when the message arrives and is identified (existing/extended ingress).
- Show the exact message under the button so the customer sees what will be sent.

## 7. Routing integration (backend — design and review-only candidates)

Existing in repo (verify status in Change 00): `lead_routing` schema with agencies by `position`, a per-account `cursor` for round robin, conversations with permanent ownership, audit and outbox, WhatsApp ingress and controlled reply (`supabase/migrations/202611180001…202611190002`). Required to satisfy Policy A and v2:

1. Parse Ref from the first message (hint only).
2. Eligibility: agency is approved + receiving AND has a **published offering** for the Ref's country-job.
3. If Ref names an eligible agency → assign it; else round robin among eligible agencies for that country-job; none eligible → pending queue + human review (no false success message).
4. Inquiry identity: customer × country-job; a new country-job = new Inquiry; same Inquiry retries don't re-route.
5. Reply template: `PROBASH LINK | {Agency} | Inquiry: {ID} | {country} – {job} | দায়িত্বপ্রাপ্ত: {staff}` + agency profile link; agency/staff identity is in the message content, not in the WhatsApp account profile.
6. Chosen agency unavailable → reason + alternative, consent before reassign; audit every decision.

All of this ships as a design note + migration candidates. Nothing is applied or wired live without the owner's explicit go.

## 8. Internationalisation

Default `bn`; `en` via a header toggle; `<html lang>` follows on public routes only; all public strings in typed dictionaries; catalog names stored in both languages; slugs, codes and Ref language-neutral; switching language keeps the current country/job/agency selection; Bengali-capable font stack (e.g. Noto Sans Bengali) loaded for public routes.

## 9. Acceptance checks (from Business Brief v2 §10 + brief)

- The routing policy shown in UI copy equals the real handoff behaviour; a customer is never reassigned without knowing.
- A new need creates a separate Inquiry; a retry on the same Inquiry creates no duplicate and no new round robin.
- Each assigned Lead has one agency and one staff; a pending state never shows a false success message.
- No agency sees another agency's data; unapproved or unpublished content never appears publicly.
- Bangla/English and the mobile journey work end to end; customer path is WhatsApp; agency application is a separate path.
- Mobile: no horizontal scroll at 360 px, tap targets ≥ 44 px, text contrast ≥ 4.5:1, no colour-only meaning.

## 10. Working rules for coding agents (from the repo's own conventions)

- Read `AGENTS.md` first; this Next.js version differs from training data — read `node_modules/next/dist/docs/` before writing code.
- **One change per command.** Stay inside the stated scope; if something outside it must change, stop and report instead.
- Do not run tests, lint, typecheck or build during an individual change unless the owner asks. Do not deploy. Do not commit unless asked.
- Do not touch management/admin/medical/Takamol flows, AL-only scope behaviour, existing Supabase data, `.env*` files, or `lead_routing` tables (except the explicit design task in Change 11, which produces review-only files).
- Never invent business facts (licence numbers, fees, vacancies, process steps). Use `[placeholder]` and list what the owner must supply.
- After each change, report: files added/changed, decisions needed, how to preview locally, and add an entry to the owner's shared handoff log (`SHARED-HANDOFF.md` in the ChatGPT workspace, per `AGENTS.md`).

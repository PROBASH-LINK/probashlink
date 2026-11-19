# PROBASH LINK — Public Site: coding commands (১৯ নভেম্বর ২০২৬)

**কীভাবে ব্যবহার করবেন**

1. probashlink repo খোলা অবস্থায় Codex বা Claude Code-এ **একবারে একটি** command-block (```text …```) paste করুন। ক্রম: 00 → 12।
2. প্রতিটি change শেষে agent একটি report দেবে। আপনি report পড়ে **"কী দেখবেন"** তালিকা মিলিয়ে অনুমোদন দিলে তবেই পরের command।
3. Change 00 বাদ দেবেন না—এটি কোনো code বদলায় না, শুধু বর্তমান site-এর সঙ্গে নতুন পাতাগুলোর মিল/অমিল বের করে আপনার সিদ্ধান্তের তালিকা দেয়। পরের সব command সেই সিদ্ধান্তের উপর দাঁড়ায়।
4. সব command ধরে নেয়: `handoff/public-site/PUBLIC-SITE-SPEC.md` ও `handoff/public-site/wireframes/png/*.png` repo-তে আছে (এই folder)।
5. আপনার নিয়ম সব command-এ আছে: এক change = এক scope; test/lint/build না চাইলে নয়; deploy নয়; commit নয়; AL-only scope, management/admin, medical/Takamol, বিদ্যমান data ছোঁয়া নয়।

---

## Change 00 — বর্তমান site-এর inventory ও mapping (কোনো code বদল নয়)

**কী হবে:** agent পড়বে, লিখবে না। বর্তমান public route, lead তৈরির পথ, lead_routing migration-এর অবস্থা, ভাষা-ব্যবস্থা—সব তালিকা করে নতুন ৬ পাতার সঙ্গে মিলিয়ে একটি report দেবে, আর আপনার সিদ্ধান্তের প্রশ্নগুলো আলাদা করে দেবে।
**আপনার সিদ্ধান্ত লাগবে (report-এর পর):** `/apply` customer form-এর ভবিষ্যৎ; `/companies/[country]`-র employer তালিকা থাকবে কি; agency profile-এর route বনাম বিদ্যমান `/srp` `/mahmuda` `/ayman`; ভাষা-পদ্ধতি (cookie toggle না URL prefix); catalog data কোথায় থাকবে (Supabase table না typed content)।
**কী দেখবেন:** `handoff/public-site/00-inventory-report.md` তৈরি হয়েছে; অন্য কোনো file বদলায়নি (`git status` এ শুধু ওই file)।

```text
You are working in the probashlink Next.js 16 repository. Read AGENTS.md, AI-HANDOFF.md and handoff/public-site/PUBLIC-SITE-SPEC.md first. In this task do NOT modify any existing file; the only file you may create is handoff/public-site/00-inventory-report.md. No tests, lint, typecheck, build or deploy.

Goal: an inventory and mapping report so the owner can decide before any code changes.

1. Inventory the existing PUBLIC routes and their components: src/app/page.tsx and its sections (Navbar, Hero, Services, Testimonials, CTA, Footer), src/app/companies/[country], src/app/company/*, src/app/services/*, src/app/apply, src/app/srp, src/app/mahmuda, src/app/ayman, src/app/khilkhet, src/app/paltan, src/app/ksa, src/app/visa, src/app/trip, src/app/robots.ts, src/app/sitemap.ts. For each: purpose, data source (hardcoded / Supabase table / API), whether it creates leads (e.g. createLeadWithStaffAssignment in src/app/actions.ts, ApplicationGateway), and which public links point to it.
2. Inventory the lead/WhatsApp plumbing relevant to the handoff: src/app/actions.ts lead creation, src/lib/leads/*, the supabase/migrations files 202611180001 through 202611190002 (lead_routing schema: agency, staff, cursor, conversation, assign_pending, wa_ingress, controlled_reply, staff_lead_scope). For each migration state whether it is live or "review candidate only" based on file headers and handoff notes; do not query production.
3. Inventory internationalisation: any locale/translation mechanism (grep for locale, i18n, lang, translations, dictionary); how <html lang> is set in src/app/layout.tsx; which fonts are loaded.
4. Produce a mapping table: spec page (Home, Country page, Job page, Agency profile, How it works, Agency application, index pages) -> existing route/component -> recommendation (keep / extend / replace / redirect) -> risk -> owner decision needed (yes/no + the question).
5. End with a numbered list "Decisions needed before Change 01", including at least: fate of /apply and ApplicationGateway given the WhatsApp-only customer channel; whether /companies/[country] employer lists remain; routes for agency profiles vs existing /srp, /mahmuda, /ayman; locale strategy (cookie + toggle vs URL prefix) and its impact on existing routes; where the public catalog data should live (new Supabase tables as review-candidate migrations vs typed content files); which existing WhatsApp number/env var is the central number.

Write the report in English with a 10-line Bangla summary at the top. Report when done.
```

---

## Change 01 — public catalog-এর data layer (UI নয়)

**কী হবে:** দেশ, কাজ, agency, agency-র দেশ-কাজ (offerings), agency আবেদন—এই তথ্যের কাঠামো ও publish-নিয়ম (submitted → review → approved → published; paused/archived; ইতিহাস)। public site শুধু published দেখবে। পাঁচ agency-র শুধু নাম seed হবে; লাইসেন্স নম্বর/মেয়াদ/offering খালি থাকবে—আপনি দেবেন।
**আপনার সিদ্ধান্ত লাগবে:** Change 00-এর "data কোথায় থাকবে" উত্তর।
**কী দেখবেন:** নতুন migration file (review candidate header সহ, apply হয়নি) বা typed content module; `src/lib/public-catalog/*` helper; কোনো বিদ্যমান table বা lead_routing ছোঁয়া হয়নি।

```text
Context: handoff/public-site/PUBLIC-SITE-SPEC.md section 5 and decisions D3, D5, D6, D8; the approved answers to Change 00 in handoff/public-site/00-inventory-report.md plus the owner's notes. Scope: data layer only. No UI. No tests/lint/build/deploy. Do not touch lead_routing or any existing table, and do not apply migrations.

Implement the public catalog model for countries, jobs, agencies, agency_offerings and agency_applications using the storage the owner approved (new Supabase tables as a NEW migration file under supabase/migrations following the repo's "Review candidate only" header convention, OR typed content modules).

Requirements:
- bn + en names; stable slugs; uppercase codes: country ISO2 (SA, MY, QA, AE, OM, KW ...), job code (DRV, CON, ELC, WLD, CLN, HOS ...), agency code (ALISLAH, SRP, THAWABET, MAHMUDA, FLYAYMAN — confirm spellings with the owner).
- agencies: slug, code, display_name, type (recruiting|travel), license_no, license_issuer, license_valid_until, license_verify_url, office_address_bn, office_address_en, logo_url, status, published_at.
- agency_offerings: agency, country, job, status (submitted|review|approved|published|paused|archived), valid_until, notes, updated_by, updated_at; plus a history/audit table for agencies and offerings.
- agency_applications: submitted payload (agency name, type, license_no, license file reference, address, contact person, phone, email, requested offerings), status, reviewer_notes, created_at.
- Public readers must only see published rows: RLS policies if tables, and server-only helpers in src/lib/public-catalog/: getPublishedCountries(), getPublishedJobs(), getCountryWithOfferings(slug), getJobWithOfferings(slug), getPublishedAgency(slug), getPublishedAgencies(), getAgenciesForCountryJob(countryCode, jobCode).
- Seed file (NOT applied) with the five current agencies by display name only: AL ISLAH INTERNATIONAL, SRP INTERNATIONAL, THAWABET RECRUITING AGENCY, MAHMUDA GLOBAL, FLYAYMAN. Leave licence fields and offerings empty — never invent them.
Report files added, how the helpers are meant to be called, and open questions.
```

---

## Change 02 — ভাষা (বাংলা/English) ভিত্তি ও toggle

**কী হবে:** public পাতার জন্য bn (default) + en dictionary, header-এ বাংলা | EN toggle, `<html lang>` public route-এ ভাষা অনুযায়ী (management/admin অপরিবর্তিত), ভাষা বদলালে বাছাই (দেশ/কাজ/agency) হারাবে না, বাংলা font (যেমন Noto Sans Bengali) public route-এ।
**আপনার সিদ্ধান্ত লাগবে:** Change 00-এর locale strategy।
**কী দেখবেন:** `src/lib/i18n/*`, `LanguageToggle` component; কোনো পাতা এখনো নতুন করে লেখা হয়নি।

```text
Context: PUBLIC-SITE-SPEC.md section 8, decision D4, and the locale strategy the owner approved after Change 00. Scope: shared i18n foundation for PUBLIC routes only; no page rewrites. No tests/lint/build/deploy.

Implement: a locale resolver (bn default, en) using the approved strategy (cookie + header toggle unless the owner chose URL prefixes); typed dictionaries (src/lib/i18n/bn.ts, src/lib/i18n/en.ts or JSON with a typed accessor); <html lang> following the locale on public routes without affecting management/admin routes; a LanguageToggle component for the public Navbar (labels "বাংলা" and "EN", tap targets >= 44px); a helper to pick catalog names by locale (name_bn/name_en). Preserve current selections (country/job/agency in URL or query) across a language switch. Load a Bengali-capable font (e.g. Noto Sans Bengali via next/font) for public routes if not already present, without changing dashboard fonts. Report files and how to preview locally.
```

---

## Change 03 — WhatsApp handoff button ও Ref (shared component)

**কী হবে:** একটিই নম্বরে আগে-লেখা message খোলার button; Ref নিয়ম `SA-DRV` বা `SA-DRV-ALISLAH`; ঐচ্ছিক agency-পছন্দ (default "PROBASH LINK ঠিক করুক"); button-এর নিচে ঠিক যে message যাবে তার preview; দেশ-কাজ না বাছলে button নিষ্ক্রিয়; click-এ কোনো lead তৈরি হয় না।
**আপনার সিদ্ধান্ত লাগবে:** কেন্দ্রীয় WhatsApp নম্বরের env variable (Change 00 থেকে)।
**কী দেখবেন:** `src/lib/whatsapp-handoff/*` ও `WhatsAppHandoffButton`; message preview বাংলা ও English দুটোতেই ঠিক।

```text
Context: PUBLIC-SITE-SPEC.md section 6 and decision D1 (Policy A). Scope: one shared client component plus pure helpers; no page integration yet. No tests/lint/build/deploy (write the helpers so they are unit-testable, but do not run tests).

Implement src/lib/whatsapp-handoff/ with pure functions buildRef({countryCode, jobCode, agencyCode?}) -> "SA-DRV" | "SA-DRV-ALISLAH", buildMessage(locale, {countryName, jobName, agencyName?}) using exactly the templates in spec section 6, and buildWaLink(number, message) -> https://wa.me/<number>?text=<encoded>. Implement <WhatsAppHandoffButton>: props for selected country/job, the eligible agencies list (from getAgenciesForCountryJob) and locale; an optional agency-preference radio group whose default is "PROBASH LINK ঠিক করুক" / "Let PROBASH LINK assign"; the button is disabled until both country and job are selected; the exact prefilled message is shown under the button; a sticky-bottom-bar variant for mobile; number from NEXT_PUBLIC_PROBASHLINK_WA_NUMBER (missing in dev -> visible warning and disabled button); fire the repo's existing analytics event on click if one exists (fpixel). The click must NOT create a lead or call any server action. All copy from the i18n dictionaries (bn/en). Report.
```

---

## Change 04 — দেশ পাতা (wireframe 02)

**কী হবে:** দেশের পাতা: কাজের তালিকা (radio), প্রতিটিতে "কতটি লাইসেন্সপ্রাপ্ত agency পাঠায়", নিচে স্থির handoff bar (ঐচ্ছিক agency-পছন্দ + WhatsApp button + message preview), "এরপর কী হয়", "টাকা কখন লাগে" box, এই দেশে পাঠানো agency-র তালিকা (যাচাইয়ের লিংক)। সঙ্গে `/countries` index।
**আপনার সিদ্ধান্ত লাগবে:** route (`/countries/[slug]` নতুন, না বিদ্যমান `/companies/[country]` বদলানো) — Change 00 থেকে।
**কী দেখবেন:** 360px মোবাইলে horizontal scroll নেই; শুধু published তথ্য; বিদ্যমান `/companies/[country]` অনুমোদন ছাড়া অপরিবর্তিত।

```text
Context: wireframe handoff/public-site/wireframes/png/02-country-page.png, PUBLIC-SITE-SPEC.md sections 4 and 6, and the route decision from Change 00. Scope: the country page and a simple /countries index only. No tests/lint/build/deploy.

Build the country page per the wireframe: header with back link and LanguageToggle; breadcrumb; country name (bn/en) and flag; job list as radio rows showing "N licensed agencies send" computed from published offerings; the sticky handoff bar using WhatsAppHandoffButton with the optional agency preference (eligible agencies for the selected job); the "what happens next" three steps; the "when do you pay?" box linking to /how-it-works (no amounts anywhere); the list of agencies that send to this country, each linking to its profile for verification. Data only through src/lib/public-catalog helpers (published rows). Mobile-first: works at 360px without horizontal scroll, tap targets >= 44px, contrast >= 4.5:1. Leave existing /companies/[country] untouched unless the owner approved replacing it; if approved, add redirects rather than deleting. Report.
```

---

## Change 05 — কাজ পাতা (wireframe 03)

**কী হবে:** দেশ পাতার আয়না: কাজ → দেশ বাছাই → একই handoff bar। সঙ্গে `/jobs` index।
**কী দেখবেন:** দেশ পাতার সঙ্গে একই component ব্যবহার; Ref একই নিয়মে।

```text
Context: wireframe handoff/public-site/wireframes/png/03-job-page.png, PUBLIC-SITE-SPEC.md sections 4 and 6; Change 04 is done. Scope: the job page /jobs/[slug] and a simple /jobs index only. No tests/lint/build/deploy.

Build the job page as the mirror of the country page: header, breadcrumb, job name (bn/en) with icon placeholder and a short owner-supplied description placeholder; country list as radio rows with "N licensed agencies send" counts; the same sticky handoff bar (WhatsAppHandoffButton with optional agency preference for the selected country-job); "what happens next"; the list of agencies that send for this job with profile links. Reuse the components from Change 04 — do not fork them. Published data only. Report.
```

---

## Change 06 — agency পাতা ও directory (wireframe 04)

**কী হবে:** `/agencies/[slug]`: logo/নাম/ধরন badge, লাইসেন্স block (নম্বর, ইস্যুকারী, মেয়াদ, সরকারি তালিকায় যাচাইয়ের লিংক থাকলে), অফিস ঠিকানা (ফোন নয়), কোন দেশে কী কাজ (দেশ পাতায় লিংক), "এই agency-র সঙ্গে কথা বলুন" box (offering radio + WhatsApp button, Ref-এ agency), অনুপলব্ধ হলে বিকল্পের নোট। সবার এক template; AL ISLAH-ও। `/agencies` directory।
**আপনার সিদ্ধান্ত লাগবে:** বিদ্যমান `/srp` `/mahmuda` `/ayman` redirect হবে না থাকবে (Change 00)।
**কী দেখবেন:** কোনো rating/testimonial/ranking নেই; "PROBASH LINK যাচাইকৃত" badge শুধু published agency-তে।

```text
Context: wireframe handoff/public-site/wireframes/png/04-agency-page.png, PUBLIC-SITE-SPEC.md sections 4, 6 and 3 (D1 Policy A, D6, D8, v2 rule: no unverified badges, ratings or testimonials). Scope: /agencies/[slug] and a simple /agencies directory. No tests/lint/build/deploy.

Build the agency profile: header (logo placeholder, display_name, type badge recruiting|travel, the badge "PROBASH LINK যাচাইকৃত" only when status = published); licence block (license_no, issuer, valid_until, external "verify in government list" link only when license_verify_url exists; show "[not provided]" placeholders otherwise, never invent); office address (no phone number — all contact goes through the central WhatsApp number); offerings table country -> jobs linking to country pages; the CTA box "talk to this agency" with an offering radio list and WhatsAppHandoffButton carrying this agency's code in the Ref; the notice that if this agency cannot take the inquiry the customer is told why and offered an alternative, never reassigned silently; the "received this agency on WhatsApp? compare name and licence" note. One template for every agency including AL ISLAH; no ranking, ratings, reviews or success claims. Map existing /srp, /mahmuda, /ayman as the owner decided in Change 00 (redirect or leave untouched). Report.
```

---

## Change 07 — হোম পাতা (wireframe 01)

**কী হবে:** hero (এক বাক্য + তিন বিশ্বাস-লাইন), দেশ দিয়ে খুঁজুন grid, কাজ দিয়ে খুঁজুন grid, কীভাবে কাজ হয় (৩ ধাপ), যাচাইকৃত agency তালিকা (published), দালাল-সতর্কতা box, agency-দের জন্য band, footer। হোমে WhatsApp button নেই। Testimonials থাকবে কি না—আপনার সিদ্ধান্ত (v2: অপ্রমাণিত প্রশংসা নয়)।
**কী দেখবেন:** বিদ্যমান office লিংক (/khilkhet, /paltan, /ksa) Change 00-এর সিদ্ধান্ত অনুযায়ী; Navbar-এ ভাষা toggle।

```text
Context: wireframe handoff/public-site/wireframes/png/01-home.png, PUBLIC-SITE-SPEC.md section 4 (Home rules), decisions from Change 00 about legacy sections. Scope: src/app/page.tsx and the public Navbar/Footer links only. No tests/lint/build/deploy.

Restructure the home page per the wireframe: hero with one headline and three trust lines (licensed agencies, one WhatsApp number, know when money is due); "find by country" grid (published countries, flag placeholders) linking to country pages; "find by job" grid linking to job pages; "how it works" three steps (customer's preferred agency, otherwise round robin among licensed agencies); verified agencies list (published only, linking to profiles); broker-warning box with an owner-supplied copy placeholder linking to /how-it-works; agency CTA band linking to /agencies/apply; footer links (how it works, agencies, for agencies, contact, language). No WhatsApp button on the home page. Keep Navbar/Footer components but update links and add LanguageToggle. Remove or hide the Testimonials section unless the owner confirmed verifiable content. Keep the existing office links (/khilkhet, /paltan, /ksa) exactly as decided in Change 00. Report.
```

---

## Change 08 — "বিদেশ যাওয়ার ধাপ" পাতা (wireframe 05)

**কী হবে:** `/how-it-works`: ৭ ধাপের timeline (প্রতিটিতে "কী হয়", "আপনার লাগে", "টাকা: হ্যাঁ/না/[?]"—অঙ্ক নয়), দালাল চেনার লক্ষণ, PROBASH LINK-এর নিয়ম, হোমে ফেরার CTA। সব লেখা placeholder—publish-এর আগে আপনার বাস্তব প্রক্রিয়া অনুযায়ী বসাতে হবে।
**কী দেখবেন:** কোথাও টাকার অঙ্ক নেই; ধাপের তথ্য data হিসেবে (dictionary/content file) যাতে আপনি নিজে বদলাতে পারেন।

```text
Context: wireframe handoff/public-site/wireframes/png/05-steps-page.png, PUBLIC-SITE-SPEC.md section 4 and decision D7 (no amounts). Scope: /how-it-works only. No tests/lint/build/deploy.

Build the steps page: intro; a vertical timeline of steps defined as data (bn/en) with fields title, whatHappens, whatYouNeed, money ("yes" | "no" | "unknown") rendered as a pill — never an amount; the seven example steps from the wireframe as placeholders (choose country & job; agency assignment & first conversation; documents; medical; visa processing; government clearance & training; ticket & travel) clearly marked as placeholders to be replaced by the owner's real process; a "how to recognise a broker" checklist (placeholder items); a "PROBASH LINK rules" list; a primary CTA back to the home page sections (no WhatsApp button here). Put all copy in the i18n dictionaries or a content file so the owner can edit it without touching components. Report and list exactly which texts the owner must supply.
```

---

## Change 09 — agency আবেদন form (wireframe 06)

**কী হবে:** `/agencies/apply`: ফর্ম (নাম, ধরন, লাইসেন্স নম্বর, লাইসেন্সের কপি upload, ঠিকানা, যোগাযোগের ব্যক্তি, ফোন/WhatsApp, email, দেশ-কাজ rows, সম্মতি) → `agency_applications`-এ status "submitted" → acknowledgement। public-এ কিছু দেখা যায় না। spam রোধ। আপনাকে জানানোর পথ (email/WhatsApp/internal task)—আপনার সিদ্ধান্ত।
**কী দেখবেন:** upload private storage-এ; জমা দিলে কোনো listing তৈরি হয় না।

```text
Context: wireframe handoff/public-site/wireframes/png/06-agency-apply.png, PUBLIC-SITE-SPEC.md sections 4 and 5, decision D3, v2 publication lifecycle. Scope: /agencies/apply page and its server action only. No tests/lint/build/deploy.

Build the agency application: intro (benefits: leads by round robin / direct choice, one WhatsApp centre, own branding), "what you need" box, the form (agency name; type recruiting|travel; licence number; licence copy upload image/PDF to a PRIVATE storage location following the repo's existing storage conventions; office address; contact person; phone/WhatsApp; email; repeatable country-job rows from the published countries/jobs lists; truthfulness and verification consent checkbox), server-side validation, honeypot + basic rate limiting, a server action that writes to agency_applications with status "submitted" and creates NO public listing, an acknowledgement screen with the three "what happens next" steps. Notify the owner through the channel the owner chose (email / WhatsApp template / internal task) — if not decided, log and report instead of guessing. Report.
```

---

## Change 10 — ভিতরের publication review (আপনার admin)

**কী হবে:** বিদ্যমান admin/management-এর ভিতরে owner-only পাতা: আবেদন ও offerings-এর তালিকা, edit, approve → publish, pause/archive, ইতিহাস। অন্য admin flow অপরিবর্তিত।
**আপনার সিদ্ধান্ত লাগবে:** কোন role/account approve করতে পারবে।
**কী দেখবেন:** approve ছাড়া কিছুই public হয় না; প্রতিটি পরিবর্তনের ইতিহাস দেখা যায়।

```text
Context: PUBLIC-SITE-SPEC.md sections 3 and 5 (D5, publication lifecycle), Change 01 data layer, Change 09 applications. Scope: an owner-only review area inside the existing admin/management app, following its existing auth/role patterns; no changes to other admin flows. No tests/lint/build/deploy.

Build: a list of agency applications and agency offerings with status filters; detail/edit views for agency profile fields and offerings; actions approve -> publish, request correction (review notes), pause, archive; central editing by the owner; every action written to the history/audit table with actor and timestamp; publishing an application creates/updates the agency and its offerings with status published. Role: only the account(s) the owner names may approve/publish — ask if undecided. Report.
```

---

## Change 11 — routing integration-এর design (review-only; live wiring নয়)

**কী হবে:** বিদ্যমান `lead_routing` (position/cursor round robin, স্থায়ী ownership, ingress, controlled reply) কীভাবে নীতি A ও v2 নিয়ম মানবে—design note + migration candidate (apply নয়): Ref parse, যোগ্যতা (published offering + approved/receiving), নির্বাচিত agency, যোগ্যদের মধ্যে round robin, pending queue, Inquiry identity, reply template। কোনো message পাঠানো বা live wiring নয়।
**আপনার সিদ্ধান্ত লাগবে:** design পড়ে go/no-go; "একই দেশ-কাজে অন্য agency" নীতি।
**কী দেখবেন:** শুধু `handoff/public-site/11-routing-design.md` ও review-candidate SQL; কোনো live table বদলায়নি।

```text
Context: PUBLIC-SITE-SPEC.md section 7 and decisions D1/D2; Business Brief v2 sections 5-6 (Customer vs Inquiry, Ref vs Inquiry ID, ownership rules); existing supabase/migrations 202611180002 (lead_routing), 202611180004 (wa_ingress), 202611180006 (controlled_reply). Scope: DESIGN ONLY — produce handoff/public-site/11-routing-design.md and, if appropriate, review-candidate SQL files with the repo's "Review candidate only" header. Do not apply migrations, do not change live tables, do not send messages, no tests/build/deploy.

Design how the existing cursor-based round robin becomes Policy A: (1) parse the Ref from the first inbound message as a hint; (2) eligibility = agency approved AND receiving AND has a published offering for the Ref's country-job; (3) if the Ref names an eligible agency assign it, else round robin among eligible agencies for that country-job (per-country-job or global cursor — recommend one with reasons), none eligible -> pending queue + human review with no false success message; (4) Inquiry identity per customer x country-job, new country-job = new Inquiry, retries on the same Inquiry never re-route; (5) reply template "PROBASH LINK | {Agency} | Inquiry: {ID} | {country} – {job} | দায়িত্বপ্রাপ্ত: {staff}" plus the agency profile link, in the customer's language; (6) chosen agency unavailable -> reason + alternative, consent before reassignment; (7) audit of every decision; (8) idempotency, retry limits, stop/override and human handoff. List exact table/function changes, risks, and the owner decisions still open (same country-job with another agency: new Inquiry or transfer; SLAs). Report.
```

---

## Change 12 — পুরোনো public পাতা, redirect ও SEO

**কী হবে:** Change 00-এর সিদ্ধান্ত অনুযায়ী পুরোনো public পাতার redirect/decommission; `sitemap.ts`/`robots.ts`-এ নতুন route; bn/en metadata ও OG tag; 404 পাতা। কিছুই মোছা নয়—redirect।
**কী দেখবেন:** পুরোনো লিংক ভাঙে না; sitemap-এ নতুন পাতা।

```text
Context: decisions recorded after Change 00 about legacy public pages, PUBLIC-SITE-SPEC.md section 4; Changes 04-09 are done. Scope: redirects, sitemap/robots, metadata only. No deletions. No tests/lint/build/deploy.

Implement the approved redirects for legacy public routes (e.g. /companies/[country] -> /countries/[slug], /srp /mahmuda /ayman -> /agencies/[slug]) using Next.js redirects or route handlers as the owner decided; update src/app/sitemap.ts and robots.ts for /countries, /jobs, /agencies, /how-it-works, /agencies/apply; add bn/en page metadata (title, description) and Open Graph tags for the new pages; ensure a helpful 404 for unknown country/job/agency slugs that links back to the index pages. Do not remove any existing route or component. Report and list which old URLs now redirect where.
```

---

### পরে (এই তালিকার বাইরে, আপনার সিদ্ধান্তের অপেক্ষায়)
- Visual design (রং, হরফ, logo, ছবি) — wireframe ঠিক হলে; v2-র palette প্রস্তাব (cobalt/teal/coral) একটি option।
- Follow-up/escalation automation ও content-validity reminders (v2 §8) — routing design অনুমোদনের পর।
- Chrome extension/management workflow-এর সঙ্গে সম্পর্ক — এই public-site কাজের বাইরে।

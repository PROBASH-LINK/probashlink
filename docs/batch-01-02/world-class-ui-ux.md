# PROBASH LINK — Batch 01 & 02 · World-class Enterprise UI/UX Transformation

**ব্রাঞ্চ:** `codex/batch-01-02-world-class-ui-ux` (base `5f1bb1c7`, প্রাইমারি checkout অপরিবর্তিত) · **worktree:** `.worktrees/batch-01-02-ui-ux` · **বাস্তবায়ন কমিট:** `f641414a` (এই ডক পরের কমিটে) · **তারিখ:** ২৬ নভেম্বর ২০২৬

এই রিপোর্টের প্রতিটি সংখ্যা আসল রান থেকে নেওয়া। যা মাপা হয়নি, তা "মাপা হয়নি" বলে লেখা আছে। কোনো production deploy, hosted migration, GitHub main merge, PR #20 পরিবর্তন, আসল WhatsApp/বিজ্ঞাপন/আর্থিক লেনদেন হয়নি। সব ডেটা synthetic fixture (disposable PGlite + loopback transport)।

---

## ১. রুট ইনভেন্টরি (Batch 01 & 02)

| রুট | স্প্রিন্ট | অবস্থা | রূপান্তরের ধরন |
|---|---|---|---|
| `/login`, `/login?intent=…`, কোম্পানি লগইন (`CompanyLoginPage`) | 01 | ✅ | সিঙ্গেল-পেজ: একটি কেন্দ্রীভূত কার্ড, উপরে নেভি ব্র্যান্ড ব্যান্ড; বাংলা/ইংরেজি, Light/Dark; auth লজিক অপরিবর্তিত |
| `/admin` (Executive overview, Agency management, Users & permissions, Approvals, Audit & security, System & integrations), `/grand-master` | 02–04, 09, 12 | ✅ | Master shell নেভি রেল + সায়ান অ্যাকটিভ, ব্র্যান্ড লকআপ, ভাষা/থিম কন্ট্রোল, KPI/টেবিল টোকেন; legacy `?view=` ভিউ palette-টোকেনে |
| `/central` (Overview, Tasks, Recruitment, Finance, Activity, তুলনা) | 02, 13 | ✅ | `EnterpriseShell` (সম্পূর্ণ পুনর্গঠন), স্ট্যাটাস পিল, KPI কার্ড, মোবাইল সেকশন-স্ট্রিপ |
| `/agency-admin` (Overview, Staff, Recruitment, Finance, Communications, Reports, Settings) | 03–06, 14 | ✅ | `EnterpriseShell`, কনটেক্সট বার, data-tone স্ট্যাটাস |
| `/staff-dashboard` (Finance Staff, Operations Staff, Team Leader — সব সেকশন) | 05–07, 15 | ✅ | `EnterpriseShell`, রোল/এজেন্সি পিকার কনটেক্সট বারে, সেকশন আইকন |
| `/marketing-dashboard` (Overview, Leads, Inquiries, Tasks, Campaigns, Inbox, Analytics, Activity) | 08, 16 | ✅ | `EnterpriseShell`; Medical marketing ক্লাস অক্ষত (fallback টোকেন) |
| `/audit-center` (সব রোল স্কোপ, টাইমলাইন/টেবিল, CSV export) | 17 | ✅ | `EnterpriseShell`, স্কোপ সিলেক্টর কনটেক্সট বারে, টাইমলাইন অ্যাকসেন্ট |
| `/workflow-center` (Workflow & Approval Center, সব রোল) | 10, 18 | ✅ | `EnterpriseShell`, ট্যাব নেভ, KPI অটো-ফিল গ্রিড |
| `/management/agencies/access-control` ("আমার কর্মক্ষেত্র ও অনুমতি") | 11 | ✅ | `EnterprisePage` — দ্বিভাষিক, ড্যাশবোর্ড খোলার প্রাইমারি লিংক, permission chips |
| `/agency-invitations` | 14 | ✅ | `EnterprisePage` + দ্বিভাষিক `InvitationList`, statusTone ব্যাজ (ডিফল্ট বাংলা অপরিবর্তিত) |
| `/auth/callback`, `/reset-password`, `/set-password` | 01 | ➖ | লজিক-পেজ; UI পরিবর্তন নয় (callback কোনো UI নেই) |
| `/management/dashboard/*` (legacy staff workspace, ৬০+ রুট), `/management/agencies/*` (legacy), `/admin/*` সাব-অ্যাপ (AI, companies modules, meta-triage ইত্যাদি) | 01–10 legacy | ⚠️ আংশিক | শুধু shared `--ui-*` palette (`workspace-palette.css`) নেভি/সায়ানে retune; শেল/লেআউট পুনর্গঠন হয়নি — §১৯ দেখুন |
| পাবলিক সাইট `(market)`, Medical (`/medical*`, `src/components/medical-ui`) | — | ⛔ স্পর্শ করা হয়নি | নিষেধাজ্ঞা অনুযায়ী |

## ২. বাস্তবায়ন সারসংক্ষেপ

- **একটি ডিজাইন সিস্টেম** (`src/components/enterprise-ui/theme.css`): scoped টোকেন `[data-enterprise-ui]` / `[data-enterprise-palette]`-এর নিচে, `light-dark()` + `color-scheme` দিয়ে Light/Dark/System। পাবলিক সাইটের `<html data-theme="dark">` এবং Medical-এর `[data-medical-ui]` থিম অপরিবর্তিত।
- **প্রিমিয়াম শেল** (`EnterpriseShell`): নেভি রেল (২৫২px / ৭৬px collapsed, অবস্থা মনে রাখে), ব্র্যান্ড লকআপ, সেকশন নেভিগেশন, সংশ্লিষ্ট কর্মক্ষেত্রের লিংক, অ্যাকাউন্ট চিপ + সাইন-আউট, টপবার (h1, অ্যাকশন, ভাষা, থিম, রিফ্রেশ), কনটেক্সট বার (এজেন্সি/রোল/স্কোপ পিকার), নোটিস, একটি `<main>`, skip-link, মোবাইলে sticky সেকশন-স্ট্রিপ + `<dialog>` ড্রয়ার।
- **ফোকাসড পেজ** (`EnterprisePage`): লগইন-পরবর্তী হালকা পেজগুলোর জন্য (access-control, invitations)।
- **পছন্দ** (`EnterpriseDisplayProvider`): ভাষা shared key `probashlink-master-language` (localStorage + window event) — Master, Batch 02 ড্যাশবোর্ড ও Medical একই ভাষা পড়ে; থিম `probashlink-enterprise-theme`। দুটোই কুকি দিয়ে SSR-এ seed হয়, তাই রিফ্রেশে ফ্ল্যাশ নেই। পেজের নিজস্ব ডিফল্ট কখনো "পছন্দ" হিসেবে সংরক্ষিত হয় না।
- **ব্র্যান্ড অ্যাসেট** (`public/branding/enterprise/*.webp`): মালিকের ব্র্যান্ড শিট থেকে লকআপ (light/dark), মার্ক ও আইকন; `EnterpriseBrand` কম্পোনেন্টে `next/image`।
- **পাঁচ ড্যাশবোর্ড + দুই কেন্দ্র** শেলে বসানো হয়েছে; প্রতিটির ডেটা-হুক, API কল, permission গার্ড, Maker–Checker–Poster UI, রিসিট/টাস্ক ফ্লো অপরিবর্তিত (শুধু মার্কআপ/ক্লাস বদল)।
- **Master Control Center**: `MasterControlCenter` নিজস্ব শেল রাখে (তিনটি palette ব্লক নেভি/সায়ানে retune, নেভি রেল, ভাষা+থিম কন্ট্রোল, মোবাইল ড্রয়ারে থিম)। legacy operational overview টেবিল ডার্ক মোডে টোকেনাইজড।
- **লগইন**: `VerifiedLogin` — মালিকের নির্দেশে সিঙ্গেল পেজ: সব প্রস্থে একটি কেন্দ্রীভূত কার্ড, উপরে নেভি ব্র্যান্ড ব্যান্ড (গ্লোব-আর্ক, সায়ান গ্লো, ডট-গ্রিড, লোগোর গ্লো), ক্যানভাসে হালকা আর্ক মোটিফ। কার্ড: "Sign in" → Google → ইমেইল/পাসওয়ার্ড → "Invited team members only." → About · Privacy Policy; ভাষা/থিম কন্ট্রোল কার্ডের ঠিক উপরে মাঝ বরাবর; গ্রেডিয়েন্ট প্রাইমারি বাটন (`light-dark()`), সায়ান ফোকাস-গ্লো। মালিকের নির্দেশে অতিরিক্ত কপি (স্বাগত-বাক্য, বর্ণনা, ট্যাগলাইন, নিচের নোট, ফুটার ব্র্যান্ড-নাম) বাদ। `signInWithOAuth`, resume, callback error, retry লজিক এক লাইনও বদলায়নি (৯/৯ `login-initialization` টেস্ট)।

## ৩. ডিজাইন সিস্টেম

| স্তর | ফাইল | বিষয়বস্তু |
|---|---|---|
| টোকেন | `src/components/enterprise-ui/theme.css` (১৭৫ লাইন) | ব্র্যান্ড, অ্যাকসেন্ট, প্রাইমারি, semantic (info/success/warning/danger/violet + soft), নিউট্রাল (canvas/surface/raised/sunken/ink/muted/subtle/line), focus, radius, shadow, type scale, motion; alias `--ink/--surface/--line/--background`; `--ui-*` override; base element styles; reduced-motion; print |
| শেল | `EnterpriseShell.tsx` + `shell.module.css` (১৭৬ লাইন) | রেল, টপবার, কনটেক্সট বার, ড্রয়ার, মোবাইল স্ট্রিপ, collapsed রেল |
| পেজ | `EnterprisePage.tsx` + `page.module.css` + `page-styles.ts` | কার্ড, facts, chips, choices, status, link/button, badge, footer |
| কন্ট্রোল | `EnterprisePreferences.tsx` + `display-controls.module.css` | ভাষা সেগমেন্ট (বাংলা/English), থিম সেগমেন্ট (Light/Dark/System, `aria-pressed`) |
| ব্র্যান্ড | `EnterpriseBrand.tsx` + `brand.module.css` | lockup / mark / icon, light/dark |
| লজিক | `src/lib/enterprise-ui/{preferences,language-store,display-store,server,status}.ts` | কুকি/স্টোরেজ, `useSyncExternalStore` স্টোর, `statusTone()`, বাংলা সংখ্যা, BDT, ঢাকা সময় |
| ড্যাশবোর্ড স্কিন | `central-dashboard.module.css`, `staff-dashboard.module.css`, `marketing-dashboard.module.css`, `audit-center.module.css`, `workflow.module.css`, `master-*.module.css`, `login.module.css`, `workspace-palette.css` | একই ক্লাসনাম, টোকেনভিত্তিক মান; Medical-ব্যবহৃত ক্লাস verbatim বা fallback চেইন সহ |

কম্পোনেন্ট প্যাটার্ন: KPI কার্ড (বাম অ্যাকসেন্ট বার, `data-state`), রেকর্ড সারি + স্ট্যাটাস পিল (`data-tone`), ফিল্টার ফর্ম, pager, confirm গ্রুপ, নোটিস, খালি/লোডিং/denied/unavailable অবস্থা — সবই আগের লজিক থেকে, নতুন ভিজ্যুয়াল ভাষায়।

## ৪. প্যালেট ও টাইপোগ্রাফি

ব্র্যান্ড (মালিকের শিট): Royal Navy `#0B1533`, Electric Cyan `#00C8E8`, Pure White `#FFFFFF`, Cool Silver `#A6BED1`। মেডিকেল স্লিপের গাঢ় নীল `#103F88` → উজ্জ্বল নীল `#0B6DD1` সেকেন্ডারি (প্রাইমারি বাটন, হিরো গ্রেডিয়েন্ট, info)।

| ভূমিকা | Light | Dark |
|---|---|---|
| ব্র্যান্ড / রেল | `#0B1533` | `#060C22` |
| অ্যাকসেন্ট | `#00C8E8` | `#00C8E8` |
| প্রাইমারি অ্যাকশন / টেক্সট-অন-প্রাইমারি | `#103F88` / `#FFFFFF` | `#00C8E8` / `#0B1533` |
| অ্যাকসেন্ট ইনক (লিংক, অ্যাকটিভ) | `#0B6DD1` | `#67E8F9` |
| ক্যানভাস / কার্ড / raised / sunken | `#F3F6FA` / `#FFFFFF` / `#E9EFF6` / `#F7F9FC` | `#0A1128` / `#111B3A` / `#182452` / `#0E1733` |
| ইনক / মিউটেড / লাইন / লাইন-স্ট্রং | `#0B1533` / `#4B5B75` / `#DCE4EE` / `#A6BED1` | `#F5F8FC` / `#B9C7DA` / `#233061` / `#34457A` |
| success / warning / danger / violet | `#047857` / `#9A4F00` / `#B91C32` / `#6D28D9` | `#34D399` / `#FBBF24` / `#F87171` / `#C4B5FD` |

টাইপোগ্রাফি: `'Hind Siliguri', 'Plus Jakarta Sans', system-ui` (বাংলা-প্রথম; `data-natural-case` — কোনো all-caps নয়); স্কেল xs 12 / sm 13 / base 14.5 / md 16 / lg 18 / xl 22 / 2xl 28; শিরোনাম weight 700, letter-spacing −0.012em; সংখ্যা tabular।

## ৫. পাঁচ ড্যাশবোর্ডের ফলাফল

| ড্যাশবোর্ড | কী বদলেছে | কী অক্ষত |
|---|---|---|
| Master (`/admin`) | নেভি রেল, সায়ান অ্যাকটিভ, ব্র্যান্ড, ভাষা+থিম কন্ট্রোল (ডেস্কটপ টপবার / মোবাইল ড্রয়ার), KPI পিগমেন্ট, প্ল্যাটফর্ম ট্যাব, operational টেবিল ডার্ক-সেফ | সব সেকশন, legacy views, auth gate, ৩-এজেন্সি নিয়ম |
| Central (`/central`) | সম্পূর্ণ শেল, `#central-agency` পিকার কনটেক্সট বারে, "2/3 active assignments" ব্যাজ, স্ট্যাটাস পিল | `useCentralData`, permission-ভিত্তিক সেকশন, task confirm |
| Agency Admin (`/agency-admin`) | শেল, "কার্যকর অনুমতি (n)" চিপ, সেকশন আইকন | staff grant/invite/revoke ফ্লো, scoped sources |
| Staff (`/staff-dashboard`) | শেল, রোল+এজেন্সি পিকার, "Effective permissions" চিপ, সেকশন আইকন ম্যাপ | ReceiptCreation, ProcessingUpdate, follow-up confirm |
| Marketing (`/marketing-dashboard`) | শেল, Medical marketing লিংক (preview-এ), স্ট্যাটাস টোন | Meta/CRM রেকর্ড, read-only detail, takeover |
| Audit Center / Workflow Center | শেল, স্কোপ সিলেক্টর কনটেক্সট বারে, টাইমলাইন/ট্যাব | export journal, approval কমান্ড, tenant binding |

## ৬. সাত রোলের যাচাই

Fixture সেশন (Sprint 18 seed) দিয়ে প্রতিটি রোল নিজের ড্যাশবোর্ডে রেন্ডার ও স্ক্রিনশট হয়েছে: Grand Master/Master (`masterId`), Central Admin (`central_admin` grant), Agency Admin (`agencyAdminId`), Finance Staff (`financeId`), Operations Staff (`opsId`), Team Leader (`leaderId`), Marketing (`marketingId`) — ২৭টি পেজ × ৪ মোড × ২ ডিভাইস। ব্রাউজার রিগ্রেশন স্যুট (§১৪) একই রোলগুলোর authorization সীমানা পুনরায় প্রমাণ করেছে: অননুমোদিত সেশন 401/403, cross-agency পাঠ অস্বীকৃত, revoke-এর পর পরের read বন্ধ। Central Admin-এর Finance স্ক্রিনশটের জন্য fixture-এ শুধু `finance.report.view` + `finance.receipt.view` (read-only) যোগ করা হয়েছে — hosted ডেটায় কিছু নয়।

## ৭. লোকালাইজেশন (বাংলা + English)

- এক শেয়ার্ড ভাষা-স্টোর; টপবার সেগমেন্ট (বাংলা | English) সব প্রস্থে দৃশ্যমান (মোবাইলেও), `lang` অ্যাট্রিবিউট রুটে।
- শেল, কন্ট্রোল, লগইন, access-control, invitations, Master ক্যাপশন ("AI ওয়ার্কস্পেস", "লার্নিং স্টুডিও") — নতুন সব কপি `t(en, bn)`।
- বাংলা সংখ্যা/তারিখ (`localizeDigits`, `formatDhakaTime`), BDT ফরম্যাট।
- ডিফল্ট: আগের মতো — লগইন/ড্যাশবোর্ড English, invitations ও access-control বাংলা; ব্যবহারকারী একবার বাছলে সব সারফেসে সেটিই।
- পরীক্ষিত: §১৪-এর `preferences-check` (ভাষা বদলে রুট/এজেন্সি/সেকশন/টাইপ করা টেক্সট অক্ষত) ও sprint13–18 ব্রাউজার স্যুটের বাংলা ধাপ।

## ৮. Light / Dark / System

- থিম বদল সম্পূর্ণ client-side (`useSyncExternalStore` + localStorage + কুকি) — কোনো navigation নেই; ভাষা বদল `router.refresh()` — URL, query, client state অক্ষত।
- `[data-enterprise-theme]` + CSS `color-scheme` → native কন্ট্রোল, scrollbar, `<select>` ও ডার্কে ঠিক; ছবি/লোগো কখনো invert হয় না।
- Master, Central, Agency, Staff, Marketing, Audit, Workflow, Login, access-control, invitations — সব ডার্কে স্ক্রিনশট আছে (গ্যালারি)।
- স্বাধীনতা প্রমাণ: `preferences-check` — বাংলা→ডার্ক→রিলোড→English→Light; প্রতিটি ধাপে অন্য পছন্দ অপরিবর্তিত।

## ৯. আগে / পরে

| সেট | স্ক্রিনশট | মোড | overflow সমস্যা |
|---|---|---|---|
| আগে (baseline `5f1bb1c7`, আলাদা worktree build) | ১০৮ (২৭ পেজ × bn/en light × desktop 1440 / mobile 390) | light | ০ |
| পরে (চূড়ান্ত কমিট) | ২১৬ (২৭ পেজ × ৪ মোড × ২ ডিভাইস) | bn/en × light/dark | ০ |

অবস্থান: `.worktrees/batch-01-02-ui-ux/output/batch-01-02-ui-ux/{before,after}/` + `capture-report.json` (প্রতিটি শটের URL, overflow, landmark, console error)। স্ক্রিনশটে শুধু synthetic fixture নাম ("Fixture ALISLAH", "Synthetic routing worker"); কোনো আসল ব্যক্তি/গ্রাহক/আর্থিক তথ্য নেই। স্ক্রিনশট repo-তে কমিট করা হয়নি (৪৪ MB); ক্যাপচার স্ক্রিপ্ট কমিট করা, পুনরুৎপাদনযোগ্য।

## ১০. তুলনা গ্যালারি

- **URL:** http://localhost:3101/ (`node tests/visual/batch-01-02-ui-ux/serve.mjs` — loopback-only static server, চালু আছে)
- ফাইল: `output/batch-01-02-ui-ux/index.html` (`gallery.mjs` দিয়ে তৈরি)
- বিষয়বস্তু: পেজ ইনডেক্স (২৭), ব্র্যান্ড প্যালেট টেবিল, প্রতিটি পেজে "আগের ডিজাইন" (en/bn desktop + mobile) এবং "নতুন ডিজাইন" ডেস্কটপ ৪ মোড + মোবাইল ৪ মোড; প্রতিটি ছবি ক্লিকে লাইটবক্স/নতুন ট্যাবে পূর্ণ আকারে; overflow থাকলে লাল চিহ্ন।

## ১১. ডেস্কটপ ও মোবাইল (রেসপন্সিভ সুইপ)

`capture.mjs --widths=320,375,390,768,1024,1440,1672,1920` — ১০টি প্রতিনিধি পেজ (login, my-workspaces, master-administration, central-overview, agency-overview, staff-finance-overview, staff-operations-tasks, marketing-overview, audit-center, workflow-center):

| রান | শট | horizontal overflow | একাধিক `<main>` / h1 নেই |
|---|---|---|---|
| English · Light · ৮ প্রস্থ | ৮০ | ০ | ০ |
| বাংলা · Dark · 320/768/1024/1920 | ৪০ | ০ | ০ |

ব্রেকপয়েন্ট: ≥1024 রেল + টপবার; 600–1023 রেল → sticky সেকশন-স্ট্রিপ, h1 টপবারে; <600 ব্র্যান্ড + ভাষা + রিফ্রেশ; ≤420 ব্র্যান্ড আইকন, ভাষা সেগমেন্ট সংকুচিত। মোবাইলে সেকশন বাটন ড্রয়ারে লুকানো নয় (ব্রাউজার স্যুটের শর্ত)।

## ১২. অ্যাক্সেসিবিলিটি (WCAG 2.2 AA লক্ষ্য)

মাপা/যাচাই করা:
- কনট্রাস্ট (গণনা করা): ইনক/কার্ড 17.96:1 (light), 15.88:1 (dark); মিউটেড 6.88:1 / 9.86:1; রেলে টেক্সট 16.86:1, মিউটেড 9.33:1, সায়ান 8.92:1; প্রাইমারি বাটন 10.05:1 (light) / 8.92:1 (dark); লিংক `#0B6DD1` 5.09:1; success/warning/danger light 5.48 / 6.01 / 6.41, dark 8.80 / 10.13 / 6.11 — সব AA (≥4.5:1) পাস।
- Landmark: প্রতিটি পেজে ঠিক একটি `<main>`, একটি h1, `<aside aria-label>`, `<nav aria-label>` — সব ৩৩৬ রেসপন্সিভ ও ক্যাপচার শটে স্বয়ংক্রিয়ভাবে যাচাই।
- Skip-link, `:focus-visible` রিং (2px, `--ent-focus`), `aria-pressed` সেগমেন্ট, `aria-label`/`title` আইকন বাটন, `aria-expanded/controls` মেনু, `<dialog>` ড্রয়ার (Esc/বাইরে ক্লিকে বন্ধ), `prefers-reduced-motion` সম্মান, টাচ টার্গেট ≥32px (সেগমেন্ট) / ≥40px (আইকন)।
- মাপা হয়নি: স্বয়ংক্রিয় axe/Lighthouse অডিট ও স্ক্রিন-রিডার ম্যানুয়াল পাস চালানো হয়নি।

## ১৩. পারফরম্যান্স তুলনা

Build manifest থেকে প্রতিটি রুটের client JS (uncompressed, শেয়ার্ড framework chunk সহ), baseline বনাম চূড়ান্ত:

| রুট | আগে | পরে | পার্থক্য |
|---|---|---|---|
| `/login` | 464.3 KB | 470.5 KB | +6.2 |
| `/admin` | 1056.4 KB | 1067.8 KB | +11.4 |
| `/central` | 472.6 KB | 489.9 KB | +17.3 |
| `/agency-admin` | 500.7 KB | 518.0 KB | +17.3 |
| `/staff-dashboard` | 510.2 KB | 532.3 KB | +22.1 |
| `/marketing-dashboard` | 521.3 KB | 538.6 KB | +17.3 |
| `/audit-center` | 496.2 KB | 513.3 KB | +17.1 |
| `/workflow-center` | 553.2 KB | 570.2 KB | +17.0 |

(+1.3% থেকে +4.3%; শেল, ব্র্যান্ড ও কন্ট্রোল কম্পোনেন্টের জন্য।) মোট CSS 2175 → 2200 KB (uncompressed)। `npm run build` সফল। LCP/INP/TTFB-এর মতো runtime মেট্রিক **মাপা হয়নি**।

## ১৪. রিগ্রেশন টেস্ট ফলাফল (চূড়ান্ত সোর্সে)

| স্যুট | কমান্ড | pass | fail | skipped |
|---|---|---|---|---|
| Unit/security tests — ৪৩ ফাইল, ২৪৮ টেস্ট: Sprint 11–19, access-control-policy, login-initialization, local-public-catalog, Sprint 06/07 receipt & HR tasks, management-workflow (`node --test`) | `node --test tests/security/sprint1[1-8]-*.test.mjs tests/security/sprint19-{compatibility,finance,integrated-work}.test.mjs …` | ২৩৪ | ০ | ১৪ (পূর্ব-বিদ্যমান `# SKIP`: বাহ্যিক writer-source ছাড়া চলে না) |
| Sprint 13–16 UI harness (vm render) | উপরের অংশ — `enterprise-shell.mjs` fixture সহ | ২৭ | ০ | ০ |
| Browser · Sprint 13 Central | `node tests/browser/sprint13-central.browser.mjs` | ১১ | ০ | ০ |
| Browser · Sprint 14 Agency | `…sprint14-agency.browser.mjs` | ১০ | ০ | ০ |
| Browser · Sprint 15 Staff | `…sprint15-staff.browser.mjs` | ১০ | ০ | writer-source ধাপ (২) |
| Browser · Sprint 16 Marketing | `…sprint16-marketing.browser.mjs` | ১১ | ০ | ০ |
| Browser · Sprint 17 Audit | `…sprint17-audit.browser.mjs` | ৮ | ০ | ০ |
| Browser · Sprint 18 Workflows | `…sprint18-workflows.browser.mjs` | ৬ | ০ | writer-source ধাপ (১) |
| Preferences check (ভাষা/থিম স্বাধীনতা ও state সংরক্ষণ) | `node tests/visual/batch-01-02-ui-ux/preferences-check.mjs` | ৫ | ০ | ০ |
| TypeScript | `npx tsc --noEmit` | exit 0 | — | — |
| ESLint (পরিবর্তিত/নতুন ফাইল) | `npx eslint <files>` | 0 error | — | — |
| Production build | `npm run build` | সফল | — | — |

টেস্টে করা পরিবর্তন (স্বচ্ছতার জন্য): (১) Sprint 13–16 vm-harness-এ নতুন শেল ইমপোর্টের জন্য render-only stub `tests/fixtures/enterprise-shell.mjs`; `dashboard-entry.mjs`-এ `EnterpriseDisplay` wrapper unwrap; `login-initialization`-এ `EnterpriseBrand`/`EnterprisePreferences` মক — assertion অপরিবর্তিত। (২) Sprint 15/16 ব্রাউজার স্যুটে পুরোনো "Change language" টগলের বদলে নতুন "বাংলা" সেগমেন্ট — একই ধাপ, একই assertion। (৩) `local-public-catalog.test.mjs`-এ worktree-preview পোর্ট-জোড়ার নতুন কেস যোগ। অন্য কোনো টেস্ট বদলানো হয়নি।

ব্রাউজার স্যুটগুলো প্রথম রানে যে ব্যর্থতা দেখিয়েছিল এবং যা ঠিক করা হয়েছে: মোবাইলে ভাষা-সেগমেন্ট ড্রয়ারে লুকানো ছিল (এখন টপবারে), মোবাইলে h1 লুকানো ছিল (এখন নিজস্ব লাইনে), invitations পেজের বাংলা ডিফল্ট কুকি-এফেক্টে English হয়ে যাচ্ছিল (পেজ-ডিফল্ট আর পছন্দ হিসেবে সংরক্ষিত হয় না)। চূড়ান্ত সংখ্যা উপরের টেবিলে।

**পূর্ব-বিদ্যমান, আমার নয়:** `npm run lint` পুরো repo-তে `react-hooks/set-state-in-effect` error দেয় `src/components/master-dashboard/AgencyCommunicationKpis.tsx` (42:20, 54:5) ও `AgencyIntake.tsx` (73:20) — base commit-এও একই; স্পর্শ করা হয়নি।

ব্রাউজার স্যুটের "pass" সংখ্যা = স্যুটের `pass()` চেকপয়েন্ট যা লগে আছে (প্রতিটি চেকপয়েন্টে একাধিক assertion)। Sprint 15-এর ২টি ও Sprint 18-এর ১টি চেকপয়েন্ট `SPRINT15_RECEIPT_SOURCE` / `SPRINT15_OPERATIONS_SOURCE` (repo-র বাইরের reviewed release directory) ছাড়া চলে না — skipped হিসেবে গণ্য। সব স্যুট exit code 0। রান: ২৬ নভেম্বর ০৫:৪৬–০৫:৪৮ (ঢাকা), চূড়ান্ত production build `TCGrsGQsrVPqHkoGJmAZQ` এর বিরুদ্ধে; লগ `/tmp/pl-browser-1[3-8].log`, `/tmp/pl-security-final.log`, `/tmp/pl-preferences-check.log`।

## ১৫. নিরাপত্তা ও ডেটা সংরক্ষণের প্রমাণ

- `git diff --stat 5f1bb1c7` — `src/app/api/**`, `supabase/**`, `src/lib/security/**`, `src/lib/access-control/**`, `src/utils/supabase/**` এ **শূন্য** পরিবর্তন। সব পরিবর্তন UI কম্পোনেন্ট/CSS, dev লঞ্চার, টেস্ট, ভিজ্যুয়াল স্ক্রিপ্ট ও এই ডক।
- Auth: `VerifiedLogin.tsx`-এর `signInWithOAuth`, `resumeVerifiedSession`, callback error, retry, Strict-Mode effect — ৯টি `login-initialization` টেস্ট পাস (একই assertion)।
- RLS / agency isolation / seven roles / Central ≤3 agencies / Maker–Checker–Poster: ব্রাউজার স্যুট ও sprint11–18 security টেস্ট চূড়ান্ত সোর্সে পাস (§১৪)।
- `src/proxy.ts`: শুধু `APP_ENV=localqa` read-only dev মোডে `APP_ORIGIN`-এর localhost পোর্ট host-allow-list-এ; production পথ অপরিবর্তিত।
- `scripts/development/{config,start}.mjs`: `PROBASHLINK_LOCAL_APP_PORT` / `PROBASHLINK_LOCAL_RELAY_PORT` (ডিফল্ট 3000/54328 অপরিবর্তিত) — isolated worktree preview-এর জন্য; relay-এর read-only allow-list, Google PKCE check, host check একই, শুধু পোর্ট মান configurable।
- `next.config.ts` (শুধু `NODE_ENV=development` + `PROBASHLINK_LOCAL_READ_ONLY=true` শাখা): dev CSP-র `connect-src` আগে `127.0.0.1:54328` / `ws://localhost:3000` হার্ডকোড ছিল, তাই 3100 প্রিভিউতে ব্রাউজার relay-কে ব্লক করছিল ("Sign-in is temporarily unavailable"); এখন লঞ্চারের loopback relay origin ও app পোর্ট অনুসরণ করে (শুধু loopback মান গ্রহণযোগ্য; ডিফল্ট ও production CSP অপরিবর্তিত)।
- `src/lib/lead-routing/communication-mode.ts` → `isLocalReadRelay`: আগে শুধু `127.0.0.1:54328` + `localhost:3000` জোড়া মানত; এখন development + `APP_ENV=localqa` + `PROBASHLINK_LOCAL_READ_ONLY=true` + non-Vercel শর্ত অপরিবর্তিত রেখে লঞ্চারের ঘোষিত loopback পোর্ট-জোড়া (ডিফল্ট একই) মানে। শুধু loopback host গ্রহণযোগ্য; `tests/security/local-public-catalog.test.mjs`-এ নতুন কেস (ঘোষিত জোড়া গ্রহণ, অমিল/ভুল host প্রত্যাখ্যান) + আগের সব কেস পাস। Production আচরণ অপরিবর্তিত (hosted origin বাধ্যতামূলক)।
- Official WhatsApp (UltraMsg fallback নেই), আর্থিক হিসাব, migration — স্পর্শ হয়নি। Batch 03 Medical (`src/components/medical-ui`, `/medical*`, Gate B SQL) স্পর্শ হয়নি; `marketing-dashboard.module.css`-এ Medical-ব্যবহৃত ক্লাস verbatim।
- Fixture ছাড়া কোনো সেশন/ডেটা ব্যবহার হয়নি; local preview relay read-only।

## ১৬. পরিবর্তিত ও নতুন ফাইল

**নতুন**
- `src/components/enterprise-ui/` — `theme.css`, `EnterpriseShell.tsx`, `shell.module.css`, `EnterprisePage.tsx`, `page.module.css`, `page-styles.ts`, `EnterprisePreferences.tsx`, `display-controls.module.css`, `EnterpriseDisplay.tsx`, `EnterpriseBrand.tsx`, `brand.module.css`
- `src/lib/enterprise-ui/` — `preferences.ts`, `language-store.ts`, `display-store.ts`, `server.ts`, `status.ts`
- `public/branding/enterprise/` — `lockup-light.webp`, `lockup-dark.webp`, `mark-light.webp`, `icon-light.webp`, `icon-dark.webp`
- `tests/fixtures/enterprise-shell.mjs`; `tests/visual/batch-01-02-ui-ux/` — `capture.mjs`, `gallery.mjs`, `serve.mjs`, `preferences-check.mjs`
- `docs/batch-01-02/world-class-ui-ux.md` (এই ডক)

**পরিবর্তিত**
- App: `src/app/layout.tsx` (theme.css import), `admin/layout.tsx`, `grand-master/page.tsx`, `central/page.tsx`, `agency-admin/page.tsx`, `staff-dashboard/page.tsx`, `marketing-dashboard/page.tsx`, `audit-center/page.tsx`, `workflow-center/page.tsx`, `management/agencies/access-control/page.tsx`, `agency-invitations/page.tsx`, `agency-invitations/InvitationList.tsx`
- Auth UI: `components/auth/VerifiedLogin.tsx`, `login.module.css`, `CompanyLoginPage.tsx`
- Dashboards: `central-dashboard/{CentralDashboard.tsx, CentralSections.tsx, central-dashboard.module.css}`, `agency-dashboard/{AgencyDashboard.tsx, AgencyWorkspace.tsx}`, `staff-dashboard/{UnifiedStaffDashboard.tsx, StaffWorkspace.tsx, staff-dashboard.module.css}`, `marketing-dashboard/{MarketingDashboard.tsx, MarketingWorkspace.tsx, marketing-dashboard.module.css}`, `audit-center/{AuditCenter.tsx, audit-center.module.css}`, `workflow-center/{WorkflowCenter.tsx, workflow.module.css}`
- Master: `master-dashboard/{MasterControlCenter.tsx, MasterDashboardPreferences.ts, master-control-center.module.css, master-platform.module.css, agency-dashboard.module.css, master-operational-overview.module.css}`, `src/styles/workspace-palette.css`
- অন্যান্য: `components/market/LegacyWidgets.tsx` (audit/workflow/access-control পেজে legacy chevron বাদ), `src/proxy.ts`, `src/lib/lead-routing/communication-mode.ts`, `scripts/development/config.mjs`, `scripts/development/start.mjs`, `next.config.ts` (dev CSP; পরবর্তী কমিটে)
- টেস্ট: `tests/fixtures/dashboard-entry.mjs`, `tests/security/{login-initialization, sprint13-central-ui, sprint14-agency-ui, sprint15-staff-ui, sprint16-marketing-ui, local-public-catalog}.test.mjs`, `tests/browser/{sprint15-staff, sprint16-marketing}.browser.mjs`

`git diff --stat 5f1bb1c7 f641414a`: **78 files changed, 2158 insertions(+), 697 deletions(-)** — কোনো `supabase/**`, `src/app/api/**`, `src/lib/security/**`, `src/lib/access-control/**`, `src/utils/**` ফাইল নেই।

## ১৭. চূড়ান্ত ব্রাঞ্চ / কমিট / ট্রি

- ব্রাঞ্চ: `codex/batch-01-02-world-class-ui-ux` (worktree `.worktrees/batch-01-02-ui-ux`), base `5f1bb1c7`
- বাস্তবায়ন কমিট: `f641414abcc43b3e351040cd682f206a42176c47` — "Batch 01 & 02: world-class enterprise UI/UX for the five dashboards, both centers and sign-in"; ট্রি `dc185d62f27bd8dc94232ba214502e6ffb044ec8`
- ডকুমেন্টেশন কমিট (এই ফাইল): ব্রাঞ্চের HEAD — `git log -1 codex/batch-01-02-world-class-ui-ux`
- যাচাইকৃত production build ID: `TCGrsGQsrVPqHkoGJmAZQ` (fixture origin inlined; local preview-এর জন্য নয়)
- প্রাইমারি checkout `/Users/miraj/probashlink` (অন্য এজেন্টের ব্রাঞ্চ; এই কাজের শুরুতে `codex/batch-03-medical-primary`) ও অন্য worktree এই কাজে স্পর্শ হয়নি; GitHub-এ push/merge হয়নি; PR #20 অপরিবর্তিত।
- প্যাচ: `git format-patch 5f1bb1c7..codex/batch-01-02-world-class-ui-ux` দিয়ে পাওয়া যাবে।

## ১৮. প্রিভিউ URL (সব loopback)

| কী | URL | নোট |
|---|---|---|
| UI/UX worktree dev preview (read-only relay) | **http://localhost:3100** | ইমেইল/পাসওয়ার্ড সাইন-ইন কাজ করে (relay + CSP ঠিক); Google বোতাম সক্রিয়, তবে Supabase Redirect URL যোগ না হওয়া পর্যন্ত Google callback Site URL-এ যায় (§১৯.৩) |
| তুলনা গ্যালারি | **http://localhost:3101/** | before/after × ৪ মোড × ২ ডিভাইস |
| প্রাইমারি checkout (অপরিবর্তিত) | http://localhost:3000 | Codex/Medical কাজ |
| Master নমুনা-ডেটা ডিজাইন প্রিভিউ (সাইন-ইন ছাড়া) | **http://localhost:3102/upgrade-preview/master?view=overview&scope=all** | `view=companies|operations|inbox|finance|staff|reports`; detached worktree `.worktrees/batch-01-02-preview` (ui-ux worktree-এর `src/` rsync), `UPGRADE_PREVIEW=true` read-only dev সার্ভার |
| **Live design review (সব রোল, fixture ডেটা, লগইন ছাড়া)** | **http://localhost:44779/** | `node tests/visual/batch-01-02-ui-ux/live.mjs` — fixture harness (PGlite + `next start` 44772) চালু রেখে রোল বাছলে ওই রোলের ড্যাশবোর্ড খোলে (Central/Master/Agency/Staff ×3/Marketing/Audit/Workflow); ব্রাউজার স্যুট চালানোর আগে বন্ধ করতে হয় (একই পোর্ট) |
| Master প্রিভিউ স্ক্রিনশট গ্যালারি | `output/batch-01-02-ui-ux/master-preview/index.html` | ৭ ভিউ × ৪ মোড × ২ প্রস্থ (১৪৪০/৩৯০) = ৫৬টি, `tests/visual/batch-01-02-ui-ux/master-preview.mjs` |

পুনরায় চালাতে: `cd .worktrees/batch-01-02-ui-ux && PROBASHLINK_LOCAL_APP_PORT=3100 PROBASHLINK_LOCAL_RELAY_PORT=54329 node scripts/development/start.mjs` এবং `node tests/visual/batch-01-02-ui-ux/serve.mjs --port=3101`।

## ১৯. অবশিষ্ট ব্লকার / সীমাবদ্ধতা

1. **Legacy `/management/dashboard/*` workspace (Batch 01 Sprint 01–10-এর পুরোনো স্টাফ UI, ৬০+ রুট) ও `/admin/*` সাব-অ্যাপ** — শুধু shared palette retune পেয়েছে; `EnterpriseShell`-এ পুনর্গঠন হয়নি। এটি নিষেধাজ্ঞার "color-only redesign" সীমায় পড়ে বলে স্পষ্টভাবে অসম্পূর্ণ হিসেবে চিহ্নিত। পরবর্তী ব্যাচে রুট-বাই-রুট রূপান্তর প্রস্তাবিত।
2. **Master legacy views** (`/admin?view=companies|finance&scope=all`) fixture Master-এর জন্য `/admin`-এ redirect করে (legacy membership 403); শুধু মালিকের আসল সেশনে http://localhost:3100 -এ যাচাই সম্ভব — এখনো করা হয়নি।
3. **Google সাইন-ইন 3100-এ** — মূল কারণ Supabase auth লগে নিশ্চিত: মালিকের ০৫:৪৩ (ঢাকা) চেষ্টায় `/authorize` ও `/callback` সফল (login event), কিন্তু GoTrue `redirect_to=http://localhost:3100/auth/callback` allow-list-এ না পেয়ে Site URL `https://alislahint.com`-এ পাঠিয়েছে। অ্যাপ ও relay ঠিক (3100 থেকে authorize → Google 302 যাচাই করা)। সমাধান মালিকের হাতে: Supabase Dashboard → Authentication → URL Configuration → Redirect URLs → `http://localhost:3100/auth/callback` যোগ (hosted কনফিগ — আমি বদলাইনি; MCP টুলেও auth-config নেই)। অন্তর্বর্তী বিকল্প: 3000-এ Google সাইন-ইন করে 3100 খুলুন (localhost কুকি পোর্ট-নিরপেক্ষ)।
4. ব্রাউজার স্যুটের writer-source ধাপ (`SPRINT15_RECEIPT_SOURCE`, `SPRINT15_OPERATIONS_SOURCE` — reviewed release directory, repo-র বাইরে) ছাড়া চালানো হয়েছে; ওই ধাপগুলো skipped।
5. স্বয়ংক্রিয় a11y (axe) ও runtime পারফরম্যান্স (Lighthouse) মাপা হয়নি; density (compact/comfortable) অপশন বাস্তবায়িত হয়নি।
6. পূর্ব-বিদ্যমান lint error (§১৪) ও প্রাইমারি checkout-এ অন্য ডেভেলপারের untracked `src/app/access-control/`, `public/brand/`, `docs/brand/` — এই ব্রাঞ্চে অন্তর্ভুক্ত নয়।
7. স্ক্রিনশট/গ্যালারি আউটপুট (`output/`) untracked — ইচ্ছা করলে আলাদা artifact স্টোরেজে রাখা যায়।

## ২০. পরবর্তী ধাপ (প্রস্তাব)

1. মালিকের সেশনে http://localhost:3100 -এ Master legacy views ও আসল এজেন্সি ডেটায় চোখে দেখা → feedback।
2. Legacy `/management/dashboard/*` রূপান্তরের আলাদা ব্যাচ (route inventory এই ডকের §১-এ)।
3. axe-core স্ক্যান capture.mjs-এ যোগ; Lighthouse CI প্রাইমারি রুটে।
4. অনুমোদনের পর ব্রাঞ্চ review → merge সিদ্ধান্ত মালিকের (এই কাজ কোনো merge করেনি)।

## ২১. Master ড্যাশবোর্ড — দ্বিতীয় (10/10 লক্ষ্য) রি-ডিজাইন পাস

মালিকের নির্দেশ: ড্যাশবোর্ডগুলো একটি একটি করে 10/10 মানে আনা, Master আগে। এই পাসে Master-এর নিজস্ব কন্ট্রোল-সেন্টার ভিউগুলো (`/admin?view=…`) ও প্ল্যাটফর্ম সেকশনগুলো ব্র্যান্ড সিস্টেমে আনা হয়েছে — কোনো কম্পোনেন্ট লজিক, ডেটা-সোর্স, অনুমতি বা রাউট বদলায়নি (শুধু CSS মডিউল, প্রিভিউ পেজের র‍্যাপার, একটি লেবেলের কেস ও স্টাফ ডিরেক্টরির একটি className)।

| ভিউ | আগে | এখন |
|---|---|---|
| Overview | নেভি ব্যানার-শিরোনাম, গ্রেডিয়েন্ট/রিং KPI টাইল, উঁচু প্যানেল | পরিষ্কার পেজ-হেডিং (৪০×৪ সায়ান আন্ডারলাইন), সাদা KPI কার্ড + বাম টোন-বার + ৪০px আইকন চিপ + ৩০px tabular সংখ্যা, সমতল প্যানেল (radius 14), Priority work পিল-ফিল্টার ও নির্বাচিত সারিতে বাম বার, Executive overview টেবিলে সংখ্যা ডান-সারিবদ্ধ, hover/pill পরিমার্জিত |
| Agencies & Inbox | বেগুনি-নীল গ্রেডিয়েন্ট হেডার, পেস্টেল টিন্ট, তির্যক রিবন | ব্র্যান্ড নেভি→নীল হেডার, সমতল এজেন্সি কার্ড (৪px অ্যাকসেন্ট), ধাপ-তালিকা ও ইনবক্স কার্ড সমতল, ফিচার্ড সামারিতে বাম গ্রেডিয়েন্ট বার |
| Work & Services / Finance / Leads | মোটা-বর্ডার “উঁচু” মডিউল কার্ড, translate hover, গ্লো | সমতল মডিউল কার্ড (border 1px, radius 14, এক ছায়া-নিয়ম), প্রাইমারি সলিড / সেকেন্ডারি আউটলাইন বাটন, `Passport Payment Verification` লেবেল টাইটেল-কেসে |
| People & Access | আলাদা স্টাইলের স্টাফ ডিরেক্টরি (সবুজ Retry, ভিন্ন ইনপুট) | ডিরেক্টরি এক প্যানেলে (`.staff.directory` লেয়ার): এন্টারপ্রাইজ ইনপুট/সিলেক্ট, নেভি প্রাইমারি, ড্যাশড “unavailable” স্টেট; Teams by agency কার্ড সমতল |
| Reports | — | KPI টোন-বার, তুলনামূলক বার, রেকর্ড টেবিল — একই টোকেন |
| মোবাইল (≤767px) | এজেন্সি সিলেক্টর, ভাষা/থিম ও টুল এক লাইনে কাটা পড়ত | সিলেক্টর পূর্ণ প্রস্থে, নিচে ভাষা/থিম + কভারেজ + Customize/Refresh; Overview হেডিং ২২px |
| ডার্ক | নেভি-অন-নেভি প্রাইমারি বাটন, অদৃশ্য টেবিল হেড | প্রাইমারি `#00C8E8` (টেক্সট `#0B1533`), কন্ট্রোল লাইন `#34457a`, টেবিল হেড টোকেনাইজড |

**ফাইল:** `master-control-center.module.css` (CRLF অক্ষত; শুধু `@media screen` v2 লেয়ার যোগ), `master-executive-overview.module.css`, `agency-dashboard.module.css`, `agency-management.module.css`, `master-sections.module.css`, `master-staff/staff.module.css` + `CentralStaffDirectory.tsx` (className), `lib/master-dashboard/control-center.ts` (লেবেল কেস), `app/upgrade-preview/master/page.tsx` (`EnterpriseDisplay` + `data-natural-case` র‍্যাপার — প্রিভিউতে ALL-CAPS বন্ধ), নতুন `tests/visual/batch-01-02-ui-ux/master-preview.mjs`।

**যাচাই (এই পাসে):** `tsc --noEmit` 0 error; eslint (পরিবর্তিত TS/TSX + নতুন mjs) 0; `node --test tests/security/sprint12-*.test.mjs tests/security/local-public-catalog.test.mjs` → 29 tests: 28 pass / 0 fail / 1 pre-existing skip; fixture build OK; fixture re-capture (`--only=` ৭টি master পেজ) 56 স্ক্রিনশট, 0 overflow, 0 landmark সমস্যা; responsive sweep (master-administration, ৮ প্রস্থ) 0 সমস্যা; গ্যালারি পুনর্লিখিত (27 পেজ); নমুনা-ডেটা প্রিভিউ ম্যাট্রিক্স 56 স্ক্রিনশট / 0 সমস্যা (`output/batch-01-02-ui-ux/master-preview/`)। চোখে যাচাই: overview (light/dark, 1440/390, bn/en), companies, operations (dark 390), finance (dark), staff, reports (bn)।

**সীমাবদ্ধতা / সৎ নোট:** (১) fixture Master-এ `/admin?view=…` এখনো `/admin`-এ ফিরে আসে (§১৯.২ — snapshot read 401 → `/login` → `/admin`), তাই ওই তিন পেজের fixture স্ক্রিনশট প্ল্যাটফর্ম ওয়ার্কস্পেসই দেখায়; কন্ট্রোল-সেন্টার ভিউগুলোর প্রমাণ নমুনা-ডেটা প্রিভিউ ম্যাট্রিক্স। (২) প্রিভিউতে স্টাফ ডিরেক্টরি API নেই, তাই “Staff directory is unavailable” স্টেটই দেখা যায়; আসল সেশনে (3100) তালিকা লোড হয়। (৩) “10/10” কোনো মাপা স্কোর নয় — ব্রিফের চেকলিস্ট (ব্র্যান্ড টোকেন, এক রেডিয়াস/ছায়া-নিয়ম, ডার্ক/বাংলা সমতা, ৩২০–১৯২০ overflow-মুক্ত, landmark) অনুযায়ী স্ব-মূল্যায়ন; মালিকের চোখে দেখা ও মন্তব্যের পর চূড়ান্ত। (৪) `/admin/*` সাব-অ্যাপ (staff, reports/hourly, agency-applications) ও legacy `/management/*` এই পাসের বাইরে (§১৯.১)।

## ২২. Central ড্যাশবোর্ড — 10/10 রি-ডিজাইন পাস

**কী বদলেছে (`/central`):**
- Overview: ১৮টি সমান মেট্রিক বাক্সের বদলে কাজ-ভিত্তিক গ্রুপ — Work queue · Leads & processing records · Processing stages · Receipts & dues · Team & audit (+More); প্রতিটি KPI কার্ডে আইকন-চিপ, ডোমেইন-টোন বাম বার (overdue লাল, dues/pending অ্যাম্বার, receipts সবুজ, audit/staff নীল, প্রসেসিং ভায়োলেট), ৩০px tabular সংখ্যা; অনুমতি-বহির্ভূত মেট্রিক এক ড্যাশড স্ট্রিপে ছোট চিপ হিসেবে (“Not in your permissions · n”, প্রতিটিতে “Access denied” টেক্সট অক্ষত)।
- Finance / Tasks / Recruitment / Staff / Activity: Record type + Search + Status + Apply এক টুলবার কার্ডে; রেকর্ড-সারি ঘন — ≥900px-এ এক লাইনে লেবেল+বিবরণ · সময়/দায়িত্ব · স্ট্যাটাস পিল (`<ul><li>` listitem সেম্যান্টিক্স, `#id`-শেষ লেবেল, টাস্ক এডিটরের combobox/বাটন অপরিবর্তিত)।
- Compare agencies: কার্ডের ভেতরে কমপ্যাক্ট লেবেল–মান সারি।
- শেয়ার্ড মডিউল `central-dashboard.module.css` Agency/Staff/Marketing/Medical-ও ব্যবহার করে — নতুন লেআউট শুধু `.metricsRich`, `.recordsDense`, `.toolbar` মডিফায়ারে; পুরোনো জেনেরিক নিয়ম (`.rowHeading span` পিল, standalone `.filters` কার্ড) অক্ষত, তাই অন্য ড্যাশবোর্ডে দৃশ্যত পরিবর্তন নেই (agency-staff, staff-finance-receipts স্ক্রিনশটে যাচাই)।

**ফাইল:** `src/components/central-dashboard/CentralSections.tsx` (MetricCard/MetricCards grouped, Records markup, toolbar র‍্যাপার — কোনো ডেটা/অনুমতি/ফেচ লজিক বদলায়নি), `central-dashboard.module.css`, নতুন `tests/visual/batch-01-02-ui-ux/live.mjs` (live review সার্ভার)।

**যাচাই:** `tsc` 0; eslint 0; ইউনিট S13+S14+S15+S16 UI টেস্ট 27/27 pass; fixture build OK; ব্রাউজার স্যুট (সরাসরি `node tests/browser/sprintNN-*.browser.mjs`, Playwright/Chrome env সহ): S13 11 checks ✓, S14 10 ✓, S15 10 ✓ (writer-source ধাপ ছাড়া), S16 11 ✓ — সব exit 0; fixture re-capture central ×3 + agency ×3 + staff ×2 + marketing ×1 = 72 স্ক্রিনশট, 0 overflow / 0 landmark সমস্যা; responsive sweep central-overview ৮ প্রস্থ 0 সমস্যা; গ্যালারি হালনাগাদ। নোট: `node --test` দিয়ে ব্রাউজার স্যুট চালালে ভুল “1 pass” দেখায় (স্ক্রিপ্টগুলো `node:test` ফাইল নয়) — সঠিক প্রমাণ সরাসরি `node` রান।

**সীমাবদ্ধতা:** “10/10” স্ব-মূল্যায়ন (ব্রিফের চেকলিস্ট), মালিকের রিভিউ বাকি; Central-এর মেট্রিক লেবেলের বাংলা অনুবাদ সোর্স-লেবেল অভিধানের ওপর নির্ভরশীল (অপরিবর্তিত)।

## ২৩. Agency Admin, Staff ও Marketing ড্যাশবোর্ড — 10/10 রি-ডিজাইন পাস (একই শেয়ার্ড প্যাটার্ন)

Central-এর জন্য তৈরি উপস্থাপনা-স্তরটি (`MetricGrid` — গ্রুপড ওভারভিউ, আইকন-চিপ, ডোমেইন-টোন, অনুমতি-বহির্ভূত স্ট্রিপ; `.recordsDense` ঘন সারি; `.toolbar`) এখন `CentralSections.tsx` থেকে export হয়ে তিনটি ড্যাশবোর্ডে ব্যবহৃত। প্রতিটি ড্যাশবোর্ড নিজের লেবেল/অনুবাদ/স্ট্যাটাস ফাংশন `present()` দিয়ে দেয়; ডেটা-ফেচ, অনুমতি, অ্যাকশন (TaskChange, StaffMember, FollowUp, ProcessingUpdate, ReceiptCreation, MarketingRecord) অপরিবর্তিত।

| ড্যাশবোর্ড | Overview গ্রুপ (fixture-এ দৃশ্যমান) | রেকর্ড তালিকা |
|---|---|---|
| Agency Admin (`/agency-admin`) | Work queue · Leads & CRM · Processing records · Receipts & dues · Communications · Team & audit (২২টি মেট্রিক → ৬ গ্রুপ) | Staff/Tasks/Recruitment/Finance সারি ঘন; “Staff access” / টাস্ক এডিটর সারির নিচে পূর্ণ প্রস্থে; Data source + ফিল্টার এক টুলবারে |
| Staff (`/staff-dashboard`, ৩ রোল) | Work queue · Receipts & dues · My activity (+ Team & audit team-leader-এ) | পাসপোর্ট/ভিসা/মেডিকেল/টাস্ক/রসিদ সারি ঘন; নথি-লিংক ও ProcessingUpdate/FollowUp নিচে |
| Marketing (`/marketing-dashboard`) | Work queue · Leads & CRM (`leadStatus_*` prefix-ও) · Campaigns · Communications · My activity | লিড টেবিল অপরিবর্তিত; অন্যান্য সেকশনের `<ul>` সারি ঘন, ইনবক্স-ফ্যাক্ট মেটা-কলামে |

**ফাইল:** `CentralSections.tsx` (`MetricGrid`, `formatMetricValue`, `reportSource` export; গ্রুপ/আইকন/টোন ম্যাপে Agency/Staff/Marketing কী), `AgencyWorkspace.tsx`, `StaffWorkspace.tsx`, `MarketingWorkspace.tsx`, `central-dashboard.module.css` (`.recordsDense` extras `grid-column:1/-1`)।

**যাচাই (চূড়ান্ত build-এ, সব একসাথে):** `tsc` 0; eslint 0; UI ইউনিট S13–S16 27/27; ব্রাউজার স্যুট সরাসরি রান — S13 11 ✓ · S14 10 ✓ · S15 10 ✓ · S16 11 ✓ (সব exit 0); fixture capture (marketing ×2, central, agency, staff ×2 = 48 + আগের চক্রে staff ×4/marketing ×2/agency = 56) 0 overflow / 0 landmark সমস্যা; responsive sweep agency-overview, staff-finance-overview, marketing-overview ৮ প্রস্থ 0 সমস্যা; গ্যালারি হালনাগাদ। চোখে যাচাই: agency-overview (en light), agency-staff (bn dark), staff-finance-overview, staff-operations-passport (bn dark), marketing-overview, marketing-leads (bn dark)।

**নোট:** ২০:০৬–২০:০৮-এ সব লোকাল node সার্ভার (3100/3102/3101/live) একসাথে বন্ধ হয়েছিল (3000 পুনরায় চালুর সময়ের সঙ্গে মেলে); পুনরায় চালু করে Marketing চক্র আবার চালানো হয়েছে — উপরের ফলাফল সেই পুনরায় রান থেকে।

## ২৪. Audit Center ও Workflow & Approval Center — 10/10 পাস

- **Audit Center (`/audit-center`)**: “Recorded activity” সারসংক্ষেপের ১০টি সমান বাক্স → তিন গ্রুপ (Recorded volume · Outcomes · Access, workflow & security) শেয়ার্ড `MetricGrid` টাইলে (আইকন-চিপ, টোন: সফল সবুজ / ব্যর্থ-প্রত্যাখ্যান-নিরাপত্তা লাল / প্রত্যাহার অ্যাম্বার / অনুমতি ভায়োলেট; উৎস-অনুপলব্ধ মান “—” + “Source unavailable”)। টাইমলাইন আইটেম ঘন: শিরোনাম+ফলাফল পিল · সময় · বিভাগ/এজেন্সি/কার্যকারী বাঁয়ে, “Event details” ডানে (≤600px-এ স্ট্যাক)। Audit মডিউলের `[data-state]` পিল-নিয়ম `span`-এ সীমাবদ্ধ করা হয়েছে (টাইলের `data-state` অ্যাট্রিবিউটে যেন পিল স্টাইল না লাগে) — ব্যাজগুলো সবই `span`, তাই দৃশ্যত অপরিবর্তিত।
- **Workflow & Approval Center (`/workflow-center`)**: পাঁচটি সারাংশ-সংখ্যা (Visible · Assigned to me · Pending review · Overdue · Completed) একই টাইলে, ৫-কলাম (`--metric-min:12rem`); সারি, কমান্ড, Maker–Checker–Poster ফ্লো অপরিবর্তিত।
- **ফাইল:** `AuditResults.tsx`, `audit-center.module.css`, `WorkflowQueue.tsx`, `workflow.module.css`, `CentralSections.tsx` (audit/wf কী), `central-dashboard.module.css` (`--metric-min`, `.metricState:empty`)।
- **যাচাই:** `tsc` 0; eslint 0; ইউনিট S13–S16 + sprint18-workflows 33/33; ব্রাউজার স্যুট সরাসরি রান S17 ✓ (exit 0) · S18 ✓ (exit 0, writer-source ধাপ skipped); fixture capture audit ×2 + workflow ×2 = 32 স্ক্রিনশট 0 সমস্যা; responsive audit-center + workflow-center ৮ প্রস্থ 0 সমস্যা; গ্যালারি হালনাগাদ।

### এই পর্বের সারসংক্ষেপ (সব ড্যাশবোর্ড)

| রুট | পাস | কমিট |
|---|---|---|
| `/admin` (Master) | ✓ | `fddb79f4` |
| `/central` | ✓ | `2c89fd55` |
| `/agency-admin` | ✓ | `94dd36d4` |
| `/staff-dashboard` (৩ রোল) | ✓ | `f4de2be8` |
| `/marketing-dashboard` | ✓ | `f19ccabd` |
| `/audit-center`, `/workflow-center` | ✓ | এই কমিট |

“10/10” = ব্রিফের চেকলিস্টে স্ব-মূল্যায়ন (ব্র্যান্ড টোকেন, এক রেডিয়াস/ছায়া-নিয়ম, গ্রুপড স্ক্যানযোগ্য ওভারভিউ, ঘন তালিকা, ডার্ক/বাংলা সমতা, ৩২০–১৯২০ overflow-মুক্ত, landmark/সেম্যান্টিক্স অক্ষত, স্যুট সবুজ); মালিকের চোখে দেখা ও মন্তব্যের পর চূড়ান্ত।

## ২৫. VS Code প্রাইমারি checkout-এ সংযুক্তি (২৬ নভেম্বর ২০:৪৯)

মালিকের নির্দেশে (“লোকাল প্রজেক্টে আপডেট করো”, বিকল্পের মধ্যে “ইন্টিগ্রেশন ব্রাঞ্চে সুইচ” বেছে নেওয়া) প্রাইমারি checkout `/Users/miraj/probashlink` এখন ব্রাঞ্চ **`integration/batch-01-02-ui-ux-20261126`** (`697e8724`) = `claude/public-site-release-20261126` (`60644288`, পাবলিক-সাইট রিলিজ) + Batch 02 ড্যাশবোর্ড + Batch 03 Medical WIP + এই UI/UX লাইন (`codex/batch-01-02-world-class-ui-ux` @ `6ce27853`)।

- কারণ: রিলিজ ব্রাঞ্চে (main-ভিত্তিক) `/central`, `/agency-admin`, `/staff-dashboard`, `/audit-center`, `/workflow-center`, `scripts/development/*` নেই; এই কাজ ওগুলোর (এবং `5f1bb1c7` medical লাইনের) ওপর দাঁড়িয়ে — তাই শুধু UI কমিট cherry-pick সম্ভব ছিল না।
- একমাত্র কনফ্লিক্ট `src/components/market/AgencyJoin.tsx`: রিলিজের নতুন মার্কআপ রাখা হয়েছে, Sprint 10-এর application tracker, লাইসেন্স নোট ও duplicate-বার্তা পুনরায় যোগ — `tests/marketplace/agency-intake.test.mjs` পাস।
- কোনো ব্রাঞ্চ পুনর্লিখিত/মুছে ফেলা হয়নি: `claude/public-site-release-20261126`, `codex/batch-03-medical-primary`, `codex/batch-01-02-world-class-ui-ux` অক্ষত; ফিরতে `git checkout claude/public-site-release-20261126`। untracked স্থানীয় `handoff/primary-development/README.md` (২০:১১-এর নোট) অক্ষত রাখা হয়েছে (এখন tracked ফাইলের ওপর modified হিসেবে দেখায়)।
- যাচাই (ইন্টিগ্রেশন ট্রি, `.worktrees/batch-01-02-release-integration`): `tsc` 0, eslint 0, ইউনিট 46/46 (marketplace intake, S13–S16 UI, login-initialization, local-public-catalog), production build OK, ব্রাউজার S13 11 ✓ · S17 9 ✓। সুইচের পর http://localhost:3000 — `/` 200, `/login` 200, ড্যাশবোর্ড রুট → login redirect (সেশন ছাড়া প্রত্যাশিত)।
- নোট: 3000-এর dev সার্ভার এখন plain `npm run dev` (রিলিজ সেশনের চালু করা; read-only loopback relay 54328 চলছে না) — আগের মতো read-only মোডে চালাতে `node scripts/development/start.mjs` (ডিফল্ট 3000/54328)। 3100 (এই worktree, read-only relay) অপরিবর্তিত।


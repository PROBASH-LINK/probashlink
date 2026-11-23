# Public homepage: Royal Navy and Electric Cyan

Implemented in D:\Pronashlink-v1\probashlink on feat/premium-public-homepage, from verified current live/main 14fffc319d305594e56107eef792beaa8aae6033. The owner-provided 8d0dd7fa reference is historical. No dashboard, authorization, database, API or company-brand changes are part of this upgrade.

## Verified design evidence

The four output/structure-audit reports supplied the route/module map; no full audit was repeated. Live homepage was inspected at desktop and 390px. Its hero lacked a direct next action, search labels were visually hidden, and closely spaced sections competed for attention. Master and management/dashboard redirected to the existing login page in the connected browser; authenticated workspace visuals were unavailable. Source inspection confirms runtime/role-based dashboards; do not describe them as mockups or claim authenticated visual acceptance.

## Comparative source references

- S.R.P.: D:\SRP-GitHub-Latest\srp-source\SRP-International-RL33\src\pages\public\Home.tsx and PublicChrome.tsx. Adopt clear service hierarchy, concise action groups and document/process guidance. Its application callback is wired, while demoEnabled differentiates examples; hosted execution was not tested. Do not transplant brand/licence claims or the auto-rotating hero.
- Rose Way: D:\RoseWayAirInternational-Final\src\pages\Home.jsx, components\HeroSection.jsx and pages\staff\StaffDashboard.jsx. Adopt responsive action/card grouping. Staff source subscribes through scoped services; it is more than a static drawing, but live CRM behavior was not tested. Reject borrowed rose/gold branding, sample statistics and visual glow.
- Al Islah: existing src/components/Hero.tsx and market/AgencyJoin.tsx. Adopt clear next-step actions and progressive guidance. AgencyJoin validates/idempotently submits a local-demo review-pending contract; it does not prove hosted onboarding. CompanyHome and agency-specific identity remain unchanged.
- Travel Visa Link: E:\travelvisalink\src\pages\Home.jsx, work-permit\WorkPermitApply.jsx and visas\VisaApply.jsx. Actual forms and PDF/QR code exist. Reject its old fixed appointment dates, unverified government-approved copy, and separate Google Script submission endpoints. No data, assets or code were copied from these organizations.

## Implemented

Existing MarketHome and MarketShell are extended. Scoped homepage tokens, a quieter navy/cyan hero, real directory/process/contact links, visible form labels, responsive cards, real empty states, and a home-only Team login entry are added. Existing catalogue provider, language/query context, agency colours/logos, publication rules and contact readiness remain the source of truth. No fake counts, new service claims, sliders or nonfunctional buttons.

The mobile menu toggle precedes the controlled navigation in DOM order. Native browser testing confirmed Tab reaches the first country link and Escape closes the menu and returns visible focus to the toggle. The hero search anchor scrolls to the actual form. Selecting Malaysia then submitting opens the existing /countries/malaysia?country=malaysia route. Homepage, English/filter and contact routes return 200 in an isolated local source snapshot. Local screenshots visibly retain the sample-data disclosure; they are not Production records.

## Validation and limits

Nine focused UI/catalogue tests, focused ESLint and TypeScript passed. The existing public-marketplace-contact suite has two identical failures on both unmodified live baseline and feature source (openLink null-match TypeError); it is not changed or represented as passing. Key text/button colour ratios: cyan/navy 9.76:1, white/teal 6.55:1, muted/canvas 6.58:1. Production build and final release checks are recorded in output/premium-enterprise-ui/DELIVERY.md.

Master/Staff authenticated visual acceptance requires an authorized session; no login, RLS or role guard was bypassed. No external provider action or database write was tested.

## Preserved work and release boundary

Original checkpoint chore/preview-isolation-ci-local at 7eeabdee and Organization Factory feature f896d83a on feat/organization-factory-step6-review remain recoverable on their branches. Owner package.json, package-lock.json and next-env.d.ts edits are backed up, unstaged and excluded. Four structure reports and untracked output remain intact. UI code changes are inside the exact Windows source folder; temporary copies contain build/test artifacts only, no .env.

vercel.json holds automatic deployment for feat/premium-public-homepage only. main, other branches, domains and cron schedules retain existing behavior. Preview requires branch-only inert credentials and read-only switches before explicit deployment. No merge, promotion or Production change is authorized by this feature task.

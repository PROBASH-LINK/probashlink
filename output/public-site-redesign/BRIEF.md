# PROBASH LINK public site redesign — working brief (26 Nov 2026)

Branch: `claude/public-site-redesign-20261126` in `/Users/miraj/probashlink` (from `5f1bb1c7`). Local preview: http://localhost:3000/ (dev server with hot reload; the owner watches it live). Before-screenshots: `output/public-site-redesign/before/` (1440 desktop and 390 mobile, full page, `*-bn-*` and `*-en-*`).

## 1. The owner's ask

> প্রবাসলিঙ্ক ওয়েবসাইটের homepage বা পাবলিক পেজের ডিজাইন/কালার/লেআউট UI/UX গুলো কিভাবে আরও উন্নতমানের করা যায় করে দাও। কাস্টমার রিলেটেড সবকিছু থাকবে হেডারে আর বিজনেস রিলেটেড সব কিছু থাকবে ফুঁটারে। এখানে আমি পেজ, লিঙ্ক, লগইন, রেজিস্ত্রিশন মেনু আইকন ইত্যাদি বুঝান হয়েছে। আমি চাই ডিজাইন ও কালার কম্বেনেসন ও লেআউট গুলো দেখে সবাই যেন মুক্কধ হয়ে যায়। এক নজরে সবাই যেন ওয়েসাইটির প্রেমে পরে যায়।

Translation: make the homepage and public pages' design, colours, layout and UI/UX far better. Everything customer-related (pages, links, login, registration, menu, icons) goes in the HEADER; everything business-related goes in the FOOTER. The design, colour combination and layout should make everyone fall in love with the site at first glance.

Follow-ups from the owner: show the live demo in the browser while working; colours/branding come from the owner's brand sheet; blues like those in `medical-slip.pdf` are also acceptable.

## 2. Brand (owner-supplied, 26 Nov 2026)

Source: `docs/brand/probash-link-brand-sheet-2026-11-26.jpeg` (open it). Second concept image `docs/brand/probash-link-emblem-concept-2026-11-26.jpeg` (has a CapCut watermark; mood only, never ship it).

- **Royal Navy `#0B1533`** (base), **Electric Cyan `#00C8E8`** (accent), **Pure White `#FFFFFF`**, **Cool Silver `#A6BED1`** (secondary text, rules, globe grid).
- Supporting blues the owner accepted (from medical-slip.pdf): deep blue `#103F88`, bright blue `#0B6DD1`, cyan `#43D3EC`, ice `#E6F4FC`.
- Logo: a bold geometric "P" monogram (white on dark, navy on light) with a cyan inner stroke, a silver globe grid behind it, and an electric-cyan orbit swoosh that ends in an upward arrow. Wordmark: `PROBASH` (white on dark) + `LINK` (cyan), geometric heavy sans in capitals. Tagline: `GLOBAL RECRUITMENT PLATFORM` with thin rules either side (Bengali: বৈশ্বিক নিয়োগ প্ল্যাটফর্ম).
- Web-ready crops made from the sheet (dark surfaces only):
  - `public/brand/probash-link-mark.webp` / `.png` — the P mark, navy keyed to transparent, 311×280.
  - `public/brand/probash-link-emblem-256.webp`, `public/brand/probash-link-emblem-128.png` — round navy emblem with cyan ring, transparent corners.
- Brand motifs available from the sheet: the cyan orbit arc with arrowhead, the silver globe meridian grid, a dotted world map texture on navy panels.
- Branding text rule (AGENTS.md): English brand **PROBASH LINK**; when both languages are shown together: **Probash Link - প্রবাস লিঙ্ক**.
- The old colourful logo (`BrandLogo`, `/branding/probash-link-global-emblem.png`) stays untouched for dashboards. The public header/footer switch to the new mark + live-text wordmark. A Codex session is separately applying the same sheet to dashboards in `.worktrees/batch-01-02-ui-ux` — do not touch dashboards, `src/app/layout.tsx`, `LegacyWidgets.tsx`, `src/proxy.ts` or `src/styles/*`.

## 3. Audience and the site's job

Bangladeshi job seekers and travellers (and their families) looking at work abroad, destination countries and licensed recruiting agencies; mostly on mobile, Bengali-first, many with limited reading confidence. The site informs (countries, work types, agencies, how it works, help) and builds trust before contact. Agencies are a secondary, business audience.

## 4. Information architecture (decided)

**Header = customer.** Logo (home) · Countries `/countries` · Work `/jobs` · Agencies `/agencies` · How it works `/how-it-works` · Help `/help` · Home `/` in the mobile drawer · icon actions: search (link to `/jobs`, never `#home-search`), language toggle (keep the owner-approved behaviour: shows the CURRENT language BN/EN and switches on click), WhatsApp only when `useMarketContact()` returns a contact (today it is null — show nothing rather than a dead end). A customer-facing primary action in the header: “কাজ খুঁজুন / Find work” → `/jobs` (keeps filters). Medical service is local-preview only — leave it out of the shell (no server flag reaches the client shell without a test-harness change).

There is **no customer login or registration** anywhere (owner spec 19 Nov 2026 non-goal: “No customer login, registration, application form, document upload, tracking portal or online payment on the public site”). Do not add one; do not show a fake login.

**Footer = business + company/legal.** Groups:
1. এজেন্সি ও পার্টনার / For agencies & partners: এজেন্সি হিসেবে যুক্ত হোন / Join as an agency → `/agency-join`; এজেন্সির জন্য নির্দেশিকা / Guide for agencies → `/how-it-works?tab=agency`.
2. টিম / Team: টিম লগইন / **Team login** → exactly `/login` (no query); স্টাফ অ্যাপ (Android) / Staff Android app → `/app-download`.
3. প্রতিষ্ঠান ও নীতিমালা / Company & policies: পরিচিতি / About `/about`, গোপনীয়তা / Privacy `/privacy`, শর্তাবলি / Terms `/terms`.
Plus brand block (mark + “Probash Link - প্রবাস লিঙ্ক” + tagline) and a copyright line “© PROBASH LINK”. Help is in the header (customer); the WhatsApp “setup pending” card is removed from the footer (dead end).

Business items inside customer page bodies (the “List your agency” card on `/agencies`, the agency tab of `/how-it-works`) may stay — they are content, not navigation — but must not dominate.

## 5. Hard constraints (tests and recorded decisions)

Run before declaring anything done: `node --test tests/marketplace/*.test.mjs tests/security/public-marketplace-*.test.mjs tests/security/local-public-catalog.test.mjs tests/security/workspace-root-routing.test.mjs tests/security/grand-master-source-merge.test.mjs tests/security/offline-brand-assets.test.mjs` (all pass today: 72/72), `npx tsc --noEmit -p .`, `npx eslint <changed files>`.

- **Test harness import contract** (`tests/marketplace/premium-homepage.test.mjs`, `cinematic-hero.test.mjs`): `MarketShell.tsx`, `MarketHome.tsx`, `CinematicHero.tsx` may add only `react`, `lucide-react` or `*.css` imports. No new local `./X` or `@/...` imports in those three files (the harness throws MODULE_NOT_FOUND), no `next/image` in MarketShell, and only the stubbed named exports may be used: next/navigation {usePathname,useRouter} (shell) / {useRouter} (home); ./PublicCatalog {usePublicOfferings} (shell) / {usePublicCatalog} (home); ./catalog {offerContext} (shell); ./MarketIcons {WhatsAppMark} (shell) / {Flag, WhatsAppMark, WorkIcon, SteeringWheel} (home); ./MarketContactContext {useMarketContact}; ./navigation {useMarketReady,useMarket}; ./MarketTheme {usePublicTheme, MarketThemeControl}; ./navbar-motion {startNavbarMotion}; BrandLogo import path exactly `@/components/branding/BrandLogo` if it stays imported. Render the logo mark through CSS (`background-image:url(/brand/probash-link-mark.webp)` on a span) — no new imports needed.
- **MarketShell** must keep: root `<div class="market" lang data-market-theme data-market-home="true|false">`; skip link `href="#market-content"`; `<main id="market-content">`; the menu toggle with `aria-controls="market-nav"` and `aria-expanded` placed BEFORE `<nav id="market-nav">`; on `/` exactly one element with `class="mk-coordinated-header"` (exact value) wrapping the header, and if a `class="mk-utility"` strip exists it must come before `<header`; no `mk-coordinated-header` on other pages. `navbar-motion.ts` relies on `.market`, `.mk-coordinated-header`, `[aria-controls="market-nav"][aria-expanded]` and sets `--mk-sticky-offset`; its 10 tests must keep passing (keep calling `startNavbarMotion(headerEl, window, coordinatedEl)`).
- **Team login**: the test requires `href="/login"` with link text `Team login` in the shell HTML on `/` (lang=en) and currently requires that “Team login” does NOT appear anywhere in the shell on `/agencies`. The owner's new IA puts Team login in the footer on every page — update that single assertion in `tests/marketplace/premium-homepage.test.mjs` deliberately (header must not contain it; footer must contain it on every page) and note it in the commit message (AGENTS.md: document superseded behaviour).
- **MarketHome** must keep: exactly one `<h1 id="home-title">` with no other attributes whose English text starts `Your skills.`; exactly one `id="home-search"` section with `aria-labelledby="home-search-title"`; `id="home-services-title"`; DOM order h1 < home-search < home-services-title; exactly ONE `<form>` with exactly one `type="submit"` and a `<select name="country">` (selected option rendered `selected=""`); no `href="#home-search"` anywhere; exactly one `aria-roledescription="carousel"` with 4 `data-cinematic-slide` that come BEFORE `id="home-title"`; every cinematic slide `src` appears in the HTML; texts `Why PROBASH LINK`, `Clarity before commitment`, `not a guarantee of an active vacancy`, `No work or service listings are currently published`, `No destinations are currently published`, `No work categories are currently published`, `No agencies are currently published`, `>Destination country</span>`, Bengali demo-mode `নমুনা তথ্য` and `আপনার খোঁজ শুরু করুন`; the hero contact link `href="/contact?lang=en&amp;country=…"` with text `Contact us` (or `Discuss on WhatsApp` when a contact exists); query order lang first then insertion order. Banned on the homepage: `Government Approved`, `10,000`, `Apply now`, `Guaranteed`, `Customer testimonial`, the word `Example` outside catalogue data, hard-coded country names (`Qatar`, `Saudi Arabia`, `Malaysia` must come only from the catalogue), `Design preview` in published mode, `wa.me`, links to `/hajj`, `/flights`, `/travel-booking`, `data-hero-orbit`, `preservedGallery`, `heroMap`, `hero-alternate`.
- **CinematicHero** (Hiru's released work, owner-approved assets): 4 slides in order recruitment, travel, mobility, pilgrimage; 4000 ms autoplay with pause/visibility/reduced-motion rules; slides have no href. Restyle around it; do not change its behaviour or assets.
- **Content rules** (owner spec 19 Nov): no prices, no ratings/review counts/testimonials/success rates, no “trusted/verified” ornaments beyond an agency's real licence data, no claims of specific current vacancies, AL ISLAH shown exactly like every other agency, no invented business facts. Keep the bilingual AI-imagery disclosure visible on the homepage. Customer channel is WhatsApp only, and it is currently disconnected (`/contact` shows a closure notice) — do not promise a working chat.
- **Dark-only** public theme is locked by a test (`publicThemePreference` always `'dark'`). The design is dark-only; ignore/remove unreachable light-theme CSS only if it is safe.
- **Natural case**: the public site opts out of the global capitals rule (`market.css:3`: `.market * {text-transform:none}`); keep it. Do not use all-caps labels except where the brand wordmark/tagline is set in capitals by design.
- **Language**: `?lang=en` URL parameter, Bengali default; `t(bn, en)` with BENGALI FIRST (`useMarket()` in navigation.ts). Every new visible string needs both languages. Keep `href()` so links carry `lang` and the country/work/agency filters.
- New public routes must be added to `isMarketPath` (routes.ts). No new routes are planned.
- Company domains (alislahint.com, mahmudaglobal.com) still render the legacy CompanyHome — do not touch `src/components/{Navbar,Hero,Services,Testimonials,CTA,Footer}.tsx`.
- Tests with strict import allowlists also cover DiscoveryJobs/DiscoveryShared/PublicCatalog/MarketIcons (only react, react/jsx-runtime, lucide-react, next/link, next/image, ./catalog, ./navigation {useMarket}, ./discovery.module.css, ./PublicCatalog, ./MarketIcons, ./DiscoveryShared) and SupportContact (the page must keep its closure text and its ONLY link `/agencies`).

## 6. Technical notes

- Fonts available locally (self-hosted, no downloads): **Hind Siliguri** 400/500/600/700 (Bengali + Latin), **Plus Jakarta Sans** variable 200–800, **Outfit** variable 100–900 (loaded but unused today; geometric, close to the brand wordmark). Do not add new font files.
- CSS files: `market.css` (all public pages, `.market` tokens), `homepage-tokens.css` (homepage scope), `navbar-orbit.css` (header), `home.module.css`, `CinematicHero.module.css`, `discovery.module.css`, `agency.module.css`, `support.module.css`. Today they are layered patches (26 `!important`s in home.module.css, 13 corner radii, 3 breakpoint systems). A clean token layer in `market.css` used by every page is welcome.
- Quality floor: responsive from 320 px to 1920 px with no horizontal overflow; visible keyboard focus; 44 px touch targets; WCAG AA text contrast (4.5:1 body, 3:1 large); form fields and controls with ≥3:1 non-text contrast; `prefers-reduced-motion` respected; Bengali body text ≥16 px; no 10–12 px Bengali.
- Imagery: keep `public/market/enterprise-v2/*` (provenance-tracked) and the cinematic hero WebPs. Inner-page legacy images are low-resolution (224–521 px wide); prefer brand motifs (orbit, globe grid, dotted map) built in CSS/SVG over stretching them.

## 7. Known weaknesses to fix (from the 26 Nov audit)

Too many blocks and duplicate links (13 content blocks, 51 links in main, /jobs linked 13 times); four identical featured cards; the hero images repeated directly below the hero; seven tiny disclaimers; a different column count in every section; inconsistent radii and breakpoints; CTA emphasis inverted (the bright pill is “How it works”, the main action is the dim one); weak field contrast; small Bengali type; the multicolour raster logo outside the palette; the homepage and inner pages look like two different sites; inner pages share one generic hero (About/Help/Privacy/Terms all titled “Information, trust & support”); filter UIs duplicated on /jobs; business CTA inside the agencies grid; footer shows an internal “Connection setup pending” state.

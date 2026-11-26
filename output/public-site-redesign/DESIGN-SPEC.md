# PROBASH LINK public site: final design spec (26 Nov 2026)

**Base concept: Orbit.** It scored 7 + 7 + 7 = 21. Departure scored 18.5 and Clarity 16.5. Orbit's build score of 7 also clears the feasibility gate.

**Grafted from the other concepts and the judges:**
- From Departure:
  - the journey label "বাংলাদেশ থেকে → [country]";
  - motion that answers the visitor's choice;
  - the country placeholder "দেশ বেছে নিন", with a silver value before a choice and white after;
  - the header width budget at 320 px;
  - the "check before you pay" checklist;
  - list rows that each end in one chevron;
  - agency monograms in each agency's own colour;
  - the active-filter count on the mobile filter button;
  - a primary button on the /contact closure page;
  - artwork passed to /jobs as a prop;
  - a shared class layer in market.css.
- From Clarity:
  - the crescent filled with the logo's blue-to-cyan gradient;
  - font stacks per language, with Hind for Bengali and Outfit for Latin display;
  - Bengali display type up to 68 px;
  - a forced-colors fallback;
  - flag rows for countries that have no photo;
  - one header behaviour on every page.
- From the judges:
  - a tight orbit that hugs the globe;
  - one sanctioned glow;
  - a brand motif at every width;
  - a first-screen budget for phones;
  - handling for the 9-country catalogue;
  - no inert controls;
  - a text-safety rule;
  - tokens migrated by each page owner, never pointed at cyan early.

**Reference renders.** These are scratch files. Bengali uses the real Hind Siliguri font; the wordmark uses a stand-in font because the renderer cannot load the Outfit woff2.
- `/private/tmp/claude-501/-Users-miraj-probashlink/c20c25e0-a3fb-46e0-ad3c-680be109a599/scratchpad/director/compose-desktop.png` (1440, Bengali)
- `/private/tmp/claude-501/-Users-miraj-probashlink/c20c25e0-a3fb-46e0-ad3c-680be109a599/scratchpad/director/cm390.png`
- `/private/tmp/claude-501/-Users-miraj-probashlink/c20c25e0-a3fb-46e0-ad3c-680be109a599/scratchpad/director/cm320.png`
- `/private/tmp/claude-501/-Users-miraj-probashlink/c20c25e0-a3fb-46e0-ad3c-680be109a599/scratchpad/director/final.svg` (emblem)
- `/private/tmp/claude-501/-Users-miraj-probashlink/c20c25e0-a3fb-46e0-ad3c-680be109a599/scratchpad/director/motif.svg`

Text widths below were measured with the real font files:
- Hind Siliguri measurements use HarfBuzz shaping.
- Outfit at weight 800 was measured with fontkit, applying the font's HVAR variation data.

---

## 1. Concept

**Name:** Orbit.

**Idea:** The homepage search dock carries the brand mark at full scale.
- A silver meridian globe sits beside the search button.
- An electric-cyan orbit sweeps out from the button and around the globe.
- Once a country is chosen, the orbit's arrow points at it: "বাংলাদেশ থেকে / সৌদি আরব".
- Everything else on the site stays calm Royal Navy, with Bengali-first type.

**Why it fits:**
- The mark already tells the visitor's story: a globe, and an orbit that ends in an arrow pointing outward and upward. The visitors are Bangladeshi workers and families deciding where to go.
- Making the search the place where that arrow launches gives them one obvious place to start.
- The rest of the page is quiet, honest information:
  - flags, photos and plain Bengali;
  - "check before you pay";
  - no ornaments.
  This suits readers on phones with limited reading confidence who are wary of middlemen.
- Homepage and inner pages share one token layer, one header, one footer and one component vocabulary. That ends the "two different sites" problem.

**The one signature element:** the Orbit dock (`#home-search`).
- It is the only large cyan graphic.
- It is the only animation that plays on page load (about 1.2 s, once).
- It is the only glow on the site.

The real P mark appears in the header and footer. The dock deliberately does not redraw the owner's P by hand; it uses the mark's globe and orbit motif instead.

**How the judges' must-fix items are resolved:**

| Must-fix | Resolution |
|---|---|
| Dock must read as the logo | A tight crescent hugs the globe (arrow at 44°). Meridians are at 0.85/0.5/0.4 opacity, with one cyan radial glow and a gradient fill (§5.3). |
| Search must be on the first phone screen | Mobile hero is 432 px. Dock heading, label and first select end at y=692 px at 390 wide (render checked). |
| 9-country catalogue; placeholder art | Photo cards appear only where `destinationArtwork()` has art. Other countries get flag rows with a status line. `/market/destination-orbit.svg` is never shown. |
| No inert tappable-looking items | Scope strip removed. Journey label is plain text and `aria-hidden`. Static meta has no chip styling. |
| No decoration over text | Text-safety rule plus the exact placements in §5.3. |
| Header fits 320–360 | Budget table in §4. The search icon hides below 420 px; the BN toggle stays in the bar on every page. |
| Labels ≥16 px White, values ≥17 px | Dock and filter fields. |
| Token migration must not break contrast | Phased plan (§8). `--mk-action` is never pointed at cyan while white text sits on it. |
| Keep headline, cyan line and full hero on phones | Kept, including Hiru's carousel. |
| No boarding passes | None. |
| Keep skyline photos | Kept (photo tier). |
| Motif at every width | Static globe watermark in every page head and the footer, phones included. |
| Keep the separate search icon (BRIEF §4) | Kept at every width ≥420 px. |
| Test contracts | Mapped section by section in §5 and §8. |

---

## 2. Tokens

**Owner and placement:**
- The SHELL owner writes this block **first**, at the top of `src/components/market/market.css`.
- No other file may redefine these tokens.
- **Breakpoints:** the only ones in any public CSS file are 420 / 600 / 900 / 1200 px. Write them mobile-first, as `@media (min-width:420px|600px|900px|1200px)`. Custom properties cannot drive media queries, so this rule is binding.

```css
.market {
  /* Surfaces */
  --pl-bg: #0B1533;            /* Royal Navy: page canvas, header bar, form field fill */
  --pl-bg-deep: #070E24;       /* footer band, dialog backdrop base */
  --pl-surface: #0F1D44;       /* cards, filter bars, drawer, trust band, empty states, tiles */
  --pl-surface-2: #142659;     /* hover/pressed surface only */
  --pl-dock: #103F88;          /* homepage search dock only; pressed-chip fill */
  --pl-badge: #0B6DD1;         /* "নমুনা তথ্য / Sample information" badge only */
  /* Text */
  --pl-text-strong: #FFFFFF;   /* headings, titles, field labels, PROBASH */
  --pl-text: #E6F4FC;          /* body, nav, values */
  --pl-text-2: #A6BED1;        /* secondary text, notes, meta, icons */
  --pl-text-dock: #C9DAE8;     /* secondary text on the dock; select value before a choice */
  --pl-text-on-accent: #0B1533;/* text on cyan fills */
  --pl-error: #FFA6AF;         /* validation text (with icon, never colour alone) */
  /* Accent (cyan budget: action, focus, current-page bar, LINK, hero em, orbit, links) */
  --pl-accent: #00C8E8;
  --pl-accent-hover: #43D3EC;
  --pl-link: #43D3EC;          /* owner-accepted cyan for text links, step numerals, accent-outline text */
  /* Lines */
  --pl-line: #26375F;          /* decorative dividers/card outlines, never the only cue */
  --pl-line-strong: #3A4F7E;   /* step rules, icon-button outline, hovered outlines */
  --pl-control: #8FA8C0;       /* border of every input, select, chip and secondary button */
  /* Type families */
  --pl-font-text: "Hind Siliguri","Hind Siliguri Fallback",system-ui,sans-serif;
  --pl-font-display: "Outfit","Outfit Fallback","Hind Siliguri","Hind Siliguri Fallback",system-ui,sans-serif;
  --pl-font-head: var(--pl-font-text);   /* bn: headings in Hind */
  --pl-font-ui: var(--pl-font-text);     /* bn: nav, labels, buttons in Hind */
  /* Bengali scale (default, lang=bn) */
  --pl-fs-display: clamp(2.25rem, 1.4rem + 3.6vw, 4.25rem); --pl-lh-display: 1.24; --pl-ls-display: 0;
  --pl-fs-h1: clamp(2rem, 1.5rem + 2.2vw, 3rem);            --pl-lh-h1: 1.28;
  --pl-fs-h2: clamp(1.625rem, 1.35rem + 1.2vw, 2.25rem);    --pl-lh-h2: 1.32; --pl-w-h2: 700; --pl-ls-head: 0;
  --pl-fs-h3: 1.25rem;      --pl-lh-h3: 1.45;
  --pl-fs-lead: 1.1875rem;  --pl-lh-lead: 1.75;
  --pl-fs-body: 1.0625rem;  --pl-lh-body: 1.75;
  --pl-fs-ui: 1rem;         --pl-lh-ui: 1.4;
  --pl-fs-nav: 1.0625rem;
  --pl-fs-small: .9375rem;  --pl-lh-small: 1.6;
  --pl-measure: 62ch;
  /* Spacing (4 px base) */
  --pl-s1: 4px; --pl-s2: 8px; --pl-s3: 12px; --pl-s4: 16px; --pl-s5: 24px;
  --pl-s6: 32px; --pl-s7: 48px; --pl-s8: 64px; --pl-s9: 96px;
  --pl-section: 56px; --pl-head-gap: 16px;
  /* Radius (exactly four) */
  --pl-r-sm: 8px; --pl-r-md: 12px; --pl-r-lg: 20px; --pl-r-pill: 999px;
  /* Borders */
  --pl-border: 1px solid var(--pl-line);
  --pl-border-control: 1px solid var(--pl-control);
  /* Elevation: tone first; only these three shadows exist */
  --pl-shadow-header: 0 1px 0 var(--pl-line), 0 12px 24px -16px rgb(3 8 24 / .8);
  --pl-shadow-dock: 0 28px 48px -28px rgb(3 8 24 / .7);
  --pl-shadow-overlay: 0 24px 64px rgb(3 8 24 / .6);
  /* Layout */
  --pl-container: 1200px; --pl-gutter: 16px;
  --pl-header-h: 64px; --pl-dock-overlap: 0px;
  --pl-target: 44px; --pl-field-h: 52px; --pl-btn-h: 48px;
  --mk-sticky-offset: 88px; /* navbar-motion.ts overwrites at runtime */
  /* Focus & motion */
  --pl-focus: 3px solid var(--pl-accent); --pl-focus-offset: 3px;
  --pl-ease: cubic-bezier(.2,.7,.2,1);
  --pl-dur-1: 160ms; --pl-dur-2: 200ms; --pl-dur-draw: 900ms;
  /* Static brand motif (globe meridians + dots); always used at ≤ .10 opacity */
  --pl-motif: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 240'%3E%3Cdefs%3E%3Cpattern id='d' width='8' height='8' patternUnits='userSpaceOnUse'%3E%3Ccircle cx='4' cy='4' r='1.1' fill='%23A6BED1'/%3E%3C/pattern%3E%3CclipPath id='c'%3E%3Ccircle cx='120' cy='120' r='106'/%3E%3C/clipPath%3E%3C/defs%3E%3Crect width='240' height='240' fill='url(%23d)' clip-path='url(%23c)' opacity='.6'/%3E%3Cg fill='none' stroke='%23A6BED1' stroke-width='1.4' transform='rotate(-16 120 120)'%3E%3Ccircle cx='120' cy='120' r='108'/%3E%3Cellipse cx='120' cy='120' rx='72' ry='108'/%3E%3Cellipse cx='120' cy='120' rx='34' ry='108'/%3E%3Cellipse cx='120' cy='120' rx='108' ry='21'/%3E%3Cellipse cx='120' cy='66' rx='93' ry='16'/%3E%3Cellipse cx='120' cy='174' rx='93' ry='16'/%3E%3C/g%3E%3C/svg%3E");
}
.market[lang=en] {
  --pl-font-head: var(--pl-font-display); --pl-font-ui: var(--pl-font-display);
  --pl-fs-display: clamp(1.875rem, 1rem + 4.2vw, 3.75rem); --pl-lh-display: 1.08; --pl-ls-display: -.02em;
  --pl-fs-h1: clamp(2rem, 1.45rem + 2.3vw, 3rem);          --pl-lh-h1: 1.12;
  --pl-fs-h2: clamp(1.625rem, 1.3rem + 1.4vw, 2.25rem);    --pl-lh-h2: 1.18; --pl-w-h2: 650; --pl-ls-head: -.01em;
  --pl-lh-h3: 1.3;
  --pl-fs-lead: 1.125rem; --pl-lh-lead: 1.6;
  --pl-fs-body: 1rem;     --pl-lh-body: 1.6;
  --pl-lh-ui: 1.3; --pl-fs-nav: 1rem;
  --pl-fs-small: .875rem; --pl-lh-small: 1.5;
  --pl-measure: 68ch;
}
@media (min-width:600px)  { .market { --pl-gutter: 24px; --pl-section: 72px; --pl-head-gap: 24px } }
@media (min-width:900px)  { .market { --pl-gutter: 32px; --pl-section: 96px; --pl-header-h: 72px; --pl-dock-overlap: 48px } }
@media (min-width:1200px) { .market { --pl-gutter: 40px } }
```

**Contrast checks.** All ratios use the WCAG formula. Every text pair passes AA, and every control boundary is at least 3:1.

| Text on background | Ratio |
|---|---|
| #FFFFFF on #0B1533 / #0F1D44 / #070E24 / #103F88 / #0B6DD1 | 17.96 / 16.41 / 19.14 / 10.05 / 5.09 |
| #E6F4FC on #0B1533 / #0F1D44 / #142659 / #070E24 / #103F88 | 16.00 / 14.62 / 12.89 / 17.05 / 8.96 |
| #A6BED1 on #0B1533 / #0F1D44 / #142659 / #070E24 / #103F88 | 9.33 / 8.52 / 7.52 / 9.94 / 5.22 |
| #C9DAE8 on #103F88 (dock); on #0B1533 (unchosen select value) | 7.03; 12.55 |
| #43D3EC links on #0B1533 / #0F1D44 / #142659 / #070E24 / #103F88 | 10.06 / 9.20 / 8.11 / 10.72 / 5.63 |
| #00C8E8 on #0B1533 (wordmark LINK, hero em) | 8.92 |
| #0B1533 on #00C8E8 / #43D3EC (button text) | 8.92 / 10.06 |
| #FFA6AF on #0F1D44 / #0B1533 | 8.85 / 9.69 |
| Over the brightest photo pixel: white on the 82% hero scrim; #00C8E8 on 82%; Ice on 76%; Silver disclosure on 94%; Ice on the 92% destination scrim | 10.43; 5.18; 7.47; 8.04; 12.97 |
| White monogram letter on agency colour mixed 40% into #0F1D44 (all 5 agencies) | ≥10.71 |

| Non-text (minimum 3:1) | Ratio |
|---|---|
| Control border #8FA8C0 vs #0B1533 / #0F1D44 / #103F88 / #070E24 | 7.30 / 6.67 / 4.08 / 7.77 |
| Focus #00C8E8 vs #0B1533 / #0F1D44 / #103F88; white ring on primary buttons vs the dock | 8.92 / 8.15 / 4.99; 10.05 |

#26375F (1.53) and #3A4F7E (2.03–2.22) are decorative only; no control relies on them.

---

## 3. Typography rules

**Families.** Two only; both are already self-hosted, so no new files.
- **Hind Siliguri** is the text face for both languages.
- **Outfit** is the brand and display face for Latin text:
  - the wordmark;
  - English headings;
  - English nav, labels and buttons;
  - agency names (Latin capitals, in every language);
  - English numerals in step sequences.
- Plus Jakarta Sans is retired from public pages (dashboards keep it).
- Bengali pages are Hind-first, so Latin punctuation ("?", "(", "!") inside Bengali stays in Hind.
- Outfit has no Bengali glyphs, so Bengali digits inside Outfit elements fall back to Hind.

**Weights:**
- Hind: 400 body, 600 labels/UI/titles, 700 headings.
- Outfit: 500 English nav, 600 English UI and agency names, 650 English h2, 700 English display/h1, 800 wordmark.

**Sizes by role** (size / line-height):

| Role | Bengali | English | Notes |
|---|---|---|---|
| Display (home h1) | 36→68 / 1.24 | 30→60 / 1.08, −0.02em | Measured line 2 "বিশ্বজুড়ে সম্ভাবনা!" is 261 px at 36 and 494 px at 68. "Global possibilities!" is 268 px at 30 and 536 px at 60. Copy column max 600 px. |
| h1 (inner) | 32→48 / 1.28 | 32→48 / 1.12, −0.01em | |
| h2 | 26→36 / 1.32, 700 | 26→36 / 1.18, 650 | |
| h3 / card and row titles | 20 / 1.45, 600 | 20 / 1.3, 600 | Rows use 18 px. |
| Lead | 19 / 1.75 | 18 / 1.6 | Max 34rem (hero) or 60ch. |
| Body | 17 / 1.75 | 16 / 1.6 | Paragraphs max 62ch (bn) / 68ch (en), which keeps lines under 80 characters. |
| Labels, buttons | 16 / 1.4, 600 | 16 / 1.3, 600 | Dock and filter select values are 17 px in both languages. |
| Nav | 17, 500 | 16, 500 | |
| Small, notes, meta | 15 / 1.6 | 14 / 1.5 | Floor: no Bengali text below 15 px anywhere, digits included. |

**Other rules:**
- All line-heights are numeric.
- Never use negative tracking on Bengali.
- Use `text-wrap: balance` on h1 and h2.
- Natural case everywhere; keep `body .market * {text-transform:none !important}`.

**Wordmark** (header): live text, typed in capitals.
- Markup: `<span>PROBASH</span> <span>LINK</span>`.
- Outfit 800, letter-spacing .01em; PROBASH #FFFFFF, LINK #00C8E8.
- Size: 15 px below 420, 18 px from 420 to 1199, 20 px from 1200 (measured widths 111 / 133 / 146 px).
- Preceded by the P mark as a CSS background, `url(/brand/probash-link-mark.webp)`:
  - 36×32 below 420;
  - 38×34 from 420;
  - 44×40 from 1200;
  - gap 8 px (10 px from 1200).
- No tagline in the header: delete the 9.5/11 px `<small>`.

**Tagline** (footer only):
- English: typed in capitals as "GLOBAL RECRUITMENT PLATFORM", Outfit 500 12 px, tracking .2em.
- Bengali: "বৈশ্বিক নিয়োগ প্ল্যাটফর্ম", Hind 500 15 px, no tracking.
- A 24×1 px #A6BED1 rule sits on each side from 420 up; below 420 the rules are hidden.
- These and the wordmark are the only capitals on the site.

---

## 4. Shell (SHELL owner)

**Structural contract kept** (premium-homepage and navbar-motion tests):
- Root `<div class="market" lang data-market-theme data-market-home="true|false">`.
- `a.mk-skip[href="#market-content"]` and `<main id="market-content" tabIndex={-1}>`.
- Menu toggle with `aria-controls="market-nav"` and `aria-expanded`, placed **before** `<nav id="market-nav">`.
- On `/`, exactly one `<div class="mk-coordinated-header" data-hidden="false">` (exact class value) wrapping `<header>`; none on other routes.
- `startNavbarMotion(headerEl, window, headerEl.closest('.mk-coordinated-header') || undefined)`.
- Imports limited to react, lucide-react and `*.css`; mark drawn by CSS; no `next/image`.
- Header contains neither "Team login" nor "/agency-join".

### 4.1 Header

**Desktop (≥1200).** 72 px, solid `--pl-bg`, 1 px `--pl-line` bottom rule.
```
┌───────────────────────────────────────────────────────────────────────────────────────────────┐
│ [P] PROBASH LINK      দেশ   কাজ   এজেন্সি   যেভাবে কাজ করে   সহায়তা        [⌕] (BN) [💼 কাজ খুঁজুন] │
│                             ══  ← 2px cyan bar under the current section (aria-current)          │
└───────────────────────────────────────────────────────────────────────────────────────────────┘
```

**900–1199:** same row. Wordmark 18 px and mark 38×34; nav gap 16; action gap 8; the "কাজ খুঁজুন" icon is hidden.

| Width | Budget (worst case, English) | Result |
|---|---|---|
| 900 | 181 + 20 + 358 + 20 + 210 = 789 px in 836 | Fits |
| ≥1200 | 200 + 32 + 406 + 32 + 247 = 917 px in 1120 | Fits |

**600–899, and the homepage from 420–599** (64 px):
```
│ [P] PROBASH LINK ......................... [⌕] (BN) [☰] │
```

**Below 420** (any page), at 320: 155 + 8 + 92 = 255 px in 288, so it fits.
```
│ [P] PROBASH LINK ............ (BN) [☰] │   search icon hidden; "কাজ খুঁজুন" is in the drawer
```

**Inner pages below 600** (`data-detail=true`): wordmark text hidden, mark only.
```
│ [P] [←] কাজের তথ্য ................... (BN) [☰] │   search icon hidden; title truncates
```
The title gets about 100 px at 320 and 170 px at 390. Existing back-link logic and `titles` map are unchanged.

**Items** (all links via `href(path, backFilters)`, which keeps lang, country, work and agency):
- **Logo:** `Link.mk-header-brand.mk-wordmark`.
  - `aria-label` "PROBASH LINK হোম" / "PROBASH LINK home".
  - `aria-current="page"` on `/`.
  - Contains `span.mk-brand-mark` (aria-hidden) and `span.mk-wordmark-text` (aria-hidden).
- **Nav `#market-nav`** (`aria-label` "প্রধান মেনু" / "Main menu"):

  | Bengali | English | Path | lucide icon (drawer only) |
  |---|---|---|---|
  | হোম | Home | `/` (class `mk-nav-home`, hidden ≥900) | House |
  | দেশ | Countries | `/countries` | Globe2 |
  | কাজ | Work | `/jobs` | BriefcaseBusiness |
  | এজেন্সি | Agencies | `/agencies` | Building2 |
  | যেভাবে কাজ করে | How it works | `/how-it-works` | Route |
  | সহায়তা | Help | `/help` | LifeBuoy |

  Icons are 20 px, `aria-hidden`, and hidden ≥900. `aria-current="page"` applies when `path === url` or `path.startsWith(url + '/')`.
- **Search icon:** `Link.mk-icon-action` with `Search` 19 px → `href('/jobs', backFilters)`.
  - `aria-label` "কাজের তথ্য খুঁজুন" / "Search work information".
  - Never links to `#home-search`.
- **Language toggle:** `Link.mk-lang` with the existing `onNavigate`/`router.push(..., {scroll:false})`, `aria-label` and `hrefLang`.
  - It shows the **current** language, `<b>BN</b>` or `<b>EN</b>`; a click switches it.
- **WhatsApp icon:** `Link.mk-icon-action` with `WhatsAppMark` → `href('/contact', backFilters)`. Rendered only when `useMarketContact()` returns a contact (today it renders nothing).
- **Find work, desktop:** `Link.pl-btn.pl-btn--accent.mk-find-work` with `BriefcaseBusiness.mk-find-work-icon` (18 px), "কাজ খুঁজুন" / "Find work" → `href('/jobs', backFilters)`.
- **Removed:** the `<span class="mk-navbar-orbits">` pulse, `<MarketThemeControl/>` and its import (dark-only is locked), the Team login link, the agency-join link and any Medical link.

**DOM order** (focus order matches visual order at every width):
```jsx
<header ref={motionHeader} className="mk-header" data-scrolling="false" data-scrolled="false" onKeyDown={…Escape closes, focus → toggle}>
  <div className="mk-wrap mk-header-row" data-detail={Boolean(section)}>
    {brandLink}
    {section && <div className="mk-detail-head">{backLink}<strong>{titles[section]}</strong></div>}
    <div className="mk-bar-actions">{searchIcon}{langToggle}</div>            {/* <900 only */}
    <button className="mk-menu-toggle" aria-controls="market-nav" aria-expanded={open} …>{open ? <X/> : <Menu/>}</button>
    <nav id="market-nav" data-open={open} aria-label={…}>
      {links}
      <div className="mk-mobile-actions">{findWorkPrimaryBlock}{contact && whatsappSecondaryBlock}</div>
    </nav>
    <div className="mk-nav-actions">{searchIcon}{langToggle}{contact && whatsappIcon}{findWorkAccent}</div>  {/* ≥900 only */}
  </div>
</header>
```
- On `/`: wrap in `<div className="mk-coordinated-header" data-hidden="false">{header}</div>` with **no** `mk-utility` strip. The utility strip is dropped because it duplicated Help and used a dotted label. Its test passes trivially, since `indexOf('class="mk-utility"')` is −1.
- Drawer actions:
  - `Link.pl-btn.pl-btn--primary.pl-btn--block` with BriefcaseBusiness and "কাজ খুঁজুন" / "Find work";
  - `Link.pl-btn.pl-btn--secondary.pl-btn--block` with WhatsAppMark and "WhatsApp-এ কথা বলুন" / "Talk on WhatsApp", only with a contact.

**Sticky behaviour.** `navbar-motion.ts` is unchanged.
- The header is `position:sticky; top:0; z-index:60` on every page.
- On `/`, the wrapper is sticky instead and the header inside it is `position:relative`.
- `data-hidden` is still toggled by the script but **ignored by CSS**: the header never hides, so every page behaves the same. The wrapper and the call stay for the tests.
- `data-scrolled="true"` adds `--pl-shadow-header`.
- `data-scrolling` is a hook with no visual effect; delete the −3 px nudge and the pulse keyframes.

**`navbar-orbit.css`**, rewritten in full:
```css
.market .mk-header{position:sticky;top:0;z-index:60;background:var(--pl-bg);border-bottom:1px solid var(--pl-line);color:var(--pl-text)}
.market .mk-header[data-scrolled=true]{box-shadow:var(--pl-shadow-header)}
.market .mk-header-row{position:relative;display:flex;align-items:center;gap:8px;min-height:var(--pl-header-h)}
.market .mk-wordmark{display:inline-flex;align-items:center;gap:8px;min-height:44px;flex:none;color:var(--pl-text-strong)}
.market .mk-brand-mark{flex:none;width:36px;height:32px;background:url(/brand/probash-link-mark.webp) center/contain no-repeat}
.market .mk-wordmark-text{font:800 15px/1 var(--pl-font-display);letter-spacing:.01em;white-space:nowrap}
.market .mk-wordmark-text>span:last-child{color:var(--pl-accent)}
.market .mk-bar-actions,.market .mk-nav-actions{display:flex;align-items:center;gap:4px}
.market .mk-bar-actions{margin-left:auto}
.market .mk-nav-actions{display:none}
.market .mk-icon-action,.market .mk-menu-toggle{display:inline-grid;place-items:center;width:44px;height:44px;border:1px solid var(--pl-line-strong);border-radius:var(--pl-r-md);background:transparent;color:var(--pl-text)}
.market :is(.mk-icon-action,.mk-menu-toggle):hover{border-color:var(--pl-control);color:var(--pl-text-strong)}
.market .mk-bar-actions .mk-icon-action{display:none}
.market .mk-lang{display:inline-grid;place-items:center;width:44px;height:44px}
.market .mk-lang b{display:grid;place-items:center;min-width:40px;height:32px;padding:0 8px;border:1px solid var(--pl-control);border-radius:var(--pl-r-pill);font:600 14px/1 var(--pl-font-display);color:var(--pl-text)}
.market .mk-lang:hover b{border-color:var(--pl-text)}
.market .mk-detail-head{display:none}
.market .mk-header-row[data-detail=true] .mk-detail-head{display:flex;align-items:center;gap:4px;flex:1;min-width:0}
.market .mk-header-row[data-detail=true] .mk-wordmark-text{display:none}
.market .mk-detail-head a{display:grid;place-items:center;width:44px;height:44px;flex:none;color:var(--pl-text)}
.market .mk-detail-head strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 1rem/1.3 var(--pl-font-ui);color:var(--pl-text-strong)}
.market #market-nav{display:none}
.market #market-nav[data-open=true]{display:flex;flex-direction:column;position:absolute;top:100%;left:calc(-1*var(--pl-gutter));right:calc(-1*var(--pl-gutter));padding:8px var(--pl-gutter) 24px;background:var(--pl-surface);border-bottom:1px solid var(--pl-line);box-shadow:var(--pl-shadow-overlay);max-height:calc(100dvh - var(--mk-sticky-offset));overflow-y:auto}
.market #market-nav>a{display:flex;align-items:center;gap:12px;min-height:56px;border-bottom:1px solid var(--pl-line);color:var(--pl-text);font:500 1.125rem/1.3 var(--pl-font-ui)}
.market[lang=en] #market-nav>a{font-size:1.0625rem}
.market #market-nav>a svg{flex:none;width:20px;height:20px;color:var(--pl-text-2)}
.market #market-nav>a[aria-current=page]{color:var(--pl-text-strong);box-shadow:inset 3px 0 0 var(--pl-accent);padding-left:12px}
.market .mk-mobile-actions{display:grid;gap:12px;margin-top:16px}
.market .mk-find-work{min-height:44px;padding:0 16px}
@media (prefers-reduced-motion:no-preference){.market #market-nav[data-open=true]{animation:pl-drawer-in var(--pl-dur-1) ease-out}}
@keyframes pl-drawer-in{from{opacity:0;translate:0 -4px}}
@media (min-width:420px){
 .market .mk-wordmark-text{font-size:18px}.market .mk-brand-mark{width:38px;height:34px}
 .market .mk-header-row:not([data-detail=true]) .mk-bar-actions .mk-icon-action{display:inline-grid}}
@media (min-width:600px){
 .market .mk-header-row[data-detail=true] .mk-detail-head{display:none}
 .market .mk-header-row[data-detail=true] .mk-wordmark-text{display:inline}
 .market .mk-bar-actions .mk-icon-action{display:inline-grid}}
@media (min-width:900px){
 .market .mk-bar-actions,.market .mk-menu-toggle,.market .mk-mobile-actions{display:none}
 .market .mk-nav-actions{display:flex;gap:8px}
 .market #market-nav,.market #market-nav[data-open=true]{display:flex;flex-direction:row;align-items:center;gap:16px;position:static;margin-inline:auto;padding:0;background:none;border:0;box-shadow:none;max-height:none;overflow:visible;animation:none}
 .market #market-nav>a{position:relative;min-height:44px;padding:0 2px;border:0;box-shadow:none;font:500 var(--pl-fs-nav)/1.3 var(--pl-font-ui)}
 .market #market-nav>a svg,.market #market-nav>a.mk-nav-home{display:none}
 .market #market-nav>a:hover{color:var(--pl-text-strong);text-decoration:underline;text-decoration-color:var(--pl-control);text-underline-offset:10px}
 .market #market-nav>a[aria-current=page]{color:var(--pl-text-strong);padding-left:2px}
 .market #market-nav>a[aria-current=page]::after{content:"";position:absolute;left:2px;right:2px;bottom:4px;height:2px;border-radius:2px;background:var(--pl-accent)}
 .market .mk-find-work-icon{display:none}}
@media (min-width:1200px){
 .market #market-nav{gap:28px}.market .mk-nav-actions{gap:12px}.market .mk-wordmark{gap:10px}
 .market .mk-wordmark-text{font-size:20px}.market .mk-brand-mark{width:44px;height:40px}
 .market .mk-find-work-icon{display:inline}}
```

**`homepage-tokens.css`.** Delete everything:
- the light/system blocks;
- the old `--pl-navy`/`--pl-cyan` overrides;
- the gradients;
- the utility strip;
- the 1380 px wrap;
- the `mk-workspace-link` rules.

Leave only:
```css
.market[data-market-home=true] .mk-coordinated-header{position:sticky;top:0;z-index:60}
.market[data-market-home=true] .mk-coordinated-header .mk-header{position:relative}
/* data-hidden comes from navbar-motion.ts; the header intentionally never hides (same on every page). */
```

### 4.2 Mobile drawer
```
┌──────────────────────────────────────┐
│ ⌂  হোম                                │  56px rows · 20px Silver icons · 18px bn / 17px en
│ ◍  দেশ                                │
│▌▣  কাজ                     (current)  │  3px cyan inset bar + White text
│ ▤  এজেন্সি                             │
│ ↝  যেভাবে কাজ করে                      │
│ ⛑  সহায়তা                             │
│ [          ▣  কাজ খুঁজুন          ]    │  primary, 48 px
│ [     WhatsApp-এ কথা বলুন      ]       │  secondary, only with a contact
└──────────────────────────────────────┘
```
- The panel is Surface, full-bleed, under the bar, scrolling within `100dvh − sticky offset`.
- The BN toggle stays in the bar, never in the drawer.
- Escape closes it and returns focus (existing).
- Navigating remounts the header, which closes it (existing `key`).

### 4.3 Footer (business, team, company)

Identical on every route; no home variant.
```
DESKTOP ≥900  (grid: minmax(0,1.6fr) repeat(3,minmax(0,1fr)), gap 32)
┌───────────────────────────────────────────────────────────────────────────────────────────┐
│ [P 56×50]                        এজেন্সি ও পার্টনার        টিম                   প্রতিষ্ঠান ও নীতিমালা │
│ Probash Link - প্রবাস লিঙ্ক         এজেন্সি হিসেবে যুক্ত হোন    টিম লগইন              পরিচিতি            │
│ ── বৈশ্বিক নিয়োগ প্ল্যাটফর্ম ──        এজেন্সির জন্য নির্দেশিকা     স্টাফ অ্যাপ (Android)   গোপনীয়তা           │
│ দেশ, কাজ ও এজেন্সির তথ্য এক জায়গায়।                                                শর্তাবলি            │
│─────────────────────────────────────────────────────────────────── globe motif .07 ───────│
│ © PROBASH LINK                                                                            │
└───────────────────────────────────────────────────────────────────────────────────────────┘
600–899: brand full width; 3 groups in 3 columns below.
<600: brand; [এজেন্সি ও পার্টনার | টিম] two columns; প্রতিষ্ঠান ও নীতিমালা full width with links inline-wrapping; base row.
```

**Brand block:**
- `Link.mk-footer-mark` (aria-label "PROBASH LINK হোম" / "PROBASH LINK home") wrapping `span.mk-brand-mark` at 56×50.
- Name line, markup:
  ```jsx
  <p className="mk-footer-name"><span lang="en">Probash <span className="mk-footer-name-link">Link</span></span> - <span lang="bn">প্রবাস লিঙ্ক</span></p>
  ```
  The Latin part is Outfit 700 20 px White with "Link" in #00C8E8; the Bengali part is Hind 600.
- Tagline (§3).
- `p.mk-footer-about`: "দেশ, কাজ ও এজেন্সির তথ্য এক জায়গায়।" / "Country, work and agency information in one place." Silver, small size, max 32ch.
- Do not repeat the wordmark text.

**Groups.** Each is a `<nav className="mk-footer-group" aria-label={title}>` containing `<h2 className="mk-footer-heading">` and a `<ul>` of text-only links (no icons), each with a 44 px row.

| Group (bn / en) | Link (bn / en) | Destination |
|---|---|---|
| এজেন্সি ও পার্টনার / For agencies & partners | এজেন্সি হিসেবে যুক্ত হোন / Join as an agency | `href('/agency-join')` |
| | এজেন্সির জন্য নির্দেশিকা / Guide for agencies | `href('/how-it-works',{tab:'agency'})` |
| টিম / Team | টিম লগইন / Team login | **exactly `/login`** |
| | স্টাফ অ্যাপ (Android) / Staff app (Android) | `/app-download` |
| প্রতিষ্ঠান ও নীতিমালা / Company & policies | পরিচিতি / About | `href('/about',context)` |
| | গোপনীয়তা / Privacy | `href('/privacy',context)` |
| | শর্তাবলি / Terms | `href('/terms',context)` |

**Base row:** "© PROBASH LINK".

**Removed:** the wave SVG, the WhatsApp card, "সংযোগ সেটআপ বাকি" and the radial wash. Help lives in the header.

Footer CSS, in market.css:
```css
.market .mk-footer{position:relative;isolation:isolate;overflow:hidden;background:var(--pl-bg-deep);border-top:1px solid var(--pl-line);color:var(--pl-text);padding-top:48px}
.market .mk-footer::after{content:"";position:absolute;z-index:-1;right:-60px;bottom:-60px;width:220px;aspect-ratio:1;background:var(--pl-motif) center/contain no-repeat;opacity:.07;pointer-events:none}
.market .mk-footer-grid{display:grid;grid-template-columns:1fr 1fr;gap:32px 24px}
.market .mk-footer-brand{grid-column:1/-1;display:grid;gap:12px;justify-items:start}
.market .mk-footer-brand .mk-brand-mark{width:56px;height:50px}
.market .mk-footer-name{font:700 1.25rem/1.3 var(--pl-font-display);color:var(--pl-text-strong)}
.market .mk-footer-name [lang=bn]{font-family:var(--pl-font-text);font-weight:600}
.market .mk-footer-name-link{color:var(--pl-accent)}
.market .mk-footer-tagline{display:flex;align-items:center;gap:10px;color:var(--pl-text-2);font:500 .9375rem/1.3 var(--pl-font-text)}
.market[lang=en] .mk-footer-tagline{font:500 .75rem/1.3 var(--pl-font-display);letter-spacing:.2em}
.market .mk-footer-about{color:var(--pl-text-2);font-size:var(--pl-fs-small);max-width:32ch}
.market .mk-footer-heading{font:600 var(--pl-fs-small)/1.4 var(--pl-font-ui);color:var(--pl-text-2);margin-bottom:4px}
.market .mk-footer-group ul{list-style:none;margin:0;padding:0;display:grid}
.market .mk-footer-group a{display:flex;align-items:center;min-height:44px;color:var(--pl-text)}
.market .mk-footer-group a:hover{color:var(--pl-link);text-decoration:underline;text-underline-offset:4px}
.market .mk-footer-group:last-of-type{grid-column:1/-1}
.market .mk-footer-group:last-of-type ul{display:flex;flex-wrap:wrap;column-gap:24px}
.market .mk-footer-base{margin-top:40px;padding-block:20px 24px;border-top:1px solid var(--pl-line);color:var(--pl-text-2);font-size:var(--pl-fs-small)}
@media (min-width:420px){.market .mk-footer-tagline::before,.market .mk-footer-tagline::after{content:"";width:24px;height:1px;background:var(--pl-text-2);flex:none}}
@media (min-width:600px){.market .mk-footer-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.market .mk-footer-group:last-of-type{grid-column:auto}.market .mk-footer-group:last-of-type ul{display:grid}.market .mk-footer::after{width:320px;right:-80px;bottom:-80px}}
@media (min-width:900px){.market .mk-footer{padding-top:64px}.market .mk-footer-grid{grid-template-columns:minmax(0,1.6fr) repeat(3,minmax(0,1fr));gap:32px}.market .mk-footer-brand{grid-column:auto}.market .mk-footer::after{width:420px;right:-100px;bottom:-120px}}
```

---

## 5. Homepage (HOME owner)

**Order:**
1. Shell header.
2. Hero.
3. Orbit dock.
4. AI note.
5. Destinations.
6. Work, containing the featured listings.
7. Agencies.
8. Trust band.
9. Footer.

That is 7 content blocks, down from 13, and about 38 links in `<main>`, down from 51.

```
DESKTOP 1440 (first viewport ends ≈ y=888 at 900 tall; render: compose-desktop.png)
┌ header 72 ───────────────────────────────────────────────────────────────────────┐
│▓▓ navy scrim ▓▓▓▓▒▒░  photo carousel (Hiru, 4000ms)                               │
│ [নমুনা তথ্য] demo only                                                             │
│ আপনার দক্ষতা।                       68px White                                     │
│ বিশ্বজুড়ে সম্ভাবনা!                    68px #00C8E8                                   │
│ দেশ ও কাজের তথ্য তুলনা করুন। …         19px Ice, 2 lines                             │
│ [ যেভাবে কাজ করে ]  যোগাযোগ করুন                                                     │
│ উপস্থাপনামূলক ছবি—…                                          ▬ • • •  (❚❚)          │
│ ┌ dock #103F88 (overlaps 48) ──────────────────────────────────────────────────────┐│
│ │ আপনার খোঁজ শুরু করুন                                         বাংলাদেশ থেকে        ││
│ │ যেকোনো একটি বেছে নিলেও চলবে।                                 🇸🇦 সৌদি আরব          ││
│ │ গন্তব্য দেশ     কাজের ধরন     এজেন্সি (ঐচ্ছিক)                 ◯ globe   ➚        ││
│ │ [সৌদি আরব ▾] [যেকোনো কাজ ▾] [যেকোনো এজেন্সি ▾] [তথ্য খুঁজুন]  ⌒⌒ orbit           ││
│ └─────────────────────────────────────────────────────────────────────────────────┘│
│ ⓘ ছবিগুলো AI-সৃষ্ট প্রতীকী দৃশ্য; …                                                  │
```

### 5.1 Hero

`CinematicHero.tsx` is untouched. Only `CinematicHero.module.css` changes (styling only).

**Copy slot** (children of `CinematicHero`):
```jsx
<div className={s.heroCopy}>
  {mode==='demo' && <span className="pl-badge"><Info size={16} aria-hidden="true"/>{t('নমুনা তথ্য','Sample information')}</span>}
  <h1 id="home-title">{t('আপনার দক্ষতা।','Your skills.')}<br/><em>{t('বিশ্বজুড়ে সম্ভাবনা!','Global possibilities!')}</em></h1>
  <p className={s.heroLead}>{t('দেশ ও কাজের তথ্য তুলনা করুন। এজেন্সির পরিচয় জেনে আপনার পরবর্তী পদক্ষেপ ঠিক করুন।','Compare destinations and work information. Get to know the agencies before taking your next step.')}</p>
  <div className={s.heroActions}>
    <Link className="pl-btn pl-btn--secondary" href={href('/how-it-works',context)}>{t('যেভাবে কাজ করে','How it works')}</Link>
    {contact
      ? <Link className="pl-btn pl-btn--secondary" href={href('/contact',context)}><WhatsAppMark size={20}/>{t('WhatsApp-এ কথা বলুন','Discuss on WhatsApp')}</Link>
      : <Link className="pl-link" href={href('/contact',context)}>{t('যোগাযোগ করুন','Contact us')}</Link>}
  </div>
</div>
```
- The h1 carries **only** `id`.
- Removed: the published-mode kicker, the "ডিজাইন প্রিভিউ •" prefix, the hero note and the pill gradients.
- There is no solid cyan in the hero; the dock submit is the page's one primary action.

**`home.module.css`, hero rules:**
```css
.heroCopy{max-width:600px;display:grid;justify-items:start}
.heroCopy :global(.pl-badge){margin-bottom:16px}
.heroCopy h1{font:700 var(--pl-fs-display)/var(--pl-lh-display) var(--pl-font-head);letter-spacing:var(--pl-ls-display);color:var(--pl-text-strong);margin-bottom:16px}
.heroCopy h1 em{font-style:normal;color:var(--pl-accent)}
.heroLead{font-size:var(--pl-fs-lead);line-height:var(--pl-lh-lead);color:var(--pl-text);max-width:34rem;margin-bottom:20px}
.heroActions{display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px}
@media (min-width:900px){.heroCopy h1{margin-bottom:20px}.heroLead{margin-bottom:28px}}
```

**`CinematicHero.module.css` changes:**
- Keep the four `!important` `object-position` overrides, because the TSX sets `objectPosition` inline.
- Keep reduced-motion handling.
- Delete `.frame::before` (the violet/cyan glow).
- Delete the 1600 and 380 queries and the old 700/1000 queries.

```css
.gallery,.frame{background:var(--pl-bg,#0B1533);color:#E6F4FC}
.frame{min-height:432px}
.frame::before{content:none}
.frame::after{background:linear-gradient(180deg,rgb(11 21 51/.55) 0%,rgb(11 21 51/0) 18%),linear-gradient(0deg,rgb(11 21 51/.97) 0%,rgb(11 21 51/.92) 52%,rgb(11 21 51/.35) 76%,rgb(11 21 51/0) 100%)}
.content{align-items:flex-end;padding-block:72px 80px}
.toolbar{display:contents}
.controls{position:absolute;z-index:3;top:8px;right:12px;gap:0}
.controls button{border-color:#8FA8C0;background:rgb(11 21 51/.5);color:#E6F4FC;border-radius:999px}
.dots button{border:0;background:transparent}
.dots button span{width:8px;height:8px;background:#A6BED1}
.dots button[aria-current=true] span{width:24px;background:#00C8E8}
.playback{border-radius:50%}
.disclosure{position:absolute;z-index:3;left:16px;right:16px;bottom:16px;max-width:none;margin:0;color:#A6BED1;font-size:15px;line-height:1.5}
:global(.market[lang=en]) .disclosure{font-size:14px}
@media (min-width:600px){.frame{min-height:480px}.content{padding-block:96px 88px}
 .toolbar{display:flex;position:absolute;z-index:3;left:50%;bottom:20px;transform:translateX(-50%);align-items:center;justify-content:space-between;gap:20px}
 .controls,.disclosure{position:static}.controls{gap:8px}.disclosure{max-width:420px}}
@media (min-width:900px){.frame{min-height:clamp(480px,calc(100svh - 300px),600px)}
 .frame::after{background:linear-gradient(90deg,rgb(11 21 51/.94) 0%,rgb(11 21 51/.9) 52%,rgb(11 21 51/.55) 70%,rgb(11 21 51/0) 88%),linear-gradient(0deg,#0B1533 0%,rgb(11 21 51/0) 28%)}
 .content{align-items:center;padding-block:48px calc(var(--pl-dock-overlap,0px) + 96px)}
 .toolbar{bottom:calc(var(--pl-dock-overlap,0px) + 24px)}}
@media (min-width:1200px){.frame::after{background:linear-gradient(90deg,rgb(11 21 51/.94) 0%,rgb(11 21 51/.9) 40%,rgb(11 21 51/.55) 60%,rgb(11 21 51/0) 80%),linear-gradient(0deg,#0B1533 0%,rgb(11 21 51/0) 28%)}}
```
On phones, the controls sit at the top of the photo and the disclosure at the bottom, so the full cinematic hero stays.

### 5.2 Orbit dock: content and form

**Pinned by tests:**
- Exactly one `section#home-search[aria-labelledby="home-search-title"]`.
- `h2#home-search-title` reading "আপনার খোঁজ শুরু করুন" / "Start your search".
- **One** `<form>` with **one** `type="submit"`.
- `select[name=country]`, with the chosen option rendered `selected=""`.
- English label span text exactly `Destination country`.
- No `href="#home-search"`.

**Simplifications:**
- Removed: the mode buttons, the "প্রক্রিয়া জানুন" link, the six work chips and the `mode` parameter.
- Routing is inferred from the choices:
  ```ts
  let path='/jobs';
  if (agency && !country && !work) path='/agencies/'+encodeURIComponent(agency);
  else if (country && !work && !agency) path='/countries/'+encodeURIComponent(country);
  router.push(href(path,{country,work,agency}));
  ```
- Keep `revise()` (`history.replaceState`), `disabled={!ready}`, the hidden `lang=en` input, the `action="/jobs" method="get"` fallback and the "অজানা নির্বাচন" / "Unknown selection" option.

```jsx
const chosen = countries.find(c => c.id === choices.country);
<section id="home-search" aria-labelledby="home-search-title" className={'mk-wrap '+s.dock} data-destination={chosen ? chosen.id : undefined}>
  <div className={s.dockMain}>
    <div className={s.dockHead}>
      <h2 id="home-search-title" className={s.dockTitle}>{t('আপনার খোঁজ শুরু করুন','Start your search')}</h2>
      <p className={s.dockHint}>{t('যেকোনো একটি বেছে নিলেও চলবে।','One choice is enough to start.')}</p>
    </div>
    <form className={s.dockForm} action="/jobs" method="get" onSubmit={e=>{e.preventDefault();search();}}>
      {lang==='en' && <input type="hidden" name="lang" value="en"/>}
      {(['country','work','agency'] as const).map(key => <label key={key} className="pl-field"><span>{labels[key]}</span>
        <div className="pl-select"><select disabled={!ready} name={key} value={choices[key]} onChange={e=>revise(key,e.target.value)}>
          <option value="">{placeholders[key]}</option>{/* unknown option + options as today */}</select><ChevronDown aria-hidden="true"/></div></label>)}
      <button className={'pl-btn pl-btn--primary '+s.dockSubmit} type="submit" disabled={!ready}><Search aria-hidden="true"/>{t('তথ্য খুঁজুন','Find information')}</button>
    </form>
  </div>
  <div className={s.dockArt} aria-hidden="true">{/* §5.3 globe svg + orbit svg */}
    {chosen && <p className={s.journey} key={chosen.id}><span>{t('বাংলাদেশ থেকে','From Bangladesh')}</span><strong><Flag country={chosen.id} width={24}/>{t(chosen.bn,chosen.en)}</strong></p>}
  </div>
</section>
```

**Labels:**

| Field | Bengali | English |
|---|---|---|
| country | গন্তব্য দেশ | Destination country |
| work | কাজের ধরন | Type of work |
| agency | এজেন্সি (ঐচ্ছিক) | Agency (optional) |

**Placeholders:**

| Field | Bengali | English |
|---|---|---|
| country | দেশ বেছে নিন | Choose a country |
| work | যেকোনো কাজ | Any work |
| agency | যেকোনো এজেন্সি | Any agency |

### 5.3 Orbit dock: geometry, emblem and motion (the signature)

```css
.dock{position:relative;z-index:2;margin-top:12px;padding:20px 16px;border-radius:var(--pl-r-lg);background:var(--pl-dock);border:1px solid rgb(166 190 209/.24);box-shadow:var(--pl-shadow-dock);color:var(--pl-text)}
.dockHead{display:grid;gap:4px}
.dockTitle{font:700 var(--pl-fs-h2)/var(--pl-lh-h2) var(--pl-font-head);letter-spacing:var(--pl-ls-head);color:var(--pl-text-strong)}
.dockHint{font-size:var(--pl-fs-body);line-height:var(--pl-lh-body);color:var(--pl-text-dock)}
.dockForm{display:grid;gap:16px;margin-top:16px}
.dockForm :global(.pl-select) select{font-size:1.0625rem}
.dockSubmit{min-height:var(--pl-field-h);margin-top:4px;width:calc(100% - 108px);justify-self:start}
.dockArt{position:absolute;right:12px;bottom:14px;width:96px;aspect-ratio:4/3;pointer-events:none}
.dockArt>svg{position:absolute;inset:0;width:100%;height:100%;overflow:hidden}
.dockArt :is(circle,ellipse){vector-effect:non-scaling-stroke}
.dockDots{display:none}
.journey{display:none}
@media (min-width:420px){.dock{padding:20px}}
@media (min-width:600px){.dock{padding:24px}.dockHead{min-height:120px;padding-right:196px}
 .dockForm{grid-template-columns:repeat(2,minmax(0,1fr));margin-top:24px}
 .dockSubmit{width:auto;justify-self:stretch;align-self:end;margin-top:0}
 .dockArt{top:12px;right:12px;bottom:auto;width:176px}.dockDots{display:inline}}
@media (min-width:900px){.dock{display:grid;grid-template-columns:minmax(0,1fr) 256px;column-gap:28px;margin-top:calc(-1*var(--pl-dock-overlap));padding:28px 32px}
 .dockHead{min-height:0;padding-right:0}
 .dockArt{position:relative;inset:auto;align-self:end;width:256px;margin-bottom:-11px}}
@media (min-width:1200px){.dock{grid-template-columns:minmax(0,1fr) 320px;column-gap:32px;min-height:264px;padding:32px 40px}
 .dockForm{grid-template-columns:repeat(3,minmax(0,1fr)) auto}.dockSubmit{padding-inline:28px}
 .dockArt{width:320px;margin-bottom:-14px}
 .journey{display:grid;position:absolute;top:2.5%;right:0;width:45%;justify-items:end;gap:2px;margin:0;text-align:right}}
.journey span{font-size:var(--pl-fs-small);line-height:1.3;color:var(--pl-text-dock)}
.journey strong{display:inline-flex;align-items:center;gap:8px;font:700 1.125rem/1.3 var(--pl-font-head);color:var(--pl-text-strong)}
@media (forced-colors:active){.dockArt{display:none}}
```

**Placement and text safety, verified in renders:**
- **≥1200.** The emblem (320×240) has its own column. The orbit tail starts 32 px right of the submit and level with its centre. The journey label zone (x 176–320, y 6–54 of the emblem) is clear of the globe.
- **900–1199.** The emblem is 256 px wide and bottom-aligned next to the 2×2 form. The journey label is hidden.
- **600–899.** The emblem is 176×132 at the top right. `.dockHead` reserves `padding-right:196px` and `min-height:120px`, so the form starts below the emblem.
- **<600.** The emblem is 96×72 beside the shortened submit (bottom row). It sits 6 px clear of the agency select. Nothing decorative sits above the fields.

**First-screen check (390 × 700):** header 64 + hero 432 + 12 + dock (20 + 34 + 4 + 30 + 16 + 22 + 6 + 52). The first select ends at y=692. At 320 the heading wraps to two lines, but the heading and first label are still visible.

**Emblem markup.** Two stacked inline SVGs, so the draw animation runs on an HTML-level box and clip-path works in every engine. Use `focusable="false"` on both, inside the `aria-hidden` `.dockArt`.
```jsx
<svg className={s.dockGlobe} viewBox="0 0 320 240" focusable="false">
  <defs>
    <radialGradient id="plDockGlow" cx="146" cy="130" r="129" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#43D3EC" stopOpacity=".3"/><stop offset=".55" stopColor="#43D3EC" stopOpacity=".08"/><stop offset="1" stopColor="#43D3EC" stopOpacity="0"/></radialGradient>
    <pattern id="plDockDots" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.05" fill="#A6BED1"/></pattern>
    <radialGradient id="plDockLit" cx="176.1" cy="91.3" r="137.6" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#fff"/><stop offset=".55" stopColor="#fff" stopOpacity=".35"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></radialGradient>
    <mask id="plDockMask"><circle cx="146" cy="130" r="84" fill="url(#plDockLit)"/></mask>
  </defs>
  <circle cx="146" cy="130" r="129" fill="url(#plDockGlow)"/>
  <rect className={s.dockDots} x="60" y="44" width="172" height="172" fill="url(#plDockDots)" mask="url(#plDockMask)" opacity=".6"/>
  <g fill="none" stroke="#A6BED1" transform="rotate(-16 146 130)">
    <circle cx="146" cy="130" r="86" strokeWidth="1.6" strokeOpacity=".85"/>
    <g strokeWidth="1.15" strokeOpacity=".5"><ellipse cx="146" cy="130" rx="57.6" ry="86"/><ellipse cx="146" cy="130" rx="27.5" ry="86"/><ellipse cx="146" cy="130" rx="86" ry="16.3"/></g>
    <g strokeWidth="1" strokeOpacity=".4"><ellipse cx="146" cy="87" rx="74" ry="13.8"/><ellipse cx="146" cy="173" rx="74" ry="13.8"/></g>
  </g>
</svg>
<svg className={s.dockOrbit} viewBox="0 0 320 240" focusable="false">
  <defs><linearGradient id="plDockOrbit" gradientUnits="userSpaceOnUse" x1="25.6" y1="197" x2="275.2" y2="100.9"><stop offset="0" stopColor="#0B6DD1" stopOpacity="0"/><stop offset=".28" stopColor="#00C8E8"/><stop offset="1" stopColor="#43D3EC"/></linearGradient></defs>
  <path fill="url(#plDockOrbit)" d="M25.4 196.9L24 200.1L22.9 203.2L22.4 206.3L22.3 209.4L22.9 212.5L24 215.5L25.8 218.3L28.2 220.8L31.1 223L34.4 224.9L38.2 226.3L42.3 227.5L46.8 228.2L51.6 228.7L56.7 228.8L62.1 228.6L67.8 228L73.7 227.1L79.8 226L86.1 224.5L92.7 222.8L99.4 220.8L106.2 218.6L113.2 216.1L120.2 213.3L127.4 210.4L134.6 207.2L141.8 203.8L149 200.2L156.2 196.5L163.4 192.6L170.5 188.5L177.5 184.4L184.5 180.1L191.3 175.8L197.9 171.3L204.3 166.9L210.6 162.3L216.7 157.8L222.5 153.2L228.1 148.7L233.4 144.2L238.4 139.7L243.1 135.3L258.9 120L255.5 116.4L239.6 131.7L235 136L230 140.3L224.7 144.6L219.1 148.9L213.3 153.2L207.1 157.4L200.8 161.6L194.2 165.6L187.5 169.6L180.6 173.5L173.5 177.3L166.4 180.9L159.2 184.5L152 187.8L144.7 191L137.5 194.1L130.2 196.9L123.1 199.6L116 202.1L109.1 204.4L102.3 206.5L95.7 208.4L89.3 210.1L83.1 211.6L77.1 212.8L71.4 213.8L66.1 214.6L61 215.2L56.2 215.6L51.8 215.9L47.8 215.9L44.2 215.7L40.9 215.4L38 214.9L35.5 214.2L33.3 213.4L31.4 212.5L29.8 211.4L28.3 209.9L27.1 208.2L26.2 206L25.6 203.4L25.5 200.4L25.7 197Z"/>
  <polygon className={s.orbitHead} points="275.2 100.9 263 128.6 260.8 114.8 247.1 112" fill="#43D3EC"/>
</svg>
```
Geometry: the crescent follows a tilted ellipse (centre 146,148; rx 136; ry 43; tilt −28°) from 198° to 48°. It is 13.5 px at its thickest, and the arrow points up and to the right at 44°.

**Motion.** This is the page's single orchestrated moment, about 1.2 s once, plus motion that answers the visitor.
```css
@media (prefers-reduced-motion:no-preference){
 .dockGlobe{animation:plGlobeIn 600ms ease-out 120ms both}
 .dockOrbit{animation:plOrbitDraw var(--pl-dur-draw) var(--pl-ease) 260ms both}
 .orbitHead{transform-box:fill-box;transform-origin:30% 70%;animation:plHeadIn 260ms cubic-bezier(.3,1.4,.5,1) 1080ms both;transition:translate var(--pl-dur-1) ease-out}
 .journey{animation:plFadeUp var(--pl-dur-2) ease-out both}
 .dock:has(.dockSubmit:is(:hover,:focus-visible)) .orbitHead{translate:3px -3px}}
.dockOrbit{transition:filter var(--pl-dur-2)}
.dock[data-destination] .dockOrbit{filter:drop-shadow(0 0 6px rgb(0 200 232/.5))}  /* the one sanctioned glow, with the static globe glow */
@keyframes plGlobeIn{from{opacity:0}}
@keyframes plOrbitDraw{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
@keyframes plHeadIn{from{opacity:0;transform:translate(-6px,6px) scale(.7)}}
@keyframes plFadeUp{from{opacity:0;translate:0 4px}}
```
The final state is the default. Under reduced motion nothing moves, and the market.css backstop stays.

### 5.4 AI note (merged disclosure)

Directly after the dock:
```jsx
<p className={'mk-wrap pl-note '+s.imageNote}><Info aria-hidden="true"/>{t('ছবিগুলো AI-সৃষ্ট প্রতীকী দৃশ্য; বাস্তব নিয়োগ, গ্রাহক বা চাকরির প্রমাণ নয়।','AI-created illustrative imagery; not evidence of actual recruitment, customers or vacancies.')}</p>
```
with `.imageNote{margin-top:16px}`.

### 5.5 Destinations

- `section.mk-wrap.pl-section[aria-labelledby="home-services-title"]`. The **pinned id moves here**, which keeps the order h1 < home-search < home-services-title.
- `div.pl-section-head` contains:
  - `h2#home-services-title.pl-h2`: "কোন দেশে যেতে চান?" / "Where would you like to go?";
  - `Link.pl-link`: "সব দেশ দেখুন" / "All countries" → `href('/countries',context)`.
- **Photo tier:** countries where `destinationArtwork(c.id,'')!==''`, in catalogue order (today Saudi Arabia and Qatar).
  - Markup: `ul.pl-dest-grid > li > Link.pl-dest` → `href('/countries/'+c.id,{...context,country:c.id})`.
  - Inside: `<Image src={destinationArtwork(c.id,c.image)} alt="" fill unoptimized loading="lazy" sizes="(min-width:1200px) 588px, (min-width:600px) 45vw, 46vw"/>` and `span.pl-dest__body` containing:
    - `h3.pl-dest__name` with `<Flag country width={28}/>` and the name;
    - `span.pl-dest__meta` with the status.
- **Flag tier:** all other countries.
  - Markup: `ul.pl-flaglist > li > Link.pl-flagrow` containing `<Flag width={32}/>`, `<span><strong>name</strong><small>status</small></span>` and `<ChevronRight aria-hidden/>`.
  - `/market/destination-orbit.svg` is never rendered.
- **Status text:**
  - up to 3 distinct work names from offerings for that country, joined with ", ";
  - otherwise "তথ্য এখনো প্রকাশিত হয়নি" / "No information published yet".
  - No counts.
- **Empty state:** `div.pl-empty` with Globe2 and "এই মুহূর্তে প্রকাশিত দেশের তথ্য নেই।" / "No destinations are currently published."
- Country names come only from the catalogue.

### 5.6 Work, with featured listings

**Section and heading:**
- `section.mk-wrap.pl-section[aria-labelledby="home-work-title"]`.
- `h2#home-work-title`: "কোন ধরনের কাজ করতে চান?" / "What kind of work would you like to do?"
- Link: "সব ধরনের কাজ দেখুন" / "All work types" → `href('/jobs',context)`.

**Work tiles:**
- `ul.pl-tile-grid` containing up to 6 items: `Link.pl-tile` → `href('/jobs',{...context,work:w.id})`.
- Each tile has `span.pl-tile__img` with `<Image src={jobArtwork(w.id,w.image)} alt="" fill unoptimized sizes="72px" loading="lazy"/>` and `span.pl-tile__name`.
- Empty state: `pl-empty` with BriefcaseBusiness and "এই মুহূর্তে প্রকাশিত কাজের তথ্য নেই।" / "No work categories are currently published."

**Featured listings sub-block** (`div` with `.featured{margin-top:48px}`):
- Header row:
  - `h3#home-featured-title.pl-h3`: "নির্বাচিত কাজ ও সেবার তথ্য" / "Explore work & service information";
  - next to it, in demo mode only, `span.pl-badge` "নমুনা তথ্য" / "Sample information".
- When listings exist, `p.pl-note` with Info and "বর্তমান প্রাপ্যতা, যোগ্যতা ও শর্ত এজেন্সির সঙ্গে নিশ্চিত করুন। এখানে প্রদর্শিত তথ্য সক্রিয় নিয়োগের নিশ্চয়তা নয়।" / "Confirm current availability, eligibility and terms with the agency. A listing is not a guarantee of an active vacancy."
- **Selection rule:**
  1. Keep today's filter: the country and work exist, and the offer is either `information` or has a known agency.
  2. De-duplicate `information` rows by `serviceId ?? id`.
  3. Order so each work appears once before any repeats.
  4. Take 4.

  Both test rows survive; "Broken mapping" stays out.
- **Rows:** `ul.pl-rows > li.pl-row`:
  - `span.pl-row__img` with `jobArtwork(offer.work,offer.image)` at 64 px;
  - `div.pl-row__main`:
    - `p.pl-row__title` with `Link` → `href('/jobs/'+offer.id, offerContext(offer))` (stretched);
    - `p.pl-row__meta` containing:
      - a span with `<Flag width={24}/>` and the country;
      - `span.pl-row__agency` with the agency name, or "কাজ সম্পর্কে তথ্য" / "Work information".
  - `ChevronRight`.
- Empty state: `pl-empty` with "এই মুহূর্তে নির্বাচিত কাজ বা সেবার প্রকাশিত তথ্য নেই।" / "No work or service listings are currently published."

### 5.7 Agencies

- `section.mk-wrap.pl-section.{s.agencies}`, a grid with columns 4fr/8fr from 900.
- **Intro** (`.agenciesIntro`):
  - h2 "সহযোগী এজেন্সির পরিচয়" / "Meet the agencies";
  - `p.pl-note`: "প্রতিটি এজেন্সির নিজস্ব পরিচয় ও তথ্য দেখুন। তালিকায় থাকা কোনো এজেন্সির অনুমোদন বা প্ল্যাটফর্মের মালিকানার নিশ্চয়তা নয়।" / "Explore each agency’s own profile and details. Directory inclusion does not certify an agency or imply platform ownership.";
  - `Link.pl-link`: "সব এজেন্সি দেখুন" / "All agencies".
- **Rows:** `ul.pl-ledger > li.pl-ledger-row` with `style={{'--agency':a.color} as React.CSSProperties}`:
  - `span.pl-monogram` (aria-hidden) with `a.initial`;
  - `span.pl-ledger-row__main` containing:
    - `Link.pl-ledger-row__name` → `href('/agencies/'+a.id,{...context,agency:a.id})`, showing the name as plain text (no regex line breaks);
    - `span.pl-ledger-row__type`: "রিক্রুটিং প্রতিষ্ঠান" / "Recruiting organisation" or "ট্রাভেল প্রতিষ্ঠান" / "Travel organisation";
  - `span.pl-ledger-row__extra` with `Link.pl-link` → `href(…,{...context,agency:a.id,tab:'licence'})`: "লাইসেন্সের তথ্য" / "Licence details" (travel agencies: "নিবন্ধনের তথ্য" / "Registration details");
  - `ChevronRight`.
- Every agency, AL ISLAH included, gets an identical layout.
- Empty state: "এই মুহূর্তে প্রকাশিত এজেন্সি নেই।" / "No agencies are currently published."

### 5.8 Trust band

This replaces the benefits cards, process cards, help band and conversion CTA.

- Full-bleed `div.{s.band}`: Surface background, top rule, `padding-block: var(--pl-section)`, and `margin-bottom: calc(-1*var(--pl-section))` so it sits flush on the footer.
- Inside, `.mk-wrap.{s.bandInner}`: a grid of 7fr/5fr with a 64 px gap from 900; stacked below.
- **Left:** `section[aria-labelledby="home-benefits-title"]`.
  - h2 "কেন PROBASH LINK?" / "Why PROBASH LINK?"
  - `p.pl-lead`: "তুলনা করুন, মিলিয়ে নিন, তারপর নিজে সিদ্ধান্ত নিন।" / "Compare, check, then decide for yourself."
  - `ol.pl-steps`. Each step has a numeral `span.pl-steps__n` (aria-hidden) showing ১ ২ ৩ / 1 2 3, an h3 and a p:

    | Step | Title (bn / en) | Body (bn / en) |
    |---|---|---|
    | 1 | দেশ ও কাজ খুঁজুন / Explore countries and work | দেশ, কাজের ধরন বা এজেন্সি দিয়ে তথ্য খুঁজুন। / Browse by country, type of work or agency. |
    | 2 | তথ্য মিলিয়ে নিন / Compare the details | তালিকার তথ্য আর এজেন্সির নিজস্ব প্রোফাইল পাশাপাশি পড়ুন। / Read the listing next to the agency's own profile. |
    | 3 | যাচাই করে এগিয়ে যান / Check before you commit | আবেদন বা টাকা দেওয়ার আগে নিজে যাচাই করুন। / Check for yourself before you apply or pay anything. |

  - `Link.pl-link`: "কীভাবে কাজ করে, বিস্তারিত দেখুন" / "See how it works" → `/how-it-works`.
- **Right:** `section[aria-labelledby="home-trust-title"]`.
  - h2 "পরিচয়, শর্ত ও তথ্য যাচাই করুন" / "Clarity before commitment"
  - p: "আবেদন বা অর্থ প্রদানের আগে এজেন্সির পরিচয়, লিখিত শর্ত ও প্রয়োজনীয় নথি স্বাধীনভাবে যাচাই করুন।" / "Before applying or making a payment, independently check the agency, written terms and required documents."
  - `ul.pl-checklist` with a Check icon in Silver on each item:
    - এজেন্সির লাইসেন্স নম্বর ও অফিসের ঠিকানা / The agency's licence number and office address
    - খরচ ও শর্ত, লিখিতভাবে / Costs and terms, in writing
    - কোন কোন কাগজপত্র লাগবে / Which documents you will need
  - `ul.{s.trustLinks}`: rows with a 56 px link, text plus ChevronRight, and hairlines:
    - শর্তাবলি পড়ুন / Read the terms (`/terms`)
    - গোপনীয়তা সম্পর্কে জানুন / Understand privacy (`/privacy`)
    - সহায়তা ও সাধারণ প্রশ্ন / Help & common questions (`/help`)
- No WhatsApp step.

### 5.9 Removed, merged and kept

**Removed or merged:**
- Utility strip (shell).
- Hero kicker, hero note and pill gradients.
- Search modes, the dock's "প্রক্রিয়া জানুন" link and the 6 chips.
- The "আপনার যাত্রার অনুপ্রেরণা / A world of possibilities" image cards that repeated the hero images. The scope strip is **not** reintroduced, because it advertised topics the site cannot open.
- The quick-nav.
- The 3 large work photo cards, now tiles.
- Benefits cards and process cards, now steps.
- The "তথ্য জেনে সিদ্ধান্ত নিন" help band.
- The "পরবর্তী পদক্ষেপ নিয়ে কথা বলুন" CTA, which led to the closed page.

**Disclaimers: 4 remain, each next to what it qualifies:**
1. The carousel disclosure, inside the hero (CinematicHero text, unchanged).
2. The AI-imagery note, under the dock.
3. The listing note.
4. The agency directory note.

**CTA hierarchy:**

| Level | Where |
|---|---|
| Primary (solid cyan) | Dock submit (desktop first viewport has only this one); "কাজ খুঁজুন" in the drawer |
| Accent outline | Header "কাজ খুঁজুন" |
| Secondary | Hero "যেভাবে কাজ করে"; WhatsApp, only with a contact |
| Text links (cyan, underlined) | Everything else |

**Empty states:** the four pinned sentences, each in `.pl-empty` with an icon and no button.

---

## 6. Inner pages: one shared system

The SHELL owner adds the classes below to market.css, after the tokens and in the same first commit. Page modules only position and lay out; they **never** set colours, fonts or radii directly, they use tokens.

```css
/* Base */
.market{background:var(--pl-bg);color:var(--pl-text);color-scheme:dark;font-family:var(--pl-font-text);font-size:var(--pl-fs-body);line-height:var(--pl-lh-body);min-height:100svh;display:flex;flex-direction:column}
body .market,body .market *{text-transform:none!important}
.market *,.market *::before,.market *::after{box-sizing:border-box}
.market main{flex:1;min-width:0;padding-bottom:var(--pl-section)}
.market :where(h1,h2,h3,h4,p,figure,fieldset,dd){margin:0}
.market :where(h1,h2,h3,h4){font-family:var(--pl-font-head);color:var(--pl-text-strong);font-weight:700;text-wrap:balance}
.market :where(a){color:inherit;text-decoration:none}
.market :where(button,select,input,textarea){font:inherit;color:inherit}
.market :where(a,button,input,select,textarea,summary,[tabindex]):focus-visible{outline:var(--pl-focus);outline-offset:var(--pl-focus-offset)}
.market :is(button,input,select,textarea):disabled{opacity:.65;cursor:not-allowed}
.market :is(input,textarea)::placeholder{color:var(--pl-text-2);opacity:1}
.market .mk-wrap{width:min(var(--pl-container),calc(100% - 2*var(--pl-gutter)));margin-inline:auto}
.market .mk-skip{position:absolute;left:12px;top:-9rem;z-index:70;padding:12px 20px;border-radius:var(--pl-r-pill);background:var(--pl-accent);color:var(--pl-text-on-accent);font:600 var(--pl-fs-ui)/1.2 var(--pl-font-ui)}
.market .mk-skip:focus{top:8px;outline:3px solid #fff;outline-offset:2px}
/* Type & notes */
.market .pl-display{font:700 var(--pl-fs-display)/var(--pl-lh-display) var(--pl-font-head);letter-spacing:var(--pl-ls-display)}
.market .pl-h1{font:700 var(--pl-fs-h1)/var(--pl-lh-h1) var(--pl-font-head);letter-spacing:var(--pl-ls-head)}
.market .pl-h2{font:var(--pl-w-h2) var(--pl-fs-h2)/var(--pl-lh-h2) var(--pl-font-head);letter-spacing:var(--pl-ls-head)}
.market .pl-h3{font:600 var(--pl-fs-h3)/var(--pl-lh-h3) var(--pl-font-head)}
.market .pl-lead{font-size:var(--pl-fs-lead);line-height:var(--pl-lh-lead);color:var(--pl-text);max-width:60ch}
.market .pl-note{display:flex;gap:8px;align-items:flex-start;font-size:var(--pl-fs-small);line-height:var(--pl-lh-small);color:var(--pl-text-2);max-width:70ch}
.market .pl-note svg{flex:none;width:16px;height:16px;margin-top:.3em}
.market .pl-badge,.market .mk-kicker{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 12px;border:1px solid transparent;border-radius:var(--pl-r-pill);background:var(--pl-badge);color:#fff;font:600 var(--pl-fs-small)/1.2 var(--pl-font-ui)}
.market .pl-meta{display:flex;flex-wrap:wrap;gap:8px 20px;color:var(--pl-text)}
.market .pl-meta>span{display:inline-flex;align-items:center;gap:8px}
.market .pl-meta svg{width:18px;height:18px;color:var(--pl-text-2)}
.market .pl-error{display:flex;gap:8px;align-items:flex-start;color:var(--pl-error);font-size:var(--pl-fs-small)}
/* Buttons & links (legacy .mk-btn restyled to match, navy text on cyan) */
.market :is(.pl-btn,.mk-btn){display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:var(--pl-btn-h);padding:0 20px;border:1.5px solid transparent;border-radius:var(--pl-r-md);font:600 var(--pl-fs-ui)/1.2 var(--pl-font-ui);text-align:center;cursor:pointer;transition:background-color var(--pl-dur-1),border-color var(--pl-dur-1)}
.market :is(.pl-btn,.mk-btn) svg{flex:none;width:20px;height:20px}
.market :is(.pl-btn--primary,.mk-btn:not(.secondary)){background:var(--pl-accent);color:var(--pl-text-on-accent)}
.market :is(.pl-btn--primary,.mk-btn:not(.secondary)):hover{background:var(--pl-accent-hover)}
.market :is(.pl-btn--primary,.mk-btn:not(.secondary)):focus-visible{outline-color:#fff}
.market :is(.pl-btn--secondary,.mk-btn.secondary){background:transparent;border-color:var(--pl-control);color:var(--pl-text)}
.market :is(.pl-btn--secondary,.mk-btn.secondary):hover{border-color:var(--pl-text);background:rgb(230 244 252/.06)}
.market .pl-btn--accent{background:transparent;border-color:var(--pl-accent);color:var(--pl-link)}
.market .pl-btn--accent:hover{background:rgb(0 200 232/.1)}
.market .pl-btn--block{width:100%}
.market .pl-link{display:inline-flex;align-items:center;gap:6px;min-height:44px;color:var(--pl-link);font-weight:600;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.market .pl-raised{position:relative;z-index:1}
/* Sections */
.market .pl-section{margin-top:var(--pl-section)}
.market .pl-section-head{display:flex;flex-direction:column;align-items:flex-start;gap:8px 24px;margin-bottom:var(--pl-head-gap)}
@media (min-width:600px){.market .pl-section-head{flex-direction:row;align-items:flex-end;justify-content:space-between}}
.market .pl-card,.market .mk-card{background:var(--pl-surface);border:1px solid var(--pl-line);border-radius:var(--pl-r-lg);box-shadow:none}
.market .mk-title{font:700 var(--pl-fs-h1)/var(--pl-lh-h1) var(--pl-font-head);color:var(--pl-text-strong)}
.market .mk-section{margin-block:var(--pl-s7)}
/* Page head */
.market .pl-pagehead{position:relative;isolation:isolate;overflow:hidden;background:var(--pl-bg);border-bottom:1px solid var(--pl-line);padding-block:20px 24px}
.market .pl-pagehead::after{content:"";position:absolute;z-index:-1;right:-90px;top:0;width:220px;aspect-ratio:1;background:var(--pl-motif) center/contain no-repeat;opacity:.08;pointer-events:none}
.market .pl-pagehead:has(.pl-pagehead__art)::after{display:none}
.market .pl-pagehead__inner{display:grid;gap:12px;justify-items:start;max-width:760px}
.market .pl-pagehead h1{font:700 var(--pl-fs-h1)/var(--pl-lh-h1) var(--pl-font-head);letter-spacing:var(--pl-ls-head)}
.market .pl-pagehead__art{position:relative;width:100%;aspect-ratio:3/2;border-radius:var(--pl-r-lg);overflow:hidden;background:var(--pl-surface)}
.market .pl-pagehead__art img{object-fit:cover}
@media (min-width:600px){.market .pl-pagehead{padding-block:32px 28px}.market .pl-pagehead::after{width:300px;right:-110px;top:50%;translate:0 -50%;opacity:.1}}
@media (min-width:900px){.market .pl-pagehead{padding-block:48px 40px}.market .pl-pagehead::after{width:440px;right:-120px}
 .market .pl-pagehead[data-variant=detail]:has(.pl-pagehead__art) .pl-pagehead__inner{max-width:none;grid-template-columns:minmax(0,1fr) minmax(0,520px);align-items:center;column-gap:40px}
 .market .pl-pagehead[data-variant=detail] .pl-pagehead__art{grid-column:2;grid-row:1/span 6}}
.market .pl-pagehead[data-variant=profile] .pl-pagehead__inner{grid-template-columns:72px minmax(0,1fr);align-items:center;column-gap:16px}
.market .pl-pagehead[data-variant=profile] :is(.pl-crumbs,.pl-badge){grid-column:1/-1}
/* Breadcrumbs */
.market .pl-crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:0 8px;font-size:var(--pl-fs-small);color:var(--pl-text)}
.market .pl-crumbs a{display:inline-flex;align-items:center;gap:6px;min-height:44px;color:var(--pl-link);text-decoration:underline;text-underline-offset:3px}
.market .pl-crumbs svg{width:14px;height:14px;color:var(--pl-text-2)}
.market .pl-crumbs a svg{width:16px;height:16px;color:currentColor}
/* Tabs (country, service, profile, how-it-works audiences, info side nav on mobile) */
.market .pl-tabs{display:flex;gap:20px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--pl-line);margin:0 calc(-1*var(--pl-gutter)) 32px;padding-inline:var(--pl-gutter)}
.market .pl-tabs a{position:relative;display:inline-flex;align-items:center;min-height:48px;white-space:nowrap;color:var(--pl-text);font:600 var(--pl-fs-ui)/1.2 var(--pl-font-ui)}
.market .pl-tabs a:hover,.market .pl-tabs a[aria-current=page]{color:var(--pl-text-strong)}
.market .pl-tabs a[aria-current=page]::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:2px;background:var(--pl-accent)}
@media (min-width:600px){.market .pl-tabs{gap:28px;margin-inline:0;padding-inline:0}}
/* Forms & filter bar */
.market .pl-filterbar{display:grid;gap:12px 16px;align-items:end;padding:16px;background:var(--pl-surface);border:1px solid var(--pl-line);border-radius:var(--pl-r-lg)}
@media (min-width:600px){.market .pl-filterbar{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:1200px){.market .pl-filterbar{grid-template-columns:repeat(3,minmax(0,1fr)) auto}}
.market .pl-field{display:grid;gap:8px;min-width:0}
.market .pl-field>span{font:600 var(--pl-fs-ui)/1.3 var(--pl-font-ui);color:var(--pl-text-strong)}
.market .pl-select{position:relative}
.market :is(.pl-select select,.pl-input){width:100%;min-height:var(--pl-field-h);padding:0 44px 0 16px;border:var(--pl-border-control);border-radius:var(--pl-r-md);background:var(--pl-bg);color:var(--pl-text-strong);font-size:var(--pl-fs-body);appearance:none}
.market .pl-input{padding-right:16px}
.market textarea.pl-input{min-height:120px;padding-block:12px}
.market .pl-select select:has(option[value=""]:checked){color:var(--pl-text-dock)}
.market .pl-select svg{position:absolute;right:14px;top:50%;translate:0 -50%;width:18px;height:18px;color:var(--pl-text-2);pointer-events:none}
.market :is(.pl-select select,.pl-input):focus-visible{outline:var(--pl-focus);outline-offset:2px;border-color:var(--pl-accent)}
.market input:is([type=checkbox],[type=radio]){width:20px;height:20px;accent-color:var(--pl-accent)}
/* Chips */
.market .pl-chiprow{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;margin-inline:calc(-1*var(--pl-gutter));padding-inline:var(--pl-gutter)}
@media (min-width:600px){.market .pl-chiprow{flex-wrap:wrap;overflow:visible;margin-inline:0;padding-inline:0}}
.market .pl-chip{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 16px;border:var(--pl-border-control);border-radius:var(--pl-r-pill);background:transparent;color:var(--pl-text);font:500 var(--pl-fs-ui)/1.2 var(--pl-font-ui);white-space:nowrap;cursor:pointer;scroll-snap-align:start}
.market .pl-chip:hover{border-color:var(--pl-text)}
.market .pl-chip[aria-pressed=true]{background:var(--pl-dock);border-color:var(--pl-accent);color:var(--pl-text-strong)}
.market .pl-count{display:inline-grid;place-items:center;min-width:24px;height:24px;padding:0 6px;border-radius:var(--pl-r-pill);background:var(--pl-accent);color:var(--pl-text-on-accent);font:600 15px/1 var(--pl-font-ui)}
/* Destination cards + flag rows */
.market .pl-dest-grid{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr));list-style:none;margin:0;padding:0}
@media (min-width:600px){.market .pl-dest-grid{gap:24px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))}}
.market .pl-dest{position:relative;isolation:isolate;display:block;aspect-ratio:4/5;border-radius:var(--pl-r-lg);overflow:hidden;background:var(--pl-surface)}
@media (min-width:600px){.market .pl-dest{aspect-ratio:16/9}}
.market .pl-dest img{object-fit:cover}
.market .pl-dest::after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,rgb(11 21 51/.92) 0%,rgb(11 21 51/.7) 30%,rgb(11 21 51/0) 62%)}
.market .pl-dest__body{position:absolute;z-index:1;left:12px;right:12px;bottom:12px;display:grid;gap:4px}
.market .pl-dest__name{display:flex;align-items:center;gap:10px;font:700 1.125rem/1.3 var(--pl-font-head);color:#fff}
.market .pl-dest__meta{font-size:var(--pl-fs-small);line-height:1.4;color:var(--pl-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media (min-width:600px){.market .pl-dest__body{left:24px;right:24px;bottom:20px}.market .pl-dest__name{font-size:1.5rem}}
@media (hover:hover) and (prefers-reduced-motion:no-preference){.market .pl-dest img{transition:scale 400ms var(--pl-ease)}.market .pl-dest:hover img{scale:1.04}}
.market .pl-flaglist{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));column-gap:24px;list-style:none;margin:24px 0 0;padding:0;border-top:1px solid var(--pl-line)}
.market .pl-flagrow{display:grid;grid-template-columns:32px minmax(0,1fr) 20px;align-items:center;gap:12px;min-height:72px;padding-block:12px;border-bottom:1px solid var(--pl-line)}
.market .pl-flagrow strong{display:block;font:600 1.0625rem/1.35 var(--pl-font-head);color:#fff}
.market .pl-flagrow small{display:block;font-size:var(--pl-fs-small);color:var(--pl-text-2)}
.market .pl-flagrow>svg{color:var(--pl-text-2)}
.market .pl-flagrow:hover strong{text-decoration:underline;text-underline-offset:4px}
/* Work tiles */
.market .pl-tile-grid{display:grid;gap:12px;list-style:none;margin:0;padding:0}
@media (min-width:420px){.market .pl-tile-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:900px){.market .pl-tile-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}}
.market .pl-tile{display:grid;grid-template-columns:56px minmax(0,1fr);align-items:center;gap:12px;min-height:80px;padding:12px;background:var(--pl-surface);border:1px solid var(--pl-line);border-radius:var(--pl-r-md)}
.market .pl-tile:hover{background:var(--pl-surface-2);border-color:var(--pl-line-strong)}
.market .pl-tile__img{position:relative;width:56px;aspect-ratio:1;border-radius:var(--pl-r-sm);overflow:hidden;background:var(--pl-surface-2)}
.market .pl-tile__img img{object-fit:cover}
.market .pl-tile__name{font:600 1.125rem/1.35 var(--pl-font-head);color:#fff}
@media (min-width:900px){.market .pl-tile{grid-template-columns:72px minmax(0,1fr);gap:16px;min-height:104px;padding:16px}.market .pl-tile__img{width:72px}}
/* List rows (home listings, /jobs results, profile services) */
.market .pl-rows{display:grid;list-style:none;margin:0;padding:0;border-top:1px solid var(--pl-line)}
.market .pl-row{position:relative;display:grid;grid-template-columns:64px minmax(0,1fr) 20px;align-items:center;column-gap:16px;min-height:96px;padding-block:16px;border-bottom:1px solid var(--pl-line)}
.market .pl-row--lg{grid-template-columns:96px minmax(0,1fr) 20px;min-height:128px}
.market .pl-row__img{position:relative;width:100%;aspect-ratio:1;border-radius:var(--pl-r-sm);overflow:hidden;background:var(--pl-surface-2)}
.market .pl-row__img img{object-fit:cover}
.market .pl-row__main{display:grid;gap:4px;min-width:0}
.market .pl-row__title{font:600 1.125rem/1.35 var(--pl-font-head);color:var(--pl-text-strong)}
.market .pl-row__title a::after{content:"";position:absolute;inset:0}
.market .pl-row:hover .pl-row__title a{text-decoration:underline;text-underline-offset:4px}
.market .pl-row__meta{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;font-size:var(--pl-fs-small);line-height:var(--pl-lh-small);color:var(--pl-text)}
.market .pl-row__meta>span{display:inline-flex;align-items:center;gap:8px}
.market .pl-row__agency{color:var(--pl-text-2)}
.market .pl-row__meta a{position:relative;z-index:1;color:var(--pl-link);text-decoration:underline;text-underline-offset:3px}
.market .pl-row>svg{color:var(--pl-text-2)}
@media (min-width:600px){.market .pl-row--lg{grid-template-columns:112px minmax(0,1fr) 20px}}
/* Agency ledger */
.market .pl-ledger{display:grid;list-style:none;margin:0;padding:0;border-top:1px solid var(--pl-line)}
.market .pl-ledger-row{position:relative;display:grid;grid-template-columns:44px minmax(0,1fr) 20px;grid-template-areas:"mono main go" ". extra extra";column-gap:16px;row-gap:4px;align-items:center;min-height:76px;padding-block:14px;border-bottom:1px solid var(--pl-line)}
@media (min-width:600px){.market .pl-ledger-row{grid-template-columns:44px minmax(0,1fr) auto 20px;grid-template-areas:"mono main extra go"}}
.market .pl-monogram{grid-area:mono;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:color-mix(in srgb,var(--agency,#0B6DD1) 40%,var(--pl-surface));color:#fff;font:700 1.125rem/1 var(--pl-font-display)}
.market .pl-monogram--lg{width:72px;height:72px;font-size:1.75rem;overflow:hidden}
.market .pl-ledger-row__main{grid-area:main;display:grid;gap:2px;min-width:0}
.market .pl-ledger-row__name{font:600 1.125rem/1.3 var(--pl-font-display);color:var(--pl-text-strong);overflow-wrap:anywhere}
.market .pl-ledger-row__name::after{content:"";position:absolute;inset:0}
.market .pl-ledger-row:hover .pl-ledger-row__name{text-decoration:underline;text-underline-offset:4px}
.market .pl-ledger-row__type{font-size:var(--pl-fs-small);color:var(--pl-text-2)}
.market .pl-ledger-row__extra{grid-area:extra;display:flex;flex-wrap:wrap;gap:0 20px}
.market .pl-ledger-row__extra a{position:relative;z-index:1}
.market .pl-ledger-row>svg{grid-area:go;color:var(--pl-text-2)}
/* Steps (real sequences only), checklist, info rows, definition list */
.market .pl-steps{display:grid;gap:24px;list-style:none;margin:0;padding:0}
.market .pl-steps>li{display:grid;grid-template-columns:48px minmax(0,1fr);gap:4px 16px;padding-top:20px;border-top:1px solid var(--pl-line-strong)}
.market .pl-steps__n{grid-row:span 2;font:600 2.25rem/1 var(--pl-font-display);color:var(--pl-link)}
.market .pl-steps h3{font:600 var(--pl-fs-h3)/var(--pl-lh-h3) var(--pl-font-head)}
.market .pl-steps p{max-width:40ch}
@media (min-width:900px){.market .pl-steps--row{grid-template-columns:repeat(3,minmax(0,1fr));gap:32px}}
.market .pl-checklist{display:grid;gap:12px;list-style:none;margin:0;padding:0}
.market .pl-checklist li{display:grid;grid-template-columns:24px minmax(0,1fr);gap:12px}
.market .pl-checklist svg{width:20px;height:20px;margin-top:.3em;color:var(--pl-text-2)}
.market .pl-inforows{display:grid;list-style:none;margin:0;padding:0;border-top:1px solid var(--pl-line)}
.market .pl-inforow{display:grid;grid-template-columns:44px minmax(0,1fr);gap:4px 16px;padding-block:20px;border-bottom:1px solid var(--pl-line)}
.market .pl-inforow>span:first-child{grid-row:span 2;display:grid;place-items:center;width:44px;height:44px;border:1px solid var(--pl-line-strong);border-radius:var(--pl-r-md);color:var(--pl-text-2)}
.market .pl-inforow h3{font:600 var(--pl-fs-h3)/var(--pl-lh-h3) var(--pl-font-head)}
.market .pl-inforow p{max-width:60ch}
.market .pl-dl{display:grid;margin:0;border-top:1px solid var(--pl-line)}
.market .pl-dl>div{display:grid;gap:4px 24px;padding-block:16px;border-bottom:1px solid var(--pl-line)}
@media (min-width:600px){.market .pl-dl>div{grid-template-columns:minmax(0,220px) minmax(0,1fr)}}
.market .pl-dl dt{color:var(--pl-text-2);font-size:var(--pl-fs-small)}
/* FAQ, empty, notice, layouts */
.market .pl-faq{border-top:1px solid var(--pl-line)}
.market .pl-faq details{border-bottom:1px solid var(--pl-line)}
.market .pl-faq summary{display:grid;grid-template-columns:20px minmax(0,1fr) 20px;align-items:center;gap:12px;min-height:56px;padding-block:12px;cursor:pointer;list-style:none;font:600 1.125rem/1.45 var(--pl-font-head);color:#fff}
.market[lang=en] .pl-faq summary{font-size:1.0625rem}
.market .pl-faq summary::-webkit-details-marker{display:none}
.market .pl-faq summary svg{width:20px;height:20px;color:var(--pl-text-2)}
.market .pl-faq details[open] summary svg:last-child{rotate:180deg}
@media (prefers-reduced-motion:no-preference){.market .pl-faq summary svg:last-child{transition:rotate var(--pl-dur-1)}}
.market .pl-faq details p{padding:0 32px 20px;max-width:65ch}
.market .pl-empty{display:grid;justify-items:center;gap:12px;padding:40px 24px;text-align:center;background:var(--pl-surface);border:1px solid var(--pl-line);border-radius:var(--pl-r-lg)}
.market .pl-empty>svg{width:32px;height:32px;color:var(--pl-text-2)}
.market .pl-empty :is(h1,h2){font:700 1.25rem/1.4 var(--pl-font-head)}
.market .pl-empty p{max-width:52ch}
.market .pl-notice{display:grid;gap:16px;justify-items:start;max-width:720px;padding:24px;background:var(--pl-surface);border:1px solid var(--pl-line);border-radius:var(--pl-r-lg)}
@media (min-width:600px){.market .pl-notice{padding:32px}}
.market .pl-split{display:grid;gap:32px;align-items:start}
@media (min-width:900px){.market .pl-split{grid-template-columns:minmax(0,1fr) 340px;gap:48px}.market .pl-split>aside{position:sticky;top:var(--mk-sticky-offset)}}
.market .pl-hub{display:grid;gap:24px}
@media (min-width:900px){.market .pl-hub{grid-template-columns:240px minmax(0,1fr);gap:48px;align-items:start}}
.market .pl-sidenav{display:none}
@media (min-width:900px){.market .pl-sidenav{position:sticky;top:var(--mk-sticky-offset);display:grid;border-left:1px solid var(--pl-line)}
 .market .pl-sidenav a{display:flex;align-items:center;min-height:48px;padding-left:16px;color:var(--pl-text);font:600 var(--pl-fs-ui)/1.3 var(--pl-font-ui)}
 .market .pl-sidenav a[aria-current=page]{color:#fff;box-shadow:inset 3px 0 0 var(--pl-accent)}
 .market .pl-hub-tabs{display:none}}
@media (forced-colors:active){.market :is(.pl-pagehead,.mk-footer)::after{display:none}}
/* Reduced-motion backstop (keep) */
@media (prefers-reduced-motion:reduce){.market *,.market *::before,.market *::after{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
```

**Pattern rules:**
- **Page head** (`section.pl-pagehead > .mk-wrap.pl-pagehead__inner`). Contents in order:
  1. crumbs;
  2. demo badge (demo mode only; published shows nothing);
  3. h1;
  4. lead.

  Variants (`data-variant`):
  - `directory`: the filter bar is the last row.
  - `detail`: photo on the right, 3:2, at ≥900 when artwork exists.
  - `profile`: 72 px monogram or logo, h1 legal name, type line.
  - `info`: text only.

  Remove every "ডিজাইন প্রিভিউ •" and "প্রকাশিত সেবার তথ্য" kicker.
- **Breadcrumbs:** one look everywhere.
  - Home crumb: `House` 16 px with "হোম" / "Home".
  - Separators: `ChevronRight` 14 px.
  - Current item: `aria-current="page"`.
  - Visible at every width.
- **Buttons:** at most one primary per view region. No arrow icons appended to links. Icons only where they carry meaning: search, filter, sort, WhatsApp, back.
- **Contact honesty:** every WhatsApp or inquiry CTA renders only when `useMarketContact()` returns a contact. Where the import allowlist forbids that hook (DiscoveryShared), the CTA becomes a `/help` link.

**Page titles and leads** (bn / en):

| Route | h1 | Lead |
|---|---|---|
| /countries | কোন দেশে যেতে চান? / Where would you like to work? | দেশ অনুযায়ী কাজের ধরন, এজেন্সির পরিচয় ও প্রস্তুতির তথ্য দেখুন। / Explore work types, agency profiles and preparation by destination. |
| /jobs | আপনার পছন্দের কাজ খুঁজুন / Find work that fits your skills | দেশ, কাজের ধরন বা এজেন্সি বেছে তালিকা ছোট করুন। / Narrow the list by country, type of work or agency. |
| /agencies | আপনার প্রয়োজনের এজেন্সি খুঁজুন / Find an agency for your needs (one line) | পরিচয়, সেবা ও লাইসেন্সের তথ্য এক জায়গায়। / Explore agency profiles, services and registration details. |
| /countries/[id] | `t((localNames[id] ?? country.bn)+' কাজের তথ্য', 'Work information in '+country.en)` | কাজ ও এজেন্সির তথ্য দেখে এগিয়ে যান। / Explore services and agency information. |
| /jobs/[id] | offer name | কাজের ধরন, প্রয়োজনীয় প্রস্তুতি ও এজেন্সির তথ্য জানুন। / Learn about the work, preparation and agency. |
| /how-it-works | আপনার পরবর্তী পদক্ষেপ, সহজ করে জানুন। / Your next step, made clear. | existing |
| /about | PROBASH LINK সম্পর্কে / About PROBASH LINK | PROBASH LINK কী, কাদের জন্য আর কীভাবে ব্যবহার করবেন। / What PROBASH LINK is, who it is for and how to use it. |
| /help | সহায়তা ও সাধারণ প্রশ্ন / Help and common questions | কোথা থেকে শুরু করবেন আর কীভাবে যাচাই করবেন, এখানে জানুন। / Where to start and how to check the information. |
| /privacy | তথ্য ব্যবহার ও গোপনীয়তা / Privacy and how information is used | আপনার তথ্য কীভাবে ব্যবহার হয়, সংক্ষেপে। / How your information is used, in short. |
| /terms | দায়িত্ব ও শর্ত / Scope and terms | এই ওয়েবসাইটের তথ্য কীভাবে বুঝবেন ও ব্যবহার করবেন। / How to read and use the information on this website. |
| /contact | যোগাযোগ / Contact | (none) |
| /agency-join | এজেন্সি হিসেবে যুক্ত হোন / Join as an agency | আপনার সেবা, আরও মানুষের কাছে। / Your services, within reach. |

**How each module maps onto the system:**
- **`discovery.module.css`:** keeps only layout:
  - the page grids;
  - the mobile filter row;
  - the `<dialog>` bottom sheet (fixed bottom, width 100%, max-height 85dvh, radius 20 20 0 0, Surface, `::backdrop` rgb(7 14 36/.72), sticky action row);
  - the service two-column split.

  Delete: `.sidebar`, `.checks`, `.pills`, `.viewSwitch`, `.blueLink`, `.tealLink`, `.outlineLink`, `.detailHero` with its clip-path, `.contactBanner` watermark styling, every `light-dark()`, and the 3 `!important`s.
- **`agency.module.css`:** keeps only layout:
  - the profile columns;
  - the join two-column layout;
  - the wizard grid and stepper (a numbered sequence: 32 px circle; current step cyan outline with White numeral; done steps Check icon; Silver labels);
  - the tracker.

  Delete: hero photo, cover, joinCard, officeGraphic, the `steps` nav, every `light-dark()`.
- **`support.module.css`:** keeps only layout (the hub grid, guide steps row, prep list, contact wrapper).

  Delete: the guide hero photo/veil, the chat demo, feature portrait, infoPair, moreLinks, every `light-dark()`, and the 7 `!important`s.

---

## 7. Responsive rules, accessibility and reduced motion

**Responsive (320–1920):**
- One container: 1200 px max, with gutters of 16 / 24 / 32 / 40 px.
- Full-bleed bands keep their content in `.mk-wrap`, so every left edge aligns.
- Above 1200 only the margins grow; the hero is capped at 600 px.
- The only horizontal scrollers are the chip row and the tab row on phones. They scroll inside themselves, inset to the gutter, and never cause page overflow.
- Mobile-first queries only, at 420 / 600 / 900 / 1200.
- Header, dock and destination budgets are verified above (§4, §5.3).

**Accessibility checklist:**
1. **Contrast:** all pairs in §2 pass AA. Text over photos always sits on a ≥82% navy scrim.
2. **Focus:**
   - 3 px `--pl-accent` outline with 3 px offset everywhere; white on primary buttons.
   - The skip link "মূল অংশে যান" / "Skip to content" appears as a cyan pill.
   - Outlines are never removed.
3. **Structure:**
   - One h1 per page and an h2 per section.
   - One link per card or row through a stretched title link; secondary links are raised.
   - Lists use `ul`/`ol`; footer groups are `nav` with headings.
4. **Keyboard:**
   - The toggle comes before the nav, and mobile/desktop action groups keep DOM order equal to visual order.
   - Escape closes the drawer.
   - Tabs are links with `aria-current`.
   - The carousel is unchanged (pause, labelled dots, arrow keys).
   - The filter sheet is a native `<dialog>` with `aria-labelledby`.
5. **Forms:**
   - A visible `<label>` on every control: 16 px White label, 17 px value, 52 px height.
   - Errors use `.pl-error` with an icon plus `role="alert"` (existing).
   - Never colour alone.
6. **Targets:** ≥44×44 at every width; drawer rows 56 px; fields 52 px; footer rows 44 px.
7. **Images:**
   - Decorative images use `alt=""`; flags are `aria-hidden`.
   - The emblem SVGs are inside an `aria-hidden` wrapper with `focusable="false"`.
   - The journey label is `aria-hidden`, since the select carries the state.
8. **Language:**
   - `.market` carries `lang`.
   - Mixed spans carry their own `lang` (footer name line).
   - Every new string goes through `t(bn,en)`, Bengali first.
   - `href()` keeps lang and filters.
9. **Forced colors:** the emblem and watermarks are hidden. Buttons and badges keep transparent borders, which forced colors makes visible.
10. **Honest navigation:** no dead ends. Contact CTAs appear only with a contact. /contact states the closure and offers a primary "এজেন্সিগুলো দেখুন".

**Reduced motion.** Every animation sits behind `prefers-reduced-motion: no-preference`; the global backstop stays. The full motion inventory:

| Motion | Duration |
|---|---|
| Dock draw (once) | ~1.2 s |
| Arrowhead lean on submit hover/focus | 160 ms |
| Orbit glow and journey label on choosing a country | 200 ms |
| Drawer open | 160 ms |
| FAQ chevron | 160 ms |
| Destination photo zoom (hover devices only) | 400 ms |
| Carousel crossfade (existing) | (unchanged) |

There are no section fade-ins, no parallax and no header hide.

---

## 8. Implementation plan

**Owners and files** (disjoint):

| Owner | Files |
|---|---|
| a. SHELL | `MarketShell.tsx`, `market.css`, `navbar-orbit.css`, `homepage-tokens.css`, plus verifying `tests/marketplace/premium-homepage.test.mjs` |
| b. HOME | `MarketHome.tsx`, `home.module.css`, `CinematicHero.module.css` |
| c. DISCOVERY | `DiscoveryCountry.tsx`, `DiscoveryJobs.tsx`, `DiscoveryService.tsx`, `DiscoveryShared.tsx`, `discovery.module.css`, `src/app/(market)/jobs/(results)/page.tsx` |
| d. AGENCY | `AgencyDirectory.tsx`, `AgencyProfile.tsx`, `AgencyJoin.tsx`, `AgencyApplicationTracker.tsx`, `agency.module.css` |
| e. SUPPORT | `SupportHub.tsx`, `SupportGuide.tsx`, `SupportContact.tsx`, `SupportCommon.tsx`, `support.module.css`, `src/app/(market)/not-found.tsx`, `src/app/(market)/jobs/(results)/loading.tsx`, `src/components/market/MarketLoadError.tsx` (`error.tsx` re-exports it) |

All component files above are in `src/components/market/` unless a full path is given.

**Nobody touches:**
- `CinematicHero.tsx`, `cinematic-hero.ts`, `catalog.ts`, `PublicCatalog.tsx`, `MarketIcons.tsx`, `visual-assets.ts`, `navigation.ts`, `navbar-motion.ts`;
- `public/*`, `sw.js`;
- dashboards, `layout.tsx`, `LegacyWidgets.tsx`, `proxy.ts`, `src/styles/*`;
- the company-site components.

**Sequence:**
1. SHELL phase 1 lands first: tokens, the shared classes, header, footer and legacy aliases.
2. Then b, c, d and e work in parallel, consuming only.
3. Last, SHELL phase 3 removes the aliases.

A page owner who needs a new shared class asks SHELL; SHELL is the single writer of market.css.

**Common acceptance checks (every owner):**
- `node --test tests/marketplace/*.test.mjs tests/security/public-marketplace-*.test.mjs tests/security/local-public-catalog.test.mjs tests/security/workspace-root-routing.test.mjs tests/security/grand-master-source-merge.test.mjs tests/security/offline-brand-assets.test.mjs` passes, plus `npx tsc --noEmit -p .` and `npx eslint <changed files>`.
- On the owner's running server (`http://localhost:3000`; reuse it, never start another), check the owned routes in bn and en at 320, 390, 768, 1024 and 1440:
  - no horizontal scroll (`scrollWidth === clientWidth`);
  - no decoration over text;
  - Bengali never below 15 px;
  - keyboard path works;
  - the reduced-motion emulation shows the final states.
- No `light-dark()`, no legacy `var(--mk-*|--navy|--blue|--line|--muted|--teal)` and no `!important` left in the owned CSS. The exception is CinematicHero's object-position overrides.

### a. SHELL

**Phase 1:**
- `market.css`:
  1. Replace lines 1–173 with: the §2 tokens, the §6 shared classes, and the §4.3 footer CSS.
  2. Add the legacy alias block, marked "remove in phase 3":
     ```css
     .market{--mk-night-canvas:var(--pl-bg);--mk-night-surface:var(--pl-surface);--mk-night-raised:var(--pl-surface-2);--mk-night-text:var(--pl-text);--mk-night-muted:var(--pl-text-2);
     --pl-navy:var(--pl-bg);--pl-navy-2:var(--pl-surface);--pl-navy-3:var(--pl-surface-2);--pl-cyan:var(--pl-accent);--pl-cyan-soft:var(--pl-link);--pl-silver:var(--pl-text-2);--pl-white:#fff;--pl-blue:var(--pl-badge);--pl-deep-blue:var(--pl-dock);--pl-rule:var(--pl-line);--pl-radius:8px;--pl-panel-radius:16px;--pl-shadow:0 12px 32px rgb(3 8 24/.3)}
     ```
  3. **Keep unchanged:** `--mk-night-line`, `--mk-night-accent`, `--mk-night-action`, `--mk-action`, `--navy`, `--blue`, `--line`, `--muted`, `--teal`, `--mk-soft`, `--mk-shadow`, `--mk-radius`, `--mk-control-radius`, and the night teal/green/mint/notice/warning/error tokens. These still carry white-on-blue pairs in the modules, so do **not** point them at cyan.
  4. `.mk-btn` is restyled directly, with navy text on cyan, in the shared block.
  5. Delete the theme-control CSS.
- `navbar-orbit.css`: §4.1 CSS in full.
- `homepage-tokens.css`: reduce to the two rules in §4.1.
- `MarketShell.tsx`:
  - the §4.1 header DOM;
  - the drawer actions;
  - the §4.3 footer markup;
  - remove the utility strip, the pulse span and `MarketThemeControl`;
  - lucide imports: `ArrowLeft, BriefcaseBusiness, Building2, Globe2, House, LifeBuoy, Menu, Route, Search, X`;
  - keep `WhatsAppMark`, `useMarketContact`, `usePublicTheme`, `startNavbarMotion`, `useSelectionFromPath` and the `titles` map.
- Test: the Team-login assertion is **already changed** in the working tree (`premium-homepage.test.mjs` lines 91–104). Verify it; do not edit it again.

  Commit message line: "Supersedes the 23 Nov 2026 home-only header 'Team login' entry: Team login now lives in the footer on every public route (owner IA, 26 Nov 2026)."

**Phase 3**, after b–e land:
- Run `grep -rnE "var\(--(mk-|navy|blue|line\b|muted|teal|pl-navy|pl-cyan|pl-silver|pl-white|pl-rule|pl-blue|pl-deep-blue|pl-radius|pl-panel-radius|pl-shadow\))|light-dark\(" src/components/market/*.css`. When it is empty outside market.css, delete the alias block and the legacy variables.

**Acceptance (SHELL):**
- Shell tests:
  - one `mk-coordinated-header` on `/` only;
  - toggle before nav;
  - `aria-expanded="false"`;
  - footer `/login` "Team login" on `/` and `/agencies`;
  - no Team login or agency-join in the header.
- 10/10 navbar-motion tests pass.
- The header fits at 320, 360, 375, 390, 420, 600, 900, 1024 and 1200 in both languages.
- The search icon is hidden below 420 (and below 600 on inner pages); BN is visible in the bar everywhere.
- Header and footer look identical on `/` and inner routes.

### b. HOME

**`MarketHome.tsx`:**
- Implement §5.1–§5.9 exactly.
- Imports allowed:
  - react;
  - lucide-react (`BriefcaseBusiness, Building2, Check, ChevronDown, ChevronRight, Globe2, Info, Search`);
  - `./home.module.css`.
  - Keep the existing local imports only, and use only the stubbed names: `usePublicCatalog`, `useMarket`, `useMarketReady`, `{Flag, WhatsAppMark}`, `CinematicHero`, `cinematicHeroSlides` (may become unused, so remove that import if unused), `offerContext`, `useMarketContact`, `{destinationArtwork, jobArtwork}`, `useRouter`.
- **No new words on the homepage:**
  - "Example";
  - "Saudi Arabia" or "Qatar" literals;
  - numbers or counts;
  - "Design preview";
  - `wa.me`;
  - links to `/hajj`, `/flights` or `/travel-booking`.

**`home.module.css`:**
- Rewrite in full: the hero rules (§5.1), the dock (§5.3), `.imageNote`, `.featured`, `.agencies` (grid 1 column, then 4fr/8fr from 900 with a 48 px gap), `.agenciesIntro`, `.band`, `.bandInner`, `.trustLinks` (56 px rows with hairlines, Ice text, Silver chevron).
- Global classes are referenced with `:global(...)`.
- Delete all old rules and the 40 `!important`s.

**`CinematicHero.module.css`:** §5.1 changes only.

**Acceptance (HOME):**
- All 11 premium-homepage home tests and 5 cinematic-hero tests pass. Specifically check:
  - one h1 starting "Your skills.";
  - one form and one submit;
  - `>Destination country</span>`;
  - `value="malaysia" selected=""`;
  - contact links `/contact?lang=en&amp;country=malaysia&amp;work=driving&amp;agency=srp` and `/contact?country=malaysia`;
  - agency link;
  - featured hrefs;
  - "Broken mapping" absent;
  - the four empty strings;
  - "Why PROBASH LINK" and "Clarity before commitment";
  - "নমুনা তথ্য" and "আপনার খোঁজ শুরু করুন" in demo mode;
  - the order h1 < home-search < home-services-title;
  - 4 slides before the h1.
- Visual checks:
  - at 390×700 the dock heading, label and first select are visible;
  - at 1440×900 and 1366×768 the whole dock is in the first viewport;
  - the emblem never overlaps text at 320, 390, 600, 768, 900, 1024, 1200 and 1440;
  - the journey label appears at ≥1200 after choosing a country;
  - the reduced-motion state is static.
- Show the owner the Bengali first viewport at 1440 and 390 before anything else.

### c. DISCOVERY

**Constraints:**
- DiscoveryJobs and DiscoveryShared stay within the allowlist: react, react/jsx-runtime, lucide-react, next/link, next/image, `./catalog`, `./navigation {useMarket}`, `./discovery.module.css`, `./PublicCatalog`, `./MarketIcons`, `./DiscoveryShared`.
- DiscoveryCountry and DiscoveryService may also import `./visual-assets` and `./MarketContactContext`.

**`DiscoveryShared.tsx`:**
- `PreviewBadge`: in demo, `span.pl-badge` with Info and "নমুনা তথ্য" / "Sample information"; in published, `null`.
- `ExampleBadge` becomes `p.pl-note` with Info:

  | Case | Bengali | English |
  |---|---|---|
  | information | কাজ সম্পর্কে তথ্য। এখনকার সুযোগ সম্পর্কে এজেন্সির কাছে জেনে নিন। | Work information. Ask an agency about current openings. |
  | demo | সেবার উদাহরণ। এটি সক্রিয় নিয়োগ নয়। | Service example. This is not an active vacancy. |
  | published | প্রকাশিত সেবা। বর্তমান প্রাপ্যতা এজেন্সির কাছে জেনে নিন। | Published service. Confirm current availability with the agency. |

- `Breadcrumbs`: `nav.pl-crumbs` with House and ChevronRight.
- `Tile`: `.pl-tile` markup (thumbnail plus name; no end arrow).
- `ServiceCard`: `<article className="pl-row pl-row--lg">` containing:
  - `span.pl-row__img` with an `image` prop, falling back to `offer.image`;
  - `div.pl-row__main`:
    - `h2.pl-row__title > Link` → `href('/jobs/'+id, ctx)`;
    - `p.pl-row__meta`: country (flag) and, if not an open topic, an agency `Link`; otherwise `span.pl-row__agency` "কাজ সম্পর্কে তথ্য" / "Work information";
  - `ChevronRight`.
  - Remove the photo link, the "বিস্তারিত" link, the work meta line and the "তথ্য জানতে চাই" (/contact) link.
- `SupportStrip`: `section.pl-card` with CircleHelp, then:
  - h2.pl-h3 "সঠিক তথ্য খুঁজে পাচ্ছেন না?" / "Can't find what you need?";
  - p "দেশ বা কাজের ধরন বদলে দেখুন, অথবা সাধারণ প্রশ্নের উত্তর পড়ুন।" / "Try another country or type of work, or read the answers to common questions.";
  - `Link.pl-btn.pl-btn--secondary` → `href('/help')`: "সাধারণ প্রশ্নের উত্তর দেখুন" / "Read common questions".
  - No `<article>` and no filters in the href.
- `Steps`: `ol.pl-steps.pl-steps--row` with numerals:
  1. "তথ্য দেখুন" / "Explore services" → /jobs.
  2. "এজেন্সি জানুন" / "Meet the agency" → agency or /agencies.
  3. If an agency is known: "লাইসেন্স যাচাই করুন" / "Check the licence" → `/agencies/{id}` with `tab:'licence'`. Otherwise: "সাধারণ প্রশ্ন দেখুন" / "Read common questions" → `/help`.
- `Faq`: `.pl-faq` with CircleHelp and ChevronDown.

**`DiscoveryJobs.tsx`:**
- Accept an optional `artwork?: Record<string,string>` and pass `image={artwork?.[row.work]}`.
- Delete `SideFilters` and the view switch. The `view` param is ignored.
- Page head `data-variant="directory"`: badge, crumbs, h1, lead and `SearchBar` as `form.pl-filterbar` with `.pl-field` / `.pl-select` labels "দেশ" / "Country", "কাজের ধরন" / "Type of work", "এজেন্সি" / "Agency", and `button.pl-btn--primary` with Search, "খুঁজুন" / "Search". The bar is hidden below 600.
- Mobile row below 600: the sheet trigger `button.pl-btn.pl-btn--secondary` with ListFilter, "ফিল্টার" / "Filters" and `span.pl-count` when filters are active; plus a `.pl-select` sort control.
- Quick chips: `div.pl-chiprow` of `button.pl-chip`. Keep `aria-label={o.text}`, `aria-pressed` and the short visible names.
- Toolbar: active chips (`pl-chip` with X and "সরান …" labels) and a desktop sort control.
- Result count `<p aria-live="polite">`. Bengali: `count+'টি বিষয়'`. English unchanged: `"1 topic"` / `"N topics"`.
- Results: `div.pl-rows`. Empty state: `section.pl-empty` with the strings unchanged. Then `SupportStrip`.

**`jobs/(results)/page.tsx`:**
```tsx
const { offerings } = await loadMarketplaceDirectory();
return <DiscoveryJobs artwork={Object.fromEntries(offerings.map(o => [o.work, jobArtwork(o.work, o.image)]))} />;
```
`loadMarketplaceDirectory` is `cache`d.

**`DiscoveryCountry.tsx`:**
- Directory: page head, then the §5.5 two-tier list (same classes and status logic, with `destinationArtwork`).
- Detail:
  - page head `data-variant="detail"` with `figure.pl-pagehead__art` when `destinationArtwork(id,'')` is non-empty; otherwise a 48 px flag beside the h1;
  - note;
  - `nav.pl-tabs` (text only; drop the tab icons);
  - work tiles;
  - agencies as a `.pl-ledger`, each with the extra link "সেবা দেখুন" / "View services" → `/jobs` with ctx and agency;
  - preparation as `.pl-inforows`;
  - FAQ.
  - The contact banner renders only with `useMarketContact()`.
  - Delete the bottom "যেভাবে কাজ করে" steps.
  - FAQ copy changes:
    - Q1 answer ending: "…বর্তমানে কোনো পদ খালি আছে কি না এজেন্সির কাছে জেনে নিন।" / "…Ask the agency about current availability."
    - Q3 becomes "পরের ধাপে কী করব?" / "What do I do next?", answered "এজেন্সি ট্যাবে প্রতিষ্ঠানের প্রোফাইল খুলুন। অফিস ও লাইসেন্সের তথ্য দেখে সেই এজেন্সির সঙ্গে যোগাযোগ করুন।" / "Open an agency profile from the Agencies tab. Check its office and licence details, then contact that agency."

**`DiscoveryService.tsx`:**
- Page head detail variant with `jobArtwork(work.id, offer.image)`. Remove the `driving-hero.webp` special case.
- Note, plus `div.pl-meta` (flag and country; work icon and work). Not chips.
- `div.pl-split`, left column: `.pl-tabs`, `.pl-inforows`, h2 "৩ ধাপে এগিয়ে যান" / "Continue in three steps", `Steps`.
- "next" tab item 3 becomes ShieldCheck, "লাইসেন্স ও শর্ত যাচাই করুন" / "Check the licence and terms", body "আবেদন বা টাকা দেওয়ার আগে এজেন্সির লাইসেন্স, লিখিত শর্ত ও খরচ নিজে যাচাই করুন।" / "Before you apply or pay, check the agency's licence, written terms and costs yourself."
- Aside (`.pl-card`, padding 24):
  - **Open topic:** h2 "কোন এজেন্সি এই কাজের তথ্য দেয়?" / "Which agencies cover this work?"; `pl-btn--secondary` "এই কাজের এজেন্সিগুলো দেখুন" / "See agencies for this work" → `href('/agencies',{country,work})`; note "এজেন্সির প্রোফাইলে অফিস ও লাইসেন্সের তথ্য দেখে সিদ্ধান্ত নিন।" / "Check each agency's office and licence details before you decide."
  - **Agency service:** `pl-monogram`, name, `pl-btn--secondary` "এজেন্সির প্রোফাইল দেখুন" / "View agency profile", note "এই এজেন্সির লাইসেন্স ও অফিসের তথ্য প্রোফাইলে দেখুন।" / "See this agency's licence and office details on its profile."
  - Both: `.pl-dl` with country and work.
  - The "অনুসন্ধান পাঠান" button renders only with a contact.
- Related items as tiles.

**Acceptance (DISCOVERY):** public-inquiry-topics passes:
- `aria-label="Factory worker"`;
- `1 topic<`;
- exactly one `<article`;
- no `agency=`;
- no `aria-label="Driving"`;
- `0 topics<` and the empty sentence.

Also: /countries shows 2 photo cards plus 7 flag rows with honest statuses; country and service heads have no low-resolution stretched photos; zero WhatsApp CTAs while the contact is null.

### d. AGENCY

**`AgencyDirectory.tsx`:**
- Page head directory variant (crumbs হোম › এজেন্সি) with no photo.
- `form.pl-filterbar` (GET, unchanged names) with visible labels:
  - "এজেন্সির নাম" / "Agency name" (`input.pl-input` type=search);
  - "দেশ" / "Country";
  - "কাজের ধরন" / "Type of work";
  - "প্রতিষ্ঠানের ধরন" / "Organisation type";
  - submit `pl-btn--primary` "এজেন্সি খুঁজুন" / "Find agencies";
  - grid 1.4fr 1fr 1fr 1fr auto at ≥1200.
- `p.pl-note` notice, with the existing texts and a "ফিল্টার মুছুন" `pl-link`.
- Results as a `.pl-ledger`: monogram; name link → profile with context; type line; extra = up to 2 work names (plain text, not chips) and the links "অফিস" / "Office" and "লাইসেন্সের তথ্য" / "Licence" ("নিবন্ধনের তথ্য" for travel).
- Empty state: `.pl-empty` with the existing strings.
- Under the list, `p` with "আপনি কি এজেন্সি পরিচালনা করেন? " plus `Link.pl-link` "এজেন্সি হিসেবে যুক্ত হোন" → `/agency-join`. English: "Do you run an agency? " and "Join as an agency".
- Delete the cover photos, the join card and the bottom nav (including the "কেন্দ্রীয় WhatsApp" link).

**`AgencyProfile.tsx`:**
- Page head profile variant: crumbs হোম › এজেন্সি › name; `span.pl-monogram.pl-monogram--lg` (or the logo on a #FFFFFF 72 px square with 6 px padding); h1 name; type line "রিক্রুটিং প্রতিষ্ঠান" / "Recruiting organisation" or "ট্রাভেল প্রতিষ্ঠান" / "Travel organisation". Delete the photo and "প্রতীকী ছবি".
- `.pl-tabs`.
- Overview: paragraph; services as `.pl-rows` with `jobArtwork`; the three details as `.pl-faq`.
- Office tab: `.pl-dl` (address, source) and a note "অফিসে যাওয়ার আগে ঠিকানা ও সময় নিশ্চিত হয়ে নিন।" / "Confirm the address and opening hours before you visit." This replaces the central-WhatsApp sentence.
- Licence tab: `.pl-dl` facts, with the "প্রকাশের অপেক্ষায়" texts kept verbatim.
- Aside:
  - With a contact: the existing contact card restyled (`.pl-card`, `.pl-select`, primary button).
  - Otherwise: `.pl-card` with h2 "যোগাযোগের আগে যাচাই করুন" / "Before you contact this agency", `.pl-checklist` (the 3 §5.8 items) and `pl-link` "সাধারণ প্রশ্ন দেখুন" / "Read common questions" → `/help`.
- Delete the bottom steps nav. The mobile sticky bar renders only with a contact.

**`AgencyJoin.tsx`:**
- Page head info variant (crumbs, h1 "এজেন্সি হিসেবে যুক্ত হোন" / "Join as an agency", lead "আপনার সেবা, আরও মানুষের কাছে।" / "Your services, within reach.").
- Delete the always-on "ডিজাইন প্রিভিউ" kicker and `team.webp`.
- Aside `.pl-card` with `.pl-inforows`:
  - "খুঁজে পাওয়া সহজ" / "Easier to find": "দেশ ও কাজ অনুযায়ী মানুষ আপনার প্রোফাইল খুঁজে পাবে।" / "People can find your profile by destination and type of work."
  - "নিজস্ব পরিচয়" / "Your agency profile": existing text.
  - "প্রোফাইল পর্যালোচনা" / "Profile review": "প্রকাশের আগে প্রতিষ্ঠান ও সেবার তথ্য পর্যালোচনা করা হয়।" / "Organisation and service details are reviewed before publication."
- Wizard: in `.pl-card` (padding 32, 24 on phones); numbered stepper; `.pl-input` / `.pl-select` fields; `.pl-error`; buttons `pl-btn--primary` (next/submit) and `pl-btn--secondary` (back). Behaviour unchanged.

**`AgencyApplicationTracker.tsx`:** `.pl-card`, `.pl-field`, `.pl-input`, `.pl-btn`, and status as `.pl-dl`. Behaviour unchanged.

**Acceptance (AGENCY):**
- Agency-intake tests pass.
- AL ISLAH looks identical to the others.
- No stock cover photos.
- Zero WhatsApp CTAs while the contact is null.
- The wizard works by keyboard, with errors announced.

### e. SUPPORT

**`SupportCommon.tsx`:**
- `PreviewLabel`: badge in demo; `null` in published.
- `SupportCrumb`: `nav.pl-crumbs` with House and ChevronRight.
- `Questions`: `.pl-faq`.
- `ContactBanner`: returns `null` when there is no contact; otherwise `.pl-card` with a secondary WhatsApp button.

**`SupportHub.tsx`:**
- Page head info variant, with the per-section h1 and lead (§6 table).
- `div.pl-hub`: `nav.pl-sidenav` (4 links, existing order) plus, below 900, the same links as `nav.pl-tabs.pl-hub-tabs`.
- Content (max 68ch): h2 `content.heading` and p `content.text`.
- About text sentence 2 becomes "এজেন্সির প্রোফাইলে অফিস ও লাইসেন্সের প্রকাশিত তথ্য দেখে নিজে সিদ্ধান্ত নিন।" / "Read each agency's published office and licence details, then decide for yourself."
- About section: h2 "সহযোগী এজেন্সিগুলো" / "Our agency network" with a `.pl-ledger`.
- FAQ.
- Policy asides as `.pl-card` with `pl-link`.
- `ContactBanner`.
- Delete the portrait, infoPair and moreLinks.
- FAQ copy changes:
  - Remove privacy Q1 ("বার্তার কোন তথ্য দেখতে পাব?"), which describes the retired message review.
  - Terms Q "নির্দিষ্ট সেবার শর্ত কোথায় পাব?" is now answered "সংশ্লিষ্ট এজেন্সির কাছ থেকে লিখিত শর্ত ও খরচ জেনে নিন।" / "Ask the agency concerned for the written terms and costs."
  - Help Q "সেবার দায়িত্ব ও শর্ত" now ends "…কাজের প্রাপ্যতা, যোগ্যতা ও খরচ সংশ্লিষ্ট এজেন্সির কাছ থেকে লিখিতভাবে জেনে নিন।" / "…Get availability, eligibility and costs from the agency concerned, in writing."

**`SupportGuide.tsx`:**
- Page head info variant (no photo or veil).
- `.pl-tabs` audiences.
- `ol.pl-steps.pl-steps--row` with numerals ১ ২ ৩.
- Customer step 3: "যাচাই করে এগিয়ে যান" / "Check before you commit", body "আবেদন বা টাকা দেওয়ার আগে লাইসেন্স, লিখিত শর্ত ও খরচ নিজে যাচাই করুন।" / "Before you apply or pay, check the licence, written terms and costs yourself.", link → `/help`.
- "শুরু করার আগে" as `.pl-inforows`.
- Delete the chat demo, which named AL ISLAH.
- FAQ and `ContactBanner`. On the agency tab, a `pl-link` "এজেন্সি হিসেবে যুক্ত হোন" → `/agency-join`.
- Customer FAQ copy:
  1. "কার সঙ্গে যোগাযোগ করব?" / "Who should I contact?" — "যে এজেন্সির সেবা নিতে চান, তার প্রোফাইলে অফিসের ঠিকানা ও লাইসেন্সের তথ্য দেখুন। PROBASH LINK-এর অনলাইন চ্যাট সেবা এখন বন্ধ।" / "Open the profile of the agency you are interested in to see its office address and licence details. The PROBASH LINK online chat service is currently closed."
  2. Costs: "খরচ ও শর্ত সংশ্লিষ্ট এজেন্সির কাছ থেকে লিখিতভাবে জেনে নিন। টাকা দেওয়ার আগে রসিদ ও লিখিত শর্ত চেয়ে নিন।" / "Get the costs and terms from the agency concerned, in writing. Ask for a receipt and written terms before paying anything."
  3. Several jobs: "প্রতিটি কাজের তথ্য আলাদাভাবে দেখুন এবং প্রতিটির জন্য এজেন্সির শর্ত আলাদা করে জেনে নিন।" / "Look at each type of work separately and get the agency's terms for each one."
  4. Identity: replace "আলোচনায়" with "এজেন্সির কাছে" / "ask the agency for its source and validity".
  5. Help: "সহায়তা পাতায় সাধারণ প্রশ্নের উত্তর দেখুন। নির্দিষ্ট কাজ বা খরচের প্রশ্ন সংশ্লিষ্ট এজেন্সিকে করুন।" / "See the answers to common questions on the Help page. Ask the agency concerned about a specific job or cost."
- Agency FAQ 3: "গ্রাহকেরা আপনার প্রোফাইল কীভাবে দেখবেন?" / "How will people see our profile?" — "অনুমোদনের পর প্রোফাইলে আপনার প্রতিষ্ঠান, অফিস ও লাইসেন্সের প্রকাশিত তথ্য দেখা যাবে।" / "Once approved, your profile shows your organisation, office and licence details as published."

**`SupportContact.tsx`:**
- Imports only `Link`, `useMarket`, `{PreviewLabel, SupportCrumb}`, styles and lucide `Info`.
- Markup:
  ```jsx
  <section className="pl-pagehead" data-variant="info"><div className="mk-wrap pl-pagehead__inner"><PreviewLabel/><SupportCrumb label={title}/><h1>{title}</h1></div></section>
  <div className="mk-wrap pl-section"><div className="pl-notice"><Info aria-hidden="true"/><p>{closure text}</p><Link className="pl-btn pl-btn--primary" href={href('/agencies')}>{t('এজেন্সিগুলো দেখুন','View agencies')}</Link></div></div>
  ```
- The only anchor stays `/agencies`.

**Error and loading views:**
- `not-found.tsx`: `section.mk-wrap.pl-section > div.pl-empty` with SearchX, `h1.pl-h2` (existing text), p (existing) and `pl-btn--primary` "হোমে ফিরুন" / "Return home".
- `loading.tsx`: `div.mk-wrap.pl-section[role=status] > p.pl-empty` with "তথ্য লোড হচ্ছে… / Loading…".
- `MarketLoadError.tsx`: keep `role="status"` and `data-market-source="unavailable"`; `.pl-empty` with TriangleAlert, the h1 (existing) and `pl-btn--primary` with RefreshCw, "আবার চেষ্টা করুন" / "Try again".

**Acceptance (SUPPORT):**
- public-marketplace-contact passes: the closure texts in both languages, the "এজেন্সিগুলো দেখুন" / "View agencies" button, the only href `/agencies`, and no form, `wa.me` or textarea.
- About, Help, Privacy and Terms each show their own title.
- No WhatsApp promise remains in any copy while the contact is null.

**Owner review note.** The FAQ and answer rewrites in c, d and e correct statements that promised the closed central WhatsApp chat (BRIEF §5 content rule). Point them out to the owner in the preview review.

---

## 9. What not to do

- **Don't break locked contracts.** Do not change CinematicHero's behaviour, assets or TSX. Do not add local imports to MarketShell, MarketHome or CinematicHero. Do not use `next/image` in the shell.
- **Don't break test contracts.** Do not re-edit the premium-homepage test. Do not add `mk-utility`, `href="#home-search"`, a second form or a second submit, or attributes on `h1#home-title`.
- **Don't reshape the IA.** Do not put Team login, agency-join, a theme control, Medical, or any customer login or registration in the header. There is no customer account on this site.
- **Don't promise what isn't live.** Do not render a WhatsApp or inquiry CTA without `useMarketContact()`. Never link `wa.me`. Do not promise a working chat.
- **Don't invent content.** No prices, ratings, counts, testimonials, "verified", "trusted" or "government approved" marks. No vacancy claims. Show AL ISLAH exactly like every other agency. Do not hard-code country names on the homepage. Do not let the homepage say "Example".
- **Don't add AI-page tells.** No ALL-CAPS eyebrows; no middle-dot strings ("দেশ • কাজ • এজেন্সি", "Design preview • …"); no 01/02/03 markers on non-sequences; no "→" appended to links. No gradient washes, purple or magenta glows, glass blur, hover lifts or extra shadows. No section fade-ins and no second load animation.
- **Don't strain the palette.** Do not add cyan graphics outside the dock. Do not add Bangladesh green or red, purple, or any colour outside §2.
- **Don't reuse placeholder or low-resolution art.** Never show `/market/destination-orbit.svg` as card art. Do not stretch the 224–521 px legacy photos into heads.
- **Don't migrate tokens unsafely.** Do not point `--mk-action`, `--mk-night-action`, `--mk-night-accent`, `--mk-night-line` or `--blue` at cyan before every white-on-them rule is migrated. Do not redefine `--pl-*` tokens outside market.css.
- **Don't break the type or touch rules.** No Bengali below 15 px. No negative tracking on Bengali. Bengali pages must not be Outfit-first. No targets under 44 px. No information conveyed by colour alone.
- **Don't change shared or locked code.** Do not touch dashboards, `layout.tsx`, `LegacyWidgets.tsx`, `proxy.ts`, `src/styles/*`, the company-site components, `catalog.ts` image fields or the `public/sw.js` precache list.
- **Don't release or start servers.** Do not start a second dev server. Do not deploy or push: the preview-only hold applies.

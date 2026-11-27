# PROBASH LINK — Hero Image Assets

Project destination (verified only by previous repo layout, confirm before copying):
`D:\Pronashlink-v1\probashlink\public\market\hero\`

Files:
- hero-main-desktop.webp — primary desktop hero; image right, HTML text on left
- hero-main-mobile.webp — subject-centered 4:5 visual for image below mobile heading/CTA
- hero-alternate-career.webp — optional campaign visual, not part of auto-rotating slider
- hero-alternate-platform.webp — optional platform/organization visual, not part of auto-rotating slider

Implementation advice:
- Use CSS gradient backgrounds and actual HTML text, buttons, search controls and brand logo.
- Do NOT place text on the images or flatten a mockup screenshot into the webpage.
- Reuse existing hero/public asset system rather than overwrite existing `public/market/home-hero.webp` silently.
- `next/image` or responsive CSS `<picture>`; verify image crops at 320px, 390px, tablet and desktop.
- Do not use the alternatives as an automatic carousel.
- Respect existing routes, Next.js architecture, localization, accessibility and business logic.
- No image has been installed into the local Windows project by this package.

// Captures the public PROBASH LINK site (homepage and public pages) on the local
// preview for before/after design review. Read-only; uses the existing synthetic
// local catalogue. Run from the project root while `npm run dev` serves :3000:
//   node output/public-site-redesign/capture.mjs before
//   node output/public-site-redesign/capture.mjs after
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const origin = 'http://localhost:3000';
const label = process.argv[2] || 'after';
const out = join(dirname(fileURLToPath(import.meta.url)), label);
mkdirSync(out, { recursive: true });
const pages = ['/', '/countries', '/jobs', '/agencies', '/how-it-works', '/about', '/help', '/contact',
  '/agency-join', '/privacy', '/terms'];
const viewports = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const widths = [320, 375, 390, 768, 1024, 1440, 1672, 1920];
const report = { label, captured: [], failed: [], header: {}, footer: {}, overflow: [], console: [], contrast: [] };

const name = (path) => (path === '/' ? 'home' : path.slice(1).replace(/\//g, '-'));
const contrastScan = () => {
  const parse = (c) => c.match(/[\d.]+/g)?.map(Number);
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const bgOf = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e); const c = parse(s.backgroundColor);
      if (s.backgroundImage !== 'none') return null;
      if (c && (c.length < 4 || c[3] > 0.6)) return c;
    }
    return null;
  };
  const low = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!el.checkVisibility() || el.closest('dialog:not([open])')) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(el); const bg = bgOf(el); if (!bg) continue;
    const a = lum(parse(s.color)); const b = lum(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && Number(s.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) low.push(`${ratio.toFixed(2)} "${el.textContent.trim().slice(0, 40)}"`);
  }
  return low;
};
const linkInventory = (selector) => [...document.querySelectorAll(selector + ' a, ' + selector + ' button')]
  .filter((el) => el.checkVisibility())
  .map((el) => ({ text: (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' '), href: el.getAttribute('href') || '(button)' }));

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const lang of ['bn', 'en']) {
    for (const [device, viewport] of Object.entries(viewports)) {
      const ctx = await browser.newContext({ viewport, locale: lang === 'bn' ? 'bn-BD' : 'en-GB' });
      await ctx.route(/^(https?|wss?):\/\/(?!localhost:3000(?:\/|$))/, (route) => route.abort());
      const page = await ctx.newPage();
      page.on('console', (m) => { if (m.type() === 'error') report.console.push(`${lang} ${device} ${page.url()}: ${m.text().slice(0, 160)}`); });
      for (const path of pages) {
        const url = origin + path + (lang === 'en' ? '?lang=en' : '');
        try {
          const response = await page.goto(url, { waitUntil: 'load', timeout: 45000 });
          await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(600);
          if (!response || response.status() !== 200) { report.failed.push({ path, lang, device, status: response?.status() }); continue; }
          const file = join(out, `${name(path)}-${lang}-${device}.png`);
          await page.screenshot({ path: file, fullPage: true });
          report.captured.push({ path, lang, device, file: `${label}/${name(path)}-${lang}-${device}.png` });
          if (path === '/' && device === 'desktop') {
            report.header[lang] = await page.evaluate(linkInventory, 'header');
            report.footer[lang] = await page.evaluate(linkInventory, 'footer');
          }
          const low = await page.evaluate(contrastScan);
          if (low.length) report.contrast.push({ path, lang, device, low: low.slice(0, 10) });
        } catch (error) {
          report.failed.push({ path, lang, device, error: String(error.message).split('\n')[0] });
        }
      }
      await ctx.close();
    }
  }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/^(https?|wss?):\/\/(?!localhost:3000(?:\/|$))/, (route) => route.abort());
  const page = await ctx.newPage();
  for (const path of pages) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      try {
        await page.goto(origin + path, { waitUntil: 'load', timeout: 45000 });
        await page.waitForTimeout(250);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (overflow > 0) report.overflow.push({ path, width, overflow });
      } catch (error) {
        report.failed.push({ path, width, error: String(error.message).split('\n')[0] });
      }
    }
  }
  await ctx.close();
} finally {
  await browser.close();
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
}
console.log(`${label}: captured ${report.captured.length}, failed ${report.failed.length}, overflow ${report.overflow.length}, ` +
  `contrast screens ${report.contrast.length}, console errors ${report.console.length}`);

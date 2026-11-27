// Captures the four display modes (Bengali/English × Light/Dark) of every
// Medical section on the local preview, desktop and mobile, and runs the
// display-preference checks. Read-only: synthetic local preview data only.
// Run from the project root while `npm run dev` serves http://localhost:3000:
//   node output/medical-cloud-final/capture.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const origin = 'http://localhost:3000';
const out = dirname(fileURLToPath(import.meta.url));
const modes = [
  ['bn', 'light'], ['bn', 'dark'], ['en', 'light'], ['en', 'dark'],
];
const command = ['overview', 'customer', 'orders', 'partners', 'assignment', 'appointments',
  'requirements', 'verification', 'results', 'complaints'];
const portals = [
  ['portal-customer', '/medical/customer'],
  ['portal-partner-apply', '/medical/partners/apply'],
  ['portal-partner-dashboard', '/medical/partners/dashboard'],
  ['portal-partner-manager', '/medical/partners/manager'],
  ['portal-finance', '/medical/finance/customer'],
  ['portal-operations', '/medical/operations'],
  ['portal-marketing', '/marketing-dashboard/medical'],
];
const viewports = { desktop: { width: 1672, height: 941 }, mobile: { width: 390, height: 844 } };
const widths = [320, 375, 390, 768, 1024, 1440, 1672, 1920];
const report = { captured: [], skipped: [], responsive: [], preferences: [], contrast: [] };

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
  for (const el of document.querySelectorAll('main *')) {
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

async function context(browser, lang, theme, viewport) {
  const ctx = await browser.newContext({ viewport, locale: lang === 'bn' ? 'bn-BD' : 'en-GB' });
  await ctx.addCookies([
    { name: 'probashlink-medical-language', value: lang, url: origin },
    { name: 'probashlink-medical-theme', value: theme, url: origin },
  ]);
  await ctx.route(/^(https?|wss?):\/\/(?!localhost:3000(?:\/|$))/, (route) => route.abort());
  return ctx;
}

async function shoot(page, url, file) {
  let response;
  try {
    response = await page.goto(origin + url, { waitUntil: 'load', timeout: 30000 });
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
  } catch (error) {
    return String(error.message).split('\n')[0];
  }
  if (!response || response.status() !== 200) return response?.status() ?? 0;
  if (new URL(page.url()).pathname !== new URL(origin + url).pathname) return 'redirected to ' + page.url();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: false });
  return 200;
}

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const [lang, theme] of modes) {
    for (const [device, viewport] of Object.entries(viewports)) {
      const ctx = await context(browser, lang, theme, viewport);
      const page = await ctx.newPage();
      const targets = [
        ...command.map((area) => [area, `/medical?role=manager&area=${area}&lang=${lang}`]),
        ...portals,
      ].filter(([name]) => !process.env.ONLY || process.env.ONLY.split(',').includes(name));
      for (const [name, url] of targets) {
        const file = join(out, 'screens', `${name}-${lang}-${theme}-${device}.png`);
        const status = await shoot(page, url, file);
        if (status !== 200) { report.skipped.push({ name, url, status }); continue; }
        const lowContrast = await page.evaluate(contrastScan);
        const mainLang = await page.locator('main[data-medical-ui]').first().getAttribute('lang');
        const mainTheme = await page.locator('main[data-medical-ui]').first().getAttribute('data-medical-theme');
        report.captured.push({ name, lang, theme, device, file: `screens/${name}-${lang}-${theme}-${device}.png`, mainLang, mainTheme });
        if (lowContrast.length) report.contrast.push({ name, lang, theme, device, lowContrast: lowContrast.slice(0, 8) });
      }
      await ctx.close();
    }
  }

  // Responsive overflow at the eight required widths, both languages, dark and light.
  for (const [lang, theme] of process.env.ONLY ? [] : modes) {
    const ctx = await context(browser, lang, theme, { width: 1440, height: 900 });
    const page = await ctx.newPage();
    for (const area of command) {
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`${origin}/medical?role=manager&area=${area}&lang=${lang}`, { waitUntil: 'networkidle' });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        report.responsive.push({ area, lang, theme, width, overflow });
      }
    }
    await ctx.close();
  }

  // Preference behaviour: Bengali default, independent switching, persistence,
  // and preservation of page, selected order and filter state.
  if (!process.env.ONLY) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${origin}/medical?role=manager&area=orders`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('main[data-medical-ui]').getAttribute('lang'), 'bn', 'Bengali is the default');
    report.preferences.push('New visitor sees Bengali');
    await page.getByRole('button', { name: 'ডার্ক থিম' }).click();
    assert.equal(await page.locator('main[data-medical-ui]').getAttribute('data-medical-theme'), 'dark');
    await page.getByRole('searchbox').first().fill('DEMO-00');
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.locator('main[lang="en"]').waitFor();
    assert.equal(await page.locator('main[data-medical-ui]').getAttribute('data-medical-theme'), 'dark', 'language change keeps theme');
    assert.equal(await page.getByRole('searchbox').first().inputValue(), 'DEMO-00', 'language change keeps the filter text');
    assert.equal(new URL(page.url()).searchParams.get('area'), 'orders', 'language change keeps the page');
    report.preferences.push('Language switch keeps theme, page and filter text');
    await page.getByRole('button', { name: 'Light theme' }).click();
    assert.equal(await page.locator('main[data-medical-ui]').getAttribute('lang'), 'en', 'theme change keeps language');
    assert.equal(await page.getByRole('searchbox').first().inputValue(), 'DEMO-00', 'theme change keeps the filter text');
    report.preferences.push('Theme switch keeps language and filter text');
    await page.goto(`${origin}/medical/customer`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('main[data-medical-ui]').getAttribute('lang'), 'en', 'language persists across pages');
    assert.equal(await page.locator('main[data-medical-ui]').getAttribute('data-medical-theme'), 'light');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('main[data-medical-ui]').getAttribute('lang'), 'en', 'language persists across reloads');
    report.preferences.push('Language and theme persist across navigation and reload');
    await page.getByRole('button', { name: 'System theme' }).click();
    await page.emulateMedia({ colorScheme: 'dark' });
    const scheme = await page.locator('main[data-medical-ui]').evaluate((el) => getComputedStyle(el).colorScheme);
    assert.match(scheme, /dark/);
    report.preferences.push('System theme follows the device setting');
    await ctx.close();
  }
} finally {
  await browser.close();
  if (!process.env.ONLY) writeFileSync(join(out, 'capture-report.json'), JSON.stringify(report, null, 2));
  else console.log(JSON.stringify(report.contrast));
}
const overflowing = report.responsive.filter((r) => r.overflow > 0);
console.log(`captured ${report.captured.length}, skipped ${report.skipped.length}, ` +
  `responsive ${report.responsive.length - overflowing.length}/${report.responsive.length} without overflow, ` +
  `contrast findings on ${report.contrast.length} screens, preference checks ${report.preferences.length}/5`);

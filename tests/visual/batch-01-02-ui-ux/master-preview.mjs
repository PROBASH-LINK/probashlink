// Screenshot matrix of the sample-data Master preview (/upgrade-preview/master) — no sign-in,
// synthetic workload counts only. Needs a read-only dev preview server with UPGRADE_PREVIEW=true, e.g.
//   PROBASHLINK_LOCAL_APP_PORT=3102 PROBASHLINK_LOCAL_RELAY_PORT=54329 UPGRADE_PREVIEW=true node scripts/development/start.mjs
//   node tests/visual/batch-01-02-ui-ux/master-preview.mjs --origin=http://localhost:3102 --out=output/batch-01-02-ui-ux/master-preview
// Options: --views=overview,companies,…  --modes=all|en-light,bn-dark  --widths=1440,390  --scope=all
// Writes <out>/<view>-<lang>-<theme>-w<width>.png, preview-report.json and index.html (gallery).
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';

const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || 'true']; }));
const origin = (args.origin ?? 'http://localhost:3102').replace(/\/$/, '');
if (!/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{4,5})?$/.test(origin)) throw new Error('loopback preview origins only');
const out = resolve(args.out ?? 'output/batch-01-02-ui-ux/master-preview'); mkdirSync(out, {recursive: true});
const views = (args.views ?? 'overview,companies,operations,inbox,finance,staff,reports').split(',');
const modes = !args.modes || args.modes === 'all' ? [['bn', 'light'], ['bn', 'dark'], ['en', 'light'], ['en', 'dark']]
  : args.modes.split(',').map(m => m.split('-')).filter(([l, t]) => ['bn', 'en'].includes(l) && ['light', 'dark'].includes(t));
const widths = (args.widths ?? '1440,390').split(',').map(Number).filter(w => w >= 320 && w <= 3840);
const scope = args.scope ?? 'all';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PL_PLAYWRIGHT ?? '/Users/miraj/Library/Caches/pl-uiux-tools/node_modules/playwright');
const browser = await chromium.launch({headless: true, executablePath: process.env.PL_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const captured = [], problems = [];
for (const [lang, theme] of modes) for (const width of widths) {
  const ctx = await browser.newContext({viewport: {width, height: width < 768 ? 844 : 900}, deviceScaleFactor: 1, reducedMotion: 'reduce',
    locale: lang === 'bn' ? 'bn-BD' : 'en-GB', isMobile: width < 768, hasTouch: width < 768, serviceWorkers: 'block'});
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    return ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) || ['data:', 'blob:'].includes(u.protocol) ? route.continue() : route.abort();
  });
  await ctx.addCookies([{name: 'probashlink-enterprise-theme', value: theme, url: origin}, {name: 'probashlink-enterprise-language', value: lang, url: origin}]);
  await ctx.addInitScript(([l, t]) => { try { localStorage.setItem('probashlink-master-language', l); localStorage.setItem('probashlink-enterprise-theme', t); } catch {} }, [lang, theme]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  for (const view of views) {
    const file = `${view}-${lang}-${theme}-w${width}.png`;
    try {
      await page.goto(`${origin}/upgrade-preview/master?view=${view}&scope=${scope}`, {waitUntil: 'load', timeout: 60000});
      await page.waitForLoadState('networkidle', {timeout: 8000}).catch(() => {});
      await page.waitForTimeout(800);
      await page.screenshot({path: resolve(out, file), fullPage: true, animations: 'disabled'});
      const state = await page.evaluate(() => ({
        horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1,
        main: document.querySelectorAll('main').length, h1: document.querySelectorAll('h1').length,
      }));
      captured.push({view, lang, theme, width, file, ...state, errors: errors.splice(0).slice(0, 5)});
      if (state.horizontalOverflow) problems.push(`${file}: horizontal overflow`);
      if (state.main !== 1 || state.h1 < 1) problems.push(`${file}: landmarks main=${state.main} h1=${state.h1}`);
      console.log('shot', file, state.horizontalOverflow ? '(overflow!)' : '');
    } catch (error) {
      problems.push(`${file}: ${String(error.message).split('\n')[0]}`);
      console.error('failed', file, String(error.message).split('\n')[0]);
    }
  }
  await ctx.close();
}
await browser.close();

const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const byView = new Map();
for (const c of captured) { if (!byView.has(c.view)) byView.set(c.view, []); byView.get(c.view).push(c); }
const sections = [...byView].map(([view, shots]) => `<section><h2>${esc(view)}</h2><div class="grid">${shots
  .map(s => `<figure><figcaption>${esc(s.lang)} · ${esc(s.theme)} · ${s.width}px${s.horizontalOverflow ? ' · overflow' : ''}</figcaption><a href="${esc(s.file)}"><img loading="lazy" src="${esc(s.file)}" alt="${esc(view)} ${esc(s.lang)} ${esc(s.theme)} ${s.width}"></a></figure>`).join('')}</div></section>`).join('');
writeFileSync(resolve(out, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Master preview · design review</title>
<style>body{margin:0;padding:24px;font:14px/1.5 system-ui,sans-serif;background:#f3f6fa;color:#0b1533}h1{font-size:22px;margin:0 0 4px}p{margin:0 0 20px;color:#4b5b75}h2{font-size:16px;margin:28px 0 10px;text-transform:capitalize}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}figure{margin:0;background:#fff;border:1px solid #dce4ee;border-radius:12px;overflow:hidden}figcaption{padding:8px 12px;font-size:12px;color:#4b5b75;border-bottom:1px solid #dce4ee}
img{display:block;width:100%;height:360px;object-fit:cover;object-position:top}.problems{background:#fff4e5;border:1px solid #f5c07a;border-radius:10px;padding:10px 14px;margin-bottom:16px}</style>
<h1>Master dashboard · sample-data design preview</h1><p>${captured.length} screenshots · ${views.length} views × ${modes.length} modes × ${widths.length} widths · synthetic workload counts, no sign-in · ${esc(new Date().toISOString())}</p>
${problems.length ? `<div class="problems"><strong>${problems.length} problems</strong><ul>${problems.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>` : ''}${sections}</html>`);
writeFileSync(resolve(out, 'preview-report.json'), JSON.stringify({origin, capturedAt: new Date().toISOString(), modes, widths, captured, problems}, null, 2));
console.log(`\n${captured.length} screenshots in ${out}; ${problems.length} problems`);

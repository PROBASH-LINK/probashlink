// Verifies that switching language or theme keeps the route, selected agency, open section and
// typed filter text, and that both preferences survive a reload. Same credential-free fixture harness
// as capture.mjs (disposable PGlite, synthetic sessions, loopback transport).
//   node tests/visual/batch-01-02-ui-ux/preferences-check.mjs
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {seedSprint18, signInWorkflow, workflowSessions, setWorkflowGrant, masterId} from '../../fixtures/sprint18-workflows.mjs';
import {withDashboardBrowser} from '../../fixtures/dashboard-browser.mjs';

// Every local database function of Sprint 11–18, with its exact argument list, from the migrations.
const methods = {};
for (const file of readdirSync('supabase/migrations').filter(f => /sprint1[1-8]/.test(f))) {
  const sql = readFileSync('supabase/migrations/' + file, 'utf8');
  for (const m of sql.matchAll(/create (?:or replace )?function public\.(s1[1-8]_[a-z0-9_]+)\s*\(([^)]*)\)/gi)) {
    methods[m[1]] = m[2].split(',').map(p => p.trim().split(/\s+/)[0]).filter(Boolean);
  }
}
const checks = [];
const pass = message => { checks.push(message); console.log('ok -', message); };

await withDashboardBrowser({
  seed: seedSprint18, methods, sessionIds: workflowSessions, signInAs: signInWorkflow,
  playwright: process.env.PL_PLAYWRIGHT ?? '/Users/miraj/Library/Caches/pl-uiux-tools/node_modules/playwright',
  chrome: process.env.PL_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  appPort: Number(process.env.PL_APP_PORT ?? 44772), apiPort: Number(process.env.PL_API_PORT ?? 44771),
}, async ({db, origin, sessionCookie, browser}) => {
  const grant = (await db.query("select user_id, agency_id, permissions from app_private.s11_agency_grants where role='central_admin' and state='active' order by agency_id limit 1")).rows[0];
  assert.ok(grant, 'central grant in fixture');
  await signInWorkflow(db, masterId);
  await setWorkflowGrant(db, grant.user_id, 'central_admin', [...new Set([...grant.permissions, 'finance.report.view', 'finance.receipt.view'])], 'active', grant.agency_id);
  await db.exec('reset role');
  const ctx = await browser.newContext({viewport: {width: 1366, height: 840}, serviceWorkers: 'block', reducedMotion: 'reduce'});
  await ctx.route('**/*', route => { const u = new URL(route.request().url()); return ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) ? route.continue() : route.abort(); });
  await ctx.addCookies([sessionCookie(grant.user_id)]);
  const page = await ctx.newPage();
  const url = `${origin}/central?agency=${grant.agency_id}`;
  await page.goto(url, {waitUntil: 'load'});
  await page.getByRole('button', {name: 'Finance', exact: true}).click();
  await page.getByRole('heading', {name: 'Finance', exact: true}).waitFor();
  const search = page.getByLabel('Search records', {exact: true});
  await search.fill('receipt 15');
  const root = page.locator('[data-enterprise-ui]').first();
  assert.equal(await root.getAttribute('data-enterprise-theme'), 'light');
  pass('Central Finance open with typed filter text in English / light');

  await page.getByRole('button', {name: 'বাংলা', exact: true}).click();
  await page.getByRole('heading', {name: 'আর্থিক তথ্য', exact: true}).waitFor();
  assert.equal(page.url(), url, 'route and query unchanged after language switch');
  assert.equal(await page.locator('#central-agency').inputValue(), grant.agency_id, 'selected agency kept');
  assert.equal(await page.getByLabel('রেকর্ড খুঁজুন', {exact: true}).inputValue(), 'receipt 15', 'typed filter text kept');
  assert.equal(await root.getAttribute('lang'), 'bn');
  pass('Language switch keeps route, agency, open section and typed filter text');

  await page.getByRole('button', {name: 'ডার্ক থিম', exact: true}).click();
  await page.waitForFunction(() => document.querySelector('[data-enterprise-ui]')?.getAttribute('data-enterprise-theme') === 'dark');
  assert.equal(page.url(), url, 'route unchanged after theme switch');
  assert.equal(await page.getByLabel('রেকর্ড খুঁজুন', {exact: true}).inputValue(), 'receipt 15', 'typed filter text kept after theme switch');
  assert.ok(await page.getByRole('heading', {name: 'আর্থিক তথ্য', exact: true}).isVisible(), 'section kept after theme switch');
  const scheme = await page.evaluate(() => getComputedStyle(document.querySelector('[data-enterprise-ui]')).colorScheme);
  assert.equal(scheme, 'dark');
  pass('Theme switch is client-side: dark color-scheme applied without navigation; language stays Bengali');

  await page.reload({waitUntil: 'load'});
  await page.getByRole('heading', {name: 'সেন্ট্রাল অ্যাডমিন', exact: true}).waitFor();
  assert.equal(await root.getAttribute('data-enterprise-theme'), 'dark', 'theme persisted across reload');
  assert.equal(await root.getAttribute('lang'), 'bn', 'language persisted across reload');
  assert.equal(await page.locator('#central-agency').inputValue(), grant.agency_id, 'agency from URL kept after reload');
  pass('Both preferences persist across a reload independently of each other');

  await page.getByRole('button', {name: 'English', exact: true}).click();
  await page.getByRole('heading', {name: 'Central Admin', exact: true}).waitFor();
  assert.equal(await root.getAttribute('data-enterprise-theme'), 'dark', 'switching language back does not reset the theme');
  await page.getByRole('button', {name: 'Light theme', exact: true}).click();
  await page.waitForFunction(() => document.querySelector('[data-enterprise-ui]')?.getAttribute('data-enterprise-theme') === 'light');
  assert.equal(await root.getAttribute('lang'), 'en', 'switching theme does not reset the language');
  pass('Language and theme are independent of each other');
  await ctx.close();
});
console.log(`\n${checks.length} checks passed`);

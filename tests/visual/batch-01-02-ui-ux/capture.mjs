// Captures the Batch 01 & 02 enterprise interfaces with the project's own credential-free
// fixture harness (disposable PGlite, synthetic sessions, loopback Auth/RPC transport).
// No production data, accounts or network are involved.
//   node tests/visual/batch-01-02-ui-ux/capture.mjs --out=output/batch-01-02-ui-ux/after --label=after
//   node tests/visual/batch-01-02-ui-ux/capture.mjs --out=output/batch-01-02-ui-ux/before --label=before --modes=light
// Build first with the fixture origins (see docs/batch-01-02/world-class-ui-ux.md).
import {mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {seedSprint18, signInWorkflow, workflowSessions, setWorkflowGrant, masterId, agencyAdminId, financeId, opsId, leaderId, marketingId} from '../../fixtures/sprint18-workflows.mjs';
import {withDashboardBrowser} from '../../fixtures/dashboard-browser.mjs';

const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || 'true']; }));
const out = resolve(args.out ?? 'output/batch-01-02-ui-ux/after');
mkdirSync(out, {recursive: true});
const label = args.label ?? 'after';
// --modes=light | all | en-light,bn-dark,…   --devices=desktop | mobile | all   --widths=320,375,… (viewport-only responsive sweep)
const modes = args.modes === 'light' ? [['bn', 'light'], ['en', 'light']]
  : args.modes && args.modes !== 'all' ? args.modes.split(',').map(m => m.split('-')).filter(([l, t]) => ['bn', 'en'].includes(l) && ['light', 'dark'].includes(t))
  : [['bn', 'light'], ['bn', 'dark'], ['en', 'light'], ['en', 'dark']];
const widths = args.widths ? args.widths.split(',').map(Number).filter(w => w >= 320 && w <= 3840) : null;
const devices = widths ? widths.map(w => ({name: 'w' + w, width: w, height: w < 768 ? 844 : 900, mobile: w < 768}))
  : args.devices === 'desktop' ? [{name: 'desktop', width: 1440, height: 900}]
  : args.devices === 'mobile' ? [{name: 'mobile', width: 390, height: 844, mobile: true}]
  : [{name: 'desktop', width: 1440, height: 900}, {name: 'mobile', width: 390, height: 844, mobile: true}];
const fullPage = !widths;
const only = args.only ? new Set(args.only.split(',')) : null;

// Every local database function of Sprint 11–18, with its exact argument list, from the migrations.
const methods = {};
for (const file of readdirSync('supabase/migrations').filter(f => /sprint1[1-8]/.test(f))) {
  const sql = readFileSync('supabase/migrations/' + file, 'utf8');
  for (const m of sql.matchAll(/create (?:or replace )?function public\.(s1[1-8]_[a-z0-9_]+)\s*\(([^)]*)\)/gi)) {
    methods[m[1]] = m[2].split(',').map(p => p.trim().split(/\s+/)[0]).filter(Boolean);
  }
}
methods.app_receipt_accounts_snapshot = ['p_company'];

const pages = [
  {name: 'login', path: '/login', user: null, ready: 'heading'},
  {name: 'my-workspaces', path: '/management/agencies/access-control', user: agencyAdminId},
  {name: 'master-control', path: '/admin?view=overview&scope=all', user: masterId},
  {name: 'master-companies', path: '/admin?view=companies&scope=all', user: masterId},
  {name: 'master-finance', path: '/admin?view=finance&scope=all', user: masterId},
  {name: 'master-administration', path: '/admin?section=overview', user: masterId},
  {name: 'master-agencies', path: '/admin?section=agencies', user: masterId},
  {name: 'master-users', path: '/admin?section=users', user: masterId},
  {name: 'master-audit', path: '/admin?section=audit', user: masterId},
  {name: 'central-overview', path: '/central?agency={agency}', user: 'central'},
  {name: 'central-finance', path: '/central?agency={agency}', user: 'central', click: ['Finance', 'আর্থিক তথ্য']},
  {name: 'central-tasks', path: '/central?agency={agency}', user: 'central', click: ['Tasks', 'কাজ']},
  {name: 'agency-overview', path: '/agency-admin?agency=alislah&section=overview', user: agencyAdminId},
  {name: 'agency-staff', path: '/agency-admin?agency=alislah&section=staff', user: agencyAdminId},
  {name: 'agency-recruitment', path: '/agency-admin?agency=alislah&section=recruitment', user: agencyAdminId},
  {name: 'agency-finance', path: '/agency-admin?agency=alislah&section=finance', user: agencyAdminId},
  {name: 'staff-finance-overview', path: '/staff-dashboard?role=finance_staff&agency=alislah&section=overview', user: financeId},
  {name: 'staff-finance-receipts', path: '/staff-dashboard?role=finance_staff&agency=alislah&section=receipts', user: financeId},
  {name: 'staff-operations-passport', path: '/staff-dashboard?role=operations_staff&agency=alislah&section=passport', user: opsId},
  {name: 'staff-operations-tasks', path: '/staff-dashboard?role=operations_staff&agency=alislah&section=tasks', user: opsId},
  {name: 'staff-leader-team', path: '/staff-dashboard?role=team_leader&agency=alislah&section=team', user: leaderId},
  {name: 'marketing-overview', path: '/marketing-dashboard?agency=alislah&section=overview', user: marketingId},
  {name: 'marketing-leads', path: '/marketing-dashboard?agency=alislah&section=leads', user: marketingId},
  {name: 'audit-center', path: '/audit-center?role=operations_staff&agency=alislah', user: opsId},
  {name: 'audit-center-master', path: '/audit-center?role=master_admin', user: masterId},
  {name: 'workflow-center', path: '/workflow-center?role=agency_admin&agency=alislah', user: agencyAdminId},
  {name: 'workflow-center-finance', path: '/workflow-center?role=finance_staff&agency=alislah', user: financeId},
];

const captured = [], problems = [];
await withDashboardBrowser({
  seed: seedSprint18, methods, sessionIds: workflowSessions, signInAs: signInWorkflow,
  playwright: process.env.PL_PLAYWRIGHT ?? '/Users/miraj/Library/Caches/pl-uiux-tools/node_modules/playwright',
  chrome: process.env.PL_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  appPort: Number(process.env.PL_APP_PORT ?? 44772), apiPort: Number(process.env.PL_API_PORT ?? 44771),
}, async ({db, origin, sessionCookie, browser}) => {
  const centralGrant = (await db.query("select user_id, agency_id, permissions from app_private.s11_agency_grants where role='central_admin' and state='active' order by agency_id limit 1")).rows[0];
  const central = centralGrant?.user_id;
  if (centralGrant) {
    // Synthetic fixture only: the Sprint 18 seed grants Central no finance module, so add read-only finance keys for the Finance screenshot.
    await signInWorkflow(db, masterId);
    await setWorkflowGrant(db, central, 'central_admin', [...new Set([...centralGrant.permissions, 'finance.report.view', 'finance.receipt.view'])], 'active', centralGrant.agency_id);
    await db.exec('reset role');
  }
  for (const page of pages) {
    if (only && !only.has(page.name)) continue;
    const user = page.user === 'central' ? central : page.user;
    const path = page.path.replace('{agency}', centralGrant?.agency_id ?? '');
    if (page.user === 'central' && !user) { problems.push(page.name + ': no central grant in fixture'); continue; }
    for (const [lang, theme] of modes) for (const device of devices) {
      const ctx = await browser.newContext({viewport: {width: device.width, height: device.height}, serviceWorkers: 'block', reducedMotion: 'reduce',
        deviceScaleFactor: 1, locale: lang === 'bn' ? 'bn-BD' : 'en-GB', isMobile: device.mobile === true, hasTouch: device.mobile === true});
      await ctx.route('**/*', route => {
        const u = new URL(route.request().url());
        return ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) || ['data:', 'blob:'].includes(u.protocol) ? route.continue() : route.abort();
      });
      const cookies = [
        {name: 'probashlink-enterprise-theme', value: theme, url: origin},
        {name: 'probashlink-enterprise-language', value: lang, url: origin},
      ];
      if (user) cookies.push(sessionCookie(user));
      await ctx.addCookies(cookies);
      await ctx.addInitScript(l => { try { localStorage.setItem('probashlink-master-language', l); localStorage.setItem('probashlink-staff-language', l); } catch {} }, lang);
      const tab = await ctx.newPage();
      const errors = [];
      tab.on('pageerror', e => errors.push(String(e.message || e)));
      tab.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
      try {
        await tab.goto(origin + path, {waitUntil: 'load', timeout: 45000});
        // Dashboards that poll never reach network idle; settle briefly instead.
        await tab.waitForLoadState('networkidle', {timeout: page.name.startsWith('master') ? 4000 : 12000}).catch(() => {});
        if (page.click) {
          const target = tab.getByRole('button', {name: lang === 'bn' ? page.click[1] : page.click[0], exact: true}).first();
          await target.click({timeout: 10000});
          await tab.waitForLoadState('networkidle', {timeout: page.name.startsWith('master') ? 4000 : 12000}).catch(() => {});
        }
        await tab.waitForTimeout(900);
        const overflow = await tab.evaluate(() => ({scrollWidth: document.documentElement.scrollWidth, innerWidth}));
        const file = `${page.name}-${lang}-${theme}-${device.name}.png`;
        await tab.screenshot({path: resolve(out, file), fullPage, animations: 'disabled'});
        // Structural checks the browser suites also rely on: one main landmark and one visible h1.
        const landmarks = await tab.evaluate(() => ({main: document.querySelectorAll('main').length, h1: document.querySelectorAll('h1').length}));
        if (landmarks.main !== 1 || landmarks.h1 < 1) problems.push(`${file}: landmarks main=${landmarks.main} h1=${landmarks.h1}`);
        const horizontalOverflow = overflow.scrollWidth > overflow.innerWidth + 1;
        captured.push({name: page.name, path, lang, theme, device: device.name, file, width: device.width, horizontalOverflow, landmarks, errors: errors.slice(0, 5), url: tab.url()});
        if (horizontalOverflow) problems.push(`${file}: horizontal overflow ${overflow.scrollWidth}>${overflow.innerWidth}`);
        console.log('captured', file, horizontalOverflow ? '(overflow!)' : '');
      } catch (error) {
        problems.push(`${page.name} ${lang} ${theme} ${device.name}: ${error.message.split('\n')[0]}`);
        console.error('failed', page.name, lang, theme, device.name, error.message.split('\n')[0]);
      } finally { await ctx.close(); }
    }
  }
});
// A partial run (--only) merges into the existing report so earlier entries for other pages are kept.
const reportPath = resolve(out, 'capture-report.json');
let report = {label, capturedAt: new Date().toISOString(), modes, devices, captured, problems};
if (only || args.devices === 'desktop' || args.devices === 'mobile') {
  try {
    const previous = JSON.parse(readFileSync(reportPath, 'utf8'));
    const key = entry => [entry.name, entry.lang, entry.theme, entry.device].join('|');
    const fresh = new Set(captured.map(key));
    const covered = entry => (!only || only.has(entry.name)) && devices.some(d => d.name === entry.device) && modes.some(([l, t]) => l === entry.lang && t === entry.theme);
    const keptCaptured = (previous.captured ?? []).filter(entry => !fresh.has(key(entry)) && !covered(entry));
    const coveredText = text => (previous.captured ?? []).some(entry => covered(entry) && (text.startsWith(entry.file) || text.startsWith(`${entry.name} ${entry.lang} ${entry.theme} ${entry.device}`)))
      || [...(only ?? [])].some(name => text.startsWith(name + ' ') || text.startsWith(name + '-') || text.startsWith(name + ':'));
    const keptProblems = (previous.problems ?? []).filter(text => !coveredText(text));
    report = {...previous, label, capturedAt: report.capturedAt, captured: [...keptCaptured, ...captured], problems: [...keptProblems, ...problems]};
  } catch {}
}
writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(`\n${captured.length} screenshots in ${out}; ${problems.length} problems`);
for (const p of problems) console.log(' -', p);

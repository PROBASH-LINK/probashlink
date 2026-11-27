// Live design-review server for the Batch 01 & 02 dashboards on the project's credential-free
// fixture harness: disposable PGlite, synthetic sessions, loopback-only. No production data or accounts.
// Build first with the fixture origins (see docs/batch-01-02/world-class-ui-ux.md §14), then:
//   node tests/visual/batch-01-02-ui-ux/live.mjs            → http://localhost:44779/
// The index page signs the browser in as a fixture role (a cookie on localhost) and opens the dashboard
// served by the fixture app on port 44772. Stop with Ctrl-C (or kill) before running the browser suites,
// which need the same loopback ports.
import {createServer} from 'node:http';
import {readFileSync, readdirSync} from 'node:fs';
import {seedSprint18, signInWorkflow, workflowSessions, setWorkflowGrant, masterId, agencyAdminId, financeId, opsId, leaderId, marketingId} from '../../fixtures/sprint18-workflows.mjs';
import {withDashboardBrowser} from '../../fixtures/dashboard-browser.mjs';

const helperPort = Number(process.env.PL_LIVE_PORT ?? 44779);
const methods = {};
for (const file of readdirSync('supabase/migrations').filter(f => /sprint1[1-8]/.test(f))) {
  const sql = readFileSync('supabase/migrations/' + file, 'utf8');
  for (const m of sql.matchAll(/create (?:or replace )?function public\.(s1[1-8]_[a-z0-9_]+)\s*\(([^)]*)\)/gi)) {
    methods[m[1]] = m[2].split(',').map(p => p.trim().split(/\s+/)[0]).filter(Boolean);
  }
}
methods.app_receipt_accounts_snapshot = ['p_company'];

await withDashboardBrowser({
  seed: seedSprint18, methods, sessionIds: workflowSessions, signInAs: signInWorkflow,
  playwright: process.env.PL_PLAYWRIGHT ?? '/Users/miraj/Library/Caches/pl-uiux-tools/node_modules/playwright',
  chrome: process.env.PL_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  appPort: Number(process.env.PL_APP_PORT ?? 44772), apiPort: Number(process.env.PL_API_PORT ?? 44771),
}, async ({db, origin, sessionCookie}) => {
  const centralGrant = (await db.query("select user_id, agency_id, permissions from app_private.s11_agency_grants where role='central_admin' and state='active' order by agency_id limit 1")).rows[0];
  if (centralGrant) {
    // Synthetic fixture only: give Central read-only finance keys so the Finance section is reviewable.
    await signInWorkflow(db, masterId);
    await setWorkflowGrant(db, centralGrant.user_id, 'central_admin', [...new Set([...centralGrant.permissions, 'finance.report.view', 'finance.receipt.view'])], 'active', centralGrant.agency_id);
    await db.exec('reset role');
  }
  const agency = centralGrant?.agency_id ?? 'alislah';
  const roles = {
    central: {id: centralGrant?.user_id, label: 'Central Admin · /central', to: `/central?agency=${agency}`},
    master: {id: masterId, label: 'Master · /admin', to: '/admin?section=overview'},
    agency: {id: agencyAdminId, label: 'Agency Admin · /agency-admin', to: '/agency-admin?agency=alislah&section=overview'},
    finance: {id: financeId, label: 'Finance staff · /staff-dashboard', to: '/staff-dashboard?role=finance_staff&agency=alislah&section=overview'},
    operations: {id: opsId, label: 'Operations staff · /staff-dashboard', to: '/staff-dashboard?role=operations_staff&agency=alislah&section=passport'},
    leader: {id: leaderId, label: 'Team leader · /staff-dashboard', to: '/staff-dashboard?role=team_leader&agency=alislah&section=team'},
    marketing: {id: marketingId, label: 'Marketing · /marketing-dashboard', to: '/marketing-dashboard?agency=alislah&section=overview'},
    audit: {id: opsId, label: 'Audit Center (operations) · /audit-center', to: '/audit-center?role=operations_staff&agency=alislah'},
    'audit-master': {id: masterId, label: 'Audit Center (master) · /audit-center', to: '/audit-center?role=master_admin'},
    workflow: {id: agencyAdminId, label: 'Workflow Center (agency admin) · /workflow-center', to: '/workflow-center?role=agency_admin&agency=alislah'},
    'workflow-finance': {id: financeId, label: 'Workflow Center (finance) · /workflow-center', to: '/workflow-center?role=finance_staff&agency=alislah'},
    login: {id: null, label: 'Sign-in page · /login', to: '/login'},
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const index = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PROBASH LINK · live design review (fixture data)</title>
<style>body{margin:0;padding:28px;font:15px/1.5 system-ui,sans-serif;background:#0b1533;color:#e6edf7}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 18px;color:#a6bed1}
ul{list-style:none;margin:0;padding:0;display:grid;gap:8px;max-width:620px}a{display:flex;justify-content:space-between;gap:12px;padding:12px 16px;border-radius:12px;background:#121f45;border:1px solid #34457a;color:#fff;text-decoration:none;font-weight:600}a:hover{border-color:#00c8e8}a small{color:#a6bed1;font-weight:500}
.note{margin-top:20px;font-size:13px;color:#a6bed1;max-width:620px}</style>
<h1>Live design review · fixture data</h1><p>Synthetic agencies and sessions only (loopback). Pick a role: it signs this browser in and opens the dashboard.</p>
<ul>${Object.entries(roles).map(([key, r]) => `<li><a href="/login?as=${key}">${esc(r.label)}<small>${esc(r.to)}</small></a></li>`).join('')}</ul>
<p class="note">Sessions last 60 minutes — come back here to sign in again. <a href="/logout" style="display:inline;padding:0;border:0;background:none;color:#00c8e8">Sign out of the fixture</a>.</p></html>`;
  const helper = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/login') {
      const role = roles[url.searchParams.get('as') ?? ''];
      if (!role) { res.writeHead(404, {'content-type': 'text/plain'}); res.end('unknown role'); return; }
      // A 200 page (not a 302): embedded review browsers may refuse cross-port redirects. The cookie is
      // scoped to the localhost host, so the follow-up navigation to the fixture app carries it.
      const target = origin + role.to;
      const cookie = role.id ? (c => `${c.name}=${c.value}; Path=/; SameSite=Lax`)(sessionCookie(role.id)) : 'sb-127-auth-token=; Path=/; Max-Age=0';
      res.writeHead(200, {'content-type': 'text/html; charset=utf-8', 'Set-Cookie': cookie, 'Cache-Control': 'no-store'});
      res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Opening ${esc(role.label)}</title><meta http-equiv="refresh" content="0;url=${esc(target)}">
<style>body{margin:0;padding:28px;font:15px/1.5 system-ui,sans-serif;background:#0b1533;color:#e6edf7}a{color:#00c8e8}</style>
<p>Signed in as ${esc(role.label)}. Opening <a href="${esc(target)}">${esc(target)}</a>…</p><script>location.replace(${JSON.stringify(target)})</script></html>`);
      return;
    }
    if (url.pathname === '/logout') { res.writeHead(302, {'Set-Cookie': 'sb-127-auth-token=; Path=/; Max-Age=0', Location: '/'}); res.end(); return; }
    res.writeHead(200, {'content-type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}); res.end(index);
  });
  helper.listen(helperPort, '127.0.0.1');
  await new Promise(r => helper.once('listening', r));
  console.log(`live review ready: http://localhost:${helperPort}/  (app ${origin})`);
  await new Promise(resolve => { process.once('SIGINT', resolve); process.once('SIGTERM', resolve); });
  helper.close();
});

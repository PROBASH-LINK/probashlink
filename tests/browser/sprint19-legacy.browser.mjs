import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withDashboardBrowser } from '../fixtures/dashboard-browser.mjs';
import {
  seedSprint18,
  masterId,
  workflowSessions,
  signInWorkflow,
} from '../fixtures/sprint18-workflows.mjs';

const evidence = process.env.SPRINT19_EVIDENCE;
const buildId = (await readFile('.next/BUILD_ID', 'utf8')).trim();
const checks = [];
const pass = (label) => {
  checks.push(label);
  console.log(label);
};
const paths = {
  register: '/agent/register',
  applications: '/management/dashboard/agent/applications',
  team: '/management/dashboard/my-team',
};
async function readTable(db, user, url, accept) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role none');
    const org =
      (url.searchParams.get('organization_id') ?? url.searchParams.get('id'))?.replace(/^eq\./, '') ??
      null;
    if (url.pathname.endsWith('/app_organizations')) {
      return (
        (
          await tx.query(
            `select o.id,o.active from public.app_organizations o join public.app_memberships m
      on m.organization_id=o.id where m.user_id=$1 and m.active and o.active and o.id=$2`,
            [user, org],
          )
        ).rows[0] ?? null
      );
    }
    const rows = (
      await tx.query(
        `select user_id,organization_id,portal,permissions,verified_at,legacy_id,legacy_table,active
    from public.app_memberships where user_id=$1 and active and ($2::uuid is null or organization_id=$2)`,
        [user, org],
      )
    ).rows;
    return accept?.includes('vnd.pgrst.object') ? (rows[0] ?? null) : rows;
  });
}

await withDashboardBrowser(
  {
    seed: seedSprint18,
    methods: { s11_access_context: [] },
    readTable,
    sessionIds: workflowSessions,
    signInAs: signInWorkflow,
    chrome: process.env.SPRINT19_CHROME,
    playwright: process.env.SPRINT19_PLAYWRIGHT,
    appPort: 45162,
    apiPort: 45161,
  },
  async ({ origin, page, ctx, sessionCookie }) => {
    const writes = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (
        (u.pathname.startsWith('/storage/v1/') ||
          u.pathname.endsWith('/agent_list') ||
          u.pathname === '/api/legacy-documents') &&
        !['GET', 'HEAD', 'OPTIONS'].includes(r.method())
      )
        writes.push({ method: r.method(), path: u.pathname });
    });
    const publicPage = await page.goto(origin + paths.register);
    assert.equal(publicPage.status(), 200);
    await page
      .getByRole('status')
      .filter({ hasText: /নতুন এজেন্ট আবেদন আপাতত বন্ধ/ })
      .waitFor();
    assert.ok((await page.locator('input[type=file]').count()) > 0);
    assert.equal(await page.locator('input[type=file]:enabled').count(), 0);
    assert.equal(await page.locator('form,button[type=submit]:enabled').count(), 0);
    pass(
      'Public registration shows the intake hold before data entry and every document input is disabled',
    );
    for (const path of [paths.applications, paths.team]) {
      const res = await ctx.request.get(origin + path, { maxRedirects: 0 });
      assert.ok([303, 307, 308].includes(res.status()));
      assert.match(res.headers().location, /\/login/);
    }
    pass('Both protected legacy directories require sign-in when opened without a session');

    const session = sessionCookie(masterId);
    await ctx.addCookies([session]);
    const login = await ctx.request.get(origin + '/api/auth/session');
    assert.equal(login.status(), 200);
    const identity = await login.json();
    assert.equal(identity.portal, 'management');
    assert.equal(identity.platformMaster, true);
    // The Next management layout validates a genuine signed local Auth session and native fixture membership.
    // Browser-only legacy profile/details responses are controlled fixtures. No hosted credentials are used.
    await ctx.route('**/api/auth/profile?**', async (route) => {
      const request = route.request();
      const cookies = await request.headerValue('cookie');
      assert.ok(cookies?.includes(session.name + '='));
      return route.fulfill({
        json: {
          id: '7',
          name: 'Synthetic Manager',
          username: 'synthetic',
          role: 'Admin',
          organizationId: '30000000-0000-4000-8000-000000000001',
        },
      });
    });
    let mode = 'partial';
    const fixtureRow = {
      id: 82,
      full_name: 'Synthetic Test Agent',
      created_at: '2026-11-23T10:00:00Z',
      status: 'Pending',
      team_leader: 'Synthetic Manager',
    };
    await ctx.route(
      /http:\/\/127\.0\.0\.1:\d+\/rest\/v1\/(agent_list|remote_staff_list|staff_list)\?/,
      async (route) => {
        const req = route.request(),
          table = new URL(req.url()).pathname.split('/').at(-1);
        const headers = {
          'access-control-allow-origin': origin,
          'access-control-allow-methods': 'GET, OPTIONS',
          'access-control-allow-headers': '*',
          'access-control-expose-headers': '*',
        };
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        assert.equal(req.method(), 'GET');
        if (table === 'staff_list' || table === 'remote_staff_list')
          return route.fulfill({ headers, json: [] });
        if (mode === 'partial')
          return route.fulfill({
            status: 400,
            headers,
            json: { code: '42703', message: 'Synthetic deployment lacks the required columns' },
          });
        return route.fulfill({ headers, json: mode === 'record' ? [fixtureRow] : [] });
      },
    );
    await page.goto(origin + paths.applications);
    await page.getByText('Agent application details are unavailable.').first().waitFor();
    mode = 'empty';
    await page.getByRole('button', { name: /Refresh/ }).click();
    await page.getByText('No matching applications are visible to your account.').first().waitFor();
    pass(
      'The signed Agent Applications page distinguishes missing columns from a successful scoped empty response',
    );
    mode = 'record';
    await page.getByRole('button', { name: /Refresh/ }).click();
    await page
      .getByRole('button', { name: /View Details/ })
      .first()
      .click();
    await page
      .getByText('Agent approval is pending verification of the agency and assigned manager.')
      .waitFor();
    assert.equal(await page.getByRole('button', { name: /Approve Agent/ }).count(), 0);
    pass(
      'A synthetic Pending application opens read-only with no unverified assignment or approval control',
    );
    await page.goto(origin + paths.team);
    await page.getByText('No matching team members are visible to your account.').waitFor();
    mode = 'partial';
    await page.getByRole('button', { name: /Official Agent/ }).click();
    await page.getByText('Team records are unavailable.').waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    if (evidence) {
      await mkdir(evidence, { recursive: true });
      await page.screenshot({ path: join(evidence, 'mobile-agent-roster.png'), animations: 'disabled' });
    }
    pass(
      'Signed My Team shows scoped remote empty and Agent source unavailable; its mobile status fits 390px',
    );
    assert.deepEqual(writes, []);
    pass('The browser made zero file uploads, Agent mutations or document requests that write data');
  },
);
assert.equal((await readFile('.next/BUILD_ID', 'utf8')).trim(), buildId);
if (evidence)
  await writeFile(
    join(evidence, 'result.json'),
    JSON.stringify(
      {
        build: buildId,
        checks,
        scope:
          'Public guest + signed synthetic Admin on the same production build, loopback-only browser and controlled legacy responses',
      },
      null,
      2,
    ) + '\n',
  );

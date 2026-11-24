// Actual loopback HTTP and Chromium on a disposable exact-source archive.
// The one-minute grant intentionally expires on the server clock.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const origin = 'http://127.0.0.1:3000',
  endpoint = '/api/medical/operations',
  marketing = '/api/medical/marketing';
assert.match(realpathSync(process.cwd()), /\/pl-s29-[^/]+\/browser-tree$/);
const output = process.env.MEDICAL_BROWSER_EVIDENCE;
if (output) mkdirSync(output, { recursive: true });
const receipt = { synthetic: true, checks: [], layouts: [] };
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const record = (message) => {
  receipt.checks.push(message);
  console.log('PASS ' + message);
};
const locations = {
  today: '/medical/operations',
  orders: '/medical/operations/orders',
  review: '/medical/operations/review',
  exceptions: '/medical/operations/exceptions',
  finance: '/medical/operations/finance',
  complaints: '/medical/operations/complaints',
  partners: '/medical/operations/partners',
  marketing: '/medical/operations/marketing',
  automation: '/medical/operations/automation',
  audit: '/medical/operations/audit',
  executive: '/admin/medical',
  configuration: '/admin/medical/configuration',
};
async function page(browser) {
  const c = await browser.newContext({ locale: 'bn-BD', viewport: { width: 390, height: 844 } });
  await c.route(/^(?:https?|wss?):\/\/(?!127\.0\.0\.1:3000(?:\/|$))/, (request) => request.abort());
  await c.routeWebSocket(/webpack-hmr/, (s) => s.onMessage(() => {}));
  const p = await c.newPage();
  p.setDefaultTimeout(22000);
  return p;
}
async function request(p, target, input, expected = 200) {
  const read = typeof input === 'string',
    url = origin + target + (read ? '?view=' + input : '');
  const response = await p.request.fetch(url, {
    method: read ? 'GET' : 'POST',
    headers: { Origin: origin, 'Sec-Fetch-Site': 'same-origin' },
    ...(read ? {} : { data: input }),
  });
  const result = await response.json();
  assert.equal(
    response.status(),
    expected,
    `${target} ${read ? input : (input.view ?? input.action)} ${result.error ?? ''}`,
  );
  assert.match(response.headers()['cache-control'] ?? '', /no-store/i);
  return result;
}
const ops = (p, input, status) => request(p, endpoint, input, status);
const command = (p, view, action, args = {}, status) =>
  ops(p, { view, command: { action, key: randomUUID(), ...args } }, status);
const comm = (p, action, args = {}) =>
  request(p, marketing, {
    section: 'complaints',
    command: { action, idempotencyKey: randomUUID(), ...args },
  });
function invite(script, role) {
  return execFileSync(
    process.execPath,
    [
      '--disable-warning=ExperimentalWarning',
      '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
      'src/lib/medical/' + script + '-session-invite.mjs',
      role,
    ],
    { encoding: 'utf8' },
  ).trim();
}
async function ready(p) {
  await button(p, 'হালনাগাদ দেখুন').waitFor();
  await p.waitForFunction(() =>
    [...document.querySelectorAll('main button')].some(
      (b) => b.textContent === 'হালনাগাদ দেখুন' && !b.disabled,
    ),
  );
}
async function click(p, control, status = 200) {
  await p.bringToFront();
  await ready(p);
  const [response] = await Promise.all([
    p.waitForResponse((r) => r.url() === origin + endpoint && r.request().method() === 'POST'),
    control.press('Enter'),
  ]);
  if (response.status() !== status) {
    const detail = await response.json().catch(() => ({}));
    assert.equal(response.status(), status, detail.error ?? 'POST');
  }
  await ready(p);
}
async function enter(p, role) {
  await p.goto(origin + locations[role === 'master' ? 'executive' : 'today']);
  await p.getByLabel('ব্যবস্থাপনার একবারের কোড').fill(invite('operations', role));
  await click(p, button(p, 'লোকাল ব্যবস্থাপনায় প্রবেশ করুন'));
  await button(p, 'লোকাল সেশন শেষ করুন').waitFor();
  assert.equal((await ops(p, 'session')).role, role);
}
async function go(p, view) {
  await p.bringToFront();
  const loaded = p.waitForResponse(
    (r) => r.url() === origin + endpoint + '?view=' + view && r.status() === 200,
  );
  await p.goto(origin + locations[view]);
  await loaded;
  await ready(p);
}
const caseCard = (p, id) =>
  p
    .locator('main li')
    .filter({ has: p.locator('small').filter({ hasText: id }) })
    .first();
async function layouts(p, view) {
  for (const width of [320, 390, 768, 1280]) {
    await p.setViewportSize({ width, height: 844 });
    const result = await p.evaluate(() => ({
      lang: document.querySelector('main')?.lang,
      width: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
      unlabelled: [...document.querySelectorAll('main input,main select,main textarea')].filter(
        (el) => el.offsetWidth && !el.labels?.length,
      ).length,
    }));
    assert.equal(result.lang, 'bn');
    assert.ok(result.scroll <= result.width, `${view} overflows ${width} (${result.scroll})`);
    assert.equal(result.unlabelled, 0, view);
    receipt.layouts.push({ view, width });
  }
  await p.setViewportSize({ width: 390, height: 844 });
  if (output && ['exceptions', 'executive', 'configuration'].includes(view))
    await p.screenshot({ path: join(output, view + '.png'), fullPage: true, animations: 'disabled' });
}
async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_EXECUTABLE,
    headless: true,
    args: ['--disable-background-networking'],
  });
  try {
    const manager = await page(browser),
      master = await page(browser),
      backup = await page(browser),
      guest = await page(browser);
    await ops(guest, 'today', 401);
    const old = await guest.request.get(origin + '/admin', { maxRedirects: 0 });
    assert.equal(old.status(), 307);
    assert.equal(new URL(old.headers().location, origin).pathname, '/login');
    await enter(manager, 'manager');
    await enter(master, 'master');
    await enter(backup, 'backup');
    await ops(manager, 'executive', 403);
    await ops(backup, 'exceptions', 403);
    record('Guest Admin redirects to login, Manager and unactivated backup cannot access executive data');

    await go(manager, 'exceptions');
    await click(manager, button(manager, 'রুটিন পুনঃচেষ্টার নমুনা'));
    await click(manager, button(manager, 'বরাদ্দ ব্যর্থতার নমুনা'));
    await click(manager, button(manager, 'বরাদ্দ ব্যর্থতার নমুনা'));
    let view = (await ops(manager, 'exceptions')).workspace;
    assert.ok(view.exceptions.some((e) => e.level === 1 && e.state === 'auto_resolved' && e.resolutionRef));
    const assignments = view.exceptions.filter((e) => e.category === 'assignment' && e.level === 2);
    assert.equal(assignments.length, 1);
    const assignment = assignments[0];
    await click(manager, button(caseCard(manager, assignment.id), 'দায়িত্ব নিন'));
    await click(manager, button(caseCard(manager, assignment.id), 'উৎস যাচাই করে সমাধান রেকর্ড করুন'), 409);
    await click(manager, button(manager, 'উৎসে সমাধানের নমুনা'));
    await click(manager, button(caseCard(manager, assignment.id), 'উৎস যাচাই করে সমাধান রেকর্ড করুন'));
    const resolved = (await ops(manager, 'exceptions')).workspace.exceptions.find(
      (e) => e.id === assignment.id,
    );
    assert.equal(resolved.state, 'resolved');
    assert.ok(resolved.resolutionRef);
    assert.notEqual(resolved.resolutionRef, assignment.evidenceRef);
    record('Automatic and Manager closure, duplicate suppression and current evidence requirement');

    await click(manager, button(manager, 'জরুরি নিরাপত্তার নমুনা'));
    await click(manager, button(manager, 'জরুরি আর্থিক ব্যতিক্রমের নমুনা'));
    view = (await ops(manager, 'exceptions')).workspace;
    assert.equal(view.criticalCount, 2);
    assert.ok(view.exceptions.every((e) => e.level !== 3));
    assert.ok(view.notifications.every((n) => n.level !== 3));
    const owner = (await ops(master, 'executive')).workspace;
    assert.equal(owner.exceptions.filter((e) => e.level === 3).length, 2);
    assert.equal(owner.notifications.filter((n) => n.level === 3).length, 2);
    for (const note of owner.notifications.filter((n) => n.level === 3))
      assert.equal(note.path, '/admin/medical');
    await go(master, 'exceptions');
    const security = owner.exceptions.find((e) => e.category === 'security');
    await click(master, button(caseCard(master, security.id), 'দায়িত্ব নিন'));
    await command(manager, 'exceptions', 'claim', { id: security.id }, 403);
    assert.ok(!JSON.stringify((await ops(manager, 'audit')).workspace).includes(security.id));
    record('Manager critical count preserves private Owner details, alerts and case audit');

    await go(manager, 'automation');
    await click(manager, button(manager, 'ব্যর্থ worker-এর নমুনা'));
    await go(master, 'configuration');
    const nomination = (await ops(backup, 'session')).nomination;
    assert.ok(nomination);
    const delegation = master.locator('form').filter({ has: button(master, 'লোকাল ব্যাকআপের অনুমতি দিন') });
    await delegation.getByLabel('ব্যাকআপ রেফারেন্স').selectOption(nomination);
    await delegation.locator('select[name="scope"]').selectOption('exceptions');
    await delegation.getByLabel('মেয়াদ (মিনিট)').fill('1');
    await delegation.getByLabel('কারণ কোড').fill('manager_absence');
    await click(master, button(delegation, 'লোকাল ব্যাকআপের অনুমতি দিন'));
    const grant = (await ops(master, 'configuration')).workspace.grants.find(
      (g) => g.nomination === nomination && g.state === 'active',
    );
    assert.equal(Date.parse(grant.endsAt) - Date.parse(grant.startsAt), 60000);
    await go(backup, 'exceptions');
    const backupView = await ops(backup, 'exceptions');
    assert.equal(backupView.report, null);
    assert.equal(backupView.workspace.audit.length, 0);
    assert.equal(backupView.workspace.notifications.length, 0);
    assert.ok(backupView.workspace.exceptions.every((e) => e.level === 2));
    const job = backupView.workspace.exceptions.find((e) => e.category === 'communication');
    assert.ok(job);
    await click(backup, button(caseCard(backup, job.id), 'দায়িত্ব নিন'));
    await ops(backup, 'finance', 403);
    await ops(backup, 'configuration', 403);
    await command(backup, 'exceptions', 'escalate', { id: job.id }, 403);
    await command(manager, 'exceptions', 'claim', { id: job.id }, 409);
    record('One-minute exception-only backup grant and active assignment isolation');

    const policyForm = master.locator('form').filter({ has: button(master, 'নীতির প্রস্তাব রাখুন') });
    await policyForm.getByLabel('নীতির ধরন').selectOption('deadline_minutes');
    await policyForm.getByLabel('প্রস্তাবিত মান').fill('30');
    await policyForm.getByLabel('কারণ কোড').fill('operational_review');
    await click(master, button(policyForm, 'নীতির প্রস্তাব রাখুন'));
    const proposal = (await ops(master, 'configuration')).workspace.policies.find(
      (p) => p.kind === 'deadline_minutes',
    );
    assert.equal(proposal.version, 1);
    assert.equal(proposal.state, 'proposed');
    assert.equal(proposal.effectiveAt, null);
    await command(
      manager,
      'configuration',
      'policy',
      { kind: 'deadline_minutes', expectedVersion: 1, reason: 'operational_review', value: 60 },
      403,
    );
    record('Master proposal stays versioned and inactive; Manager cannot change policy');

    await request(manager, marketing, { action: 'start', code: invite('marketing', 'manager') });
    const seeded = await comm(manager, 'simulate_inbound', { scenario: 'complaint' });
    const complaint = seeded.result.complaints[0];
    assert.ok(complaint);
    await go(manager, 'exceptions');
    await click(manager, button(manager, 'উৎসের বর্তমান প্রমাণ মিলিয়ে নিন'));
    const exception = (await ops(manager, 'exceptions')).workspace.exceptions.find(
      (e) => e.category === 'complaint',
    );
    assert.ok(exception);
    await click(manager, button(caseCard(manager, exception.id), 'দায়িত্ব নিন'));
    await comm(manager, 'complaint', { id: complaint.id, decision: 'claim' });
    await comm(manager, 'complaint', { id: complaint.id, decision: 'answer' });
    await click(manager, button(caseCard(manager, exception.id), 'উৎস যাচাই করে সমাধান রেকর্ড করুন'), 409);
    await comm(manager, 'simulate_inbound', { scenario: 'customer_confirmed', id: complaint.id });
    await click(manager, button(caseCard(manager, exception.id), 'উৎস যাচাই করে সমাধান রেকর্ড করুন'));
    assert.equal(
      (await ops(manager, 'exceptions')).workspace.exceptions.find((e) => e.id === exception.id).state,
      'resolved',
    );
    record('Linked Sprint 28 complaint remains unresolved before authenticated fixture confirmation');

    for (const viewName of Object.keys(locations)) {
      const p = ['executive', 'configuration'].includes(viewName) ? master : manager;
      await go(p, viewName);
      await layouts(p, viewName);
    }
    const exec = (await ops(master, 'executive')).report;
    assert.ok(exec.finance.length && exec.marketing.length);
    assert.ok([...exec.metrics, ...exec.finance, ...exec.marketing].some((m) => m.value === null));
    assert.deepEqual(exec.targets, { routineAutomation: 0.9, customerSatisfaction: 0.95 });
    record('Twelve Bengali views at four widths, financial oversight and missing evidence');

    const remaining = Date.parse(grant.endsAt) - Date.now() + 120;
    if (remaining > 0) {
      assert.ok(remaining <= 60200);
      await delay(remaining);
    }
    await ops(backup, 'exceptions', 403);
    assert.equal((await ops(backup, 'session')).scope, null);
    await go(manager, 'exceptions');
    await click(manager, button(caseCard(manager, job.id), 'মেয়াদোত্তীর্ণ দায়িত্ব পুনরায় নিন'));
    const recovered = (await ops(manager, 'exceptions')).workspace.exceptions.find((e) => e.id === job.id);
    assert.equal(recovered.assignee, 'self');
    assert.ok(recovered.history.some((h) => h.action === 'exception.temporary_claim_recovered'));
    await click(manager, button(caseCard(manager, job.id), 'Owner-এর কাছে এসকেলেট করুন'));
    assert.equal((await ops(manager, 'exceptions')).workspace.criticalCount, 3);
    assert.ok(
      (await ops(master, 'executive')).workspace.exceptions.some((e) => e.id === job.id && e.level === 3),
    );
    record('Actual backup expiration, audited primary recovery and Owner escalation');
    await click(manager, button(manager, 'লোকাল সেশন শেষ করুন'));
    await ops(manager, 'today', 401);
    record('Sign-out revokes operational reads');
    if (output)
      writeFileSync(join(output, 'operations-browser.json'), JSON.stringify(receipt, null, 2) + '\n');
  } finally {
    await browser.close();
  }
}
await main();

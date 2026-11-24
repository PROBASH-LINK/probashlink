// Exercise the local Medical extension of the existing Marketing Dashboard.
// Start an exact source archive with its own /tmp-backed fixture database.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const origin = 'http://127.0.0.1:3000';
const root = '/marketing-dashboard/medical';
const endpoint = origin + '/api/medical/marketing';
const output = process.env.MEDICAL_BROWSER_EVIDENCE;
assert.match(realpathSync(process.cwd()), /\/pl-s28-[^/]+\/browser-tree$/);
if (output) mkdirSync(output, { recursive: true });
const evidence = { synthetic: true, origin, checks: [], layouts: [] };
const names = {
  overview: 'সারসংক্ষেপ',
  'customer-campaigns': 'গ্রাহক ক্যাম্পেইন',
  'partner-campaigns': 'পার্টনার নিয়োগ',
  campaigns: 'ক্যাম্পেইন খসড়া ও অনুমোদন',
  content: 'কনটেন্ট লাইব্রেরি',
  leads: 'লিড ব্যবস্থাপনা',
  geography: 'এলাকার চাহিদা ও কভারেজ',
  budget: 'বাজেট পরিকল্পনা',
  analytics: 'মার্কেটিং বিশ্লেষণ',
  routing: 'AI কথোপকথন রাউটিং',
  automation: 'Official WhatsApp অটোমেশন',
  complaints: 'অভিযোগ ও এসকেলেশন',
};
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const record = (name) => {
  evidence.checks.push(name);
  console.log('PASS ' + name);
};

async function newPage(browser) {
  const context = await browser.newContext({ locale: 'bn-BD', viewport: { width: 390, height: 844 } });
  await context.route(/^(?:https?|wss?):\/\/(?!127\.0\.0\.1:3000(?:\/|$))/, (r) => r.abort());
  await context.routeWebSocket(/webpack-hmr/, (socket) => socket.onMessage(() => {}));
  const page = await context.newPage();
  page.setDefaultTimeout(22000);
  return page;
}
async function api(page, request, expected = 200) {
  const isGet = typeof request === 'string';
  const response = await page.request.fetch(endpoint + (isGet ? '?view=' + request : ''), {
    method: isGet ? 'GET' : 'POST',
    headers: { Origin: origin, 'Sec-Fetch-Site': 'same-origin' },
    ...(isGet ? {} : { data: request }),
  });
  const body = await response.json();
  assert.equal(
    response.status(),
    expected,
    (isGet ? request : (request.section ?? request.action)) + ' ' + (body.error ?? ''),
  );
  assert.match(response.headers()['cache-control'] ?? '', /no-store/i);
  return body;
}
function viewResponse(page, section) {
  return page.waitForResponse(
    (r) => r.url() === endpoint + '?view=' + section && r.request().method() === 'GET' && r.status() === 200,
  );
}
async function submit(page, section, control) {
  await page.bringToFront();
  const posted = page.waitForResponse((r) => r.url() === endpoint && r.request().method() === 'POST');
  // The component deliberately refreshes protected data after every accepted operation.
  const [response] = await Promise.all([posted, control.press('Enter')]);
  const payload = await response.json();
  assert.equal(response.status(), 200, section + ' ' + (payload.error ?? ''));
  await button(page, 'হালনাগাদ দেখুন').waitFor();
  await page.waitForFunction(() => !document.querySelector('main section header button')?.disabled);
  return payload;
}
async function enter(page, role) {
  await page.goto(origin + root);
  const invitation = execFileSync(
    process.execPath,
    [
      '--disable-warning=ExperimentalWarning',
      '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
      'src/lib/medical/marketing-session-invite.mjs',
      role,
    ],
    { encoding: 'utf8' },
  ).trim();
  await page.getByLabel('মেডিকেল মার্কেটিংয়ের একবারের কোড').fill(invitation);
  await submit(page, 'sign in', button(page, 'লোকাল সেশনে প্রবেশ করুন'));
  await button(page, 'সেশন শেষ করুন').waitFor();
  const data = await api(page, 'session');
  assert.equal(data.role, role);
}
async function nav(page, section) {
  await page.bringToFront();
  const link = page.getByRole('navigation').getByRole('link', { name: names[section], exact: true });
  if ((await link.getAttribute('aria-current')) !== 'page') {
    const response = viewResponse(page, section);
    await link.press('Enter');
    await response;
  }
  await page.getByRole('heading', { name: names[section], level: 2, exact: true }).waitFor();
  await button(page, 'সেশন শেষ করুন').waitFor();
}
async function layout(page, section) {
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const result = await page.evaluate(() => ({
      lang: document.querySelector('main')?.lang,
      scroll: document.documentElement.scrollWidth,
      width: document.documentElement.clientWidth,
      unlabelled: [...document.querySelectorAll('main input,main select,main textarea')].filter(
        (e) => e.offsetWidth && !e.labels?.length,
      ).length,
    }));
    assert.equal(result.lang, 'bn');
    assert.ok(result.scroll <= result.width, `${section} overflow at ${width}: ${result.scroll}`);
    assert.equal(result.unlabelled, 0, section);
    evidence.layouts.push({ section, width });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  if (output && ['campaigns', 'automation', 'complaints'].includes(section))
    await page.screenshot({ path: join(output, section + '.png'), fullPage: true, animations: 'disabled' });
}
async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_EXECUTABLE,
    headless: true,
    args: ['--disable-background-networking'],
  });
  try {
    const writer = await newPage(browser),
      manager = await newPage(browser),
      guest = await newPage(browser);
    await api(guest, 'campaigns', 401);
    const legacy = await guest.request.get(origin + '/marketing-dashboard', { maxRedirects: 0 });
    if (legacy.status() === 307) assert.equal(new URL(legacy.headers().location, origin).pathname, '/login');
    else if (legacy.status() === 200)
      assert.match(await legacy.text(), /এখন মার্কেটিং অ্যাক্সেস যাচাই করা যাচ্ছে না/);
    else assert.ok([403, 404].includes(legacy.status()));
    evidence.legacyAnonymousStatus = legacy.status();
    record('Anonymous Medical access denied and existing Marketing access preserved');

    await enter(writer, 'marketing');
    await enter(manager, 'manager');
    for (const [section, amount] of [
      ['customer-campaigns', '700'],
      ['partner-campaigns', '300'],
    ]) {
      await nav(writer, section);
      await writer.getByLabel('প্রস্তাবিত বাজেট (BDT)', { exact: true }).fill(amount);
      await submit(writer, section, button(writer, 'ক্যাম্পেইন খসড়া তৈরি করুন'));
      const item = writer
        .locator('main section li')
        .filter({ has: writer.getByRole('link', { name: 'ল্যান্ডিং পেজ' }) });
      assert.equal(await item.count(), 1);
      assert.equal(await item.getByText('খসড়া', { exact: true }).count(), 1);
      assert.equal(await button(item, 'খসড়া অনুমোদন করুন').count(), 0);
    }
    await nav(manager, 'campaigns');
    const list = manager.locator('main section li');
    const campaign = list.filter({ hasText: 'গ্রাহক · Facebook' }),
      partner = list.filter({ hasText: 'পার্টনার · Facebook' });
    await submit(manager, 'campaigns', button(campaign, 'খসড়া অনুমোদন করুন'));
    await campaign.getByText('অনুমোদিত খসড়া', { exact: true }).waitFor();
    await partner.getByText('খসড়া', { exact: true }).waitFor();
    const drafts = (await api(manager, 'campaigns')).workspace.campaigns;
    assert.equal(drafts.length, 2);
    const approved = drafts.find((d) => d.stream === 'customer' && d.status === 'approved');
    assert.ok(approved);
    assert.ok(drafts.every((d) => d.publication === 'draft_only'));
    record('Separate customer and partner drafts with independent review and no publication');

    await nav(writer, 'leads');
    await writer.getByLabel('নমুনা যোগাযোগ রেফারেন্স').selectOption('DEMO-CONTACT-A');
    await writer.getByLabel('ক্যাম্পেইন রেফারেন্স').selectOption(approved.id);
    await submit(writer, 'leads', button(writer, 'লিড সংরক্ষণ করুন'));
    const lead = (await api(writer, 'leads')).workspace.leads[0];
    assert.equal(lead.campaignId, approved.id);
    assert.equal(lead.conversion, 'inquiry');
    assert.equal(lead.followUpEligible, false);
    await nav(writer, 'budget');
    await writer.getByLabel('মোট বাজেট (BDT)').fill('1000');
    await writer.getByLabel('গ্রাহক বরাদ্দ (%)').fill('80');
    await submit(writer, 'budget', button(writer, 'বাজেট প্রস্তাব করুন'));
    let budget = (await api(manager, 'budget')).workspace.budget;
    assert.equal(budget.customerPercent, 90);
    await nav(manager, 'budget');
    await submit(manager, 'budget', button(manager, 'খসড়া অনুমোদন করুন'));
    budget = (await api(manager, 'budget')).workspace.budget;
    assert.equal(budget.customerPercent, 80);
    assert.equal(budget.partnerMinor, 20000);
    record('Attributed inquiry, unconsented follow-up held and independent budget planning');

    await nav(writer, 'routing');
    await writer.getByLabel('লোকাল নমুনা প্রশ্ন').fill('আমার রসিদ কীভাবে দেখব?');
    await submit(writer, 'routing', button(writer, 'প্রশ্নের রাউটিং পরীক্ষা করুন'));
    await writer.getByRole('heading', { name: 'পেমেন্ট ও রসিদ' }).waitFor();
    assert.equal(
      await writer.getByRole('link', { name: 'নিরাপদ পোর্টাল' }).getAttribute('href'),
      '/medical/finance/customer',
    );
    await writer.getByLabel('লোকাল নমুনা প্রশ্ন').fill('মানব প্রতিনিধির সঙ্গে কথা বলতে চাই');
    await submit(writer, 'routing', button(writer, 'প্রশ্নের রাউটিং পরীক্ষা করুন'));
    await writer.getByRole('heading', { name: 'মানব সহায়তা' }).waitFor();
    record('Safe private-topic routing to authenticated portal and human escalation');

    await nav(manager, 'automation');
    await submit(manager, 'automation', button(manager, 'সেবা সম্মতির নমুনা'));
    await submit(manager, 'automation', button(manager, 'জিজ্ঞাসার ঘটনা রাখুন'));
    await submit(manager, 'automation', button(manager, 'জিজ্ঞাসার ঘটনা রাখুন'));
    let comm = (await api(manager, 'automation')).workspace;
    assert.equal(comm.events.filter((e) => e.event === 'customer_inquiry').length, 1);
    assert.equal(comm.consent.service, true);
    assert.equal(comm.counts.queued, 1);
    await submit(manager, 'automation', button(manager, 'নমুনা worker চালান'));
    await submit(manager, 'automation', button(manager, 'নমুনা ডেলিভারি'));
    await submit(manager, 'automation', button(manager, 'নমুনা পড়া হয়েছে'));
    await submit(manager, 'automation', button(manager, 'প্রচার সম্মতির নমুনা'));
    await submit(manager, 'automation', button(manager, 'ফলো-আপ ঘটনা রাখুন'));
    await submit(manager, 'automation', button(manager, 'Opt-out নমুনা'));
    comm = (await api(manager, 'automation')).workspace;
    assert.equal(comm.counts.read, 1);
    assert.equal(comm.consent.optedOut, true);
    assert.ok(comm.events.some((e) => e.event === 'customer_followup' && e.status === 'held'));
    assert.equal((await api(writer, 'automation')).workspace.events.length, 0);
    await api(
      writer,
      {
        section: 'automation',
        command: { action: 'process', outcome: 'accepted', idempotencyKey: randomUUID() },
      },
      403,
    );
    record('Opt-in, duplicate prevention, simulated delivery and opt-out verified across two roles');

    await nav(manager, 'complaints');
    await submit(manager, 'complaints', button(manager, 'জরুরি অভিযোগের নমুনা'));
    let complaint = (await api(manager, 'complaints')).workspace;
    assert.equal(complaint.complaints[0].state, 'open');
    assert.ok(complaint.alerts.some((a) => a.kind === 'owner_attention'));
    await submit(manager, 'complaints', button(manager, 'দায়িত্ব নিন'));
    await submit(manager, 'complaints', button(manager, 'এসকেলেট করুন'));
    await submit(manager, 'complaints', button(manager, 'সমাধানের তথ্য নথিভুক্ত করুন'));
    complaint = (await api(manager, 'complaints')).workspace;
    assert.equal(complaint.complaints[0].state, 'awaiting_customer');
    await submit(manager, 'complaints', button(manager, 'নমুনা গ্রাহক নিশ্চিতকরণ'));
    assert.equal((await api(manager, 'complaints')).workspace.complaints[0].state, 'closed');
    assert.equal((await api(writer, 'complaints', 403)).error, 'forbidden');
    record('Critical complaint, owner alert, human escalation and verified customer confirmation');

    for (const section of Object.keys(names)) {
      await nav(manager, section);
      await layout(manager, section);
    }
    const analytics = (await api(manager, 'analytics')).workspace.analytics;
    assert.equal(analytics.impressions, null);
    assert.equal(analytics.spendMinor, null);
    assert.equal(analytics.returnOnAdSpend, null);
    record('All twelve Bengali views fit four widths and unknown ad metrics remain unset');
    await submit(manager, 'sign out', button(manager, 'সেশন শেষ করুন'));
    await api(manager, 'campaigns', 401);
    record('Explicit sign-out revokes the local session');
    if (output)
      writeFileSync(join(output, 'marketing-browser.json'), JSON.stringify(evidence, null, 2) + '\n');
  } finally {
    await browser.close();
  }
}
await run();

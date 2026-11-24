// Requires playwright-core (NODE_PATH) and CHROME_EXECUTABLE, and an isolated
// /tmp/pl-s24-*/browser-tree checkout served at 127.0.0.1:3000 with TMPDIR=/tmp.
// The test shifts a synthetic offer deadline in that checkout's disposable DB.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const dir = process.env.MEDICAL_BROWSER_EVIDENCE;
if (dir) mkdirSync(dir, { recursive: true });
async function newContext(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'bn-BD' });
  await context.route(/^(https?|wss?):\/\/(?!127\.0\.0\.1:3000(?:\/|$))/, (route) => route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(14000);
  return page;
}
async function layout(page, label, widths = [320, 375, 390, 768]) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    const value = await page.evaluate(() => {
      const main = document.querySelector('main[lang="bn"]');
      return {
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
        lang: main?.lang,
        fields: [...main.querySelectorAll('input:not([type=hidden]),select,textarea')]
          .filter(
            (el) =>
              el.offsetWidth &&
              !el.labels?.length &&
              !el.getAttribute('aria-label') &&
              !el.getAttribute('aria-labelledby'),
          )
          .map((el) => el.tagName),
        controls: [...main.querySelectorAll('button,select,summary')]
          .filter((el) => el.offsetWidth && el.getBoundingClientRect().height < 24)
          .map((el) => el.textContent.trim().slice(0, 35)),
      };
    });
    assert.equal(value.lang, 'bn');
    assert.ok(value.scroll <= value.width, label + ': ' + JSON.stringify(value));
    assert.deepEqual(value.fields, [], label);
    assert.deepEqual(value.controls, [], label + ' small controls ' + width);
    console.log(label, width, 'fits, named controls, targets >=24px');
  }
  await page.setViewportSize({ width: 390, height: 844 });
}
const screenshot = (p, label) =>
  dir && p.screenshot({ path: dir + '/' + label + '.png', fullPage: true, animations: 'disabled' });
function start() {
  return chromium.launch({
    executablePath: process.env.CHROME_EXECUTABLE,
    headless: true,
    args: ['--disable-background-networking'],
  });
}
const origin = 'http://127.0.0.1:3000';
const Manager = '/medical/partners/manager';
const main = (p) => p.locator('main[lang="bn"]');
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const postcode = ['Dhaka', 'Dhaka', 'সাভার'];
async function request(p, api, queryOrBody, expected = 200) {
  const r = await p.evaluate(
    async ({ api, value }) => {
      const read = typeof value === 'string';
      const res = await fetch(
        '/api/medical/' + api + (read ? '?view=' + value : ''),
        read
          ? {}
          : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) },
      );
      return { status: res.status, data: await res.json().catch(() => null) };
    },
    { api, value: queryOrBody },
  );
  assert.equal(
    r.status,
    expected,
    api + ' ' + (queryOrBody.action ?? queryOrBody) + ' ' + JSON.stringify(r.data?.error),
  );
  return r.data;
}
function mutate(p, api, action, values = {}, status = 200) {
  return request(p, api, { action, idempotencyKey: randomUUID(), ...values }, status);
}
async function waitForRow(m, order, fn) {
  for (let i = 0; i < 45; i++) {
    const rows = (await request(m, 'assignment', 'manager')).assignments;
    const row = rows.find((x) => x.orderId === order);
    if (row && fn(row)) return row;
    await pause(500);
  }
  throw Error('Assignment did not reach expected state for fixture ' + order);
}
async function run() {
  const root = realpathSync(process.cwd());
  assert.match(root, /\/pl-s24-[^/]+\/browser-tree$/, 'Use disposable browser-tree only');
  const browser = await start();
  try {
    const m = await newContext(browser);
    await m.goto(origin + Manager);
    const code = execFileSync(
      'node',
      [
        '--disable-warning=ExperimentalWarning',
        '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
        'src/lib/medical/partner-session-invite.mjs',
      ],
      { encoding: 'utf8' },
    ).trim();
    await request(m, 'partner', { action: 'manager', code });
    await request(m, 'partner', { action: 'assignment_access' });
    const makePartner = async ([division, district, upazila]) => {
      const p = await newContext(browser);
      await p.goto(origin + '/medical/partners/dashboard');
      await request(p, 'partner', { action: 'start' });
      const { fixture } = await request(p, 'partner', 'profile');
      const caps = ['center_visit', 'document_collection'];
      const { profile } = await mutate(p, 'partner', 'submit', {
        input: {
          ...fixture,
          division,
          district,
          upazila,
          localArea: 'নমুনা সেবা এলাকা',
          coverageDistricts: [...new Set([district, 'Dhaka'])],
          documents: { license: true, photo: true },
          termsVersion: 'medical-partner-local-1',
          consent: true,
          requestedCapabilities: caps,
        },
      });
      const expire = new Date(Date.now() + 120 * 86_400_000).toISOString().slice(0, 10);
      let approved;
      for (const [action, reason, extra] of [
        ['begin_review', 'review_started'],
        ['verify_identity', 'fixture_identity_checked'],
        ['verify_license', 'fixture_license_checked', { expiresOn: expire }],
        ['verify_capabilities', 'fixture_service_evidence', { capabilities: caps, evidenceKinds: caps }],
        ['verify', 'verification_complete'],
        ['approve', 'operations_approved'],
      ]) {
        approved = (
          await mutate(m, 'partner', 'review', { id: profile.id, review: { action, reason, ...extra } })
        ).profile;
      }
      const set = (available) =>
        mutate(p, 'partner', 'availability', {
          id: profile.id,
          availability: { available, capacity: 1, opens: '00:00', closes: '24:00' },
        });
      await set(true);
      await request(p, 'partner', { action: 'assignment_access' });
      return { p, partnerId: approved.partnerId, set };
    };
    const supplied = [];
    for (const g of [
      postcode,
      ['Dhaka', 'Dhaka', 'ধামরাই'],
      ['Dhaka', 'Gazipur', 'গাজীপুর সদর'],
      ['Dhaka', 'Madaripur', 'মাদারীপুর সদর'],
      ['Mymensingh', 'Jamalpur', 'জামালপুর সদর'],
      ['Rangpur', 'Panchagarh', 'পঞ্চগড় সদর'],
    ]) {
      supplied.push(await makePartner(g));
    }
    const customers = await newContext(browser);
    await customers.goto(origin + '/medical/customer');
    await request(customers, 'customer', { action: 'start' });
    async function makeOrder() {
      return (
        await mutate(customers, 'customer', 'create', {
          input: {
            name: 'নমুনা গ্রাহক',
            mobile: '01000000000',
            division: 'ঢাকা',
            district: 'ঢাকা',
            locality: 'সাভার',
            service: 'center_visit',
            paymentChoice: 'pay_later',
            priceVersion: 'medical-local-1',
            termsAccepted: true,
          },
        })
      ).order;
    }
    const first = await makeOrder();
    let row = await waitForRow(m, first.id, (r) => r.stage === 1);
    assert.equal(row.partnerId, supplied[0].partnerId);
    await m.goto(origin + Manager + '/assignments');
    await main(m).getByText(first.id, { exact: true }).first().waitFor();
    await layout(m, 'manager');
    await main(m).getByText(first.id, { exact: true }).first().click();
    await main(m)
      .getByText(/ধাপ ১ ·/)
      .first()
      .waitFor();
    await screenshot(m, '01-upazila-and-ranked-candidates');
    const firstPartner = supplied[0].p;
    await firstPartner.reload();
    let card = main(firstPartner).locator('article').filter({ hasText: first.id });
    await card.getByRole('button', { name: 'অর্ডার নিশ্চিত করুন' }).waitFor();
    assert.equal(await card.getByText('যোগাযোগের নমুনা নম্বর', { exact: true }).count(), 0);
    await layout(firstPartner, 'partner-offer');
    await card.getByText('প্রস্তাবটি নিতে পারছি না').click();
    await card.getByRole('combobox', { name: /ফিরিয়ে দেওয়ার কারণ/ }).selectOption('unavailable');
    await card.getByRole('button', { name: 'কারণসহ ফিরিয়ে দিন' }).click();
    row = await waitForRow(m, first.id, (r) => r.stage === 2);
    const expired = row.offerId;
    assert.equal(row.partnerId, supplied[1].partnerId);
    assert.ok(row.history.some((h) => h.state === 'declined'));
    const file = join(
      '/tmp',
      'probashlink-medical-s22-' +
        process.getuid() +
        '-' +
        createHash('sha256').update(root).digest('hex').slice(0, 12),
      'partners.sqlite',
    );
    const db = new DatabaseSync(file);
    try {
      const result = db
        .prepare("update ma_offers set data=json_set(data,'$.confirmBy',?) where id=? and active=1")
        .run(new Date(Date.now() - 1000).toISOString(), expired);
      assert.equal(result.changes, 1);
    } finally {
      db.close();
    }
    // The timer, with no Manager/run request, must expire and replace the offer.
    row = await waitForRow(
      m,
      first.id,
      (r) => r.stage === 3 && r.history.some((h) => h.state === 'confirmation_expired'),
    );
    assert.equal(row.partnerId, supplied[2].partnerId);
    await mutate(
      supplied[1].p,
      'assignment',
      'respond',
      { offerId: expired, decision: 'confirm', reason: 'partner_confirmed' },
      409,
    );
    const staleRows = (await request(supplied[1].p, 'assignment', 'partner')).assignments;
    assert.equal(staleRows.find((o) => o.offerId === expired)?.contact, null);
    for (const stage of [3, 4, 5]) {
      assert.equal(row.stage, stage);
      await mutate(supplied[stage - 1].p, 'assignment', 'respond', {
        offerId: row.offerId,
        decision: 'decline',
        reason: 'unavailable',
      });
      row = await waitForRow(m, first.id, (r) =>
        stage === 5 ? r.state === 'manager_review_required' : r.stage === stage + 1,
      );
      if (stage === 4) {
        await m.reload();
        await main(m).getByText(first.id, { exact: true }).first().click();
        await main(m)
          .getByText(/ধাপ ৫ ·/)
          .first()
          .waitFor();
        await screenshot(m, '02-neighbor-expansion-and-expiry');
      }
    }
    for (const p of supplied.slice(0, 5)) await p.set(false);
    const nationwide = await makeOrder();
    row = await waitForRow(m, nationwide.id, (r) => r.stage === 6);
    assert.equal(row.partnerId, supplied[5].partnerId);
    assert.deepEqual(row.attemptedStages, [1, 2, 3, 4, 5, 6]);
    const rivals = await Promise.all([makeOrder(), makeOrder()]);
    for (const rival of rivals) {
      const conflict = await waitForRow(m, rival.id, (r) => r.state === 'manager_review_required');
      assert.equal(conflict.gap, 'capacity_gap');
    }
    await m.goto(origin + Manager + '/exceptions');
    await main(m).getByText(rivals[0].id, { exact: true }).first().click();
    await layout(m, 'exceptions');
    await screenshot(m, '03-capacity-and-exceptions');
    const lastPartner = supplied[5].p;
    await lastPartner.reload();
    card = main(lastPartner).locator('article').filter({ hasText: nationwide.id });
    await card.getByRole('button', { name: 'অর্ডার নিশ্চিত করুন' }).click();
    const confirmed = await waitForRow(m, nationwide.id, (r) => r.state === 'confirmed');
    const at = confirmed.history.findLast((h) => h.state === 'confirmed').at;
    assert.equal(Date.parse(confirmed.taskDueAt) - Date.parse(at), 86_400_000);
    await card.getByText('যোগাযোগের নমুনা নম্বর', { exact: true }).waitFor();
    await screenshot(lastPartner, '04-confirmed-document-task');
    await customers.goto(origin + '/medical/customer?view=orders');
    await main(customers).getByLabel('অর্ডার নির্বাচন করুন').selectOption(nationwide.id);
    await main(customers).getByText('পার্টনার নির্ধারিত হয়েছে', { exact: true }).waitFor();
    await layout(customers, 'customer');
    await screenshot(customers, '05-customer-progress');
    await card.getByRole('link', { name: 'নথি জমা দিন' }).waitFor();
    const legacy = await mutate(
      lastPartner,
      'assignment',
      'collect',
      {
        offerId: confirmed.offerId,
        kind: 'passport_scan',
      },
      400,
    );
    assert.equal(legacy.error, 'invalid_input');
    await supplied[5].set(false);
    const unserved = await makeOrder();
    const exception = await waitForRow(m, unserved.id, (r) => r.state === 'manager_review_required');
    assert.equal(exception.gap, 'coverage_gap');
    await m.reload();
    await main(m).getByText(unserved.id, { exact: true }).first().click();
    await screenshot(m, '06-no-eligible-partner');
    console.log(
      'PASS A–J: upazila/district, neighbor stages, sole nationwide, decline, live timer expiry, concurrent capacity, exception queue, revoked stale offer, confirmation and separate task deadline.',
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exit(1);
});

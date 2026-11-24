// Run only against the disposable IPv4 preview of a clean medical checkout.
// Provide synthetic JPG fixtures and a simulated Y4M video via MEDICAL_FIXTURE_DIR
// and MEDICAL_FAKE_CAMERA. The test never requests a physical camera.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { realpathSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright-core');
assert.ok(process.env.MEDICAL_FAKE_CAMERA && process.env.MEDICAL_FIXTURE_DIR, 'Synthetic fixtures required');
const dir = process.env.MEDICAL_BROWSER_EVIDENCE;
if (dir) mkdirSync(dir, { recursive: true });
async function newContext(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'bn-BD' });
  await context.route(/^(https?|wss?):\/\/(?!127\.0\.0\.1:3000(?:\/|$))/, (route) => route.abort());
  // Keep the exact archived preview stable while webpack disposes idle routes.
  await context.routeWebSocket(/webpack-hmr/, (socket) => socket.onMessage(() => {}));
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
    args: [
      '--disable-background-networking',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--use-file-for-fake-video-capture=' + process.env.MEDICAL_FAKE_CAMERA,
    ],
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
  assert.match(root, /\/pl-s25-[^/]+\/browser-tree$/, 'Use disposable browser-tree only');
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
    const p1 = await makePartner(postcode);
    const p2 = await makePartner(['Dhaka', 'Dhaka', 'ধামরাই']);
    const p = p1.p;
    const c = await newContext(browser);
    await c.goto(origin + '/medical/customer');
    await request(c, 'customer', { action: 'start' });
    const make = async () =>
      (
        await mutate(c, 'customer', 'create', {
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
    const order = await make();
    let row = await waitForRow(m, order.id, (r) => r.stage === 1);
    const of = row.offerId;
    await p.reload();
    const card = main(p).locator('article').filter({ hasText: order.id });
    await card.getByRole('button', { name: 'অর্ডার নিশ্চিত করুন' }).click();
    await waitForRow(m, order.id, (r) => r.state === 'confirmed');
    const partnerDocs = '/medical/partners/documents';
    const cameraDocs = partnerDocs + '/camera?offer=' + of;
    const managerDocs = Manager + '/documents';
    await p.goto(origin + partnerDocs + '?offer=' + of);
    const labels = [
      'পাসপোর্টের স্ক্যান কপি',
      'পাসপোর্ট সাইজের ছবি',
      'নির্দেশনা অনুসরণ করে ক্যামেরায় তোলা ছবি',
    ];
    const checkSlots = (page) => main(page).getByRole('region', { name: labels[0], exact: true }).waitFor();
    const slot = (page, index) => main(page).getByRole('region', { name: labels[index], exact: true });
    const b = (page, name) => main(page).getByRole('button', { name, exact: true });
    const receipt = (page) =>
      main(page).getByText('সার্ভারে বর্তমান নথির অবস্থা হালনাগাদ হয়েছে।', { exact: true });
    await checkSlots(p);
    await layout(p, 'partner-document-slots');
    await screenshot(p, '01-assigned-three-slots');
    const fixtureDir = process.env.MEDICAL_FIXTURE_DIR;
    const jpg = (name) => join(fixtureDir, name + '.jpg');
    async function upload(index, name, interrupt = false) {
      const s = slot(p, index),
        input = s.locator('input[type=file]');
      await input.setInputFiles(jpg(name));
      if (interrupt) {
        let aborted = false;
        const routeHandler = async (route) => {
          if (!aborted && route.request().headers()['content-type']?.startsWith('multipart/form-data')) {
            aborted = true;
            return route.abort('internetdisconnected');
          }
          return route.continue();
        };
        await p.route('**/api/medical/documents', routeHandler);
        await s.getByRole('button', { name: 'নির্বাচিত নথি জমা দিন' }).click();
        await s.getByRole('button', { name: 'আবার জমা দিন' }).waitFor();
        await p.unroute('**/api/medical/documents', routeHandler);
        await s.getByRole('button', { name: 'আবার জমা দিন' }).click();
        assert.ok(aborted);
      } else await s.getByRole('button', { name: 'নির্বাচিত নথি জমা দিন' }).click();
      await receipt(p).waitFor();
      await s
        .getByText(/যাচাইয়ের অপেক্ষায়/)
        .first()
        .waitFor();
    }
    await upload(0, 'passport-sample', true);
    await upload(1, 'photo-sample');
    const oldEndpoint = await mutate(p, 'assignment', 'collect', { offerId: of, kind: 'passport_scan' }, 400);
    assert.equal(oldEndpoint.error, 'invalid_input');
    const reviewerCode = execFileSync(
      'node',
      [
        '--disable-warning=ExperimentalWarning',
        '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
        'src/lib/medical/partner-session-invite.mjs',
        '--document-review',
      ],
      { encoding: 'utf8' },
    ).trim();
    await m.goto(origin + managerDocs);
    await main(m).getByLabel('নথি পর্যালোচকের একবারের কোড').fill(reviewerCode);
    await b(m, 'নথি পর্যালোচনায় প্রবেশ করুন').click();
    await checkSlots(m);
    const decisions = { verify: 'fixture_checks_completed', reject: 'wrong_document' };
    async function decide(index, decision, inspect = true) {
      const s = slot(m, index);
      if (inspect) await s.getByRole('button', { name: 'বর্তমান নথি দেখুন' }).click();
      await s.getByRole('combobox', { name: /পদক্ষেপ/ }).selectOption(decision);
      await s.getByRole('combobox', { name: /নথিভুক্ত কারণ/ }).selectOption(decisions[decision]);
      if (decision === 'verify')
        await s.getByLabel('বর্তমান নমুনা নথিটি খুলে প্রয়োজনীয় বিষয়গুলো মিলিয়েছি।').check();
      await s.getByRole('button', { name: 'সিদ্ধান্ত সংরক্ষণ করুন' }).click();
      await receipt(m).waitFor();
    }
    await decide(0, 'verify');
    await decide(1, 'reject', false);
    await m.goto(origin + managerDocs + '/exceptions');
    await slot(m, 1)
      .getByText(/গ্রহণ করা হয়নি/)
      .first()
      .waitFor();
    await layout(m, 'manager-exceptions');
    await screenshot(m, '02-manager-correction-exception');
    await p.reload();
    await slot(p, 1)
      .getByText(/গ্রহণ করা হয়নি/)
      .first()
      .waitFor();
    assert.equal(await slot(p, 0).locator('input[type=file]').count(), 0);
    await screenshot(p, '03-only-affected-slot-reupload');
    await upload(1, 'revised-photo');
    await m.goto(origin + managerDocs);
    await decide(1, 'verify');
    await main(m)
      .getByText(/বর্তমান যাচাইকৃত নথি ২ \/ ৩/)
      .waitFor();
    assert.equal(
      await main(m)
        .getByText(/PAYABLE-/)
        .count(),
      0,
    );
    await screenshot(m, '04-two-verified-no-payable');
    await request(p2.p, 'partner', { action: 'document_access' });
    await mutate(
      p2.p,
      'documents',
      'access',
      { role: 'partner', offerId: of, kind: 'passport_scan', revision: 1, purpose: 'own_submission' },
      404,
    );
    await mutate(p2.p, 'documents', 'capture', { offerId: of }, 404);
    await p.addInitScript(() => {
      window.testOriginalCamera = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = (...args) => {
        window.testCameraDenied ??= true;
        if (window.testCameraDenied)
          return Promise.reject(new DOMException('fixture denied', 'NotAllowedError'));
        return window.testOriginalCamera(...args);
      };
    });
    await p.bringToFront();
    await p.goto(origin + cameraDocs);
    await b(p, 'ক্যামেরা চালু করুন').press('Enter');
    await b(p, 'আবার ক্যামেরা চালু করুন').waitFor();
    await screenshot(p, '05-camera-permission-recovery');
    await p.evaluate(() => {
      window.testCameraDenied = false;
    });
    await b(p, 'আবার ক্যামেরা চালু করুন').press('Enter');
    await p.waitForFunction(() =>
      [...document.querySelectorAll('button')].some(
        (button) => button.textContent?.trim() === 'ছবি তুলুন' && !button.disabled,
      ),
    );
    await b(p, 'ছবি তুলুন').press('Enter');
    await b(p, 'আবার ছবি তুলুন').waitFor();
    await screenshot(p, '06-guided-camera-preview');
    await b(p, 'আবার ছবি তুলুন').press('Enter');
    await p.waitForFunction(() =>
      [...document.querySelectorAll('button')].some(
        (button) => button.textContent?.trim() === 'ছবি তুলুন' && !button.disabled,
      ),
    );
    await b(p, 'ছবি তুলুন').press('Enter');
    const uploadFinished = p.waitForResponse(
      (response) =>
        response.url().endsWith('/api/medical/documents') &&
        response.request().headers()['content-type']?.startsWith('multipart/form-data'),
    );
    await b(p, 'এই ছবি জমা দিন').press('Enter');
    assert.equal((await uploadFinished).status(), 200);
    await slot(p, 2).getByText('ম্যানেজারের যাচাইয়ের অপেক্ষায়', { exact: true }).waitFor();
    await layout(p, 'guided-camera');
    await b(m, 'নথির সর্বশেষ অবস্থা দেখুন').click();
    await slot(m, 2).getByRole('button', { name: 'বর্তমান নথি দেখুন' }).click();
    await slot(m, 2)
      .getByRole('img', { name: /বর্তমান নমুনা সংস্করণ/ })
      .waitFor();
    const decision = {
      action: 'review',
      offerId: of,
      kind: 'guided_camera_photo',
      revision: 1,
      decision: 'verify',
      reason: 'fixture_checks_completed',
      idempotencyKey: randomUUID(),
    };
    const replies = await Promise.all([request(m, 'documents', decision), request(m, 'documents', decision)]);
    assert.equal(replies[0].task.state, 'complete');
    assert.match(replies[0].task.payableRef, /^PAYABLE-/);
    assert.equal(replies[0].task.payableRef, replies[1].task.payableRef);
    await b(m, 'নথির সর্বশেষ অবস্থা দেখুন').click();
    await main(m)
      .getByText(/বর্তমান যাচাইকৃত নথি ৩ \/ ৩/)
      .waitFor();
    await screenshot(m, '07-three-verified-one-payable');
    await c.goto(origin + '/medical/customer?view=orders');
    await main(c)
      .getByText('প্রয়োজনীয় সব নথি যাচাই হয়েছে। পরবর্তী মেডিকেল ধাপের অপেক্ষায়।', { exact: true })
      .waitFor();
    await layout(c, 'customer-progress');
    await screenshot(c, '08-customer-progress');
    const next = await make();
    row = await waitForRow(m, next.id, (r) => r.stage === 1);
    await mutate(p, 'assignment', 'respond', {
      offerId: row.offerId,
      decision: 'confirm',
      reason: 'partner_confirmed',
    });
    const stale = await mutate(p, 'documents', 'capture', { offerId: row.offerId });
    assert.ok(stale.token);
    await p1.set(false);
    await waitForRow(m, next.id, (r) => r.partnerId === p2.partnerId);
    await mutate(p, 'documents', 'capture', { offerId: row.offerId }, 403);
    console.log(
      'PASS A–L: confirmed scope, uploads, simulated guided capture/denial/retake, two pending then three current verified, isolated correction, access denial, concurrent duplicate decision, reassignment and customer/manager progress.',
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exit(1);
});

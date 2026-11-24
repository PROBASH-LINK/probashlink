// Use an installed playwright-core via NODE_PATH and a local Chromium binary.
// Run only against the opted-in, synthetic primary localhost portal.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const dir = process.env.MEDICAL_BROWSER_EVIDENCE;
if (dir) fs.mkdirSync(dir, { recursive: true });
async function run(fn) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_EXECUTABLE,
    headless: true,
    args: ['--disable-background-networking'],
  });
  try {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'bn-BD' });
    await c.route(/^(https?|wss?):\/\/(?!localhost:3000(?:\/|$)|127\.0\.0\.1:54328(?:\/|$))/, (r) =>
      r.abort(),
    );
    const p = await c.newPage();
    p.setDefaultTimeout(10000);
    await p.goto('http://localhost:3000/medical/customer');
    await p.getByRole('button', { name: 'মেডিকেলের আবেদন করুন' }).waitFor();
    await fn(p);
  } finally {
    await browser.close();
  }
}
async function layout(p, label) {
  const results = await p.evaluate(() => {
    const main = document.querySelector('main[lang="bn"]');
    return {
      lang: main?.lang,
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
      fields: [...main.querySelectorAll('input:not([type=hidden]),select,textarea')]
        .filter(
          (el) =>
            el.offsetWidth &&
            !el.labels?.length &&
            !el.getAttribute('aria-label') &&
            !el.getAttribute('aria-labelledby'),
        )
        .map((el) => el.tagName),
      controls: [...main.querySelectorAll('button,a,select,summary')]
        .filter((el) => el.offsetWidth && el.getBoundingClientRect().height < 24)
        .map((el) => el.textContent.trim().slice(0, 30)),
    };
  });
  assert.equal(results.lang, 'bn');
  assert.ok(results.scroll <= results.width, label + ': ' + JSON.stringify(results));
  assert.deepEqual(results.fields, []);
  assert.deepEqual(results.controls, [], label + ' small controls');
  console.log(label, results.width, 'fits, named fields, controls >=24px');
}
const evidence = (p, label) =>
  dir && p.screenshot({ path: dir + '/' + label + '.png', fullPage: true, animations: 'disabled' });

run(async (p) => {
  const button = (name) => p.getByRole('button', { name, exact: true });
  const widths = async (label) => {
    for (const width of [320, 375, 390, 768]) {
      await p.setViewportSize({ width, height: 844 });
      await layout(p, label);
    }
    await p.setViewportSize({ width: 390, height: 844 });
  };
  await widths('landing');
  await evidence(p, '01-landing');
  const main = p.locator('main[lang="bn"]');
  const apply = main.getByRole('button', { name: 'মেডিকেলের আবেদন করুন' });
  await p.waitForFunction(() => {
    const button = document.querySelector('main button');
    return button && !button.disabled;
  });
  await apply.focus();
  await p.keyboard.press('Enter');
  await p.getByRole('heading', { name: /ধাপ ১/ }).waitFor();
  await widths('personal');
  await button('পরের ধাপ').click();
  assert.ok(await p.getByRole('heading', { name: /ধাপ ১/ }).isVisible());
  await button('নমুনা তথ্য বসান').click();
  await button('পরের ধাপ').click();
  await p.getByRole('heading', { name: /ধাপ ২/ }).waitFor();
  await main.getByRole('radio', { name: /বাসায় সেবার অনুরোধ/ }).check();
  assert.ok(await button('পরের ধাপ').isDisabled());
  await main.getByRole('radio', { name: /ডায়াগনস্টিক সেন্টারে সেবা/ }).check();
  await widths('service');
  await button('পরের ধাপ').click();
  await p.getByRole('heading', { name: /ধাপ ৩/ }).waitFor();
  await widths('review');
  await main.getByRole('checkbox').check();
  await evidence(p, '02-order-review');
  await p.reload();
  await p.getByRole('heading', { name: /ধাপ ৩/ }).waitFor();
  await main.getByRole('checkbox').check();
  let fail = true;
  await p.route('**/api/medical/customer', async (route) => {
    const data = route.request().postData() || '';
    if (fail && /create/i.test(data) && JSON.parse(data).action === 'create') {
      fail = false;
      return route.abort('internetdisconnected');
    }
    return route.continue();
  });
  await button('অর্ডার নিশ্চিত করুন').click();
  await main.getByRole('alert').filter({ hasText: 'সংযোগ পাওয়া যায়নি' }).waitFor();
  assert.equal(fail, false, 'network failure must occur on initial submission');
  await button('অর্ডার নিশ্চিত করুন').click();
  await p.waitForFunction(
    () =>
      !document.querySelector('#order-heading') &&
      /পেমেন্ট অপেক্ষমাণ/.test(document.querySelector('main').innerText),
  );
  console.log('simulated initial checkout network failure and retry:', !fail);
  await widths('tracking');
  await evidence(p, '03-tracking');
  const reference = await main.locator('bdi').first().innerText();
  await button('এখন পেমেন্ট করুন').click();
  await p.waitForFunction(() => document.querySelector('main').innerText.includes('পছন্দ: এখন পেমেন্ট'));
  assert.equal(await main.locator('bdi').first().innerText(), reference);
  await main.getByRole('button', { name: 'সাহায্য নিন', exact: true }).last().click();
  await main.getByLabel('বিষয় নির্বাচন করুন').selectOption('payment');
  await widths('support');
  await button('সাহায্যের অনুরোধ জানান').click();
  await p.getByRole('heading', { name: 'সাহায্যের অনুরোধ গ্রহণ করা হয়েছে' }).waitFor();
  await evidence(p, '04-support');
  console.log(
    'PASS: same order reopened for payment choice, support accepted with open status, synthetic only.',
  );
}).catch((e) => {
  console.error(e);
  process.exit(1);
});

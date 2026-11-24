// Uses an installed playwright-core (NODE_PATH) and CHROME_EXECUTABLE.
// Run from the primary checkout against the opted-in synthetic local preview.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const dir = process.env.MEDICAL_BROWSER_EVIDENCE;
if (dir) mkdirSync(dir, { recursive: true });
async function newContext(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'bn-BD' });
  await context.route(/^(https?|wss?):\/\/(?!localhost:3000(?:\/|$))/, (route) => route.abort());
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
const origin = 'http://localhost:3000';
const path = origin + '/medical/partners/';
const main = (p) => p.locator('main[lang="bn"]');
const button = (p, name) => main(p).getByRole('button', { name, exact: true });
async function run() {
  const browser = await start();
  try {
    const p = await newContext(browser);
    await p.goto(path + 'apply');
    await button(p, 'পার্টনার সেশন শুরু করুন').click();
    await button(p, 'নমুনা তথ্য বসান').waitFor();
    await layout(p, 'application-details');
    await button(p, 'নমুনা তথ্য বসান').focus();
    await p.keyboard.press('Enter');
    await main(p)
      .getByRole('combobox', { name: /^বিভাগ/ })
      .selectOption('Dhaka');
    await main(p).getByRole('combobox', { name: /^জেলা/ }).selectOption('Dhaka');
    await main(p)
      .getByLabel(/উপজেলা/)
      .selectOption('সাভার');
    await button(p, 'পরের ধাপ').click();
    await main(p).getByRole('group', { name: 'যাচাইয়ের নথি' }).waitFor();
    await layout(p, 'application-evidence');
    await main(p).getByLabel('প্রতিষ্ঠানের লাইসেন্স বা নিবন্ধনের নমুনা নথি').check();
    await main(p).getByLabel('প্রতিষ্ঠানের নমুনা ছবি').check();
    await button(p, 'পরের ধাপ').click();
    await layout(p, 'application-terms');
    await main(p).getByLabel('দায়িত্ব ও শর্ত পড়ে সম্মতি দিচ্ছি।').check();
    await screenshot(p, '01-partner-application');
    await button(p, 'আবেদন জমা দিন').click();
    await main(p)
      .getByText(/আবেদন জমা হয়েছে/)
      .first()
      .waitFor();
    const profile = await p.evaluate(async () => {
      const r = await fetch('/api/medical/partner?view=profile');
      return (await r.json()).profile;
    });
    assert.equal(profile.state, 'submitted');
    const m = await newContext(browser);
    await m.goto(path + 'manager');
    const code = execFileSync(
      'node',
      [
        '--disable-warning=ExperimentalWarning',
        '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
        'src/lib/medical/partner-session-invite.mjs',
      ],
      { encoding: 'utf8' },
    ).trim();
    await main(m).locator('input[type=password]').fill(code);
    await button(m, 'পর্যালোচক হিসেবে প্রবেশ করুন').click();
    await main(m).getByLabel('প্রতিষ্ঠান নির্বাচন করুন').selectOption(profile.id);
    await layout(m, 'manager-queue');
    await main(m)
      .getByText(/জেলাভিত্তিক সেবা, চাহিদা ও সক্ষমতা/)
      .click();
    await main(m)
      .getByRole('combobox', { name: /^বিভাগ/ })
      .selectOption('Dhaka');
    await screenshot(m, '02-manager-coverage');
    await main(m)
      .getByText(/জেলাভিত্তিক সেবা, চাহিদা ও সক্ষমতা/)
      .click();
    async function review(action, prepare) {
      await main(m).getByLabel('পদক্ষেপ').selectOption(action);
      if (prepare) await prepare();
      await main(m)
        .getByLabel(/কারণ ও প্রমাণ পর্যালোচনা করেছি/)
        .check();
      await button(m, 'সিদ্ধান্ত সংরক্ষণ করুন').click();
      await main(m).getByText('পর্যালোচনার সিদ্ধান্ত নথিভুক্ত হয়েছে।', { exact: true }).waitFor();
    }
    await review('begin_review');
    await review('verify_identity');
    await review('verify_license', async () => await main(m).locator('input[type=date]').fill('2027-11-25'));
    await review(
      'verify_capabilities',
      async () => await main(m).getByLabel('নথি সংগ্রহ', { exact: true }).check(),
    );
    await review('verify');
    await review('approve');
    await p.goto(path + 'dashboard');
    await main(p)
      .getByText(/অনুমোদিত ও সক্রিয়/)
      .first()
      .waitFor();
    await main(p).getByText('কাজের সময় ও সক্ষমতা', { exact: true }).click();
    await main(p).getByLabel('নতুন কাজ নিতে প্রস্তুত').check();
    await main(p)
      .getByLabel(/কয়টি কাজ নিতে পারবেন/)
      .fill('2');
    await button(p, 'প্রাপ্যতা সংরক্ষণ করুন').click();
    await main(p).getByText('প্রাপ্যতা ও সময় হালনাগাদ হয়েছে।', { exact: true }).waitFor();
    await m.reload();
    await main(m).getByLabel('প্রতিষ্ঠান নির্বাচন করুন').selectOption(profile.id);
    await review(
      'seed_demo_task',
      async () =>
        await main(m)
          .getByLabel(/সম্মত নথি সংগ্রহ ফি/)
          .fill('500'),
    );
    await p.reload();
    await button(p, 'অর্ডার নিশ্চিত করুন').click();
    for (let i = 0; i < 3; i++) await button(p, 'নমুনা নথি জমা দিন').click();
    await main(p)
      .getByText(/সম্পন্ন কাজ ও প্রাপ্য টাকার হিসাব/)
      .click();
    await main(p).getByText('কাজের অবস্থা দেখুন', { exact: true }).click();
    await main(p)
      .getByText(/PAYABLE-/)
      .first()
      .waitFor();
    await layout(p, 'partner-dashboard');
    await screenshot(p, '03-partner-dashboard');
    console.log(
      'PASS: keyboard, three-step application, authorized manager workflow, one payable after three verified sample documents.',
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exit(1);
});

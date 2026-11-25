// Read-only regression against the opt-in loopback preview. Use a clean browser
// context for each role so the selector can never confer a signed-in session.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const {chromium} = createRequire(import.meta.url)('playwright-core');
const origin = 'http://localhost:3000';
const browser = await chromium.launch({channel: 'chrome'});
try {
  for (const [role, allowed, hidden] of [
    ['manager', 'DEMO-003', null], ['partner', 'DEMO-002', 'DEMO-001'],
    ['customer', 'DEMO-001', 'DEMO-002'], ['master', 'DEMO-003', null],
  ]) {
    const context = await browser.newContext({viewport: {width: 390, height: 844}});
    try {
      const page = await context.newPage();
      const route = '/medical?role=' + role + '&area=orders&lang=en';
      const response = await page.goto(origin + route);
      assert.equal(response.status(), 200);
      await page.getByRole('button', {name: 'Open navigation'}).click();
      await page.getByRole('dialog').getByRole('navigation').waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('button', {name: 'Search this workspace'}).click();
      const dialog = page.getByRole('dialog');
      const input = dialog.getByRole('textbox');
      if (hidden) {
        await input.fill(hidden);
        await dialog.getByText('No matching pages or orders.').waitFor();
        assert.equal((await context.request.get(origin + route + '&order=' + hidden)).status(), 404);
      }
      await input.fill(allowed);
      await dialog.getByRole('link', {name: allowed}).click();
      await page.waitForURL(url => url.searchParams.get('order') === allowed);
      assert.equal(await page.locator('dialog[open]').count(), 0);
      await page.getByRole('button', {name: 'বাংলা', exact: true}).click();
      await page.locator('main[lang="bn"]').waitFor();
      assert.equal(new URL(page.url()).searchParams.get('lang'), 'bn');
      assert.equal(new URL(page.url()).searchParams.get('order'), allowed);
      assert.equal(new URL(page.url()).searchParams.get('role'), role);
    } finally {
      await context.close();
    }
  }
  console.log('Four roles passed mobile drawer, scoped search, order selection and language navigation.');
} finally {
  await browser.close();
}

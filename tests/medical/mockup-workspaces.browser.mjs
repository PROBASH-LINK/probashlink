// Read-only checks against the opt-in loopback Medical fixture. Signed workflow
// acceptance uses the real local operator session and document/assignment tests.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright-core');
const origin = 'http://localhost:3000';
const areaUrl = (area, role = 'manager') => origin + '/medical?' + new URLSearchParams({role, area, lang:'bn'});
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage({locale:'bn-BD', viewport:{width:1440,height:900}});
  const response = await page.goto(areaUrl('orders'));
  assert.equal(response.status(),200);
  const table = page.getByRole('table');
  const search = page.getByRole('searchbox', {name:'অর্ডার আইডি খুঁজুন'});
  await search.fill('DEMO-002');
  await table.getByRole('button', {name:'DEMO-002',exact:true}).click();
  assert.equal(await table.getByRole('row').count(),2);
  assert.ok(await page.getByRole('heading',{name:'DEMO-002'}).isVisible());
  await search.fill('');
  await page.getByLabel('অবস্থা অনুযায়ী বাছাই').selectOption('Pending');
  assert.equal(await table.getByRole('row').count(),3);
  await search.fill('absent-order-reference');
  assert.equal(await table.count(),0);
  await page.getByRole('button',{name:'ফিল্টার সরান'}).click();
  assert.equal(await table.getByRole('row').count(),4);
  await page.goto(areaUrl('appointments'), {waitUntil:'networkidle'});
  const selectedDay = page.getByRole('button',{pressed:true});
  const initial = await selectedDay.getAttribute('aria-label');
  await page.getByRole('button',{name:'পরের মাস'}).click();
  await page.getByRole('button',{name:initial,exact:true}).waitFor({state:'hidden'});
  assert.notEqual(await selectedDay.getAttribute('aria-label'),initial);
  await page.getByRole('button',{name:'আজ',exact:true}).click();
  await page.getByRole('button',{name:initial,exact:true,pressed:true}).waitFor();
  await page.goto(areaUrl('requirements','customer'));
  await page.getByText('DEMO-001',{exact:true}).first().waitFor();
  assert.ok(!((await page.locator('main').innerText()).includes('DEMO-002')));
  assert.equal(await page.locator('input[type=password]').count(),0);
  assert.equal((await page.request.get(areaUrl('verification','customer'))).status(),404);
  assert.equal((await page.request.get(areaUrl('partners','partner'))).status(),404);
  for(const [resource,view] of [['partner','registry'],['assignment','manager'],['documents','manager']]){
    const r=await page.request.get(origin+'/api/medical/'+resource+'?view='+view);
    assert.ok(r.status()===401||r.status()===403,resource+' guest access '+r.status());
  }
  console.log('PASS order search, filter, retained detail, calendar navigation, scoped matrix and protected service denials');
} finally {
  await browser.close();
}

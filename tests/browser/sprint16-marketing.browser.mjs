import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {withDashboardBrowser} from '../fixtures/dashboard-browser.mjs';
import {centralId,masterId,sessions} from '../fixtures/sprint12-master.mjs';
import {signInCentral} from '../fixtures/sprint13-central.mjs';
import {financeId} from '../fixtures/sprint15-staff.mjs';
import {marketingId,marketingSession,seedSprint16} from '../fixtures/sprint16-marketing.mjs';
import {seedMarketingChannels} from '../fixtures/sprint16-marketing-channels.mjs';

const methods={
  s11_access_context:[],s16_marketing_context:[],
  s16_marketing_workspace:['p_agency','p_section','p_query','p_status','p_offset','p_limit'],
  s16_marketing_channel:['p_agency','p_section','p_query','p_status','p_offset','p_limit'],
  s16_marketing_detail:['p_agency','p_section','p_id'],
  s16_marketing_update:['p_agency','p_section','p_id','p_action','p_value','p_expected','p_confirmed'],
};
const checks=[],out=process.env.SPRINT16_EVIDENCE;
function pass(name){checks.push(name);console.log(name);}
async function seed(db){
  await seedSprint16(db);
  sessions.set(marketingId,marketingSession);
  await seedMarketingChannels(db);
}
await withDashboardBrowser({seed,methods,chrome:process.env.SPRINT16_CHROME,playwright:process.env.SPRINT16_PLAYWRIGHT,
  appPort:45162,apiPort:45161},async({db,origin,sessionCookie,ctx,page,newContext})=>{
  ctx.setDefaultTimeout(12000);
  const base='/api/marketing-dashboard/',agency='alislah';
  const home='/marketing-dashboard';
  const get=path=>ctx.request.get(origin+path);
  const read=async path=>{const response=await get(path);assert.equal(response.status(),200,await response.text());return response.json();};
  const workspace=(section,selected=agency,extra={})=>base+'workspace?'+new URLSearchParams({agency:selected,section,...extra});
  const detail=(section,id)=>base+'detail?'+new URLSearchParams({agency,section,id});
  const btn=(name,view=page)=>view.getByRole('button',{name,exact:true});
  const nav=(section,view=page)=>view.getByRole('navigation').getByRole('button',{name:section,exact:true});
  const choose=async(section,view=page)=>{await nav(section,view).click();await view.getByRole('heading',{level:2,name:section,exact:true}).waitFor();};
  const screenshot=async(view,name)=>{if(out)await view.screenshot({path:resolve(out,name+'.png'),animations:'disabled'});};
  async function grant(selected,keys,state='active'){
    await db.transaction(async tx=>{
      await signInCentral(tx,masterId);
      const g=await tx.query("select public.s11_set_agency_grant($1,'marketing_staff',$2,$3,$4,null,true) as g",[marketingId,selected,state,keys]);
      assert.equal(g.rows[0].g.ok,true,JSON.stringify(g.rows[0].g));
    });
  }
  assert.equal((await get(base+'context')).status(),401);
  for(const user of [masterId,centralId,financeId]){
    await ctx.addCookies([sessionCookie(user)]);
    assert.equal((await get(base+'context')).status(),403);
  }
  pass('Anonymous and senior or staff identities require an independent marketing grant');
  await ctx.addCookies([sessionCookie(marketingId)]);
  assert.equal((await read('/api/auth/session')).marketingDashboard,true);
  await page.goto(origin+'/login');await page.waitForURL('**/marketing-dashboard');
  await page.getByRole('heading',{name:'Marketing Dashboard',exact:true}).waitFor();
  await page.getByRole('combobox',{name:'Assigned agency'}).selectOption(agency);
  await nav('Leads').waitFor();
  for(const p of ['/api/staff-dashboard/context','/api/central/assignments','/api/agency-admin/context','/api/master/administration?view=users'])
    assert.equal((await get(p)).status(),403,p);
  assert.equal((await get(home+'?agency=not-mine')).status(),404);
  assert.equal((await get(workspace('leads','not-mine'))).status(),403);
  assert.equal((await get(workspace('leads',agency,{role:'master_admin'}))).status(),400);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await screenshot(page,'desktop-overview');
  pass('Marketing login reaches the desktop overview and rejects foreign agencies and direct senior APIs');

  await choose('Leads');
  const lead=(await read(workspace('leads'))).rows.find(r=>r.id==='1601');assert.ok(lead);
  const row=page.locator('tr, li').filter({hasText:'1601'}).filter({has:btn('View lead')}).first();
  await row.getByRole('button',{name:'View lead'}).click();
  const before=await read(detail('leads',lead.id));
  assert.ok(before.actions.includes('status'));
  await btn('Change status').click();
  const normalize=s=>s.trim().toLowerCase().replace(/[ -]+/g,'_');
  const next=before.statusOptions.find(s=>normalize(s)!==normalize(before.record.status));assert.ok(next);
  await page.getByLabel('New status').selectOption(next);
  await btn('Review change').click();await page.getByRole('dialog').waitFor();
  assert.equal((await read(detail('leads',lead.id))).record.status,before.record.status);
  await screenshot(page,'desktop-lead-review');
  const [changed]=await Promise.all([page.waitForResponse(r=>r.url().endsWith(base+'update')&&r.request().method()==='POST'),
    page.getByRole('dialog').getByRole('button',{name:'Confirm change'}).click()]);
  assert.equal(changed.status(),200,await changed.text());
  const after=await read(detail('leads',lead.id));
  assert.equal(normalize(after.record.status),normalize(next));assert.notEqual(after.revision,before.revision);
  pass('Desktop lead status confirmation updates the same assigned CRM record with a new revision');
  await choose('Inquiries');
  const inquiry=(await read(workspace('inquiries'))).rows.find(r=>r.id==='1602');assert.ok(inquiry);
  await page.getByRole('searchbox').fill('s16-impossible-no-match');
  await btn('Apply filters').click();
  assert.equal((await read(workspace('inquiries',agency,{q:'s16-impossible-no-match'}))).state,'empty');
  assert.equal((await get(detail('inquiries','9999999'))).status(),403);
  await btn('Clear').click();
  pass('Inquiry search confirms an empty result and direct access to an unassigned record is denied');
  await choose('Meta Lead Ads submissions');
  const ads=await read(workspace('adLeads'));assert.ok(ads.rows.length);
  const submission=await read(detail('adLeads',ads.rows[0].id));
  assert.deepEqual(submission.actions,[]);
  await btn('View submission').first().click();
  assert.equal(await btn('Change status').count(),0);
  pass('Meta Lead Ads submissions have distinct records and read-only details');
  const campaigns=await read(workspace('campaigns')),inbox=await read(workspace('inbox'));
  assert.ok(campaigns.rows.length);assert.ok(inbox.rows.length);
  for(const [section,r] of [['Campaigns',campaigns],['Official Meta inbox',inbox]]){
    await choose(section);await page.getByRole('listitem').first().waitFor();
    assert.doesNotMatch(JSON.stringify(r),/access_token|private.invalid|SYNTHETIC-SECRET|ultramsg/i);
  }
  await screenshot(page,'desktop-inbox');
  pass('Campaign routing and Official Meta inbox show actual scoped source rows without sending');
  await choose('Marketing reports');
  const report=await read(workspace('reports'));assert.ok(report.metrics.length);
  assert.ok(report.metrics.some(m=>m.key==='responseMinutes'&&m.state==='available'&&m.value===5));
  await choose('My activity');assert.ok((await read(workspace('activity'))).rows.length);
  pass('Scoped analytics measures the observed reply interval and own activity records the confirmed change');
  const mobile=await newContext();
  mobile.setDefaultTimeout(12000);
  try{
    await mobile.addCookies([sessionCookie(marketingId)]);const view=await mobile.newPage();
    await view.setViewportSize({width:390,height:844});
    await view.goto(origin+home+'?agency=alislah&section=tasks');
    await view.getByRole('heading',{name:'Follow-up tasks',exact:true}).waitFor();
    const task=(await read(workspace('tasks'))).rows.find(r=>r.id===inquiry.id);assert.ok(task);
    const row=view.getByRole('listitem').filter({hasText:task.label}).first();
    await row.getByRole('button',{name:'View task'}).click();
    await btn('Change follow-up',view).click();
    const when=new Date(Date.now()+72*3600000).toISOString().slice(0,16);
    await view.locator('input[type=datetime-local]').fill(when);
    await btn('Review change',view).click();await view.getByRole('dialog').waitFor();
    assert.ok(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await screenshot(view,'mobile-followup');
    const [updated]=await Promise.all([view.waitForResponse(r=>r.url().endsWith(base+'update')&&r.request().method()==='POST'),
      view.getByRole('dialog').getByRole('button',{name:'Confirm change'}).click()]);
    assert.equal(updated.status(),200,await updated.text());
    assert.equal(Date.parse((await read(detail('tasks',task.id))).record.followUpAt),Date.parse(when+':00+06:00'));
    pass('Mobile follow-up changes persist at the selected Dhaka time after confirmation');
    await btn('Change language',view).click();
    await view.getByRole('heading',{name:'ফলো-আপের কাজ',exact:true}).waitFor();
    assert.equal(await view.getByRole('combobox',{name:'অর্পিত এজেন্সি'}).inputValue(),agency);
    await screenshot(view,'mobile-bengali');
    pass('Mobile Bengali navigation retains the assigned agency and selected task section');
  }finally{await mobile.close();}
  await grant('mahmuda',['marketing.dashboard.view','inquiry.view','marketing.report.view']);
  await page.goto(origin+home);
  const selector=page.getByRole('combobox',{name:'Assigned agency'});
  await selector.selectOption(agency);await choose('Leads');
  await btn('View lead').first().waitFor();
  await selector.selectOption('mahmuda');
  await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();
  assert.equal(await nav('Leads').count(),0);
  assert.ok(!(await page.locator('main').innerText()).includes(lead.label));
  assert.equal((await get(workspace('leads','mahmuda'))).status(),403);
  const missing=await read(workspace('reports','mahmuda'));
  assert.ok(missing.metrics.some(m=>m.key==='pendingInquiries'&&m.state==='unavailable'&&m.value===null));
  await page.reload();await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();
  assert.equal(await selector.inputValue(),'mahmuda');
  pass('Changing agencies clears the preceding records and applies independently granted modules');
  await grant(agency,[],'revoked');await grant('mahmuda',[],'revoked');
  assert.equal((await get(base+'context')).status(),403);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.waitForURL(/\/login/);
  pass('Revocation blocks the next request and closes the open marketing dashboard');
  if(out)writeFileSync(resolve(out,'browser.json'),JSON.stringify({checks,desktop:[1366,840],mobile:[390,844],transport:'loopback'},null,2)+'\n');
});

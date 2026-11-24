import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {withDashboardBrowser} from '../fixtures/dashboard-browser.mjs';
import {auditCentralId,auditSessions,agencyAdminId,financeId,leaderId,marketingId,masterId,opsId,seedSprint17,signInAudit} from '../fixtures/sprint17-audit.mjs';

const filters=['p_role','p_agency','p_from','p_to','p_staff','p_actor_role','p_module','p_action','p_outcome','p_query'];
const methods={s11_access_context:[],s17_audit_read:[...filters,'p_cursor_at','p_cursor_id','p_limit'],
  s17_audit_export:[...filters,'p_request','p_confirmed']};
const evidence=process.env.SPRINT17_EVIDENCE,checks=[];
function pass(check){checks.push(check);console.log(check);}
const route='/audit-center',api='/api/audit-center';
const args=(role,agency,other={})=>new URLSearchParams({role,...(agency?{agency}:{}),...other});
await withDashboardBrowser({seed:seedSprint17,methods,sessionIds:auditSessions,signInAs:signInAudit,
  chrome:process.env.SPRINT17_CHROME,playwright:process.env.SPRINT17_PLAYWRIGHT,appPort:45172,apiPort:45171},
async({db,ctx,page,origin,newContext,sessionCookie})=>{
  ctx.setDefaultTimeout(20000);
  const button=(name,within=page)=>within.getByRole('button',{name,exact:true});
  const screenshot=async(name)=>{if(evidence)await page.screenshot({path:resolve(evidence,name+'.png'),animations:'disabled'});};
  const get=(p)=>ctx.request.get(origin+p);
  const read=async(role,agency,other={})=>{
    const r=await get(api+'?'+args(role,agency,other));assert.equal(r.status(),200,await r.text());return r.json();};
  const waitRead=(test)=>page.waitForResponse(r=>{const u=new URL(r.url());return u.pathname===api&&test(u.searchParams);});
  const actRead=async(action,test)=>{
    const [r]=await Promise.all([waitRead(test),action()]);assert.equal(r.status(),200,await r.text());return r.json();};
  const login=async(id,role,agency)=>{
    await ctx.addCookies([sessionCookie(id)]);
    const data=await actRead(()=>page.goto(origin+route+'?'+args(role,agency)),p=>p.get('role')===role&&p.get('agency')===(agency||null));
    await page.getByRole('heading',{name:'Recorded activity',exact:true}).waitFor();assert.equal(data.userId,id);return data;
  };
  assert.equal((await get(api+'?role=master_admin')).status(),401);
  const landing=await ctx.request.get(origin+route,{maxRedirects:0});
  assert.ok([303,307,308].includes(landing.status()));assert.ok(new URL(landing.headers().location,origin).pathname==='/login');
  pass('Signed-out page and API require an authenticated session');

  const master=await login(masterId,'master_admin');
  assert.ok(master.canExport&&master.hasMore&&master.next&&master.summary.total>1000);
  assert.ok(master.summary.byAgency.filter(g=>g.key?.startsWith('test-')).length>=101);
  assert.equal(master.state,'partial');await page.getByText('Counts cover the available sources. Some audit history is unavailable.').waitFor();
  await page.getByText('Audit source coverage',{exact:true}).click();
  await page.getByRole('list').getByText('Document access',{exact:true}).first().waitFor();
  await screenshot('audit-desktop');
  const second=await actRead(()=>button('Next page').click(),p=>p.get('cursorId')===master.next.id);
  assert.equal(second.summary.total,master.summary.total);
  assert.ok(second.items.length&&!second.items.some(item=>master.items.some(prior=>prior.id===item.id)));
  await actRead(()=>button('Previous page').click(),p=>!p.has('cursorId'));
  pass('Platform timeline spans 101 synthetic agencies and cursor pages with consistent totals and no duplicate events');

  await button('Table').click();await page.getByRole('table',{name:'Audit events'}).waitFor();
  await button('Event details').first().click();const dialog=page.getByRole('dialog',{name:'Event details'});
  await dialog.getByText(master.items[0].id,{exact:true}).waitFor();
  await dialog.getByText('Role at event time',{exact:true}).waitFor();await dialog.getByText('Source',{exact:true}).waitFor();
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  await page.getByRole('combobox',{name:'Agency ID (blank for all)'}).fill('test-7');
  const scoped=await actRead(()=>button('Apply agency').click(),p=>p.get('agency')==='test-7');
  assert.ok(scoped.items.length&&scoped.items.every(i=>i.agencyId==='test-7'));
  const form=page.getByRole('form',{name:'Audit filters'});
  await form.getByRole('combobox',{name:/^Module/}).selectOption('security');await form.getByRole('combobox',{name:/^Outcome/}).selectOption('denied');
  await form.getByLabel('Event type',{exact:true}).fill('access.denied');
  const data=await actRead(()=>button('Apply filters').click(),p=>p.get('module')==='security'&&p.get('action')==='access.denied'&&p.get('outcome')==='denied');
  assert.ok(data.items.length&&data.items.every(i=>i.module==='security'&&i.outcome==='denied'));
  await actRead(()=>button('Refresh').click(),p=>p.get('module')==='security'&&p.get('action')==='access.denied');
  await form.getByRole('searchbox').fill('no-s17-synthetic-match');
  const empty=await actRead(()=>button('Apply filters').click(),p=>p.get('q')==='no-s17-synthetic-match');
  assert.equal(empty.items.length,0);await page.getByText(/No matching.*events/).waitFor();
  await actRead(()=>button('Reset filters').click(),p=>p.get('agency')==='test-7'&&!p.has('q')&&!p.has('outcome'));
  pass('Agency, outcome, event type, module and search filters apply server-side and persist through an authorization refresh');

  let exportRequests=0;
  page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname===api+'/export')exportRequests++;});
  await button('Export CSV').click();await page.getByRole('dialog').getByText(/test-7/).waitFor();assert.equal(exportRequests,0);
  await button('Cancel',page.getByRole('dialog')).click();assert.equal(exportRequests,0);
  await button('Export CSV').click();
  const [download,posted]=await Promise.all([page.waitForEvent('download'),page.waitForResponse(r=>new URL(r.url()).pathname===api+'/export'),
    button('Confirm export',page.getByRole('dialog')).click()]);
  assert.equal(posted.status(),200,await posted.text());assert.match(posted.headers()['x-audit-export-id'],/^access:\d+$/);
  const csv=await readFile(await download.path(),'utf8');await download.delete();
  assert.match(csv,/id,at,agencyId,actorKind,actorId,actorRole,module,action,outcome,source/);
  assert.ok(csv.split('\r\n').slice(1,-1).every(line=>line.includes('"test-7"')));
  assert.equal(exportRequests,1);assert.ok((await read('master_admin','test-7',{action:'audit.exported'})).items.length);
  pass('Confirmed scoped export produces a minimized CSV and one authoritative journal entry; cancellation sends no request');

  const central=await login(auditCentralId,'central_admin','alislah');
  assert.ok(central.canExport);const select=page.getByRole('combobox',{name:'Assigned agency'});
  assert.deepEqual((await select.locator('option').evaluateAll(all=>all.map(o=>o.value))).sort(),['alislah','mahmuda']);
  const switched=await actRead(()=>select.selectOption('mahmuda'),p=>p.get('agency')==='mahmuda');
  assert.equal(switched.agencyId,'mahmuda');assert.ok(switched.items.every(i=>i.agencyId==='mahmuda'));
  assert.equal(switched.canExport,false);assert.equal(await button('Export CSV').count(),0);
  assert.equal((await get(api+'?'+args('central_admin','test-7'))).status(),403);
  assert.equal((await get(route+'?'+args('central_admin','test-7'))).status(),404);
  pass('Central selector presents only current assignments and recalculates export authority for each agency');

  for(const [id,role] of [[agencyAdminId,'agency_admin'],[financeId,'finance_staff'],[opsId,'operations_staff'],[leaderId,'team_leader'],[marketingId,'marketing_staff']]){
    const view=await login(id,role,'alislah');
    assert.equal(view.agencyId,'alislah');assert.ok(view.items.every(i=>i.agencyId==='alislah'));
    if(role!=='agency_admin'){assert.equal(view.canExport,false);assert.equal(await button('Export CSV').count(),0);}
    assert.equal((await get(api+'?'+args(role,'test-7'))).status(),403);
  }
  pass('Agency Admin, Finance, Operations, Team Leader and Marketing load their own authorized scopes with independent export controls');

  await page.setViewportSize({width:390,height:844});await login(masterId,'master_admin','test-7');
  await button('Table').click();await page.getByRole('table',{name:'Audit events'}).waitFor();
  await button('বাংলা').click();await page.getByRole('heading',{name:'অডিট কেন্দ্র',exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await button('ঘটনার বিস্তারিত').first().click();await page.getByRole('dialog',{name:'ঘটনার বিস্তারিত'}).waitFor();
  assert.ok(await page.getByRole('dialog').evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.scrollTop===0));
  await screenshot('audit-mobile-detail');await button('বন্ধ করুন',page.getByRole('dialog')).click();
  await button('English').click();await button('Event details').first().click();
  const blocked=await newContext();assert.equal((await blocked.request.get(origin+api+'?role=master_admin')).status(),401);await blocked.close();
  await ctx.addCookies([sessionCookie(marketingId)]);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.getByRole('heading',{name:'Audit Center',exact:true}).waitFor({state:'hidden'});
  assert.equal((await get(api+'?role=master_admin')).status(),403);
  pass('Bengali mobile table and details fit 390px, and a changed signed-in identity loses the prior event and master screen');

  await page.setViewportSize({width:1280,height:800});await login(auditCentralId,'central_admin','alislah');
  await db.transaction(async tx=>{await signInAudit(tx,masterId);
    const {rows}=await tx.query("select public.s11_set_agency_grant($1,'central_admin','alislah','revoked',array[]::text[],null,true) g",[auditCentralId]);assert.ok(rows[0].g.ok);
  });
  await button('Refresh').click();await page.getByRole('heading',{name:'Recorded activity',exact:true}).waitFor({state:'hidden'});
  assert.equal((await get(api+'?'+args('central_admin','alislah'))).status(),403);
  pass('Revoked Central agency loses the rendered history and is denied on a fresh API read');
});
if(evidence)await writeFile(resolve(evidence,'audit-browser.json'),JSON.stringify({checks},null,2)+'\n');
console.log('Sprint 17 local authenticated Chromium checks passed:',checks.length);

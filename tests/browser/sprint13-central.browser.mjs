import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {masterId, outsiderId, centralId} from '../fixtures/sprint12-master.mjs';
import {seedSprint13, signInCentral} from '../fixtures/sprint13-central.mjs';
import {withDashboardBrowser,until} from '../fixtures/dashboard-browser.mjs';

const output=process.env.SPRINT13_EVIDENCE, checks=[];
function pass(message){checks.push(message);console.log(message);}
const methods = {
  s11_access_context:[], s13_central_agencies:[],
  s13_central_section:['p_agency','p_section','p_query','p_status','p_offset','p_limit'],
  s13_central_task_status:['p_agency','p_id','p_status','p_expected','p_version','p_confirmed'],
};
async function asMasterGrant(db,agency,permissions,state='active') {
  await db.transaction(async tx => {
    await signInCentral(tx,masterId);
    const {rows} = await tx.query('select public.s11_set_agency_grant($1,$2,$3,$4,$5,null,true) as value',
      [centralId,'central_admin',agency,state,permissions]);
    assert.equal(rows[0].value.ok,true,JSON.stringify(rows[0].value));
  });
}

await withDashboardBrowser({
  seed:async db=>{await seedSprint13(db);await asMasterGrant(db,null,[]);},methods,
  playwright:process.env.SPRINT13_PLAYWRIGHT,chrome:process.env.SPRINT13_CHROME,appPort:44772,apiPort:44771,
},async({db,origin,sessionCookie,ctx,page})=>{
  const get=path=>ctx.request.get(origin+path);
  const workspace=(agency,view,resource)=>'/api/central/workspace?'+new URLSearchParams({agency,view,...(resource?{resource}:{})});
  const read=async path=>{const r=await get(path);assert.equal(r.status(),200,await r.text());return r.json();};
  assert.equal((await get('/api/central/assignments')).status(),401);
  await ctx.addCookies([sessionCookie(outsiderId)]);
  assert.equal((await get('/api/central/assignments')).status(),403);
  pass('Signed-out and unrelated accounts denied at the Central API');
  await ctx.addCookies([sessionCookie(centralId)]);
  assert.equal((await read('/api/auth/session')).centralDashboard,true);
  await page.goto(origin+'/login');
  await page.waitForURL('**/central');
  await page.getByRole('heading',{name:'Central Admin',exact:true}).waitFor();
  assert.equal((await read('/api/central/assignments')).assignments.length,0);
  pass('Normal sign-in resumes the verified Central role with zero agencies');
  const keys=['agency.view','report.view','staff.view','staff.task.view','staff.task.edit','inquiry.view','passport.view','finance.report.view','finance.receipt.view','audit.view'];
  await asMasterGrant(db,'alislah',keys);
  await asMasterGrant(db,'mahmuda',['agency.view','report.view','staff.view']);
  await asMasterGrant(db,'ayman',['agency.view','report.view']);
  await page.goto(origin+'/central?agency=alislah');
  const picker=page.getByLabel('Assigned agency',{exact:true});
  await picker.waitFor();
  assert.deepEqual((await picker.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value))).sort(),['alislah','ayman','mahmuda']);
  assert.equal((await get(workspace('srp','overview'))).status(),403);
  assert.equal((await get('/api/master/administration?view=users')).status(),403);
  pass('Exactly three assigned agencies shown; other agency and Master directory refused');
  await page.getByRole('button',{name:'Finance',exact:true}).click();
  await page.getByRole('heading',{name:'Finance',exact:true}).waitFor();
  const finance=await read(workspace('alislah','finance','finance'));
  assert.equal(finance.state,'available');assert.ok(finance.rows.length);
  assert.equal((await get(workspace('mahmuda','finance','finance'))).status(),403);
  await page.getByText(new RegExp('#'+finance.rows[0].id+'$')).first().waitFor();
  if(output)await page.screenshot({path:resolve(output,'desktop-central.png'),animations:'disabled'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  pass('Desktop Finance uses only the explicitly authorized agency');
  await page.getByRole('searchbox',{name:'Search records'}).fill('no-such-fixture-receipt');
  await page.getByRole('button',{name:'Apply filters',exact:true}).click();
  await page.getByText('No matching records.',{exact:true}).waitFor();
  assert.equal((await read(workspace('alislah','finance','finance')+'&q=no-such-fixture-receipt')).state,'empty');
  pass('A verified empty search is distinguished from an unavailable source');
  await picker.selectOption('mahmuda');
  await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Finance',exact:true}).count(),0);
  assert.equal(await page.getByText(new RegExp('#'+finance.rows[0].id+'$')).count(),0);
  pass('Switch clears financial rows and applies the new agency permissions');
  await page.setViewportSize({width:390,height:844});
  await picker.selectOption('alislah');
  await page.getByRole('button',{name:'Tasks',exact:true}).click();
  await page.getByRole('heading',{name:'Tasks',exact:true}).waitFor();
  const tasks=await read(workspace('alislah','tasks'));
  const own=tasks.rows.find(row=>row.id==='1301');
  assert.ok(own?.action);
  assert.equal(tasks.rows.find(row=>row.id==='1302')?.action,undefined);
  await page.getByText(new RegExp('#'+own.id+'$')).first().waitFor();
  if(output)await page.screenshot({path:resolve(output,'mobile-central.png'),animations:'disabled'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  pass('Mobile task oversight shows editable and read-only records separately');
  const body={agency:'alislah',id:own.id,status:'completed',expected:own.action.revision,version:own.action.version,confirmed:true};
  const update=payload=>ctx.request.post(origin+'/api/central/tasks/status',{headers:{Origin:origin},data:payload});
  assert.equal((await update({...body,confirmed:false})).status(),400);
  const taskRow=page.getByRole('listitem').filter({has:page.getByText(new RegExp('#'+own.id+'$'))});
  await taskRow.getByRole('combobox').selectOption('completed');
  await taskRow.getByRole('button',{name:'Review change',exact:true}).click();
  assert.equal((await read(workspace('alislah','tasks'))).rows.find(row=>row.id===own.id).status,own.status);
  const [saved]=await Promise.all([
    page.waitForResponse(r=>r.url()===origin+'/api/central/tasks/status' && r.request().method()==='POST'),
    taskRow.getByRole('button',{name:'Confirm status change',exact:true}).click(),
  ]);
  assert.equal(saved.status(),200,await saved.text());
  assert.equal((await read(workspace('alislah','tasks'))).rows.some(row=>row.id===own.id),false);
  assert.equal((await read(workspace('alislah','recruitment','inquiries'))).rows.find(row=>row.id===own.id).status,'completed');
  pass('Review preserves task state; the confirmed UI change persists via the authoritative business RPC');
  await page.getByRole('button',{name:'Compare agencies',exact:true}).click();
  await page.getByRole('heading',{name:'Compare agencies',exact:true}).waitFor();
  assert.equal((await get(workspace('srp','overview')+'&compare=1')).status(),403);
  pass('Comparison is confined to assigned agencies');
  await asMasterGrant(db,'alislah',[],'revoked');
  assert.equal((await get(workspace('alislah','tasks'))).status(),403);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await until(async()=>await page.locator('#central-agency option[value="alislah"]').count()===0 &&
    await page.getByText(new RegExp('#'+own.id+'$')).count()===0);
  const remaining=(await read('/api/central/assignments')).assignments;
  assert.deepEqual(remaining.map(x=>x.agencyId).sort(),['ayman','mahmuda']);
  await picker.waitFor();
  await until(async()=>JSON.stringify((await picker.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value).filter(Boolean))).sort())===
    JSON.stringify(['ayman','mahmuda']));
  pass('Master revocation blocks the next read and removes the open agency from view');
  await asMasterGrant(db,null,[],'revoked');
  assert.equal((await get('/api/central/assignments')).status(),403);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.waitForURL('**/login');
  pass('Revoking the Central role returns the open dashboard to sign-in');
  if(output)writeFileSync(resolve(output,'browser.json'),JSON.stringify({checks,desktop:[1366,840],mobile:[390,844],transport:'loopback',server:'next start'},null,2)+'\n');
});

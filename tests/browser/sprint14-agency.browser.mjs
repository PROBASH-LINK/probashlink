import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {masterId,delegateId} from '../fixtures/sprint12-master.mjs';
import {signInCentral} from '../fixtures/sprint13-central.mjs';
import {agencyAdminId,agencyStaffId,seedSprint14,seedScheduledInterviews} from '../fixtures/sprint14-agency.mjs';
import {withDashboardBrowser} from '../fixtures/dashboard-browser.mjs';

const checks=[], output=process.env.SPRINT14_EVIDENCE;
function pass(name){checks.push(name);console.log(name);}
const methods={
  s11_access_context:[],s14_agency_context:[],s14_my_invitations:[],
  s14_answer_invitation:['p_id','p_accept','p_confirmed'],
  s14_agency_workspace:['p_agency','p_section','p_query','p_status','p_offset','p_limit'],
  s14_agency_staff_member:['p_agency','p_staff_id'],
  s14_agency_invite:['p_agency','p_staff_id','p_role','p_expected','p_confirmed'],
  s14_agency_staff_access:['p_agency','p_staff_id','p_role','p_state','p_permissions','p_expected','p_confirmed'],
  s14_agency_task_status:['p_agency','p_id','p_status','p_expected','p_version','p_confirmed'],
};
await withDashboardBrowser({seed:seedSprint14,methods,playwright:process.env.SPRINT14_PLAYWRIGHT,
  chrome:process.env.SPRINT14_CHROME,appPort:44872,apiPort:44871},async({db,origin,sessionCookie,ctx,page,newContext})=>{
  const get=path=>ctx.request.get(origin+path);
  const post=(path,body)=>ctx.request.post(origin+path,{headers:{Origin:origin},data:body});
  const read=async path=>{const r=await get(path);assert.equal(r.status(),200,await r.text());return r.json();};
  const api='/api/agency-admin/';
  const workspace=(view,resource,agency='alislah')=>api+'workspace?'+new URLSearchParams({agency,view,...(resource?{resource}:{})});
  const member=api+'staff/member?agency=alislah&id=2';
  const confirm=async(path,press)=>{const [r]=await Promise.all([page.waitForResponse(r=>r.url()===origin+api+path&&r.request().method()==='POST'),press()]);assert.equal(r.status(),200);};
  assert.equal((await get(api+'context')).status(),401);
  await ctx.addCookies([sessionCookie(delegateId)]);
  assert.equal((await get(api+'context')).status(),403);
  await ctx.addCookies([sessionCookie(agencyAdminId)]);
  assert.equal((await read('/api/auth/session')).agencyDashboard,true);
  await page.goto(origin+'/login');await page.waitForURL('**/agency-admin');
  await page.getByRole('heading',{name:'Agency Admin',exact:true}).waitFor();
  assert.deepEqual((await read(api+'context')).assignments.map(row=>row.agencyId),['alislah']);
  pass('Sign-in and restored session open the verified own-agency dashboard; unrelated accounts denied');
  assert.equal((await get(workspace('staff','staff','mahmuda'))).status(),403);
  assert.equal((await get('/agency-admin?agency=mahmuda')).status(),404);
  assert.equal((await get('/agency-admin?role=master_admin')).status(),404);
  assert.equal((await get('/api/central/assignments')).status(),403);
  assert.equal((await get('/api/master/administration?view=users')).status(),403);
  pass('Direct URL and API enforce own agency, Central and Master boundaries');
  const finance=await read(workspace('finance','finance'));assert.ok(finance.rows.length);
  await page.getByRole('button',{name:'Finance',exact:true}).click();
  await page.getByRole('heading',{name:'Finance',exact:true}).waitFor();
  await page.getByText(new RegExp('#'+finance.rows[0].id+'$')).first().waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(output)await page.screenshot({path:resolve(output,'desktop-agency.png'),animations:'disabled'});
  assert.equal((await get(workspace('finance','finance','mahmuda'))).status(),403);
  pass('Desktop Finance displays only selected-agency receipt records');
  for(const resource of ['passport','visa','medical','documents']){
    const result=await read(workspace('recruitment',resource));
    assert.equal(result.state,'available');
    assert.ok(!JSON.stringify(result).includes('SYNTHETIC-PASSPORT-SECRET')&&!JSON.stringify(result).includes('private.invalid'));
  }
  assert.equal((await read(workspace('recruitment','passport')+'&q=missing-synthetic-record')).state,'empty');
  const interviews=await read(workspace('recruitment','interviews'));assert.equal(interviews.state,'unavailable');
  await db.transaction(async tx=>{
    await tx.exec('reset role');
    await seedScheduledInterviews(tx);
  });
  const scheduled=await read(workspace('recruitment','interviews'));
  assert.equal(scheduled.state,'available');assert.equal(scheduled.total,3);
  assert.deepEqual(scheduled.rows.map(r=>r.id).sort(),['1401','1402','1403']);
  pass('Recruitment and documents conceal sensitive data; scheduled interviews exclude referral records');
  for(const [view,resource] of [['settings','profile'],['settings','preferences'],['communications','conversations'],['communications','notifications'],['reports','overview'],['audit','audit']]){
    const result=await read(workspace(view,resource));assert.equal(result.agencyId,'alislah');
    assert.equal(result.state,'available');
    if(resource==='conversations')assert.equal(result.total,2);
    if(resource==='notifications')assert.deepEqual(result.rows.map(r=>r.status),['delivered']);
  }
  pass('Agency settings, official communications, reports and audit use their own authorized sources');
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Tasks',exact:true}).click();
  const task=(await read(workspace('tasks','tasks'))).rows.find(r=>r.id==='1301');assert.ok(task?.action);
  const row=page.getByRole('listitem').filter({has:page.getByText(new RegExp('#'+task.id+'$'))});
  await row.getByRole('combobox').selectOption('completed');await row.getByRole('button',{name:'Review change',exact:true}).click();
  assert.equal((await read(workspace('tasks','tasks'))).rows.find(r=>r.id===task.id).status,task.status);
  assert.equal((await post(api+'tasks/status',{agency:'mahmuda',id:task.id,status:'completed',expected:task.action.revision,version:task.action.version,confirmed:true})).status(),403);
  await confirm('tasks/status',()=>row.getByRole('button',{name:'Confirm change',exact:true}).click());
  assert.equal((await read(workspace('recruitment','inquiries'))).rows.find(r=>r.id===task.id).status,'completed');
  pass('Confirmed task update persists through the assigned record writer; cross-agency writes are denied');
  await page.getByRole('button',{name:'Staff',exact:true}).click();
  const getStaff=async()=>{const detail=await read(member);assert.ok(detail.manageable,JSON.stringify(detail));return detail;};
  const openStaff=async()=>{
    const m=await getStaff();
    const label=m.label.replace(/^রাউটিং কর্মী/,'Routing staff');
    const card=page.locator('li').filter({has:page.getByText(label,{exact:true})}).filter({has:page.getByRole('button',{name:'Staff access',exact:true})}).first();
    if(await card.getByRole('button',{name:'Staff access',exact:true}).getAttribute('aria-expanded')!=='true'){
      await card.getByRole('button',{name:'Staff access',exact:true}).click();
    }
    await card.getByRole('combobox',{name:/^Staff role/}).selectOption('operations_staff');
    return card;
  };
  let card=await openStaff();
  await card.getByRole('button',{name:'Review invitation',exact:true}).click();
  assert.equal((await getStaff()).invitations.length,0);
  await confirm('staff/invite',()=>card.getByRole('button',{name:'Confirm change',exact:true}).click());
  const invited=await getStaff();
  assert.ok(invited.invitations.some(i=>i.role==='operations_staff'&&i.state==='pending'));
  assert.ok(!invited.grants.some(g=>g.role==='operations_staff'&&g.state==='active'));
  pass('Agency Admin can invite a verified staff member without activating a grant');
  const offer=invited.invitations.find(i=>i.role==='operations_staff');
  assert.equal((await post(api+'invitations',{id:offer.id,accept:true,confirmed:true})).status(),403);
  const recipient=await newContext();await recipient.addCookies([sessionCookie(agencyStaffId)]);
  const recipientPage=await recipient.newPage();
  try {
    const session=await recipient.request.get(origin+'/api/auth/session');
    assert.equal((await session.json()).agencyInvitation,true);
    const wrongOrigin=await recipient.request.post(origin+api+'invitations',{headers:{Origin:'https://example.invalid'},
      data:{id:offer.id,accept:true,confirmed:true}});
    assert.equal(wrongOrigin.status(),403);
    const unconfirmed=await recipient.request.post(origin+api+'invitations',{headers:{Origin:origin},
      data:{id:offer.id,accept:true,confirmed:false}});
    assert.equal(unconfirmed.status(),400);
    await recipientPage.goto(origin+'/login?intent=agency-invitations');
    await recipientPage.waitForURL('**/agency-invitations');
    await recipientPage.getByRole('button',{name:'গ্রহণ করুন',exact:true}).click();
    assert.equal((await getStaff()).invitations[0].state,'pending');
    const [saved]=await Promise.all([recipientPage.waitForResponse(r=>r.url()===origin+api+'invitations'&&r.request().method()==='POST'),
      recipientPage.getByRole('button',{name:'নিশ্চিত করুন',exact:true}).click()]);
    assert.equal(saved.status(),200);
    assert.ok((await getStaff()).invitations.some(i=>i.state==='accepted'&&i.canFulfill));
    assert.equal((await recipient.request.get(origin+api+'context')).status(),403);
  } finally {await recipient.close();}
  assert.equal((await read(workspace('overview'))).metrics.find(m=>m.key==='pendingStaffApprovals').value,1);
  pass('Only the invited staff account accepts; one approval is visible to the issuing administrator');
  await page.reload();card=await openStaff();
  await card.getByRole('checkbox',{name:'passport.view',exact:true}).check();
  await card.getByRole('button',{name:'Review change',exact:true}).click();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(output)await page.screenshot({path:resolve(output,'mobile-agency.png'),animations:'disabled'});
  await confirm('staff/access',()=>card.getByRole('button',{name:'Confirm change',exact:true}).click());
  const granted=await getStaff();
  assert.ok(granted.grants.find(g=>g.role==='operations_staff')?.effectivePermissions.includes('passport.view'));
  assert.equal((await read(workspace('overview'))).metrics.find(m=>m.key==='pendingStaffApprovals').value,0);
  assert.equal((await post(api+'staff/access',{agency:'alislah',id:'2',role:'master_admin',state:'active',permissions:[],expected:granted.revision,confirmed:true})).status(),400);
  await page.reload();card=await openStaff();
  await card.getByRole('combobox',{name:/^Decision/}).selectOption('suspended');
  await card.getByRole('button',{name:'Review change',exact:true}).click();
  await confirm('staff/access',()=>card.getByRole('button',{name:'Confirm change',exact:true}).click());
  const suspended=(await getStaff()).grants.find(g=>g.role==='operations_staff');
  assert.equal(suspended.state,'suspended');assert.deepEqual(suspended.effectivePermissions,[]);
  pass('Mobile Admin finalizes selected permissions and suspends the same staff grant; platform roles rejected');
  await db.transaction(async tx=>{
    await signInCentral(tx,masterId);
    const r=await tx.query("select public.s11_set_agency_grant($1,'agency_admin','alislah','revoked','{}',null,true) value",[agencyAdminId]);
    assert.equal(r.rows[0].value.ok,true);
  });
  assert.equal((await get(api+'context')).status(),403);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.waitForURL('**/login');
  pass('Master revocation stops the next API request and removes the open dashboard');
  assert.equal(checks.length,10);
  if(output)writeFileSync(resolve(output,'browser.json'),JSON.stringify({checks,transport:'loopback',database:'disposable PostgreSQL-compatible PGlite',desktop:[1366,840],mobile:[390,844]},null,2)+'\n');
});

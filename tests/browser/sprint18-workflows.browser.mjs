import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {withDashboardBrowser} from '../fixtures/dashboard-browser.mjs';
import {installReceiptWriter,cashAccount} from '../fixtures/sprint15-receipt-writer.mjs';
import {seedSprint18,signInWorkflow,workflowSessions,setWorkflowGrant,masterId,auditCentralId,agencyAdminId,leaderId,
  firstMemberId,secondMemberId,otherMemberId,marketingId,financeId,opsId} from '../fixtures/sprint18-workflows.mjs';

const methods={s11_access_context:[],s13_central_agencies:[],s14_agency_context:[],s15_staff_context:[],s16_marketing_context:[],
  s14_agency_workspace:['p_agency','p_section','p_query','p_status','p_offset','p_limit'],s15_staff_workspace:['p_role','p_agency','p_section','p_query','p_status','p_offset','p_limit'],
  s18_workflow_read:['p_role','p_agency','p_view','p_status','p_module','p_offset','p_limit','p_assignee'],s18_workflow_action:['p_role','p_agency','p_command'],
  app_receipt_accounts_snapshot:['p_company'],s15_staff_receipt_options:['p_role','p_agency','p_query','p_offset','p_limit'],
  s17_audit_read:['p_role','p_agency','p_from','p_to','p_staff','p_actor_role','p_module','p_action','p_outcome','p_query','p_cursor_at','p_cursor_id','p_limit']};
const evidence=process.env.SPRINT18_EVIDENCE,writer=process.env.SPRINT15_RECEIPT_SOURCE,checks=[];
function pass(s){checks.push(s);console.log(s);}
async function seed(db){
  await seedSprint18(db);
  if(writer){
    await installReceiptWriter(db,writer,financeId);
    const {rows}=await db.query("select permissions from app_private.s11_agency_grants where user_id=$1 and role='agency_admin' and agency_id='alislah'",[agencyAdminId]);
    await signInWorkflow(db,masterId);
    await setWorkflowGrant(db,agencyAdminId,'agency_admin',[...new Set([...rows[0].permissions,'finance.payment.verify','finance.payment.view','workflow.approve'])]);
    await db.exec('reset role');
  }
}
// The original cash gateway reads only this signed-in fixture member and their organization.
async function readTable(db,subject,url,accept){
  return db.transaction(async tx=>{
    await tx.exec('set local role none');
    const org=(url.searchParams.get('organization_id')??url.searchParams.get('id'))?.replace(/^eq\./,'')??null;
    if(url.pathname.endsWith('/app_organizations'))return (await tx.query(`select o.id,o.active from public.app_organizations o
       join public.app_memberships m on m.organization_id=o.id where m.user_id=$1 and m.active and o.active and o.id=$2`,[subject,org])).rows[0]??null;
    const rows=(await tx.query(`select user_id,organization_id,active,permissions,portal from public.app_memberships
      where user_id=$1 and active and ($2::uuid is null or organization_id=$2)`,[subject,org])).rows;
    return accept?.includes('vnd.pgrst.object')?rows[0]??null:rows;
  });
}
await withDashboardBrowser({seed,methods,sessionIds:workflowSessions,signInAs:signInWorkflow,readTable,
  chrome:process.env.SPRINT18_CHROME,playwright:process.env.SPRINT18_PLAYWRIGHT,appPort:45162,apiPort:45161},
async({db,origin,page,ctx,sessionCookie})=>{
  ctx.setDefaultTimeout(15000);
  const api='/api/workflow-center',home='/workflow-center',agency='alislah';
  const url=(path,role,a,extra={})=>origin+path+'?'+new URLSearchParams({role,...(a?{agency:a}:{}),...extra});
  const button=(label,within=page)=>within.getByRole('button',{name:label,exact:true});
  const queue=()=>page.getByRole('navigation',{name:'Workflow navigation'});
  const dialog=()=>page.getByRole('dialog'),task=id=>page.locator('[data-task-id="'+id+'"]');
  const choose=(root,title,v)=>root.getByRole('combobox',{name:new RegExp('^'+title)}).selectOption(v);
  async function read(role,a,view='tasks',more={}){
    const r=await ctx.request.get(url(api,role,a,{view,...more}));assert.equal(r.status(),200,await r.text());return r.json();
  }
  const listening=(role,a,view='tasks')=>page.waitForResponse(r=>{
    const u=new URL(r.url());return u.pathname===api&&r.request().method()==='GET'&&u.searchParams.get('role')===role&&
      u.searchParams.get('agency')===(a||null)&&u.searchParams.get('view')===view;
  });
  async function login(who,role,a=agency){
    await ctx.addCookies([sessionCookie(who)]);
    const document=await page.goto(url(home,role,a));assert.equal(document.status(),200);
    await page.getByRole('heading',{name:'Workflow & Approval Center',exact:true}).waitFor();
    await page.getByText(/Checked/).first().waitFor();
    assert.equal(await page.getByRole('combobox',{name:'Workspace role',exact:true}).inputValue(),role);
    assert.equal((await read(role,a)).userId,who);
  }
  async function press(action,id,configure){
    await button(action,id?task(id):page).click();
    if(configure)await configure(dialog());
    await button('Review action',dialog()).click();
    await page.getByRole('dialog',{name:'Confirm workflow action'}).waitFor();
    const [r]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname===api&&r.request().method()==='POST'),button('Confirm action',dialog()).click()]);
    assert.equal(r.status(),200,await r.text());const response=await r.json(),sent=r.request().postDataJSON();
    assert.equal(sent.command.confirmed,true);assert.ok(sent.expectedUserId);await dialog().waitFor({state:'hidden'});
    return {response,sent};
  }
  const section=async(label,role,view,a=agency)=>{
    const [r]=await Promise.all([listening(role,a,view),button(label,queue()).click()]);
    assert.equal(r.status(),200,await r.text());return r.json();
  };
  const snap=async(label)=>{if(evidence)await page.screenshot({path:resolve(evidence,label+'.png'),animations:'disabled'});};
  assert.equal((await ctx.request.get(url(api,'master_admin',null))).status(),401);
  const guest=await ctx.request.get(origin+home,{maxRedirects:0});assert.match(guest.headers().location,/\/login/);
  await login(masterId,'master_admin',null);assert.equal(await button('Create task').count(),0);
  for(const [id,role] of [[auditCentralId,'central_admin'],[agencyAdminId,'agency_admin'],[financeId,'finance_staff'],[opsId,'operations_staff'],[leaderId,'team_leader'],[marketingId,'marketing_staff']]){
    await login(id,role);assert.equal((await ctx.request.get(url(api,role,'s18-unassigned'))).status(),403);
  }
  pass('All seven verified roles enter their scoped queues and cross-agency requests are denied');

  for(const [id,path,role] of [[auditCentralId,'/central?agency=alislah','central_admin'],[agencyAdminId,'/agency-admin?agency=alislah','agency_admin'],
    [firstMemberId,'/staff-dashboard?role=operations_staff&agency=alislah','operations_staff'],[marketingId,'/marketing-dashboard?agency=alislah','marketing_staff']]){
    await ctx.addCookies([sessionCookie(id)]);await page.goto(origin+path);const link=page.getByRole('link',{name:'Workflows & approvals',exact:true});
    const target=new URL(await link.getAttribute('href'),origin);assert.equal(target.pathname,home);assert.equal(target.searchParams.get('role'),role);
    assert.equal(target.searchParams.get('agency'),agency);await link.click();await page.getByRole('heading',{name:'Workflow & Approval Center',exact:true}).waitFor();
  }
  for(const [id,role,native] of [[agencyAdminId,'agency_admin','/agency-admin?agency=alislah&section=tasks'],[leaderId,'team_leader','/staff-dashboard?agency=alislah&role=team_leader&section=teamTasks']]){
    await ctx.addCookies([sessionCookie(id)]);await page.goto(origin+native);
    const entry=page.getByRole('link',{name:'Assign or reassign operational tasks',exact:true});
    await entry.click();await page.waitForURL(url(home,role,agency));await page.getByRole('heading',{name:'Workflow & Approval Center',exact:true}).waitFor();
  }
  pass('Four dashboard entries and both native follow-up sections open the current role and agency in Workflow Center');

  await login(leaderId,'team_leader');await button('Create task').click();
  await choose(dialog(),'Task module','internal');await choose(dialog(),'Task purpose','review');
  const picker=dialog().getByRole('combobox',{name:/^Assignee/});
  await picker.selectOption(firstMemberId+'|operations_staff');
  assert.ok(!(await picker.locator('option').evaluateAll(items=>items.map(i=>i.value))).includes(otherMemberId+'|operations_staff'));
  await choose(dialog(),'Priority','high');
  await dialog().getByLabel('Due date and time (Dhaka)').fill('2020-01-01T13:30');
  await button('Review action',dialog()).click();
  assert.equal((await read('team_leader',agency)).items.length,0);
  await snap('desktop-confirm-create');await button('Cancel',dialog()).click();assert.equal((await read('team_leader',agency)).items.length,0);
  const created=await press('Create task',null,async d=>{
    await choose(d,'Task module','internal');await choose(d,'Task purpose','review');await choose(d,'Assignee',firstMemberId+'|operations_staff');await choose(d,'Priority','high');
    await d.getByLabel('Due date and time (Dhaka)').fill('2020-01-01T13:30');
  });
  const id=created.response.id;assert.equal(created.sent.command.dueAt,'2020-01-01T07:30:00.000Z');assert.equal(created.response.status,'assigned');
  const roster=await section('Team workload','team_leader','recipients');const member=roster.items.find(v=>v.id===firstMemberId&&v.role==='operations_staff');
  assert.ok(member.workload.open===1&&member.workload.overdue===1);
  await page.locator('li').filter({hasText:member.label}).getByRole('button',{name:'View member tasks'}).click();
  await task(id).waitFor();const change=await press('Reassign task',id,async d=>{
    await choose(d,'Assignee',secondMemberId+'|operations_staff');await choose(d,'Decision reason','workload');
  });
  assert.equal(change.sent.command.version,1);assert.equal(change.response.version,2);
  await login(firstMemberId,'operations_staff');assert.equal((await read('operations_staff',agency,'mine')).total,0);
  pass('Team Leader can review, cancel, create and reassign within the verified team; workload and former assignee visibility follow the committed assignment');

  await page.setViewportSize({width:390,height:844});await login(secondMemberId,'operations_staff');
  const reminders=await section('Reminders & escalations','operations_staff','reminders');assert.ok(reminders.items.some(v=>v.taskId===id&&v.kind==='overdue'&&v.delivery==='internal'));
  await section('My tasks','operations_staff','mine');await press('Start work',id);await press('Submit for review',id);
  assert.deepEqual((await read('operations_staff',agency,'submitted')).items.map(v=>v.id),[id]);
  await login(agencyAdminId,'agency_admin');await section('Pending approvals','agency_admin','approvals');
  await press('Request correction',id,d=>choose(d,'Decision reason','incomplete'));
  await login(secondMemberId,'operations_staff');await section('Correction requests','operations_staff','corrections');
  await press('Start work',id);await section('My tasks','operations_staff','mine');await press('Submit for review',id);
  await login(agencyAdminId,'agency_admin');await section('Pending approvals','agency_admin','approvals');
  await press('Approve request',id);await login(secondMemberId,'operations_staff');await press('Complete task',id);
  assert.equal((await read('operations_staff',agency,'reminders')).items.filter(v=>v.taskId===id).length,0);
  const history=await section('Workflow history','operations_staff','history');assert.ok(history.items.some(v=>v.taskId===id&&v.action==='complete'));
  await button('বাংলা').click();await page.getByRole('heading',{name:'কাজ ও অনুমোদন কেন্দ্র',exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.getByRole('listitem').first().scrollIntoViewIfNeeded();await snap('mobile-workflow-history');await button('English').click();
  pass('Mobile submit, correction, independent approval, completion, reminder removal and Bengali history track the same task across identities');

  await page.setViewportSize({width:1280,height:800});await login(marketingId,'marketing_staff');
  const catalog=await read('marketing_staff',agency,'sources',{module:'lead'});const crm=catalog.items.find(v=>v.id==='1601');assert.ok(crm);
  const native=await press('Create task',null,async d=>{
    await choose(d,'Task module','lead');await choose(d,'Assignee',marketingId+'|marketing_staff');await choose(d,'Source record',crm.id);
  });
  assert.equal(native.sent.command.sourceRevision,crm.revision);assert.equal(native.sent.command.recordId,crm.id);
  const model=(await read('marketing_staff',agency)).items.find(v=>v.id===native.response.id);
  assert.equal(model.recordId,crm.id);assert.ok(model.actions.every(a=>a!=='reassign'));
  assert.ok(await page.getByRole('link',{name:'Lead follow-up'}).isVisible());
  pass('Marketing creates a follow-up only from the verified CRM record and its observed revision; native lead ownership is preserved');

  if(writer){
    await login(financeId,'finance_staff');
    // The login dispatcher establishes the independently verified legacy home for the native cash gateway.
    const session=await ctx.request.get(origin+'/api/auth/session');assert.equal(session.status(),200);
    assert.equal((await session.json()).staffDashboard,true);
    const catalog=await read('finance_staff',agency,'sources',{module:'finance'}),passport=catalog.items.find(v=>v.id==='1502');assert.ok(passport);
    const finance=await press('Create task',null,async d=>{
      await choose(d,'Task module','finance');await choose(d,'Assigned applicant',passport.id);await choose(d,'Cash account',cashAccount);
      await d.getByLabel('Partial payment (BDT)').fill('1.25');
    });
    assert.equal(finance.sent.command.sourceRevision,passport.revision);assert.match(finance.sent.command.receipt.revision,/^[a-f0-9]{64}$/);
    const fid=finance.response.id;await press('Start work',fid);await press('Submit for review',fid);
    const maker=(await read('finance_staff',agency)).items.find(t=>t.id===fid);assert.ok(!maker.actions.some(a=>['verify','approve','execute'].includes(a)));
    await login(agencyAdminId,'agency_admin');await press('Verify payment',fid);
    await login(masterId,'master_admin',agency);await press('Approve request',fid);
    const count=async()=>db.transaction(async tx=>{await tx.exec('reset role');return Number((await tx.query('select count(*) n from public.money_receipts where passport_id=1502')).rows[0].n);});
    const before=await count();await login(financeId,'finance_staff');await press('Post approved receipt',fid);assert.equal(await count(),before+1);
    const final=(await read('finance_staff',agency)).items.find(t=>t.id===fid);assert.equal(final.status,'completed');assert.equal(final.verifiedBy,agencyAdminId);assert.equal(final.decidedBy,masterId);
    pass('Synthetic partial receipt uses separate source and balance versions, an independent verifier and approver, and exactly one maker-confirmed ledger posting');
  }
  await login(leaderId,'team_leader');await read('team_leader',agency);
  await db.transaction(async tx=>{await signInWorkflow(tx,masterId);await setWorkflowGrant(tx,leaderId,'team_leader',[],'revoked');});
  await button('Refresh').click();await page.getByRole('heading',{name:'Workflow & Approval Center'}).waitFor({state:'hidden'});
  assert.equal((await ctx.request.get(url(api,'team_leader',agency))).status(),403);
  pass('Revocation removes the active workspace and rejects the next scoped request');
});
if(evidence)await writeFile(resolve(evidence,'workflow-browser.json'),JSON.stringify({checks},null,2)+'\n');
console.log('Sprint 18 local Chromium checks passed:',checks.length);

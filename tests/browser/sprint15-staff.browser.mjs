import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {withDashboardBrowser} from '../fixtures/dashboard-browser.mjs';
import {masterId,centralId,sessions} from '../fixtures/sprint12-master.mjs';
import {cashAccount,installReceiptWriter} from '../fixtures/sprint15-receipt-writer.mjs';
import {signInCentral} from '../fixtures/sprint13-central.mjs';
import {financeId,opsId,leaderId,seedSprint15} from '../fixtures/sprint15-staff.mjs';

const checks=[],out=process.env.SPRINT15_EVIDENCE;
function pass(check){checks.push(check);console.log(check);}
const methods={s11_access_context:[],s15_staff_context:[],app_receipt_accounts_snapshot:['p_company'],
  s15_staff_workspace:['p_role','p_agency','p_section','p_query','p_status','p_offset','p_limit'],
  s15_staff_task_status:['p_role','p_agency','p_id','p_status','p_expected','p_version','p_confirmed'],
  s15_staff_task_followup:['p_role','p_agency','p_id','p_due','p_expected','p_version','p_confirmed'],
  s15_staff_workflow_options:['p_role','p_agency','p_section','p_id'],
  s15_staff_workflow_update:['p_role','p_agency','p_section','p_id','p_value','p_expected','p_confirmed'],
  s15_staff_document:['p_role','p_agency','p_id'],
  s15_staff_receipt_options:['p_role','p_agency','p_query','p_offset','p_limit'],
  s15_staff_receipt_create:['p_role','p_agency','p_passport','p_account','p_request','p_amount','p_expected','p_confirmed']};
// Model only the caller's verified memberships and home organization for the original receipt gateway.
async function readTable(db,userId,url,accept) {
  return db.transaction(async tx=>{
    await tx.exec('set local role none');
    const org=(url.searchParams.get('organization_id')??url.searchParams.get('id'))?.replace(/^eq\./,'');
    if(url.pathname.endsWith('app_organizations')){
      return (await tx.query(`select o.id,o.active from public.app_organizations o join public.app_memberships m
        on m.organization_id=o.id where m.user_id=$1 and m.active and o.active and o.id=$2`,[userId,org])).rows[0]??null;
    }
    const rows=(await tx.query(`select user_id,organization_id,active,permissions,portal from public.app_memberships
      where user_id=$1 and active and ($2::uuid is null or organization_id=$2)`,[userId,org??null])).rows;
    return accept?.includes('vnd.pgrst.object')?rows[0]??null:rows;
  });
}
const writerSource=process.env.SPRINT15_RECEIPT_SOURCE;
const workflowSource=process.env.SPRINT15_OPERATIONS_SOURCE;
async function seed(db){
  await seedSprint15(db);
  sessions.set(leaderId,leaderId.replace(/^1/,'2'));
  if(writerSource)await installReceiptWriter(db,writerSource,financeId);
  if(workflowSource){
    const {installOperationsWriter}=await import('../fixtures/sprint15-operations-writer.mjs');
    await installOperationsWriter(db,workflowSource);
  }
}
await withDashboardBrowser({seed,methods,readTable,chrome:process.env.SPRINT15_CHROME,playwright:process.env.SPRINT15_PLAYWRIGHT,
  appPort:44972,apiPort:44971},async({db,origin,sessionCookie,ctx,page,newContext})=>{
  const base='/api/staff-dashboard/';
  const get=(path,context=ctx)=>context.request.get(origin+path);
  const read=async(path,context=ctx)=>{const r=await get(path,context);assert.equal(r.status(),200,await r.text());return r.json();};
  const resource=(role,section,agency='alislah')=>base+'workspace?'+new URLSearchParams({role,agency,section});
  const target=(role,section='overview',agency='alislah')=>'/staff-dashboard?'+new URLSearchParams({role,agency,section});
  async function roleGrant(user,role,agency,keys,state='active') {
    await db.transaction(async tx=>{await signInCentral(tx,masterId);
      const r=await tx.query('select public.s11_set_agency_grant($1,$2,$3,$4,$5,null,true) as r',[user,role,agency,state,keys]);
      assert.equal(r.rows[0].r.ok,true,JSON.stringify(r.rows[0].r));});
  }
  assert.equal((await get(base+'context')).status(),401);
  for(const id of [masterId,centralId]){
    await ctx.addCookies([sessionCookie(id)]);
    assert.equal((await get(base+'context')).status(),403);
  }
  pass('Anonymous, Master-only and Agency Admin-only sessions cannot enter the staff APIs');
  const demo=await newContext();
  try{
    const view=await demo.newPage();
    for(const [slug,label] of [['alislah','AL ISLAH'],['thawabet','THAWABET'],['srp','SRP'],['mahmuda','MAHMUDA'],['fly-ayman','FLY AYMAN']]){
      const response=await view.goto(origin+'/demo/'+slug);
      assert.equal(response.status(),200,slug);
      await view.getByRole('heading',{level:1,name:label,exact:true}).waitFor();
      await view.getByRole('navigation',{name:'Demo dashboard sections'}).waitFor();
    }
    pass('All five public synthetic demos render their own agency heading and dashboard navigation');
  }finally{await demo.close();}
  await ctx.addCookies([sessionCookie(financeId)]);
  assert.equal((await read('/api/auth/session')).staffDashboard,true);
  await page.goto(origin+'/login');await page.waitForURL('**/staff-dashboard');
  await page.getByRole('heading',{name:'Staff Dashboard',exact:true}).waitFor();
  await page.getByRole('button',{name:'Money receipts',exact:true}).click();
  await page.getByRole('heading',{name:'Money receipts',exact:true}).waitFor();
  const ledger=await read(resource('finance_staff','receipts'));
  assert.equal(ledger.state,'available');assert.ok(ledger.rows.length);
  await page.getByRole('listitem').filter({hasText:ledger.rows[0].id}).first().waitFor();
  assert.equal(await page.getByRole('button',{name:'My team',exact:true}).count(),0);
  assert.equal((await get(resource('finance_staff','passport'))).status(),403);
  for(const p of ['/api/agency-admin/context','/api/central/assignments','/api/master/administration?view=users'])
    assert.equal((await get(p)).status(),403);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(out)await page.screenshot({path:resolve(out,'desktop-finance.png'),animations:'disabled'});
  pass('Finance login opens the shared desktop shell, renders scoped receipts and rejects senior dashboards');

  if(writerSource) {
    assert.equal(await page.getByRole('button',{name:'Create cash receipt'}).count(),0);
    const assignment=(await read(base+'context')).assignments.find(a=>a.role==='finance_staff'&&a.agencyId==='alislah');
    const keys=[...new Set([...assignment.permissions,'finance.receipt.create','finance.payment.verify','finance.payment.approve'])];
    await roleGrant(financeId,'finance_staff','alislah',keys);
    await page.goto(origin+target('finance_staff','receipts'));
    await page.getByRole('button',{name:'Create cash receipt'}).click();
    await page.getByRole('combobox',{name:'Assigned passport',exact:true}).selectOption('1502');
    await page.getByRole('combobox',{name:'Cash account',exact:true}).selectOption(cashAccount);
    await page.getByLabel('Receipt amount (BDT)').fill('12.34');
    await page.getByRole('button',{name:'Review receipt'}).click();
    const modal=page.getByRole('dialog',{name:'Confirm approved cash receipt'});
    await modal.waitFor();
    const [posted]=await Promise.all([page.waitForResponse(r=>r.url().endsWith(base+'receipts/create')&&r.request().method()==='POST'),
      modal.getByRole('button',{name:'Confirm change'}).click()]);
    assert.equal(posted.status(),200,await posted.text());const result=await posted.json();
    assert.equal(result.ok,true);assert.equal(result.status,'approved');assert.equal(Number(result.amount),12.34);
    const journal=await db.transaction(async tx=>{
      await tx.exec('set local role none');
      return tx.query('select amount_minor,actor_id from receipt_accounts_private.journal where receipt_id=$1',[result.id]);
    });
    assert.equal(journal.rows.length,1);assert.equal(Number(journal.rows[0].amount_minor),1234);assert.equal(journal.rows[0].actor_id,financeId);
    pass('Expressly authorized cash receipt posts through the original ledger after a desktop confirmation');
  }
  const ops=await newContext();await ops.addCookies([sessionCookie(opsId)]);const opPage=await ops.newPage();
  const leader=await newContext();await leader.addCookies([sessionCookie(leaderId)]);const teamPage=await leader.newPage();
  try{
    assert.equal((await read('/api/auth/session',ops)).staffDashboard,true);
    await opPage.setViewportSize({width:390,height:844});
    await opPage.goto(origin+target('operations_staff','passport'));
    await opPage.getByRole('heading',{name:'Passports',exact:true}).waitFor();
    for(const section of ['passport','visa','medical','bmet','flight','iqama','documents']){
      const w=await read(resource('operations_staff',section),ops);assert.equal(w.state,'available',section);
      assert.ok(w.rows.some(r=>r.id==='1501'),section);
      assert.ok(!w.rows.some(r=>r.id==='1502'),section);
      assert.doesNotMatch(JSON.stringify(w),/SYNTHETIC-PASSPORT-SECRET|private\.invalid|storage\/v1\/object/);
    }
    const docs=await read(resource('operations_staff','documents'),ops);
    assert.equal(docs.rows.find(r=>r.id==='1501').documentUrl,base+'documents/1501?role=operations_staff&agency=alislah');
    assert.equal((await get(base+'documents/1502?role=operations_staff&agency=alislah',ops)).status(),403);
    assert.equal((await get(base+'documents/1501?role=team_leader&agency=alislah',leader)).status(),403);
    assert.equal((await get(target('finance_staff','finance'),ops)).status(),404);
    assert.equal((await get(resource('operations_staff','passport','mahmuda'),ops)).status(),403);
    assert.equal((await read(resource('operations_staff','passport')+'&q=impossible-synthetic-label',ops)).state,'empty');
    pass('Operations reads all six workflows and document status for its assigned applicant only');

    if(workflowSource){
      await opPage.getByRole('button',{name:'Medical',exact:true}).click();
      const record=opPage.getByRole('listitem').filter({hasText:'1501'});
      await record.getByRole('button',{name:'Check available updates'}).click();
      await record.getByRole('combobox',{name:'New processing status'}).selectOption('IN-PROGRESS');
      await record.getByRole('button',{name:'Review update'}).click();
      const [saved]=await Promise.all([opPage.waitForResponse(r=>r.url().endsWith(base+'workflow/update')&&r.request().method()==='POST'),
        opPage.getByRole('dialog').getByRole('button',{name:'Confirm change'}).click()]);
      assert.equal(saved.status(),200,await saved.text());
      const log=await db.transaction(async tx=>{
        await tx.exec('set local role none');
        return tx.query("select new_value,actor_id from app_private.operations_work_audit where company='alislah' and passport_id=1501 and field='medical_status'");
      });
      assert.deepEqual(log.rows,[{new_value:'IN-PROGRESS',actor_id:opsId}]);
      const activity=await read(resource('operations_staff','activity'),ops);
      assert.ok(activity.rows.some(row=>row.label==='medical.workflow.updated'));
      pass('Confirmed mobile processing change uses the original AL writer and appears in the actor’s own activity');
    }
    await opPage.getByRole('button',{name:'My tasks',exact:true}).click();
    const task=(await read(resource('operations_staff','tasks'),ops)).rows.find(r=>r.id==='1302');
    assert.ok(task?.action);
    const row=opPage.getByRole('listitem').filter({hasText:task.id}).first();
    const when=new Date(Date.now()+72*3600*1000).toISOString().slice(0,16);
    await row.getByLabel('Next follow-up (Dhaka time)').fill(when);
    await row.getByRole('button',{name:'Review follow-up'}).click();
    const [rescheduled]=await Promise.all([opPage.waitForResponse(r=>r.url().endsWith(base+'tasks/followup')&&r.request().method()==='POST'),
      opPage.getByRole('dialog').getByRole('button',{name:'Confirm change'}).click()]);
    assert.equal(rescheduled.status(),200,await rescheduled.text());
    const fresh=(await read(resource('operations_staff','tasks'),ops)).rows.find(r=>r.id===task.id);
    assert.equal(Date.parse(fresh.followUpAt),Date.parse(when+':00+06:00'));
    pass('Mobile follow-up posts the chosen Dhaka time and persists on an independent read');
    await row.getByRole('combobox',{name:'Task status'}).selectOption('completed');
    await row.getByRole('button',{name:'Review change',exact:true}).click();
    const dialog=opPage.getByRole('dialog');await dialog.waitFor();
    assert.equal((await read(resource('operations_staff','tasks'),ops)).rows.find(r=>r.id===task.id).status,task.status);
    assert.ok(await opPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(out)await opPage.screenshot({path:resolve(out,'mobile-operations.png'),animations:'disabled'});
    const [saved]=await Promise.all([opPage.waitForResponse(r=>r.url().endsWith(base+'tasks/status')&&r.request().method()==='POST'),
      dialog.getByRole('button',{name:'Confirm change',exact:true}).click()]);
    assert.equal(saved.status(),200,await saved.text());
    assert.equal((await read(resource('operations_staff','tasks'),ops)).rows.find(r=>r.id===task.id).status,'completed');
    pass('Mobile confirmation performs one versioned change through the original assignee writer');

    assert.equal((await read('/api/auth/session',leader)).staffDashboard,true);
    await teamPage.goto(origin+target('team_leader','team'));
    await teamPage.getByRole('heading',{name:'My team',exact:true}).waitFor();
    const team=await read(resource('team_leader','team'),leader);
    assert.equal(team.state,'available');assert.ok(team.rows.some(r=>r.id==='251'));
    await teamPage.getByRole('listitem').filter({hasText:team.rows.find(r=>r.id==='251').label}).first().waitFor();
    for(const denied of ['documents','receipts'])assert.equal((await get(resource('team_leader',denied),leader)).status(),403);
    assert.equal(await teamPage.getByRole('button',{name:'Documents',exact:true}).count(),0);
    if(out)await teamPage.screenshot({path:resolve(out,'desktop-team.png'),animations:'disabled'});
    pass('Team Leader sees the approved team roster without staff documents or financial rights');

    await roleGrant(financeId,'operations_staff','mahmuda',['passport.view']);
    await page.goto(origin+'/staff-dashboard');
    await page.getByText('Select a role and agency to open your workspace.',{exact:true}).waitFor();
    await page.getByRole('combobox',{name:'Staff role'}).selectOption('finance_staff');
    await page.getByRole('button',{name:'Money receipts',exact:true}).click();
    await page.getByRole('listitem').filter({hasText:ledger.rows[0].id}).first().waitFor();
    await page.getByRole('combobox',{name:'Staff role'}).selectOption('operations_staff');
    await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Money receipts',exact:true}).count(),0);
    assert.ok(!(await page.locator('main').innerText()).includes(ledger.rows[0].label));
    assert.equal((await get(resource('finance_staff','receipts','mahmuda'))).status(),403);
    assert.equal((await read(resource('operations_staff','passport','mahmuda'))).state,'unavailable');
    await page.getByRole('button',{name:'Passports',exact:true}).click();
    await page.getByRole('heading',{name:'Passports',exact:true}).waitFor();
    await page.reload();await page.getByRole('heading',{name:'Passports',exact:true}).waitFor();
    pass('Switching between two role/agency grants clears the earlier finance records and survives reload');

    await teamPage.getByRole('button',{name:'বাংলা',exact:true}).click();
    await teamPage.getByRole('heading',{name:'কর্মী ড্যাশবোর্ড',exact:true}).waitFor();
    await teamPage.getByRole('heading',{name:'আমার দল',exact:true}).waitFor();
    if(out)await teamPage.screenshot({path:resolve(out,'desktop-team-bengali.png'),animations:'disabled'});
    pass('Bengali navigation and active team selection survive a language change');
    await roleGrant(leaderId,'team_leader','alislah',[],'revoked');
    assert.equal((await get(base+'context',leader)).status(),403);
    await teamPage.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await teamPage.waitForURL('**/login');
    pass('Revocation stops the next protected request and closes the open team dashboard');
  } finally {await ops.close();await leader.close();}
  if(out)writeFileSync(resolve(out,'browser.json'),JSON.stringify({checks,desktop:[1366,840],mobile:[390,844],transport:'loopback'},null,2)+'\n');
});

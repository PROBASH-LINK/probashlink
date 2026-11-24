import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {masterId,auditCentralId,agencyAdminId,financeId,opsId,leaderId,marketingId,seedSprint17,signInAudit} from '../fixtures/sprint17-audit.mjs';
import {remoteMemberId,otherMemberId,teamKeys} from '../fixtures/sprint15-staff.mjs';
const scalar=async(db,sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const keys=['role','agency','from','to','staff','actorRole','module','action','outcome','q'];
const args=(f,names)=>names.map(key=>f[key]??null);
function read(db,f){return scalar(db,'select public.s17_audit_read($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',[...args(f,[...keys,'cursorAt','cursorId']),f.limit??25]);}
function download(db,f,request=randomUUID(),confirmed=true){return scalar(db,'select public.s17_audit_export($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[...args(f,keys),request,confirmed]);}
function grant(db,id,role,agency,permissions,state='active',expires=null){return scalar(db,'select public.s11_set_agency_grant($1,$2,$3,$4,$5,$6,true)',[id,role,agency,state,permissions,expires]);}
const admin={role:'master_admin'},central={role:'central_admin',agency:'alislah'};
const refused=(promise,code='42501')=>assert.rejects(promise,e=>e.code===code);

test('Sprint 17 scoped reporting, history, export and lifecycle in disposable PostgreSQL',async t=>{
  const db=new PGlite();t.after(()=>db.close()); await seedSprint17(db);
  await t.test('platform totals, 101 populated agencies, all seven scope types, stable keyset pages and exact filters',async()=>{
    await signInAudit(db,masterId);
    const page=await read(db,{...admin,limit:25});assert.ok(page.summary.total>1600);assert.equal(page.summary.byAgency.filter(g=>g.key?.startsWith('test-')).length,101);
    assert.equal(page.summary.total,page.summary.byAgency.reduce((sum,g)=>sum+g.count,0));assert.equal(page.summary.groupTruncated.byAgency,false);
    assert.equal(page.items.length,25);assert.ok(page.next&&page.hasMore);assert.equal(page.state,'partial');
    const next=await read(db,{...admin,limit:25,cursorAt:page.next.at,cursorId:page.next.id});assert.equal(new Set([...page.items,...next.items].map(e=>e.id)).size,50);
    const slice=await read(db,{...admin,agency:'test-1',action:'permission.changed',q:'permission',outcome:'success',staff:masterId,module:'access'});
    assert.ok(slice.items.length);assert.ok(slice.items.every(e=>e.agencyId==='test-1'&&e.actorId===masterId&&e.module==='access'&&e.action==='permission.changed'&&e.outcome==='success'));
    const agencyHistory=await read(db,{...admin,agency:'test-1',module:'agency'});assert.equal(agencyHistory.state,'partial');
    const empty=await read(db,{...admin,agency:'test-1',module:'exports'});assert.equal(empty.state,'empty');assert.equal(empty.summary.total,0);
    const unm=await read(db,{...admin,module:'documents'});assert.equal(unm.state,'unavailable');assert.equal(unm.summary.total,null);assert.deepEqual(unm.items,[]);
    await refused(read(db,{...admin,from:'2030-01-01',to:'2031-01-01'}),'22023');await refused(read(db,{...admin,cursorId:'x'}),'22023');
  });
  await t.test('central and agency admin cannot browse unassigned agencies; central fourth is refused',async()=>{
    for(const [id,role] of [[auditCentralId,'central_admin'],[agencyAdminId,'agency_admin']]){
      await signInAudit(db,id);const page=await read(db,{role,agency:'alislah'});assert.ok(page.summary.total>0);assert.ok(page.items.every(e=>e.agencyId==='alislah'));assert.ok(page.summary.byAgency.every(g=>g.key==='alislah'));
      for(const agency of [null,'test-80'])await refused(read(db,{role,agency}));await refused(read(db,admin));
    }
    await signInAudit(db,masterId);assert.equal((await grant(db,auditCentralId,'central_admin','test-1',['audit.view'])).ok,true);
    assert.equal((await grant(db,auditCentralId,'central_admin','test-2',['audit.view'])).code,'AGENCY_LIMIT');
  });
  await t.test('each staff sees only their own recorded acts; explicit team permission exposes the bound member only',async()=>{
    for(const [id,role,action] of [[financeId,'finance_staff','receipt.posted'],[opsId,'operations_staff','medical.workflow.updated'],[marketingId,'marketing_staff','lead.status.changed']]){
      await signInAudit(db,id);const f={role,agency:'alislah'};const page=await read(db,f);
      assert.ok(page.items.some(e=>e.action===action),role);assert.ok(page.items.every(e=>e.actorId===id&&e.agencyId==='alislah'&&e.actorKind==='human'));assert.equal(page.canExport,false);
      if(role==='finance_staff'){
        const financial=await read(db,{...f,module:'finance'});assert.ok(financial.summary.total>=1);
        for(const metric of ['approvals','rejections','failed'])assert.equal(financial.summary[metric],null);
      }
      const foreign=await read(db,{...f,staff:agencyAdminId});assert.deepEqual(foreign.items,[]);await refused(download(db,f));await refused(read(db,{...f,agency:'mahmuda'}));
    }
    const f={role:'team_leader',agency:'alislah'};await signInAudit(db,leaderId);const team=await read(db,f);
    assert.ok(team.items.some(e=>e.actorId===remoteMemberId));assert.ok(team.items.every(e=>e.actorId!==otherMemberId&&!e.recordId));
    const blocked=await read(db,{...f,module:'finance'});assert.equal(blocked.state,'denied');assert.equal(blocked.summary.total,null);
    await signInAudit(db,masterId);assert.equal((await grant(db,leaderId,f.role,f.agency,teamKeys)).ok,true);await signInAudit(db,leaderId);
    assert.ok((await read(db,f)).items.every(e=>e.actorId===leaderId));
  });
  await t.test('historical actor role comes from the ledger; fresh record permission is needed after reassignment',async()=>{
    const f={role:'marketing_staff',agency:'alislah',module:'leads'};await signInAudit(db,marketingId);
    const original=(await read(db,f)).items[0];assert.equal(original.actorRole,'marketing_staff');assert.equal(original.recordId,'1601');
    await db.exec('reset role');await db.query("update public.app_record_ownership set assigned_user_id=$1 where table_name='leads' and record_id='1601'",[opsId]);
    await signInAudit(db,marketingId);assert.equal((await read(db,f)).items.length,0);
    await signInAudit(db,masterId);assert.equal((await grant(db,marketingId,'marketing_staff','alislah',[],'revoked')).ok,true);
    const history=await read(db,{...admin,action:'lead.status.changed',actorRole:'marketing_staff'});assert.equal(history.items[0].actorId,marketingId);assert.equal(history.items[0].recordId,null);
    const receipt=(await read(db,{...admin,action:'receipt.posted'})).items[0];assert.equal(receipt.actorId,financeId);assert.equal(receipt.outcome,'success');assert.ok(!('approver' in receipt));
    assert.ok(!/PRIVATE_VALUE|PRIVATE_PHONE|SYNTHETIC-SECRET|https:|account_number/.test(JSON.stringify([history,receipt])));
  });
  await t.test('export limits, explicit permissions, confirmed request, immutable journal and denial after revocation/expiry',async()=>{
    await signInAudit(db,masterId);await refused(download(db,admin),'54000');await refused(download(db,{...admin,agency:'test-1'},randomUUID(),false),'22023');
    const request=randomUUID();await signInAudit(db,auditCentralId);const first=await download(db,central,request);const second=await download(db,central,request);
    assert.equal(first.exportId,second.exportId);assert.deepEqual(first.items,second.items);assert.equal(first.requestId,request);
    await refused(download(db,{...central,module:'access'},request),'40001');await refused(download(db,{...central,agency:'mahmuda'}));
    await refused(db.query('update app_private.s11_audit set export_count=0'));await refused(db.query('delete from app_private.s11_audit'));
    await signInAudit(db,masterId);assert.equal((await grant(db,auditCentralId,'central_admin','alislah',[],'revoked')).ok,true);
    await signInAudit(db,auditCentralId);await refused(read(db,central));await refused(download(db,central,request));
    await signInAudit(db,masterId);
    const renewed=await scalar(db,"select public.s11_set_agency_grant($1,'central_admin','mahmuda','active',array['audit.view'],clock_timestamp()+interval '0.2 seconds',true)",[auditCentralId]);
    assert.equal(renewed.ok,true);await new Promise(resolve=>setTimeout(resolve,250));
    await signInAudit(db,auditCentralId);await refused(read(db,{...central,agency:'mahmuda'}));
    await db.exec('reset role');assert.equal(Number(await scalar(db,'select count(*) from app_private.s11_audit where export_request=$1',[request])),1);
  });
});

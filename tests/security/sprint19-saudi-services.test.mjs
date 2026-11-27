import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {seedSprint19,signInWorkflow,masterId,agencyAdminId,opsId,leaderId,firstMemberId} from '../fixtures/sprint19-saudi-services.mjs';

// Sprint 19 (owner, 27 Nov 2026): which Saudi Hub services an agency ordered for a passport, at the internal/B2B price
// of the price book version in force. Prepared migration, exercised here in an in-memory Postgres; nothing hosted.

const agency='alislah',admin='agency_admin',ops='operations_staff';
const book='saudi-hub-20261127';
const act=async(db,role,command,a=agency)=>(await db.query('select public.s19_saudi_services_action($1,$2,$3) value',[role,a,JSON.stringify(command)])).rows[0].value;
const read=async(db,role,a=agency,passport=null,limit=100)=>(await db.query('select public.s19_saudi_services_read($1,$2,$3,$4) value',[role,a,passport,limit])).rows[0].value;
const record=(passportNo,items,more={})=>({action:'record',requestId:randomUUID(),confirmed:true,passportNo,priceBookVersion:book,channel:'internal',items,...more});
const item=(service,unitAmountMinor,quantity=1)=>({service,quantity,unitAmountMinor});
async function refused(db,call,code='42501',message){
 await db.exec('savepoint expected_refusal');
 try{await assert.rejects(call(),e=>e.code===code&&(message===undefined||e.message===message));}
 finally{await db.exec('rollback to expected_refusal;release expected_refusal');}
}
async function clean(db,fn){await db.exec('reset role;begin');try{await fn();}finally{await db.exec('rollback;reset role');}}

test('Sprint 19 Saudi Hub services per passport',async t=>{
 const db=new PGlite();try{
  await seedSprint19(db);

  await t.test('recording pins the price book version and price; the same request replays, a changed one is refused',()=>clean(db,async()=>{
   await signInWorkflow(db,agencyAdminId);
   const cmd=record('AB1234567',[item('medical',2_000_000),item('takamol',2_500_000),item('mofa_attestation',1_000_000,3)],{passportId:4101});
   const first=await act(db,admin,cmd);
   assert.equal(first.ok,true);assert.equal(first.passportNo,'AB1234567');assert.deepEqual(first.skipped,[]);
   assert.deepEqual(first.items.map(i=>[i.service,i.cycle,i.quantity,i.unitAmountMinor,i.amountMinor,i.status,i.priceBookVersion,i.channel,i.passportId]),
    [['medical',1,1,2000000,2000000,'requested',book,'internal',4101],['takamol',1,1,2500000,2500000,'requested',book,'internal',4101],['mofa_attestation',1,3,1000000,3000000,'requested',book,'internal',4101]]);
   assert.deepEqual(await act(db,admin,cmd),first,'same request, same answer');
   await refused(db,()=>act(db,admin,{...cmd,items:[item('medical',2_000_000)]}),'22023','REQUEST_CONFLICT');
   // A second order for an open service is skipped, not duplicated; a new service joins.
   const again=await act(db,admin,record('ab1234567',[item('medical',2_000_000),item('pre_departure_pack',1_000_000)]));
   assert.deepEqual(again.skipped,['medical']);
   assert.deepEqual(again.items.map(i=>[i.service,i.cycle]),[['medical',1],['pre_departure_pack',1]]);
   const listed=await read(db,admin,agency,'AB1234567');
   assert.equal(listed.total,4);
   assert.deepEqual(listed.items.map(i=>i.service).sort(),['medical','mofa_attestation','pre_departure_pack','takamol']);
   assert.ok(listed.items.every(i=>i.agency===agency&&i.version===1));
  }));

  await t.test('status moves forward only, with a version check, a note on cancel/refund, and a new cycle after completion',()=>clean(db,async()=>{
   await signInWorkflow(db,opsId);
   const [medical]=(await act(db,ops,record('CD7654321',[item('medical',2_000_000)]))).items;
   const status=(status,v,more={})=>({action:'set_status',requestId:randomUUID(),confirmed:true,id:medical.id,version:v,status,...more});
   await refused(db,()=>act(db,ops,status('completed',1)),'22023','INVALID_SERVICE_TRANSITION');
   await refused(db,()=>act(db,ops,status('cancelled',1)),'22023','NOTE_REQUIRED');
   const started=(await act(db,ops,status('in_progress',1))).item;assert.equal(started.status,'in_progress');assert.equal(started.version,2);
   await refused(db,()=>act(db,ops,status('completed',1)),'40001','SERVICE_VERSION_CHANGED');
   const done=(await act(db,ops,status('completed',2))).item;assert.equal(done.status,'completed');
   await refused(db,()=>act(db,ops,status('in_progress',3)),'22023','INVALID_SERVICE_TRANSITION');
   const refunded=(await act(db,ops,status('refunded',3,{note:'Unfit result; service share returned'}))).item;
   assert.equal(refunded.status,'refunded');assert.equal(refunded.note,'Unfit result; service share returned');
   const second=(await act(db,ops,record('CD7654321',[item('medical',2_000_000)]))).items[0];
   assert.equal(second.cycle,2);assert.equal(second.status,'requested');
   await db.exec('reset role'); // the private tables are read as the database owner, never as a dashboard role
   const history=(await db.query('select from_status,to_status from app_private.s19_saudi_service_history h join app_private.s19_saudi_services s on s.id=h.service_id where s.passport_no=$1 order by h.id',['CD7654321'])).rows;
   assert.deepEqual(history,[{from_status:null,to_status:'requested'},{from_status:'requested',to_status:'in_progress'},{from_status:'in_progress',to_status:'completed'},{from_status:'completed',to_status:'refunded'},{from_status:null,to_status:'requested'}]);
  }));

  await t.test('only passport.edit may record, passport.view may read, and no one crosses agencies',()=>clean(db,async()=>{
   await signInWorkflow(db,agencyAdminId);
   await act(db,admin,record('EF1122334',[item('medical',2_000_000)]));
   await refused(db,()=>act(db,admin,record('EF1122334',[item('takamol',2_500_000)]),'mahmuda'));
   await refused(db,()=>read(db,admin,'mahmuda'));
   await signInWorkflow(db,firstMemberId); // passport.view only
   assert.equal((await read(db,ops,agency,'EF1122334')).total,1);
   await refused(db,()=>act(db,ops,record('EF1122334',[item('takamol',2_500_000)])));
   await signInWorkflow(db,leaderId); // team_leader: passport.view, no edit
   assert.equal((await read(db,'team_leader',agency)).total>=1,true);
   await refused(db,()=>act(db,'team_leader',record('EF1122334',[item('takamol',2_500_000)])));
   await signInWorkflow(db,masterId);
   assert.equal((await read(db,'master_admin',agency,'EF1122334')).total,1);
   await db.exec('reset role'); // no signed-in person: the actor helper refuses
   await refused(db,()=>read(db,admin),'42501');
  }));

  await t.test('malformed commands are refused before any write',()=>clean(db,async()=>{
   await signInWorkflow(db,agencyAdminId);
   const bad=async(command,message)=>refused(db,()=>act(db,admin,command),'22023',message);
   await bad({...record('GH1234567',[item('medical',2_000_000)]),confirmed:false},'INVALID_SERVICE_COMMAND');
   await bad({...record('GH1234567',[item('medical',2_000_000)]),extra:1},'INVALID_SERVICE_FIELDS');
   await bad(record('gh',[item('medical',2_000_000)]),'INVALID_SERVICE_FIELDS');
   await bad(record('GH1234567',[item('medical',2_000_000)],{channel:'public'}),'INVALID_SERVICE_FIELDS');
   await bad(record('GH1234567',[item('medical',2_000_000)],{priceBookVersion:'v1'}),'INVALID_SERVICE_FIELDS');
   await bad(record('GH1234567',[]),'INVALID_SERVICE_FIELDS');
   await bad(record('GH1234567',[item('visa',100)]),'INVALID_SERVICE_ITEM');
   await bad(record('GH1234567',[item('medical',0)]),'INVALID_SERVICE_ITEM');
   await bad(record('GH1234567',[item('medical',2_000_000,2)]),'INVALID_SERVICE_ITEM');
   await bad(record('GH1234567',[item('mofa_attestation',1_000_000,21)]),'INVALID_SERVICE_ITEM');
   await bad(record('GH1234567',[item('medical',2_000_000),item('medical',2_000_000)]),'DUPLICATE_SERVICE_ITEM');
   await bad({action:'delete',requestId:randomUUID(),confirmed:true},'INVALID_SERVICE_ACTION');
   await db.exec('reset role');
   assert.equal((await db.query('select count(*)::int n from app_private.s19_saudi_services')).rows[0].n,0);
   assert.equal((await db.query('select count(*)::int n from app_private.s19_saudi_service_requests')).rows[0].n,0);
  }));

  await t.test('the private tables and helpers are closed to every database role',async()=>{
   const grants=(await db.query(`select table_name,grantee from information_schema.role_table_grants where table_schema='app_private' and table_name like 's19_%'`)).rows;
   assert.deepEqual(grants.filter(g=>['anon','authenticated','service_role','PUBLIC'].includes(g.grantee)),[]);
   const fns=(await db.query(`select routine_name,grantee from information_schema.routine_privileges where routine_schema in ('public','app_private') and routine_name like 's19_%' order by 1,2`)).rows;
   assert.deepEqual(fns.filter(f=>f.grantee==='authenticated').map(f=>f.routine_name),['s19_saudi_services_action','s19_saudi_services_read']);
   assert.ok(!fns.some(f=>f.routine_name.startsWith('s19_keys')&&f.grantee!=='postgres'));
  });
 }finally{await db.close();}
});

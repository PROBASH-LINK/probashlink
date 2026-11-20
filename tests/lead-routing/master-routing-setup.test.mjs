import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import ts from 'typescript';
import vm from 'node:vm';
import {setup} from './central-marketplace-fixture.mjs';
const migration=id=>readFile(new URL('../../supabase/migrations/'+id+'.sql',import.meta.url),'utf8');

test('only the verified Master may edit independent information topics and verified staff duty; retries preserve history',async()=>{
 const db=new PGlite();
 try{
   await setup(db);
   for(const agency of ['thawabet','srp','mahmuda','ayman']){
     await db.exec(`create schema ${agency};create schema ${agency}_private;
       create table ${agency}.staff_list(id bigint primary key,name text,role text,on_ad boolean);
       create table ${agency}_private.memberships(staff_id bigint,auth_user_id uuid,access_role text,active boolean,verified_at timestamptz,verified_by uuid)`);
   }
   await db.exec(await migration('20261121000200_marketplace_information_routing'));
   await db.exec(await migration('20261121000300_marketplace_setup_editor'));
   const master=randomUUID(),member=randomUUID(),org=randomUUID(),topic='info-saudi-driver';
   const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
   await db.exec(`create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as
     $$select $1='${master}'::uuid and $2='${org}'::uuid$$`);
   await db.query('insert into public.app_organizations values($1,true)',[org]);
   await db.query('update lead_routing.master_read_control set organization_id=$1',[org]);
   await db.query("insert into lead_routing.marketplace_service values($1,$1,'saudi','driver','চালক','Driver','fixture',now(),null,'information')",[topic]);
   await db.query("insert into lead_routing.campaign_agency values($1,'alislah',true)",[topic]);
   await db.exec("alter table public.staff_list add column name text; insert into public.staff_list values(731,'Staff',true,'Fixture staff')");
   await db.query('insert into auth.users values($1,now(),false,null,null)',[member]);
   await db.query("insert into public.app_memberships values($1,'staff_list','731',$2,true,now(),'management',array['portal.management'])",[org,member]);
   await db.query(`insert into lead_routing.staff(agency,id,position,auth_user_id,staff_role,active,suspended,on_leave,available,
     central_directory_member,availability_source) values('alislah','731',8,$1,'Staff',true,false,false,true,true,'live_crm')`,[member]);
   await db.exec("insert into lead_routing.conversation(account,peer_key,agency,staff) values ('1316430438228100','historic-test-peer','alislah','731')");
   const role=async(subject)=>{await db.exec('reset role');await val("select set_config('test.subject',$1,false)",[subject]);await db.exec('set role authenticated');};
   const read=()=>val('select public.app_master_communication_setup($1)',[org]);
   const edit=(revision,agencies,title='Driver inquiry',id=topic)=>val('select public.app_master_edit_information_topic($1,$2,$3,$4,$5,true,$6)',[org,id,revision,'চালক সম্পর্কে জিজ্ঞাসা',title,agencies]);
   const duty=(revision,start,end)=>val("select public.app_master_edit_communication_duty($1,'alislah','731',$2,'declared_duty',true,$3,$4)",[org,revision,start,end]);
   await role(member);
   await assert.rejects(read(),e=>e.code==='42501');
   await assert.rejects(edit('0'.repeat(64),['srp']),e=>e.code==='42501');
   await assert.rejects(db.query('select * from lead_routing.marketplace_setup_audit'),e=>e.code==='42501');
   await role(master);
   const data=await read();assert.equal(data.topics.length,1);assert.equal(data.staff[0].name,'Fixture staff');
   assert.equal(data.staff[0].source,'live_crm');assert.equal(data.staff[0].start,null);assert.deepEqual(data.topics[0].agencies,['alislah']);
   assert.ok(!JSON.stringify(data).includes(member));
   const saved=await edit(data.topics[0].revision,['srp','ayman']);assert.deepEqual(saved.agencies,['ayman','srp']);
   assert.deepEqual(await edit(data.topics[0].revision,['srp','ayman']),saved);
   await assert.rejects(edit(data.topics[0].revision,['alislah'],'Conflicting'),e=>e.code==='40001');
   await assert.rejects(edit(saved.revision,['bogus']),e=>e.code==='22023');
   await assert.rejects(edit(saved.revision,['srp'],'Other','driver'),e=>e.code==='22023');
   const publicView=await val('select public.app_marketplace_catalog()');
   assert.deepEqual(publicView.offerings.filter(o=>o.serviceId===topic).map(o=>o.agency),['ayman','srp']);
   assert.ok(publicView.offerings.filter(o=>o.serviceId===topic).every(o=>o.opportunityType==='information'));
   const start=new Date(Date.now()-300000).toISOString(),end=new Date(Date.now()+86400000).toISOString();
   const shift=await duty(data.staff[0].revision,start,end);assert.equal(shift.source,'declared_duty');assert.equal(new Date(shift.end).toISOString(),end);
   await assert.rejects(duty(data.staff[0].revision,start,new Date(Date.now()+172800000).toISOString()),e=>e.code==='40001');
   await db.exec("reset role;insert into app_private.employee_deletions values('alislah',731)");
   await role(master);
   assert.equal((await read()).staff.length,0);
   await assert.rejects(duty(shift.revision,start,end),e=>e.code==='42501');
   await db.exec('reset role');assert.equal(await val('select count(*)::int from lead_routing.marketplace_setup_audit'),2);
   assert.deepEqual((await db.query("select agency,staff,version::text from lead_routing.conversation where peer_key='historic-test-peer'")).rows,
      [{agency:'alislah',staff:'731',version:'0'}]);
 }finally{await db.close();}
});

test('Master setup HTTP requires trusted origin and verified Master, rejects additional grants and passes curated fields only', async()=>{
 const src=await readFile(new URL('../../src/app/api/admin/communication/setup/route.ts',import.meta.url),'utf8');
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const writable={current:true},calls=[],owner='verified-master-org';
 class AccessError extends Error {constructor(status,code){super(code);this.status=status;}}
 const auth={central:'https://fixture-central.invalid',allowed:true};
 const modules={
   '@/lib/lead-routing/agency-intake-policy':{masterManagementReadOnly:()=>false},
   '@/lib/lead-routing/missing-master-rpc':{},
   '@/lib/companies/catalog':{isCompanyId:v=>['alislah','srp','thawabet','ayman','mahmuda'].includes(v)},
   '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>true,communicationWritesEnabled:()=>writable.current},
   '@/lib/security/access':{AccessError,accessFailure:e=>Response.json({},{status:e.status??503})},
   '@/lib/security/auth-config':{authConfiguration:async()=>({preview:false,url:auth.central})},
   '@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'},readJson:r=>r.json(),textField:v=>v},
   '@/lib/security/master-owner':{requireMasterOwner:async()=>{if(!auth.allowed)throw new AccessError(403,'denied');
     return {organizationId:owner,supabase:{rpc:async(name,args)=>{calls.push({name,args});return {data:{}};}}};}},
   '@/lib/security/owner-pilot':{ownerPilotOrigin:auth.central},
   '@/lib/security/workspace-origin':{workspaceReadOrigin:r=>r.headers.get('origin')==='https://fixture.invalid',workspaceSameOrigin:r=>r.headers.get('origin')==='https://fixture.invalid'}
 };
 const api={};vm.runInNewContext(js,{exports:api,Response,URL,Date,process:{env:{PROBASHLINK_MASTER_ROUTING_READ:'enabled'}},require:k=>modules[k]});
 const get=(origin='https://fixture.invalid')=>api.GET(new Request('https://fixture.invalid/api/admin/communication/setup',{headers:{origin}}));
 const post=body=>api.POST(new Request('https://fixture.invalid/api/admin/communication/setup',{method:'POST',headers:{origin:'https://fixture.invalid','Content-Type':'application/json'},body:JSON.stringify(body)}));
 assert.equal((await get('https://other.invalid')).status,403);auth.allowed=false;assert.equal((await get()).status,403);auth.allowed=true;
 const topic={action:'topic',id:'info-driver',revision:'a'.repeat(64),bn:'চালক',en:'Driver inquiry',published:true,agencies:['srp']};
 assert.equal((await post({...topic,role:'owner'})).status,400);
 assert.equal((await post({...topic,agencies:['srp','srp']})).status,400);
 writable.current=false;assert.equal((await post(topic)).status,403);writable.current=true;
 assert.equal(calls.length,0);assert.equal((await post(topic)).status,200);
 assert.equal(calls[0].name,'app_master_edit_information_topic');assert.equal(calls[0].args.p_org,owner);
});

import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {fixtureBaseline} from '../lead-routing/central-marketplace-fixture.mjs';

const migration=name=>readFile(new URL(`../../supabase/migrations/${name}.sql`,import.meta.url),'utf8');

test('Founder and organization access governance in isolated PostgreSQL',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  for(const sql of await fixtureBaseline())await db.exec(sql);
  await db.exec(`
    alter table auth.users add column email text, add column email_confirmed_at timestamptz;
    alter table public.staff_list add column name text, add column username text;
    alter table public.app_memberships add column verified_by uuid;
    create or replace function auth.jwt() returns jsonb language sql stable
      as $$ select jsonb_build_object('aal',current_setting('test.aal',true)) $$;
    create or replace function app_private.session_is_active() returns boolean language sql stable
      as $$ select current_setting('test.session',true)='true' $$;
  `);
  const masterCore=(await migration('202611180001_master_delegation')).split('-- Reviewed, hash-guarded updates')[0];
  await db.exec(masterCore.replace('CREATE FUNCTION app_private.master_identity','CREATE OR REPLACE FUNCTION app_private.master_identity')+'\nCOMMIT;');
  await db.exec(await migration('20261126140000_central_organization_lifecycle'));
  await db.exec(await migration('20261126150000_dashboard_access_governance'));
  const ids=Object.fromEntries(['founder','admin','finance','foreignAdmin','owner','ordinaryAdmin','staff','foreignStaff','unverified','org','foreignOrg'].map(key=>[key,randomUUID()]));
  const {founder,admin,finance,foreignAdmin,owner,ordinaryAdmin,staff,foreignStaff,unverified,org,foreignOrg}=ids;
  const agency='governance-fixture',foreignAgency='foreign-governance';
  for(const [name,id] of Object.entries(ids).filter(([name])=>!['org','foreignOrg'].includes(name))){
    await db.query('insert into auth.users(id,confirmed_at,is_anonymous,email,email_confirmed_at) values($1,now(),false,$2,case when $3 then now() end)',[id,`${name}@fixture.invalid`,name!=='unverified']);
  }
  await db.exec(`
    insert into public.app_organizations values ('${org}',true),('${foreignOrg}',true);
    insert into public.staff_list(id,role,name,username) values (7,'Admin','Founder','founder'),(8,'Admin','Delegate','delegate'),(9,'HR','Finance','finance'),(10,'Admin','Foreign','foreign');
    insert into public.app_memberships(organization_id,legacy_table,legacy_id,user_id,active,verified_at,portal,permissions,verified_by) values
     ('${org}','staff_list','7','${founder}',true,now(),'management',array['portal.management'],'${founder}'),
     ('${org}','staff_list','8','${admin}',true,now(),'management',array['portal.management'],'${founder}'),
     ('${org}','staff_list','9','${finance}',true,now(),'management',array['portal.management','finance.existing'],'${founder}'),
     ('${foreignOrg}','staff_list','10','${foreignAdmin}',true,now(),'management',array['portal.management'],'${founder}');
    update lead_routing.master_read_control set organization_id='${org}';
    insert into lead_routing.agency(id,position) values ('${agency}',20),('${foreignAgency}',21);
    insert into lead_routing.marketplace_profile values ('${agency}','Fixture','','recruiting',false),('${foreignAgency}','Foreign','','recruiting',false);
    insert into lead_routing.organization_workspace(agency,master_organization,phase,owner_subject)
      values ('${agency}','${org}','active','${owner}'),('${foreignAgency}','${foreignOrg}','active',null);
    insert into lead_routing.staff(agency,id,position,auth_user_id,active,suspended,on_leave,membership_verified_until,staff_role) values
      ('${agency}','workspace-owner',1,'${owner}',true,false,false,now()+interval '1 day','Admin'),
      ('${agency}','workspace-admin',2,'${ordinaryAdmin}',true,false,false,now()+interval '1 day','Admin'),
      ('${agency}','workspace-staff',3,'${staff}',true,false,false,now()+interval '1 day','Staff'),
      ('${agency}','workspace-unverified',4,'${unverified}',true,false,false,now()+interval '1 day','Staff'),
      ('${foreignAgency}','workspace-foreign',1,'${foreignStaff}',true,false,false,now()+interval '1 day','Staff');
    insert into lead_routing.marketplace_member(agency,staff,subject,role,active,verified_until)
      select agency,id,auth_user_id,lower(staff_role),true,now()+interval '1 day' from lead_routing.staff where id like 'workspace-%';
  `);
  async function as(user,aal,fn){
    await db.query("select set_config('test.subject',$1,false),set_config('test.aal',$2,false),set_config('test.session','true',false)",[user,aal]);
    await db.exec('set role authenticated');
    try{return await fn();}finally{await db.exec('reset role');}
  }
  const call=async(sql,args)=>(await db.query(sql,args)).rows[0].result;
  const reason='Verified synthetic access change';
  const governance=(action,{user=founder,aal='aal2',organization=org,target=null,value=null,note=reason}={})=>as(user,aal,()=>
    call('select public.app_founder_dashboard($1,$2,$3,$4,$5) as result',[organization,action,target,value,note]));
  const roles=(action,{user=owner,aal='aal2',tenant=agency,target=null,label=null,masterOrg=null}={})=>as(user,aal,()=>
    call('select public.app_dashboard_workspace_role($1,$2,$3,$4,$5) as result',[tenant,action,target,label,masterOrg]));
  const deny=(promise,code='42501')=>assert.rejects(promise,error=>error.code===code);

  await t.test('migration installs no Founder authority or global write state',async()=>{
    await deny(governance('people'));
    assert.equal((await db.query('select registry_writes_enabled from lead_routing.marketplace_control')).rows[0].registry_writes_enabled,false);
    for(const role of ['anon','authenticated','service_role']){
      assert.equal(await call("select has_table_privilege($1,'app_private.dashboard_founder','INSERT') as result",[role]),false);
      assert.equal(await call("select has_table_privilege($1,'lead_routing.organization_workspace_role','UPDATE') as result",[role]),false);
    }
    const bind=(user,email,organization=org)=>call('select app_private.bind_dashboard_founder($1,$2,$3) as result',[organization,user,email]);
    await deny(as(founder,'aal2',()=>bind(founder,'founder@fixture.invalid')));
    await deny(bind(founder,'other@fixture.invalid'));
    await deny(bind(founder,'founder@fixture.invalid',foreignOrg));
    await deny(bind(admin,'admin@fixture.invalid'));
    assert.equal(await bind(founder,'founder@fixture.invalid'),true);
    assert.equal(await bind(founder,'Founder@fixture.invalid'),true);
  });
  await t.test('identity search is scoped to the bound Founder with active verified mappings and AAL2',async()=>{
    await deny(governance('people',{user:admin}));
    await deny(governance('people',{aal:'aal1'}));
    await deny(governance('people',{organization:foreignOrg}));
    const rows=await governance('people',{value:'@fixture.invalid'});
    assert.deepEqual(rows.map(row=>[row.email,row.role,row.founder,row.master]),[
      ['admin@fixture.invalid','Admin',false,false],['finance@fixture.invalid','HR',false,false],['founder@fixture.invalid','Admin',true,true],
    ]);
  });
  await t.test('checked master delegation expires, is audited, and cannot be propagated by the delegated user',async()=>{
    await deny(governance('grant_master',{target:founder}));
    await deny(governance('grant_master',{target:finance}));
    await deny(governance('grant_master',{target:foreignAdmin}));
    await deny(governance('grant_master',{target:admin,note:'short'}),'22023');
    assert.deepEqual(await governance('grant_master',{target:admin}),{saved:true});
    assert.equal(await call('select app_private.master_identity($1,$2) as result',[admin,org]),true);
    await deny(call('select app_private.bind_dashboard_founder($1,$2,$3) as result',[org,admin,'admin@fixture.invalid']),'23505');
    assert.equal((await governance('people')).find(row=>row.subject===admin).canRevokeMaster,true);
    assert.equal(await call("select expires_at-granted_at=interval '90 days' as result from app_private.master_grants where user_id=$1",[admin]),true);
    await db.query("update app_private.master_grants set expires_at=now()-interval '1 second',granted_at=now()-interval '1 day' where user_id=$1",[admin]);
    const expired=(await governance('people')).find(row=>row.subject===admin);
    assert.equal(expired.master,false);
    assert.equal(expired.canRevokeMaster,true);
    const auditBeforeRevoke=await governance('audit');
    await deny(governance('revoke_master',{user:admin,target:admin}));
    await governance('revoke_master',{target:admin});
    assert.equal(await call('select app_private.master_identity($1,$2) as result',[admin,org]),false);
    const audit=await governance('audit');
    assert.ok(audit.some(event=>event.source==='master'&&event.actor===founder&&event.subject===admin&&event.reason===reason));
    assert.equal(audit.length,auditBeforeRevoke.length+1);
  });
  await t.test('legacy specialist grants preserve base permissions and reject a mismatched role',async()=>{
    await deny(governance('grant_specialist',{target:finance,value:'marketing'}));
    await governance('grant_specialist',{target:finance,value:'finance'});
    const permissions=()=>call('select permissions as result from public.app_memberships where user_id=$1',[finance]);
    assert.deepEqual(await permissions(),['portal.management','finance.existing','workspace.finance']);
    await governance('revoke_specialist',{target:finance,value:'finance'});
    assert.deepEqual(await permissions(),['portal.management','finance.existing']);
  });
  await t.test('organization permissions require active membership, assurance and the registry guard',async()=>{
    await deny(roles('set',{target:staff,label:'finance'}));
    await governance('registry',{value:'true'});
    assert.deepEqual(await governance('settings'),{registryWrites:true,canEditRegistry:true});
    await deny(roles('set',{user:ordinaryAdmin,target:staff,label:'finance'}));
    await deny(roles('set',{aal:'aal1',target:staff,label:'finance'}));
    await deny(roles('set',{target:ordinaryAdmin,label:'finance'}));
    await deny(roles('set',{target:unverified,label:'finance'}));
    await deny(roles('set',{target:foreignStaff,label:'finance'}));
    await deny(roles('set',{target:staff,label:'Admin'}),'22023');
    await deny(roles('directory',{user:staff}));
    const directory=await roles('directory');
    assert.deepEqual(directory.map(row=>row.email),['ordinaryAdmin@fixture.invalid','owner@fixture.invalid','staff@fixture.invalid']);
    assert.equal(directory.filter(row=>row.canAssign).length,1);
    for(const label of ['hr','finance','operations','it','staff','marketing']){
      assert.deepEqual(await roles('set',{target:staff,label}),{saved:true});
      const verified=await roles('self',{user:staff,aal:'aal1'});
      assert.equal(verified.role,label);
      assert.equal(verified.total,label==='hr'?4:label==='operations'?0:null);
      await deny(roles('self',{user:staff,tenant:foreignAgency}));
    }
  });
  await t.test('marketing gets only organization aggregate and revoked authority never resurrects',async()=>{
    for(const [tenant,channel,assignee] of [[agency,'website','workspace-staff'],[foreignAgency,'whatsapp','workspace-foreign']]){
      const id=await call("insert into lead_routing.conversation(account,peer_key,agency,staff) values('1316430438228100',$1,$2,$3) returning id as result",[randomUUID(),tenant,assignee]);
      await db.query('insert into lead_routing.marketplace_inquiry(conversation,channel) values($1,$2)',[id,channel]);
    }
    assert.deepEqual((await roles('self',{user:staff})).channels,[{channel:'website',inquiries:1}]);
    await roles('clear',{target:staff});
    assert.deepEqual(await roles('self',{user:staff}),{role:'staff',channels:null,total:null});
    await roles('set',{target:staff,label:'marketing'});
    await db.query('update lead_routing.marketplace_member set active=false where subject=$1',[staff]);
    await deny(roles('self',{user:staff}));
    await db.query('update lead_routing.marketplace_member set active=true where subject=$1',[staff]);
    assert.deepEqual(await roles('self',{user:staff}),{role:'staff',channels:null,total:null});
    await governance('registry',{value:'false'});
    const audit=await governance('audit');
    assert.ok(audit.some(event=>event.action==='desk:marketing'&&event.agency===agency));
    assert.ok(audit.some(event=>event.action==='registry:false'&&event.actor===founder));
    assert.ok(!audit.some(event=>event.agency===foreignAgency));
  });
  await t.test('two individually revocable Founders retain independent Master roles, audit and AAL2',async()=>{
    await governance('grant_master',{target:admin});
    await db.exec("create table if not exists auth.identities(user_id uuid,provider text)");
    await db.query("insert into auth.identities(user_id,provider) values ($1,'google'),($2,'google')",[founder,admin]);
    await db.exec(await migration('20261128190000_revocable_founder_access'));
    const access=(id,organization=org)=>as(id,'aal1',()=>call('select public.app_dashboard_founder_access($1) as result',[organization]));
    const set=(id,email,enabled)=>call('select app_private.set_dashboard_founder_grant($1,$2,$3,$4,$5) as result',[org,id,email,enabled,reason]);
    assert.equal(await access(founder),true);
    assert.equal(await access(admin),false);
    await deny(set(admin,'incorrect@fixture.invalid',true));
    await deny(as(admin,'aal2',()=>set(admin,'admin@fixture.invalid',true)));
    assert.equal(await set(admin,'admin@fixture.invalid',true),true);
    assert.equal(await set(admin,'admin@fixture.invalid',true),true);
    assert.equal(await access(admin),true);
    assert.equal(await access(admin,foreignOrg),false);
    for(const id of [founder,admin]){
      const list=await governance('people',{user:id});
      assert.deepEqual(list.filter(p=>p.founder).map(p=>p.subject).sort(),[founder,admin].sort());
      assert.equal(list.filter(p=>p.founder).every(p=>!p.canGrantMaster&&!p.canRevokeMaster),true);
      await deny(governance('revoke_master',{user:id,target:id===founder?admin:founder}));
      await deny(governance('settings',{user:id,aal:'aal1'}));
    }
    assert.equal(await set(founder,'founder@fixture.invalid',false),false);
    assert.equal(await access(founder),false);
    assert.equal(await access(admin),true);
    await deny(governance('people',{user:founder}));
    assert.equal(await call('select app_private.master_identity($1,$2) as result',[founder,org]),true);
    assert.equal(await call('select app_private.master_identity($1,$2) as result',[admin,org]),true);
    const audit=await db.query('select action,target_user_id from app_private.dashboard_founder_grant_audit order by id');
    assert.deepEqual(audit.rows.map(r=>[r.action,r.target_user_id]),[['preserve',founder],['grant',admin],['revoke',founder]]);
    for(const role of ['anon','authenticated','service_role']){
      assert.equal(await call("select has_table_privilege($1,'app_private.dashboard_founder_grants','INSERT') as result",[role]),false);
      assert.equal(await call("select has_function_privilege($1,'app_private.set_dashboard_founder_grant(uuid,uuid,text,boolean,text)','EXECUTE') as result",[role]),false);
    }
  });
});

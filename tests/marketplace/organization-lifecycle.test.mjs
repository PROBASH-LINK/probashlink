import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {fixtureBaseline} from '../lead-routing/central-marketplace-fixture.mjs';

test('Central organization lifecycle binds stages and delegated access to one registered tenant',async()=>{
  const db=new PGlite();
  try{
    for(const sql of await fixtureBaseline())await db.exec(sql);
    await db.exec(await readFile(new URL('../../supabase/migrations/20261126140000_central_organization_lifecycle.sql',import.meta.url),'utf8'));
    const [master,otherMaster,organization,otherOrganization,owner,delegate,unconfirmed]=Array.from({length:7},randomUUID);
    const agency='fixture-lifecycle',foreign='other-lifecycle';
    await db.exec(`
      create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable
        as $$ select ($1,$2) in (('${master}'::uuid,'${organization}'::uuid),('${otherMaster}'::uuid,'${otherOrganization}'::uuid)) $$;
      create or replace function auth.jwt() returns jsonb language sql stable
        as $$ select jsonb_build_object('aal',current_setting('test.aal',true)) $$;
      insert into public.app_organizations values ('${organization}',true),('${otherOrganization}',true);
      update lead_routing.master_read_control set organization_id='${organization}';
      update lead_routing.marketplace_control set registry_writes_enabled=true;
      insert into auth.users(id,confirmed_at,is_anonymous) values
        ('${master}',now(),false),('${otherMaster}',now(),false),('${owner}',now(),false),('${delegate}',now(),false),('${unconfirmed}',null,false);
      set role authenticated;
    `);
    const signIn=(user,aal='aal2')=>db.query("select set_config('test.subject',$1,false),set_config('test.aal',$2,false)",[user,aal]);
    const run=async(org,action,{tenant=agency,target=null,name=null,license=null,accent=null}={})=>
      (await db.query('select public.app_organization_lifecycle($1,$2,$3,$4,$5,$6,$7) as result',
        [org,tenant,action,target,name,license,accent])).rows[0].result;
    const deny=(promise,code='42501')=>assert.rejects(promise,error=>error.code===code);
    const register=(org,id)=>db.query("select public.app_register_marketplace_agency($1,$2,'Fixture Agency','','recruiting',false)",[org,id]);
    const memberships=async()=> (await db.query('select id,role from public.app_marketplace_my_agencies()')).rows;
    await signIn(master);
    await register(organization,agency);
    const selectCentralOrganization=async id=>{
      await db.exec('reset role');
      await db.query('update lead_routing.master_read_control set organization_id=$1',[id]);
      await db.exec('set role authenticated');
    };
    await selectCentralOrganization(otherOrganization);
    await signIn(otherMaster);
    await register(otherOrganization,foreign);
    await deny(run(otherOrganization,'approve'));
    await deny(run(otherOrganization,'read'));
    await selectCentralOrganization(organization);
    await signIn(master,'aal1');
    assert.equal((await run(organization,'read')).phase,'pending');
    await deny(run(organization,'approve'));
    await signIn(master);
    await deny(run(organization,'approve',{tenant:'srp'}),'22023');
    await deny(run(organization,'provision'),'40001');
    assert.equal((await run(organization,'approve')).phase,'approved');
    assert.equal((await run(organization,'provision')).phase,'provisioned');
    await deny(run(organization,'activate'),'40001');
    await deny(run(organization,'owner',{target:unconfirmed}));
    assert.equal((await run(organization,'owner',{target:owner})).ownerAssigned,true);
    await signIn(owner);
    assert.deepEqual(await memberships(),[]);
    await deny(run(null,'read'));
    await signIn(master);
    const branding=await run(organization,'profile',{name:'Bound Synthetic Agency',license:'TEST-04',accent:'#7a45e1'});
    assert.equal(branding.registration,'TEST-04');
    assert.equal(branding.accent,'#7a45e1');
    const activated=await run(organization,'activate');
    assert.equal(activated.teamSize,1);
    assert.equal(activated.routingReady,false);
    await signIn(owner);
    assert.deepEqual(await memberships(),[{id:agency,role:'admin'}]);
    assert.equal((await run(null,'read')).canDelegate,true);
    await deny(run(null,'admin',{tenant:foreign,target:delegate}));
    await deny(run(null,'revoke',{target:owner}));
    assert.equal((await run(null,'admin',{target:delegate})).teamSize,2);
    await signIn(delegate);
    assert.deepEqual(await memberships(),[{id:agency,role:'admin'}]);
    assert.equal((await run(null,'read')).canDelegate,false);
    assert.equal((await db.query('select * from public.app_marketplace_agency_team($1)',[agency])).rows.length,2);
    await deny(db.query('select * from public.app_marketplace_agency_team($1)',[foreign]));
    await deny(run(null,'staff',{target:unconfirmed}));
    await deny(run(null,'profile',{name:'Escalated',license:'',accent:'#000000'}));
    await deny(db.query('select * from lead_routing.organization_workspace'));
    await signIn(owner);
    assert.equal((await run(null,'revoke',{target:delegate})).teamSize,1);
    assert.equal((await run(null,'staff',{target:delegate})).teamSize,2);
    await db.exec('reset role');
    const assigned=await db.query(`insert into lead_routing.conversation(account,peer_key,agency,staff)
      select '1316430438228100','fixture-private-inquiry',agency,id from lead_routing.staff where agency=$1 and auth_user_id=$2 returning id`,[agency,delegate]);
    await db.exec('set role authenticated');
    await signIn(delegate);
    assert.deepEqual(await memberships(),[{id:agency,role:'staff'}]);
    await deny(db.query('select * from public.app_marketplace_agency_team($1)',[agency]));
    const staffScope=async tenant=>(await db.query('select id from public.app_marketplace_staff_scope($1,$2)',[tenant,assigned.rows[0].id])).rows;
    assert.deepEqual(await staffScope(agency),[]);
    await db.exec('reset role');
    // Synthetic readiness evidence only, kept independent of workspace activation.
    await db.query("update lead_routing.agency set approved=true,connection_verified_until=now()+interval '1 hour' where id=$1",[agency]);
    await db.exec('set role authenticated');
    assert.deepEqual(await staffScope(agency),[{id:String(assigned.rows[0].id)}]);
    assert.deepEqual(await staffScope(foreign),[]);
    await signIn(owner);
    assert.equal((await run(null,'revoke',{target:delegate})).teamSize,1);
    await signIn(delegate);
    assert.deepEqual(await memberships(),[]);
    await deny(run(null,'read'));
    assert.deepEqual(await staffScope(agency),[]);
    await db.exec('reset role');
    assert.deepEqual((await db.query('select approved,receiving from lead_routing.agency where id=$1',[agency])).rows,[{approved:true,receiving:false}]);
    assert.equal((await db.query("select count(*)::int as n from lead_routing.organization_workspace_audit where agency=$1",[agency])).rows[0].n,9);
  }finally{await db.close();}
});

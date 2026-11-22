import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {setTimeout as wait} from 'node:timers/promises';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {prepareConsentFixtures,verifyNativeConsent,verifyNativeStopRace} from './native-consent-fixture.mjs';
import {nativeConsentPackage} from '../../scripts/lead-routing/build-native-whatsapp-consent-package.mjs';

const sql = kind => readFileSync(new URL('../../supabase/'+kind+'/20261120230230_native_whatsapp_reply_scope.sql',import.meta.url),'utf8');
const agencies=['thawabet','srp','mahmuda','ayman'];
const issuer='https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1';
const claimName = agency => agency==='thawabet'?'company_whatsapp_claim':agency+'_company_whatsapp_claim';
const value=async(db,query,params=[])=>Object.values((await db.query(query,params)).rows[0])[0];

// Mirrors the deployed native claim contract (service-only, authoritative record check,
// request lock and payload-bound replay, conversation lock, message and ledger in one transaction).
// All IDs, roles, accounts and threads below belong only to this in-memory database.
async function setup(db) {
  await db.exec(`create role anon;create role authenticated;create role service_role;
    create schema auth; create schema app_private;
    create table auth.users(id uuid primary key, confirmed_at timestamptz default now(), is_anonymous boolean default false,
      banned_until timestamptz, deleted_at timestamptz, ready boolean default true, master_delegate boolean default false);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.subject',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select current_setting('fixture.jwt',true)::jsonb$$;
    create function app_private.session_is_active() returns boolean language sql stable as $$select current_setting('fixture.active',true)='yes'$$;
    create function app_private.employee_account_ready(uuid) returns boolean language sql stable as $$select ready from auth.users where id=$1$$;`);
  const fixtures={};
  for(const [i,agency] of agencies.entries()){
    const tenant=agency+'_private', native='public.'+claimName(agency);
    await db.exec(`create schema ${agency}; create schema ${tenant};
      create table ${agency}.staff_list(id integer primary key,username text unique);
      create table ${agency}.leads(id bigint primary key,assigned_to text);
      create table ${tenant}.memberships(auth_user_id uuid primary key references auth.users(id),staff_id integer unique references ${agency}.staff_list,
        access_role text,active boolean default true, verified_at timestamptz default now(),verified_by uuid default gen_random_uuid());
      create table ${tenant}.conversations(id uuid primary key,channel text,account_id text not null,assigned_staff text,
        lead_id bigint,last_customer_account_id text,last_customer_message_at timestamptz);
      create table ${tenant}.messages(id uuid primary key,conversation_id uuid,sender_type text default 'staff',message_type text default 'text');
      create table ${tenant}.delivery_ledger(request_id uuid primary key,actor_id uuid,conversation_id uuid,message_id uuid,operation text,payload_hash text,state text default 'pending');
      create table ${tenant}.channel_accounts(channel text primary key,account_id text,enabled boolean,verified_at timestamptz);
      create function ${tenant}.staff_role(uuid) returns text language sql stable as $$
        select case when (select master_delegate from auth.users where id=$1) then 'owner'
        else (select access_role from ${tenant}.memberships where auth_user_id=$1 and active) end$$;
      create function ${tenant}.can_staff_record(uuid,text,text) returns boolean language sql stable as $$
        select $2='conversation' and (${tenant}.staff_role($1) in ('owner','admin') or exists(
          select from ${tenant}.conversations c join ${tenant}.memberships m on m.auth_user_id=$1
          join ${agency}.staff_list s on s.id=m.staff_id
          where c.id::text=$3 and m.active and m.access_role in ('staff','hr','operations') and c.assigned_staff=s.username
          and (c.lead_id is null or exists(select from ${agency}.leads l where l.id=c.lead_id and l.assigned_to=s.username))))$$;
      create function ${native}(p_auth_user_id uuid,p_request_id uuid,p_conversation_id uuid,p_body text) returns jsonb
      language plpgsql security definer set search_path='' as $$
      declare d ${tenant}.delivery_ledger%rowtype;c ${tenant}.conversations%rowtype; mid uuid:=gen_random_uuid();
      begin
        if ${tenant}.can_staff_record(p_auth_user_id,'conversation',p_conversation_id::text) is not true then raise insufficient_privilege;end if;
        if p_request_id is null or nullif(btrim(p_body),'') is null or length(btrim(p_body))>4096 then raise invalid_parameter_value;end if;
        perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
        select * into d from ${tenant}.delivery_ledger where request_id=p_request_id;
        if found then
          if (d.actor_id,d.conversation_id,d.payload_hash) is distinct from (p_auth_user_id,p_conversation_id,md5(btrim(p_body))) then raise unique_violation;end if;
          return jsonb_build_object('send',false,'state',d.state,'messageId',d.message_id);
        end if;
        select * into c from ${tenant}.conversations where id=p_conversation_id for update;
        if not found or c.channel<>'whatsapp' or not exists(select from ${tenant}.channel_accounts a
          where a.channel='whatsapp' and a.account_id=c.account_id and a.enabled) then raise insufficient_privilege;end if;
        if c.last_customer_message_at is null or c.last_customer_message_at<now()-interval '24 hours' or c.last_customer_account_id<>c.account_id
          then raise invalid_parameter_value;end if;
        insert into ${tenant}.messages(id,conversation_id) values(mid,c.id);
        insert into ${tenant}.delivery_ledger(request_id,actor_id,conversation_id,message_id,operation,payload_hash)
          values(p_request_id,p_auth_user_id,c.id,mid,'text',md5(btrim(p_body)));
        return jsonb_build_object('send',true,'account',c.account_id,'messageId',mid);
      end$$;
      revoke all on function ${native}(uuid,uuid,uuid,text) from public,anon,authenticated;
      grant execute on function ${native}(uuid,uuid,uuid,text) to service_role;`);
    const account='700'+i,chat=randomUUID();
    const actors={};
    for(const [index,role] of ['admin','staff','unassigned','hr','operations','master','staff-delegate','owner'].entries()){
      const id=randomUUID();actors[role]=id;
      await db.query('insert into auth.users(id,master_delegate) values($1,$2)',[id,['master','staff-delegate'].includes(role)]);
      if(role==='master')continue;
      await db.query(`insert into ${agency}.staff_list values($1,$2)`,[index+1,role]);
      await db.query(`insert into ${tenant}.memberships(auth_user_id,staff_id,access_role) values($1,$2,$3)`,
        [id,role==='owner'?null:index+1,['unassigned','staff-delegate'].includes(role)?'staff':role]);
    }
    await db.query(`insert into ${tenant}.channel_accounts values('whatsapp',$1,true,now())`,[account]);
    await db.exec(`insert into ${agency}.leads values(1,'staff')`);
    await db.query(`insert into ${tenant}.conversations values($1,'whatsapp',$2,'staff',1,$2,now())`,[chat,account]);
    fixtures[agency]={chat,account,...actors};
  }
  return fixtures;
}

const sign=async(db,subject,iss=issuer,active=true,aal='aal1')=>{
  await db.query("select set_config('fixture.subject',$1,false),set_config('fixture.jwt',$2,false),set_config('fixture.active',$3,false)",
    [subject,JSON.stringify({iss,aal}),active?'yes':'no']);
};
const allowed=(db,agency,id)=>value(db,'select public.app_my_native_whatsapp_reply($1,$2)',[agency,id]);
const claim=(db,agency,actor,request,id,body='Fixture reply')=>value(db,`select public.${claimName(agency)}($1,$2,$3,$4)`,[actor,request,id,body]);
const fingerprint=db=>db.query("select oid::text,proname,md5(prosrc) source,proacl::text from pg_proc where proname like '%company_whatsapp_claim' order by proname");

test('four native tenants require the current agency membership, exact thread authority, active identity and session',async t=>{
  const db=new PGlite();t.after(()=>db.close());const f=await setup(db);
  const previous=(await fingerprint(db)).rows; await db.exec(sql('migrations'));
  assert.deepEqual((await fingerprint(db)).rows,previous);
  for(const [agency,row] of Object.entries(f)){
    await db.exec('set role authenticated');
    for(const role of ['admin','staff','unassigned','hr','operations','master','staff-delegate','owner']){
      await sign(db,row[role]);assert.equal(await allowed(db,agency,row.chat),['owner','admin','staff'].includes(role),agency+'/'+role);
    }
    await sign(db,row.staff);
    await db.exec('begin read only');
    assert.equal(await allowed(db,agency,row.chat),true);
    await db.exec('commit');
    const other=agency==='thawabet'?'srp':'thawabet';
    assert.equal(await allowed(db,other,f[other].chat),false);
    assert.equal(await allowed(db,agency,f[other].chat),false);
    assert.equal(await allowed(db,'alislah',row.chat),false);
    assert.equal(await allowed(db,null,row.chat),false);
    assert.equal(await allowed(db,agency,null),false);
    for(const [iss,active,aal] of [['https://example.invalid',true,'aal1'],[issuer,false,'aal2'],[issuer,true,'invalid']]){
      await sign(db,row.staff,iss,active,aal);assert.equal(await allowed(db,agency,row.chat),false);
    }
    await db.exec('reset role');
    await sign(db,row.owner);
    for(const [column,invalid,valid] of [['confirmed_at','null','now()'],['ready','false','true']]){
      await db.query(`update auth.users set ${column}=${invalid} where id=$1`,[row.owner]);
      assert.equal(await allowed(db,agency,row.chat),false,'native owner '+column);
      await db.query(`update auth.users set ${column}=${valid} where id=$1`,[row.owner]);
    }
    await sign(db,row.staff);
    await db.exec(`update ${agency}.leads set assigned_to='unassigned' where id=1`);
    assert.equal(await allowed(db,agency,row.chat),false);
    await db.exec(`update ${agency}.leads set assigned_to='staff' where id=1`);
    for(const [field,changed,restore] of [['deleted_at','now()','null'],['confirmed_at','null','now()'],['ready','false','true'],
      ['is_anonymous','true','false'],['banned_until',"now()+interval '1 day'",'null']]){
      await db.query(`update auth.users set ${field}=${changed} where id=$1`,[row.staff]);
      assert.equal(await allowed(db,agency,row.chat),false,field);
      await db.query(`update auth.users set ${field}=${restore} where id=$1`,[row.staff]);
    }
    await db.query(`update ${agency}_private.memberships set active=false where auth_user_id=$1`,[row.staff]);
    assert.equal(await allowed(db,agency,row.chat),false);
  }
  for(const role of ['anon','service_role','authenticated']){
    const check=(fn)=>value(db,'select has_function_privilege($1,$2,$3)',[role,fn,'EXECUTE']);
    assert.equal(await check('public.app_my_native_whatsapp_reply(text,uuid)'),role==='authenticated');
    assert.equal(await check('app_private.native_whatsapp_reply_allowed(text,uuid,uuid,boolean)'),false);
    assert.equal(await check('app_private.guard_native_whatsapp_text_claim()'),false);
  }
  await db.exec(sql('rollbacks'));assert.deepEqual((await fingerprint(db)).rows,previous);
  const sig='public.srp_company_whatsapp_claim(uuid,uuid,uuid,text)';
  await db.exec('alter function '+sig+' security invoker');
  await assert.rejects(db.exec(sql('migrations')), /Review native WhatsApp claim/);
  await db.exec('rollback');await db.exec('alter function '+sig+' security definer');
  await db.exec('create role fixture_claim_owner; alter function '+sig+' owner to fixture_claim_owner');
  await assert.rejects(db.exec(sql('migrations')), /claim owner lacks required existing privileges/);
  await db.exec('rollback');await db.exec('alter function '+sig+' owner to current_user');
  await db.exec('alter table srp_private.messages rename column sender_type to unavailable_sender_type');
  await assert.rejects(db.exec(sql('migrations')), /Review native WhatsApp dependencies/);
  await db.exec('rollback');
  assert.equal(await value(db,"select to_regprocedure('public.app_my_native_whatsapp_reply(text,uuid)') is null"),true);
  assert.equal(await value(db,"select count(*)::int from pg_trigger where tgname='guard_native_whatsapp_text_claim'"),0);
});

test('installation reproduces the native definer row-lock privileges without changing grants',async t=>{
  const db=new PGlite();t.after(()=>db.close());await setup(db);
  await db.exec(`create role fixture_native_installer;
    grant create on schema public to fixture_native_installer;
    grant usage,create on schema app_private to fixture_native_installer;
    grant usage on schema auth to fixture_native_installer;
    grant select on auth.users to fixture_native_installer;`);
  for(const agency of agencies){
    const tenant=agency+'_private';
    await db.exec(`grant usage on schema ${agency},${tenant} to fixture_native_installer;
      grant all on all tables in schema ${agency},${tenant} to fixture_native_installer;
      alter function public.${claimName(agency)}(uuid,uuid,uuid,text) owner to fixture_native_installer;`);
  }
  await db.exec('set role fixture_native_installer');
  await db.query('select id from auth.users where false');
  await assert.rejects(db.exec(sql('migrations')), /claim owner lacks required existing privileges for ayman: permission denied for table users/);
  await db.exec('rollback; reset role');
  assert.equal(await value(db,"select has_any_column_privilege('fixture_native_installer','auth.users','UPDATE')"),false);
  assert.equal(await value(db,"select count(*)::int from pg_trigger where tgname='guard_native_whatsapp_text_claim'"),0);
  // Provide the missing prerequisite only in this fictional branch; migration grants do not provide it.
  await db.exec('grant update(id) on auth.users to fixture_native_installer;set role fixture_native_installer');
  await db.exec(sql('migrations'));
  assert.equal(await value(db,"select count(*)::int from pg_trigger where tgname='guard_native_whatsapp_text_claim'"),4);
});

test('window, binding and role are rechecked atomically on each fresh WhatsApp text claim, preserving replay and other operations',async t=>{
  const db=new PGlite();t.after(()=>db.close());const f=await setup(db);await db.exec(sql('migrations'));
  for(const [agency,row] of Object.entries(f)){
    const tenant=agency+'_private',{chat,staff,account}=row;
    const count=()=>value(db,`select count(*)::int from ${tenant}.messages`);
    const switchRole=async role=>{await db.exec('reset role');if(role)await db.exec('set role '+role);};
    const serviceClaim=async(actor,request,body)=>{await switchRole('service_role');try{return await claim(db,agency,actor,request,chat,body);}finally{await switchRole(null);}};
    await sign(db,staff);
    const request=randomUUID(),first=await serviceClaim(staff,request);
    assert.equal(first.send,true);assert.equal(first.account,account);assert.equal(await count(),1);
    await db.exec(`update ${tenant}.delivery_ledger set state='accepted'`);
    const other=agency==='srp'?'thawabet':'srp';
    for(const [change,restore] of [
      [`update ${tenant}.conversations set last_customer_account_id=null`,`update ${tenant}.conversations set last_customer_account_id=account_id`],
      [`update ${tenant}.conversations set last_customer_account_id='wrong'`,`update ${tenant}.conversations set last_customer_account_id=account_id`],
      ...["now()+interval '1 hour'","now()-interval '24 hours'","null"].map(time=>[`update ${tenant}.conversations set last_customer_message_at=${time}`,`update ${tenant}.conversations set last_customer_message_at=now()`]),
      [`update ${tenant}.channel_accounts set enabled=false`,`update ${tenant}.channel_accounts set enabled=true`],
      [`update ${tenant}.channel_accounts set verified_at=null`,`update ${tenant}.channel_accounts set verified_at=now()`],
      [`update ${other}_private.channel_accounts set account_id='${account}'`,`update ${other}_private.channel_accounts set account_id='${f[other].account}'`],
      [`update ${tenant}.channel_accounts set account_id='1316430438228100'; update ${tenant}.conversations set last_customer_account_id='1316430438228100',account_id='1316430438228100'`,
        `update ${tenant}.channel_accounts set account_id='${account}'; update ${tenant}.conversations set last_customer_account_id='${account}',account_id='${account}'`],
    ]){
      await db.exec(change);assert.equal(await allowed(db,agency,chat),false,change);
      await assert.rejects(serviceClaim(staff,randomUUID()));
      assert.deepEqual(await serviceClaim(staff,request),{send:false,state:'accepted',messageId:first.messageId});
      await assert.rejects(serviceClaim(staff,request,'Different fixture body'));
      await assert.rejects(serviceClaim(row.admin,request));
      assert.equal(await count(),1); await db.exec(restore);
    }
    for(const actor of [row.unassigned,row.master,row['staff-delegate'],f[other].staff]){
      await assert.rejects(serviceClaim(actor,randomUUID()));assert.equal(await count(),1);
    }
    assert.equal((await serviceClaim(row.admin,randomUUID())).send,true);assert.equal(await count(),2);
    for(const role of ['owner','hr','operations','staff-delegate']){
      await db.query(`update ${tenant}.conversations set assigned_staff=$1`,[role]);
      await db.query(`update ${agency}.leads set assigned_to=$1`,[role]);
      await sign(db,row[role]);assert.equal(await allowed(db,agency,chat),['staff-delegate','owner'].includes(role));
      assert.equal((await serviceClaim(row[role],randomUUID())).send,true);
    }
    await db.exec(`update ${tenant}.conversations set assigned_staff='staff';update ${agency}.leads set assigned_to='staff'`);
    for(const sender of ['ai','system']){
      const mid=randomUUID();
      await db.query(`insert into ${tenant}.messages(id,conversation_id,sender_type) values($1,$2,$3)`,[mid,chat,sender]);
      await db.query(`insert into ${tenant}.delivery_ledger(request_id,conversation_id,message_id,operation) values($1,$2,$3,'text')`,[randomUUID(),chat,mid]);
    }
    for(const [thread,sender,type] of [[randomUUID(),'ai','text'],[chat,'customer','text'],[chat,'staff','media']]){
      const mid=randomUUID();
      await db.query(`insert into ${tenant}.messages values($1,$2,$3,$4)`,[mid,thread,sender,type]);
      await assert.rejects(db.query(`insert into ${tenant}.delivery_ledger(request_id,conversation_id,message_id,operation)
        values($1,$2,$3,'text')`,[randomUUID(),chat,mid]));
    }
    await assert.rejects(db.query(`insert into ${tenant}.delivery_ledger(request_id,conversation_id,operation) values($1,$2,'text')`,[randomUUID(),chat]));
    await db.exec(`update ${tenant}.conversations set channel='messenger'`);
    assert.equal(await allowed(db,agency,chat),false);
    await db.query(`insert into ${tenant}.delivery_ledger(request_id,conversation_id,operation) values($1,$2,'text')`,[randomUUID(),chat]);
    await db.exec(`update ${tenant}.conversations set channel='whatsapp'`);
    await db.query(`insert into ${tenant}.delivery_ledger(request_id,conversation_id,operation) values($1,$2,'media')`,[randomUUID(),chat]);
  }
  const row=f.srp;await sign(db,row.staff);
  await db.exec('alter table srp_private.delivery_ledger disable trigger guard_native_whatsapp_text_claim');
  assert.equal(await allowed(db,'srp',row.chat),false);
  await db.exec('alter table srp_private.delivery_ledger enable trigger guard_native_whatsapp_text_claim');
  assert.equal(await allowed(db,'srp',row.chat),true);
  const sig='public.srp_company_whatsapp_claim(uuid,uuid,uuid,text)';
  await db.exec('grant execute on function '+sig+' to authenticated');
  assert.equal(await allowed(db,'srp',row.chat),false);
  await assert.rejects(claim(db,'srp',row.staff,randomUUID(),row.chat));
  await db.exec('revoke execute on function '+sig+' from authenticated');
  await db.exec('alter function '+sig+' rename to fixture_unavailable_claim');
  assert.equal(await allowed(db,'srp',row.chat),false);
  await db.exec('alter function public.fixture_unavailable_claim(uuid,uuid,uuid,text) rename to srp_company_whatsapp_claim');
  await db.exec('alter table mahmuda_private.channel_accounts rename to fixture_unavailable');
  assert.equal(await allowed(db,'srp',row.chat),false);
  await assert.rejects(claim(db,'srp',row.staff,randomUUID(),row.chat));
});

const pgBin=process.env.PROBASH_TEST_PG_BIN;
const pgClient=process.env.PROBASH_TEST_PG_CLIENT;
test('native claims recheck concurrent account changes, revocations, reassignment, and duplicate submissions', {skip:!pgBin||!pgClient},async t=>{
  const {default:{Client}}=await import(pathToFileURL(pgClient).href);
  const root=await mkdtemp(join(tmpdir(),'pl-native-')),data=join(root,'data'),sock=join(root,'s'),pw=join(root,'pw');
  const password=randomBytes(24).toString('hex'),clients=[];
  const run=(cmd,args)=>promisify(execFile)(join(pgBin,cmd),args,{env:{PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'},timeout:60000});
  const connect=async(tag)=>{const c=new Client({user:'fixture',database:'postgres',password,host:sock,port:34321,application_name:tag});
    await c.connect();clients.push(c);return c;};
  let running=false;
  try {
    await mkdir(sock,{mode:0o700});await writeFile(pw,password+'\n',{mode:0o600});
    await run('initdb',['-D',data,'-U','fixture','--no-locale','--auth-host=reject','--auth-local=scram-sha-256','--pwfile='+pw]);
    await rm(pw);
    await writeFile(join(data,'postgresql.auto.conf'),"listen_addresses=''\nunix_socket_directories='"+sock+"'\nunix_socket_permissions=0700\nport=34321\nstatement_timeout='15s'\n");
    await run('pg_ctl',['-D',data,'-l',join(root,'postgres.log'),'-w','start']);running=true;
    const admin=await connect('native-fixture'),worker=await connect('native-claim'),other=await connect('native-replay');
    const fixtures=await setup({exec:s=>admin.query(s),query:(s,args)=>admin.query(s,args)});await admin.query(sql('migrations'));
    const {chat,staff,account}=fixtures.thawabet;
    await worker.query('set role service_role');await other.query('set role service_role');
    for(const [change,restore] of [
      [`update ayman_private.channel_accounts set account_id='${account}'`,`update ayman_private.channel_accounts set account_id='${fixtures.ayman.account}'`],
      ["update thawabet_private.memberships set active=false where staff_id=2","update thawabet_private.memberships set active=true where staff_id=2"],
      ["update thawabet.leads set assigned_to='elsewhere' where id=1","update thawabet.leads set assigned_to='staff' where id=1"],
      ["update thawabet_private.conversations set last_customer_account_id=null","update thawabet_private.conversations set last_customer_account_id=account_id"],
    ]){
      await admin.query('begin');await admin.query(change);
      const claimed=claim(worker,'thawabet',staff,randomUUID(),chat).then(()=>true,()=>false);
      try {
        const deadline=Date.now()+7000;
        let waiting=false;
        while(Date.now()<deadline&&!waiting){
          await admin.query('select pg_stat_clear_snapshot()');
          waiting=await value(admin,"select exists(select from pg_stat_activity where application_name='native-claim' and wait_event_type='Lock')");
          if(!waiting)await wait(15);
        }
        assert.ok(waiting,'a fresh claim must wait for the in-flight authority change');
      } finally {await admin.query('commit');}
      assert.equal(await claimed,false,change);
      assert.equal(await value(admin,'select count(*)::int from thawabet_private.messages'),0);
      await admin.query(restore);
    }
    const request=randomUUID();
    const replies=await Promise.all([claim(worker,'thawabet',staff,request,chat),claim(other,'thawabet',staff,request,chat)]);
    assert.deepEqual(replies.map(r=>r.send).sort(),[false,true]);
    assert.equal(replies[0].messageId,replies[1].messageId);
    assert.equal(await value(admin,'select count(*)::int from thawabet_private.messages'),1);
    await t.test('current four native claims, inbound and completion writers preserve signed STOP at dispatch',async consentTest=>{
      await prepareConsentFixtures(admin,fixtures);
      await assert.rejects(admin.query(nativeConsentPackage('preflight')),/Pre-existing native release object/);
      await admin.query('rollback');await admin.query(sql('rollbacks'));
      await admin.query(nativeConsentPackage('preflight'));await admin.query(nativeConsentPackage('install'));
      await admin.query(nativeConsentPackage('install'));await admin.query(nativeConsentPackage('postcheck'));
      await verifyNativeConsent(admin,fixtures,sign);
      if(process.env.PROBASH_NATIVE_EDGE_FIXTURE_DIRECTORY){
        await consentTest.test('all four pinned Studio entrypoints reject unsigned STOP and suppress real dispatch after signed STOP',async()=>{
          const {verifyNativeEdgeZips}=await import('./native-consent-edge-fixture.mjs');
          await verifyNativeEdgeZips(admin,fixtures,sign,process.env.PROBASH_NATIVE_EDGE_FIXTURE_DIRECTORY);
        });
      }
      await verifyNativeStopRace(admin,other,fixtures,sign);
      const before=await value(admin,'select count(*)::int from thawabet_private.messages');
      await admin.query('alter table thawabet_private.delivery_ledger disable trigger guard_native_whatsapp_staff_consent');
      await assert.rejects(admin.query(nativeConsentPackage('rollback')),/drift/);await admin.query('rollback');
      await admin.query('alter table thawabet_private.delivery_ledger enable trigger guard_native_whatsapp_staff_consent');
      await admin.query(nativeConsentPackage('rollback'));await admin.query(nativeConsentPackage('preflight'));
      assert.equal(await value(admin,'select count(*)::int from thawabet_private.messages'),before);
      await admin.query(nativeConsentPackage('install'));await admin.query(nativeConsentPackage('postcheck'));
    });
  } finally {
    await Promise.all(clients.map(c=>c.end()));
    if(running)await run('pg_ctl',['-D',data,'-w','-m','fast','stop']);
    await rm(root,{recursive:true,force:true});
  }
});

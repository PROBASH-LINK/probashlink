// Real SQL on disposable PostgreSQL WASM databases. Test identity and the one file are synthetic.
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { readFile, readdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const root = new URL('../../supabase/', import.meta.url);
const account = '1316430438228100';
const company = 'alislah', ref = 'qxuxaymcsrjpzjserwzd';
const roles = 'create role anon; create role authenticated; create role service_role;';
const centralPause = 'rollbacks/20261119090100_inquiry_routing_pause.sql';
const destinationPause = 'rollbacks/destination/20261119090200_routing_pause.sql';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
async function apply(db, file) {
  await db.exec(await readFile(new URL(file, root), 'utf8'));
}
async function migrations(db, folder, versions) {
  const entries = await readdir(new URL(folder+'/', root));
  for (const version of versions) {
    const matches = entries.filter(file => file.startsWith(version+'_') && file.endsWith('.sql'));
    assert.equal(matches.length, 1);
    await apply(db, folder+'/'+matches[0]);
  }
}
async function value(db,sql,params=[]) {
  const result = (await db.query(sql,params)).rows;
  assert.equal(result.length,1);
  return Object.values(result[0])[0];
}
async function asService(db, f) {
  await db.exec('set role service_role');
  try {return await f();} finally {await db.exec('reset role');}
}
async function snapshot(db,schema,tables) {
  const rows = {};
  for (const table of tables) {
    const result = await db.query('select to_jsonb(t)::text as item from '+schema+'.'+table+' t order by 1');
    rows[table] = result.rows.map(({item})=>item);
  }
  return rows;
}
async function verifiedArchive(db,dir,name) {
  const archive = await db.dumpDataDir('gzip');
  const bytes = Buffer.from(await archive.arrayBuffer());
  const file = join(dir,name+'.tgz');
  await writeFile(file,bytes,{mode:0o600});
  const copy = await readFile(file);
  assert.equal(sha256(copy),sha256(bytes));
  return new PGlite({loadDataDir:new Blob([copy])});
}

test('routing pause retains signed intake, current owners, queued work, receipt updates and restorable private records', async () => {
  const central=new PGlite(),dest=new PGlite();
  const stores=[central,dest], dir=await mkdtemp(join(tmpdir(),'inquiry-recovery-'));
  const peer='15550101234', legacy='15550101235', unseen='15550101236';
  const actor=randomUUID(),org=randomUUID(),reservation=randomUUID();
  const file=Buffer.from('%PDF-1.4\nsynthetic inquiry recovery fixture\n%%EOF','utf8');
  const at=new Date().toISOString();
  const route=(name,recipient,content)=>asService(central,()=>value(central,
    'select public.app_route_bound_whatsapp($1,$2,$3,$4,$5)',[account,name,recipient,at,JSON.stringify(content)]));
  const grant=(db,signature,role='service_role')=>value(db,'select has_function_privilege($1,$2,\'execute\')',[role,signature]);
  const coreTables=['agency','staff','cursor','conversation','event','message','audit','outbox','peer_lane','ingress_identity',
    'campaign_agency','intake_choice','inquiry_alias','inquiry_reviewer','inquiry_review','send_attempt'];
  const destTables=['staff','assignment','message','notice','reply_intent'];
  try {
    await central.exec(roles+`create schema auth; create schema app_private;
      create table auth.users(id uuid primary key,confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz);
      create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid',true)::uuid$$;
      create function auth.jwt() returns jsonb language sql stable as $$select '{"aal":"aal1"}'::jsonb$$;
      create function app_private.session_is_active() returns boolean language sql stable as $$select true$$;
      create function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$select $1=auth.uid() and $2=current_setting('test.org',true)::uuid$$;
      create table public.app_organizations(id uuid primary key,active boolean);
      create table public.app_memberships(user_id uuid,organization_id uuid,legacy_table text, legacy_id text,active boolean,verified_at timestamptz,portal text,permissions text[]);
      create table public.staff_list(id bigint primary key,role text,on_ad boolean);
      create table app_private.employee_deletions(company text,staff_id bigint);
      create table app_private.employee_transfers(company text,staff_id bigint);`);
    // Only the chosen company's current membership predicate is exercised here.
    for (const name of ['srp','thawabet','mahmuda','ayman'])
      await central.exec('create function public.app_my_'+name+"_access() returns jsonb language sql as $$ select '{}'::jsonb $$");
    await dest.exec(roles);
    await migrations(central,'migrations',['202611180002','202611180003','202611180004','202611180005','202611180006',
      '202611180007','202611180008','20261119090100','20261119090200','20261119090300','20261119090400','20261119090500','20261119090600']);
    await migrations(dest,'destination-migrations',['202611180001','202611180002','202611180003','202611180004','20261119090200']);
    await central.query("select set_config('test.uid',$1,false),set_config('test.org',$2,false)",[actor,org]);
    await central.query('insert into auth.users values($1,now(),false,null,null)',[actor]);
    await central.query('insert into public.app_organizations values($1,true)',[org]);
    await central.query("insert into public.app_memberships values($1,$2,'staff_list','1',true,now(),'management',array['portal.management'])",[actor,org]);
    await central.exec("insert into public.staff_list values(1,'Staff',true)");
    await central.query('update lead_routing.master_read_control set organization_id=$1',[org]);
    await central.query("insert into lead_routing.inquiry_reviewer values($1,$2,now()+interval '1 hour')",[org,actor]);
    await central.query("insert into lead_routing.agency values($1,1,true,false,now()+interval '1 day',null)",[company]);
    await central.query("insert into lead_routing.staff values($1,'1',1,$2,now()+interval '1 day',true,true,now()+interval '1 day','Staff',true,true,false,false)",[company,actor]);
    await central.query("insert into lead_routing.campaign_agency values('recovery',$1,true)",[company]);
    await central.query("insert into lead_routing.intake_choice (topic,campaign,customer_text,preferred_agency,enabled) values('work','recovery','Selected',$1,true),('travel','recovery','Second topic',$1,true)",[company]);
    await dest.query('insert into lead_inbox.installation values(true,$1,$2)',[company,ref]);
    await dest.query("insert into lead_inbox.staff values($1,'1',$2,now()+interval '1 day',true)",[company,actor]);
    const text = {text:'Selected',type:'text'};
    assert.equal(await route('legacy',legacy,text),'legacy');
    await central.exec("update lead_routing.ingress_control set new_peer_lane='central'");
    assert.equal(await route('opening',peer,text),'central');
    const id=await value(central,"select conversation from lead_routing.event where provider_event='opening'");
    await central.exec("update lead_routing.agency set receiving=true");
    await central.exec('set role authenticated');
    const review=await value(central,"select public.app_master_review_inquiry($1,$2,'retry',$3,null)",[org,randomUUID(),id]);
    assert.equal(review.state,'assigned');
    await central.exec('reset role');
    const claim=async()=>asService(central,async()=>(await central.query('select * from public.routing_worker_claim()')).rows[0]);
    const deliver=job=>asService(dest,()=>value(dest,'select public.routing_worker_receive($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [ref,company,account,job.conversation_id,job.staff_id,job.owner_version,job.event_id,job.occurred_at,job.content.text,job.content.type]));
    const finish=job=>asService(central,()=>value(central,'select public.routing_worker_finish($1,$2,$3,null)',[account,job.event_id,job.lease_token]));
    const first=await claim();await deliver(first);assert.equal(await finish(first),true);
    const queued=await asService(dest,()=>value(dest,'select public.routing_staff_request_reply($1,$2,$3,1,$4,$5)',[actor,company,id,reservation,'Synthetic reply']));
    assert.equal(queued,true);
    const send=await asService(central,()=>value(central,'select public.app_routing_begin_reply($1,$2,1,$3,$4,null)',[id,actor,reservation,'Synthetic reply']));
    assert.equal(send.state,'ready');
    const media={text:'[document]',type:'document',routing:{replyTo:'opening'},media:{id:'987654',sha256:sha256(file),filename:'recovery.pdf'}};
    assert.equal(await route('document',peer,media),'central');
    const leased=await claim();assert.equal(leased.event_id,'document');
    await deliver(leased);
    assert.equal(await asService(dest,()=>value(dest,'select public.routing_visible_media($1,$2,$3,$4,1,$5)',[ref,company,actor,id,'document'])),true);
    assert.equal((await asService(central,()=>value(central,'select public.routing_private_media($1,$2,$3,1,$4)',[actor,company,id,'document']))).sha256,sha256(file));
    const before=await snapshot(central,'lead_routing',coreTables),beforeDest=await snapshot(dest,'lead_inbox',destTables);
    await apply(central,centralPause);await apply(central,centralPause);
    assert.deepEqual(await snapshot(central,'lead_routing',coreTables),before);
    assert.equal(await grant(central,'public.app_master_review_inquiry(uuid,uuid,text,bigint,text)','authenticated'),false);
    await assert.rejects(claim(),{code:'42501'});
    assert.equal(await grant(central,'public.routing_private_media(uuid,text,bigint,bigint,text)'),false);
    assert.equal(await grant(central,'public.app_routing_begin_reply(bigint,uuid,bigint,uuid,text,text)'),false);
    for(const check of ['opening','document'])
      assert.equal(await route(check,peer,check==='opening'?text:media),'central');
    assert.deepEqual(await snapshot(central,'lead_routing',coreTables),before);
    assert.equal(await finish(leased),true);
    assert.equal(await asService(central,()=>value(central,'select public.app_routing_finish_reply($1,null)',[reservation])),true);
    assert.equal(await value(central,'select state from lead_routing.send_attempt where request_id=$1',[reservation]),'review');
    assert.equal(await asService(central,()=>value(central,'select public.app_routing_reply_receipt($1,$2,$3,$4,$5,$6)',[account,peer,'wamid.synthetic',reservation,'delivered',at])),true);
    assert.equal(await route('followup',peer,{type:'text',text:'follow-up',routing:{replyTo:'opening'}}),'central');
    assert.equal(await route('new-inquiry',peer,{type:'text',text:'Second topic'}),'central');
    assert.equal(await route('new-peer',unseen,text),'central');
    assert.equal(await route('legacy-after',legacy,text),'legacy');
    assert.equal(await asService(central,()=>value(central,'select public.app_routing_legacy_send_allowed($1)',[peer])),false);
    assert.equal(await value(central,"select count(*)::int from lead_routing.conversation where staff is null and pending_reason='allocation_paused'"),2);
    const after=await snapshot(central,'lead_routing',coreTables);
    assert.deepEqual(after.cursor,before.cursor);assert.deepEqual(after.inquiry_review,before.inquiry_review);
    assert.deepEqual(after.agency,before.agency);
    assert.equal(await value(central,"select conversation from lead_routing.event where provider_event='followup'"),id);
    assert.equal(await value(central,"select count(*)::int from lead_routing.outbox"),1);
    await dest.query("select set_config('probashlink.expected_agency',$1,false),set_config('probashlink.expected_project',$2,false)",[company,'wrong']);
    await assert.rejects(apply(dest,destinationPause),/Destination identity/);
    await dest.exec('rollback');
    assert.equal(await grant(dest,'public.routing_visible_media(text,text,uuid,bigint,bigint,text)'),true);
    await dest.query("select set_config('probashlink.expected_project',$1,false)",[ref]);
    await apply(dest,destinationPause);await apply(dest,destinationPause);
    assert.equal(await grant(dest,'public.routing_visible_media(text,text,uuid,bigint,bigint,text)'),false);
    assert.equal(await grant(dest,'public.routing_staff_request_reply(uuid,text,bigint,bigint,uuid,text)'),false);
    await assert.rejects(deliver(leased),{code:'42501'});
    assert.deepEqual(await snapshot(dest,'lead_inbox',destTables),beforeDest);
    const rows=await asService(dest,async()=>(await dest.query('select provider_event from public.routing_staff_messages($1,$2,$3,1)',[actor,company,id])).rows);
    assert.deepEqual(rows.map(r=>r.provider_event).sort(),['document','opening']);
    // Restore *after* the fence, receipt and fresh inbound events. Archiving the file is separate from DB backup.
    await writeFile(join(dir,'recovery.pdf'),file,{mode:0o600});
    const centralCopy=await verifiedArchive(central,dir,'central');stores.push(centralCopy);
    assert.deepEqual(await snapshot(centralCopy,'lead_routing',coreTables),after);
    assert.equal(await value(centralCopy,'select allocation_paused from lead_routing.ingress_control'),true);
    assert.equal(await grant(centralCopy,'public.routing_private_media(uuid,text,bigint,bigint,text)'),false);
    const destCopy=await verifiedArchive(dest,dir,'destination');stores.push(destCopy);
    assert.deepEqual(await snapshot(destCopy,'lead_inbox',destTables),beforeDest);
    assert.equal(await grant(destCopy,'public.routing_visible_media(text,text,uuid,bigint,bigint,text)'),false);
    const restoredFile=await readFile(join(dir,'recovery.pdf'));
    const expected=await value(centralCopy,"select content#>>'{media,sha256}' from lead_routing.message where provider_event='document'");
    assert.equal(sha256(restoredFile),expected);
    assert.equal(await value(destCopy,"select conversation from lead_inbox.message where provider_event='document'"),id);
    assert.equal(await value(centralCopy,"select conversation from lead_routing.event where provider_event='document'"),id);
    // Isolated forward recovery from the restored post-pause state. Restore only the two
    // worker grants recorded before the pause; leave media, review and sending closed.
    await destCopy.exec('grant execute on function public.routing_worker_receive(text,text,text,bigint,text,bigint,text,timestamptz,text,text) to service_role');
    await centralCopy.exec('grant execute on function public.routing_worker_claim() to service_role');
    const next=await asService(centralCopy,async()=>(await centralCopy.query('select * from public.routing_worker_claim()')).rows);
    assert.equal(next.length,1);
    const job=next[0];
    assert.equal(job.event_id,'followup');
    assert.equal(job.conversation_id,String(id));
    const receive=()=>asService(destCopy,()=>value(destCopy,'select public.routing_worker_receive($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [ref,company,account,id,job.staff_id,job.owner_version,job.event_id,job.occurred_at,job.content.text,job.content.type]));
    await receive();await receive();
    assert.equal(await asService(centralCopy,()=>value(centralCopy,'select public.routing_worker_finish($1,$2,$3,null)',[account,job.event_id,job.lease_token])),true);
    assert.equal(await value(destCopy,'select count(*)::int from lead_inbox.notice'),1);
    assert.equal(await value(destCopy,"select count(*)::int from lead_inbox.message where provider_event='followup'"),1);
    assert.equal(await value(centralCopy,"select count(*)::int from lead_routing.conversation where pending_reason='allocation_paused'"),2);
    assert.equal(await grant(centralCopy,'public.routing_private_media(uuid,text,bigint,bigint,text)'),false);
    assert.equal(await grant(centralCopy,'public.app_routing_begin_reply(bigint,uuid,bigint,uuid,text,text)'),false);
  } finally {
    for(const db of stores.reverse()) await db.close();
    await rm(dir,{recursive:true,force:true});
  }
});

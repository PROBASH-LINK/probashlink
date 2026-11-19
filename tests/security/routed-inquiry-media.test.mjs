import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID,createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { readRoutedMedia,downloadBoundMedia } from '../../supabase/functions/ai-channel/routed-media.ts';
import { sendRoutedReply } from '../../supabase/functions/ai-channel/routed-reply.ts';

const acct='1316430438228100', ref='qxuxaymcsrjpzjserwzd';
const signedOwner=randomUUID(), other=randomUUID(), fixtureBytes=new TextEncoder().encode('%PDF-fixture-only');
const file={id:'987650',filename:'fixture.pdf',type:'document',sha256:createHash('sha256').update(fixtureBytes).digest('hex')};
const key = name=>'fixture-'+name;
const migration=path=>readFile(new URL('../../supabase/'+path,import.meta.url),'utf8');
const params=()=>new URLSearchParams({id:'1',event:'fixture.document',company:'alislah'});
const spec={subject:signedOwner,agency:'alislah',version:1};
const base={env:key,identity:async()=>spec,visible:async()=>true,descriptor:async()=>file,download:async()=>({mime:'application/pdf',bytes:fixtureBytes})};

test('scoped file requires both current grants and verified file bytes, including after the download',async()=>{
  let reads=0;
  const guarded={...base,download:async()=>{reads++;return base.download();}};
  assert.equal(await readRoutedMedia(params(),{...guarded,identity:async()=>null}),null);
  assert.equal(await readRoutedMedia(params(),{...guarded,visible:async()=>false}),null);
  assert.equal(await readRoutedMedia(new URLSearchParams({id:'1',event:'fixture.document',company:'srp'}),guarded),null);
  assert.equal(await readRoutedMedia(params(),{...guarded,descriptor:async()=>({...file,sha256:undefined})}),null);
  assert.equal(reads,0);
  let checks=0;
  assert.equal(await readRoutedMedia(params(),{...guarded,identity:async()=>++checks===1?spec:null}),null);
  checks=0;
  assert.equal(await readRoutedMedia(params(),{...guarded,visible:async()=>++checks===1}),null);
  checks=0;
  assert.equal(await readRoutedMedia(params(),{...guarded,descriptor:async()=>++checks===1?file:{...file,sha256:'0'.repeat(64)}}),null);
  await assert.rejects(readRoutedMedia(params(),{...guarded,descriptor:async()=>({...file,sha256:'invalid'})}),/INTEGRITY/);
  const response=await readRoutedMedia(params(),guarded);
  assert.equal(response.headers.get('content-type'),'application/pdf');
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),Buffer.from(fixtureBytes));
});

test('file transport pins the account, checks the Meta download origin and MIME, and uses no outbound send',async()=>{
  const checked=(url)=>{assert.equal(url,'https://graph.facebook.com/v22.0/987650?phone_number_id='+acct);return {url:'https://lookaside.fbsbx.com/file',mime_type:'application/pdf',file_size:fixtureBytes.length};};
  const fetchBytes=async(url,opts)=>{assert.equal(opts.redirect,'error');assert.equal(url,'https://lookaside.fbsbx.com/file');return new Response(fixtureBytes,{headers:{'content-type':'application/pdf'}});};
  const read=async r=>new Uint8Array(await r.arrayBuffer());
  assert.deepEqual((await downloadBoundMedia(file.id,'https://graph.facebook.com/v22.0','fixture',checked,read,fetchBytes)).bytes,fixtureBytes);
  await assert.rejects(downloadBoundMedia(file.id,'https://graph.facebook.com/v22.0','fixture',()=>({...checked('https://graph.facebook.com/v22.0/987650?phone_number_id='+acct),url:'https://example.invalid/x'}),read,()=>assert.fail('must not fetch')));
});

test('two independent PostgreSQL stores scope the exact inquiry, version, event and member',async()=>{
  const central=new PGlite(), dest=new PGlite();
  const q=async(db,sql,values=[])=>Object.values((await db.query(sql,values)).rows[0]||{})[0];
  try {
    for(const db of [central,dest])await db.exec('create role service_role;create role authenticated;create role anon;');
    for(const path of ['202611180002_lead_routing_authority.sql','202611180003_lead_delivery.sql','20261119090200_routing_inquiry_media.sql'])
      await central.exec(await migration('migrations/'+path));
    for(const path of ['202611180001_lead_inbox.sql','20261119090200_routing_inquiry_media.sql'])
      await dest.exec(await migration('destination-migrations/'+path));
    await central.exec("insert into lead_routing.agency(id,position,approved,receiving,connection_verified_until) values('alislah',1,true,true,now()+interval '1 day')");
    await central.query("insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,effective_ads,available,duty_until,staff_role,active,lead_permission,suspended,on_leave) values('alislah','staff-a',1,$1,now()+interval '1 day',true,true,now()+interval '1 day','Staff',true,true,false,false)",[signedOwner]);
    await central.query("select lead_routing.persist_message($1,'fixture.document','fixture-peer',now(),$2::jsonb)",[acct,JSON.stringify({text:'[document]',type:'document',media:file})]);
    await dest.query("insert into lead_inbox.installation(agency,project_ref) values('alislah',$1)",[ref]);
    await dest.query("insert into lead_inbox.staff values ('alislah','staff-a',$1,now()+interval '1 day',true)",[signedOwner]);
    await dest.query("select lead_inbox.receive($1,'alislah',$2,1,'staff-a',1,'fixture.document',now(),'[document]','document')",[ref,acct]);
    const centralSql='select public.routing_private_media($1,$2,$3,$4,$5)';
    const destSql='select public.routing_visible_media($1,$2,$3,$4,$5,$6)';
    for(const [s,a,i,v,e,pass] of [[signedOwner,'alislah',1,1,'fixture.document',true],[other,'alislah',1,1,'fixture.document',false],
      [signedOwner,'srp',1,1,'fixture.document',false],[signedOwner,'alislah',2,1,'fixture.document',false],
      [signedOwner,'alislah',1,2,'fixture.document',false],[signedOwner,'alislah',1,1,'fixture.other',false]]) {
      assert.equal(Boolean(await q(central,centralSql,[s,a,i,v,e])),pass);
      assert.equal(await q(dest,destSql,[ref,a,s,i,v,e]),pass);
    }
    assert.equal(await q(dest,destSql,['unrelated','alislah',signedOwner,1,1,'fixture.document']),false);
    await dest.exec('update lead_inbox.staff set enabled=false');
    assert.equal(await q(dest,destSql,[ref,'alislah',signedOwner,1,1,'fixture.document']),false);
    for(const [db,sql,args] of [[central,centralSql,[signedOwner,'alislah',1,1,'fixture.document']],[dest,destSql,[ref,'alislah',signedOwner,1,1,'fixture.document']]]){
      await db.exec('set role authenticated');await assert.rejects(q(db,sql,args),e=>e.code==='42501');await db.exec('reset role');
    }
    // A late membership change cannot permit direct media lookup from a cached destination grant.
    await central.exec('update lead_routing.staff set suspended=true');
    assert.equal(await q(central,centralSql,[signedOwner,'alislah',1,1,'fixture.document']),null);
  } finally { await central.close();await dest.close(); }
});

test('reply is withheld if the current subject, owner version, or destination changes during reservation',async()=>{
  for(const invalidation of ['actor','version','destination']){
    let identityReads=0, intentReads=0, sends=0, finish=null;
    const result=await sendRoutedReply({id:1,request_id:randomUUID()},{
      env:name=>name==='PROBASHLINK_ROUTED_REPLY_MODE'?'enabled':key(name),
      identity:async()=>{identityReads++;return identityReads===1?spec:invalidation==='actor'?null:invalidation==='version'?{...spec,version:2}:spec;},
      readIntent:async()=> (++intentReads===1||invalidation!=='destination')?'fixture reply':null,
      rpc:async(name,args)=>{if(name==='app_routing_begin_reply')return {state:'ready',recipient:'00000000'};finish=args;return true;},
      send:async()=>{sends++;return 'unexpected';}
    });
    assert.equal(sends,0);assert.equal(result.state,'review');assert.equal(finish.p_provider,null);
  }
});

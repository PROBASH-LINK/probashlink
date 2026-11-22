import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {nativeTextMayDispatch} from '../../supabase/functions/company-messenger/company-whatsapp/native-text-dispatch.ts';

const templates=readFileSync(new URL('./fixtures/native-whatsapp-writers.sql',import.meta.url),'utf8');
const wallet=async(db,sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const rpcPrefix=company=>company==='thawabet'?'company_whatsapp_':company+'_company_whatsapp_';
const peer='15550101928',body='Isolated native reply';
const central='https://qxuxaymcsrjpzjserwzd.supabase.co';

export async function prepareConsentFixtures(db,fixtures) {
  await db.query(`create schema thawabet_handoff_private;
    create function thawabet_handoff_private.provider_receipt(text,jsonb,text) returns boolean language sql as $$select false$$`);
  for(const [company,row] of Object.entries(fixtures)){
    const t=company+'_private',prefix=rpcPrefix(company);
    await db.query(`alter table ${t}.conversations alter id set default gen_random_uuid(),
      add phone_number text, add contact_name text, add last_message text, add last_message_at timestamptz, add unread_count integer default 0,
      add prospect_archived_at timestamptz, add updated_at timestamptz, add staff_reply_pause_until timestamptz,
      add unique(channel,account_id,phone_number);
      alter table ${t}.messages alter id set default gen_random_uuid(), add sender_name text,add content text,add media jsonb,
      add status text,add meta_message_id text,add created_at timestamptz default now(),add provider_status_at timestamptz,add delivery_error_code text;
      alter table ${t}.delivery_ledger add provider_id text,add updated_at timestamptz,add created_at timestamptz default now();
      create table ${t}.webhook_events(channel text,account_id text,event_key text,processed_at timestamptz,primary key(channel,account_id,event_key));
      create function ${t}.staff_name(uuid) returns text language sql as $$select 'fixture staff'::text$$;
      create function ${t}.require_staff_record(uuid,text,text) returns void language plpgsql as $$
        begin if ${t}.can_staff_record($1,$2,$3) is not true then raise insufficient_privilege;end if;end$$;`);
    await db.query(`update ${t}.conversations set phone_number=$2,last_customer_message_at=NULL where id=$1`,[row.chat,peer]);
    const ddl=templates.replaceAll('@company@',company).replaceAll('@rpc@',prefix).replaceAll('@tenant@',t)
      .replaceAll('@unmatched@',company==='srp'?'40001':'PT409').replace('@handoff@',company==='thawabet'?
        " if thawabet_handoff_private.provider_receipt(p_account,p_event,'whatsapp') then return jsonb_build_object('saved',true,'handoff',true);end if;\n":'');
    await db.query(ddl);
    for(const sig of ['claim(uuid,uuid,uuid,text)','complete(uuid,text,text,text)','inbound(text,jsonb)']){
      await db.query(`revoke all on function public.${prefix}${sig} from public,anon,authenticated;grant execute on function public.${prefix}${sig} to service_role`);
    }
  }
}
export function inboundNative(db,company,account,from,content,at=new Date(),id='wamid.fixture.'+randomUUID()){
  return wallet(db,`select public.${rpcPrefix(company)}inbound($1,$2::jsonb)`,[account,
    JSON.stringify({kind:'message',id,from,type:'text',content,at:at.toISOString()})]);
}
export async function verifyNativeConsent(db,fixtures,sign){
  const as=async(role,work)=>{await db.query('set role '+role);try{return await work();}finally{await db.query('reset role');}};
  const send=async(company,chat,request,account,to,provider,overrides={})=>{
    const input={centralUrl:central,publicKey:'fixture_publishable',authorization:'Bearer synthetic-member-session',
      company,conversation:chat,requestId:request,account,peer:to,body,...overrides};
    const may=await nativeTextMayDispatch(input,async(url,init)=>{
      assert.equal(url,central+'/rest/v1/rpc/app_my_native_whatsapp_dispatch');
      assert.equal(init.headers.Authorization,'Bearer synthetic-member-session');assert.equal(init.headers.apikey,'fixture_publishable');
      const p=JSON.parse(init.body);
      const allowed=await as('authenticated',()=>wallet(db,'select public.app_my_native_whatsapp_dispatch($1,$2,$3,$4,$5,$6)',
        [p.p_company,p.p_conversation,p.p_request,p.p_account,p.p_peer,p.p_body_sha256]));
      return Response.json(allowed);
    });if(may)provider();return may;
  };
  for(const [company,row] of Object.entries(fixtures)){
    const {account,chat,staff}=row,t=company+'_private',prefix=rpcPrefix(company);
    const scope=()=>as('authenticated',()=>wallet(db,'select public.app_my_native_whatsapp_reply_v2($1,$2)',[company,chat]));
    const claim=(request,id=chat)=>as('service_role',()=>wallet(db,`select public.${prefix}claim($1,$2,$3,$4)`,[staff,request,id,body]));
    const put=(to,content,at,id)=>as('service_role',()=>inboundNative(db,company,account,to,content,at,id));
    const base=Date.now()-300000;const at=s=>new Date(base+s*1000);
    let calls=0;const graph=()=>{calls++};await sign(db,staff);
    assert.equal(await scope(),false);
    await put(peer,'Initial inquiry',at(1));assert.equal(await scope(),true);
    const first=randomUUID();assert.equal((await claim(first)).send,true);
    assert.equal(await send(company,chat,first,account,peer,graph),true);assert.equal(calls,1);
    await as('service_role',()=>wallet(db,`select public.${prefix}complete($1,'accepted','wamid.fixture.accepted',NULL)`,[first]));
    assert.equal((await claim(first)).send,false);
    const held=randomUUID();assert.equal((await claim(held)).send,true);
    for(const [k,v] of Object.entries({account:'90000',peer:'15550101000',body:'different',requestId:randomUUID()})){
      assert.equal(await send(company,chat,held,account,peer,graph,{[k]:v}),false);
    }
    await sign(db,row.unassigned);assert.equal(await send(company,chat,held,account,peer,graph),false);await sign(db,staff);
    await put(peer,'বন্ধ করুন',at(10),'wamid.fixture.stop');
    assert.equal(await scope(),false);await assert.rejects(claim(randomUUID()),e=>e.code==='42501');
    assert.equal((await claim(held)).send,false);
    for(let i=0;i<2;i++)assert.equal(await send(company,chat,held,account,peer,graph),false);
    assert.equal(calls,1,'preexisting sending request and fresh request must not contact provider');
    await put(peer,'START',at(9));await put(peer,'START',at(10));assert.equal(await scope(),false,'STOP wins same-time or reordered START');
    const neighbor='15550101888';await put(neighbor,'Hello',at(11));
    const neighborChat=await wallet(db,`select id from ${t}.conversations where phone_number=$1`,[neighbor]);
    await db.query(`update ${t}.conversations set lead_id=1,assigned_staff='staff' where id=$1`,[neighborChat]);
    const neighborRequest=randomUUID();assert.equal((await claim(neighborRequest,neighborChat)).send,true);
    assert.equal(await send(company,neighborChat,neighborRequest,account,neighbor,graph),true);assert.equal(calls,2);
    await db.query(`insert into ${t}.messages(conversation_id,sender_type,message_type,content,status,meta_message_id,created_at)
      values($1,'customer','text','START','received','wamid.fixture.unsigned',$2)`,[chat,at(12)]);
    assert.equal(await scope(),false,'a text row without a processed signed delivery cannot opt back in');
    await put(peer,'আবার চালু',at(14));assert.equal(await scope(),true);
    assert.equal(await send(company,chat,held,account,peer,graph),false,'START does not resurrect a pre-STOP claim');
    const fresh=randomUUID();await claim(fresh);assert.equal(await send(company,chat,fresh,account,peer,()=>{}),true);
    await db.query(`update ${t}.conversations set last_customer_message_at=now()-interval '25h' where id=$1`,[chat]);
    assert.equal(await send(company,chat,held,account,peer,graph),false);
    await sign(db,row.master);assert.equal(await scope(),false);
  }
  for(const role of ['anon','service_role']){
    assert.equal(await wallet(db,"select has_function_privilege($1,'public.app_my_native_whatsapp_dispatch(text,uuid,uuid,text,text,text)','EXECUTE')",[role]),false);
  }
}

export async function verifyNativeStopRace(admin,caller,fixtures,sign){
  const bodyHash=createHash('sha256').update(body).digest('hex');
  await caller.query('reset role');await caller.query('set role authenticated');
  for(const [company,row] of Object.entries(fixtures)){
    const req=randomUUID(),prefix=rpcPrefix(company);
    await inboundNative(admin,company,row.account,peer,'START',new Date(Date.now()-1000));
    await admin.query('set role service_role');
    try{await wallet(admin,'select public.'+prefix+'claim($1,$2,$3,$4)',[row.staff,req,row.chat,body]);}
    finally{await admin.query('reset role');}
    await sign(caller,row.staff);
    const query=()=>wallet(caller,'select public.app_my_native_whatsapp_dispatch($1,$2,$3,$4,$5,$6)',[company,row.chat,req,row.account,peer,bodyHash]);
    assert.equal(await query(),true);
    await admin.query('begin');let decision;
    try{
      await inboundNative(admin,company,row.account,peer,'STOP');
      decision=query();
      let waiting=false;
      for(let i=0;i<100&&!waiting;i++){
        await admin.query('select pg_stat_clear_snapshot()');
        waiting=await wallet(admin,"select exists(select from pg_stat_activity where application_name='native-replay' and wait_event_type='Lock')");
        if(!waiting)await new Promise(resolve=>setTimeout(resolve,10));
      }
      assert.equal(waiting,true,'dispatch must await in-flight signed STOP for '+company);
    }finally{await admin.query('commit');}
    assert.equal(await decision,false,'new committed STOP must be visible after native row lock');
  }
}

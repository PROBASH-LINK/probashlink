import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';

const origin='http://127.0.0.1:55421';
const get=name=>{
  const value=process.env['OFFICIAL_META_LOCAL_'+name];
  if(!value)throw Error('Missing isolated fixture environment variable OFFICIAL_META_LOCAL_'+name);
  return value;
};
const localFetch=(input,init)=>{
  if(new URL(input instanceof Request?input.url:input).origin!==origin)throw Error('LOCAL_ONLY');
  return fetch(input,{...init,redirect:'error',signal:AbortSignal.timeout(8000)});
};
const make=key=>createClient(origin,key,{global:{fetch:localFetch},auth:{persistSession:false,autoRefreshToken:false}});
const staff=await Promise.all(['A','B'].map(async(letter,i)=>{
  const client=make(get('PUBLISHABLE_KEY'));
  const {data,error}=await client.auth.signInWithPassword({email:get('STAFF_'+letter+'_EMAIL'),password:get('STAFF_'+letter+'_PASSWORD')});
  if(error||!data.session)throw Error('LOCAL_STAFF_SIGN_IN_FAILED');
  await client.realtime.setAuth(data.session.access_token);
  return {client,id:data.user.id,agency:i===0?'agency-six':'agency-seven',events:[],channel:null};
}));
assert.notEqual(staff[0].id,staff[1].id);
const service=make(get('SERVICE_KEY'));
const seen=new Set();
const expectedIds=new Set();
const fixtureId=randomUUID();
const waitFor=async predicate=>{
  const until=Date.now()+8000;
  while(!predicate()&&Date.now()<until)await new Promise(resolve=>setTimeout(resolve,50));
  assert.ok(predicate(),'Expected authorized realtime revision');
};
try{
  for(const subject of staff){
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('LOCAL_REALTIME_SUBSCRIBE_TIMEOUT')),8000);
      subject.channel=subject.client.channel('fixture:'+randomUUID())
        .on('postgres_changes',{event:'*',schema:'public',table:'official_meta_revision'},event=>{
          if(event.new?.agency){subject.events.push(event.new.agency);seen.add(subject.agency);}
        }).subscribe(status=>{
          if(status==='SUBSCRIBED'){clearTimeout(timer);resolve();}
        });
    });
  }
  const events=[
    {channel:'whatsapp',account:'1495328603655136',peer:'15550000001',key:'wamid.fixture.'+fixtureId,kind:'message',
      payload:{timestamp:String(Math.floor(Date.now()/1000)),text:{body:'Synthetic WhatsApp '+fixtureId}}},
    {channel:'messenger',account:'1444015505466912',peer:'15550000002',key:'mid.fixture.'+fixtureId,kind:'message',
      payload:{timestamp:Date.now(),message:{text:'Synthetic Messenger '+fixtureId}}},
  ];
  const send=async()=>{
    const {error}=await service.rpc('official_meta_accept',{events});
    if(error)throw Error('LOCAL_MOCK_INGRESS_FAILED');
  };
  await send();
  await waitFor(()=>seen.size===2);
  await send();
  for(const subject of staff){
    const {data,error}=await subject.client.rpc('official_meta_staff_messages',{p_agency:subject.agency});
    if(error)throw Error('LOCAL_STAFF_READ_FAILED');
    const rows=data.filter(row=>row.body?.includes(fixtureId));
    assert.equal(rows.length,1);
    expectedIds.add(rows[0].thread);
    const {data:foreign,error:foreignError}=await subject.client.rpc('official_meta_staff_messages',{
      p_agency:subject.agency==='agency-six'?'agency-seven':'agency-six',
    });
    assert.ifError(foreignError);
    assert.deepEqual(foreign,[]);
    const {error:queueError}=await subject.client.rpc('official_meta_queue_reply',{
      p_agency:subject.agency,p_thread:rows[0].thread,p_key:randomUUID(),p_body:'Synthetic pending reply',
    });
    assert.equal(queueError?.code,'42501');
    assert.ok(subject.events.every(agency=>agency===subject.agency));
  }
  assert.equal(expectedIds.size,2);
  console.log('PASS: two Supabase Auth sessions, scoped Realtime events, synthetic ingress dedupe and disabled reply queue');
}finally{
  await Promise.all(staff.map(({client})=>client.removeAllChannels()));
}

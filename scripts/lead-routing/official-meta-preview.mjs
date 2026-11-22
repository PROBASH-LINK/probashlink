import {createServer} from 'node:http';
import {createHmac,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {setup} from '../../tests/lead-routing/central-marketplace-fixture.mjs';
import {createOfficialMetaInbox} from '../../supabase/functions/official-meta-inbox/handler.ts';
import {interactionRequest,runInteraction} from '../../supabase/functions/official-meta-inbox/interaction-action.ts';
import {createOfficialMetaSender} from '../../supabase/functions/official-meta-inbox/send.ts';

const db=new PGlite();
const agency='agency-six';
const users=await setup(db);
await db.query("select public.app_marketplace_web_inquiry($1,$2,'saudi','drive','driver',$3,'Mock preview')",
  ['1'.repeat(64),randomUUID(),agency]);
const [owner]= (await db.query("select id,staff from lead_routing.conversation where agency=$1 and kind='inquiry'",[agency])).rows;
for(const file of ['20261121204909_official_meta_inbox.sql','20261121205756_official_meta_triage.sql','20261121214348_official_meta_comments_calls.sql']){
  await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'));
}
await db.exec(await readFile(new URL('../../supabase/reviewed-auth/official-meta-inbox/replies-enable.sql',import.meta.url),'utf8'));
await db.exec(`
create function public.mock_inbox_notify() returns trigger language plpgsql as $$
begin perform pg_notify('mock_inbox_revision',''); return new; end $$;
create trigger mock_inbox_notify after insert or update on public.official_meta_revision
for each row execute function public.mock_inbox_notify();
`);
const clients=new Set();
await db.listen('mock_inbox_revision',()=>{
  for(const client of clients)client.write('event: revision\ndata: {}\n\n');
});
const sources={
  whatsapp:{account:'1495328603655136',peer:'15550000001'},
  messenger:{account:'1444015505466912',peer:'15550000002'},
};
for(const [channel,source] of Object.entries(sources)){
  await db.query('insert into lead_routing.official_meta_thread(channel,account,peer,inquiry) values ($1,$2,$3,$4)',
    [channel,source.account,source.peer,owner.id]);
}
// Extra demo customers (local mock only): more inquiries owned by the same Staff, one WhatsApp + one Messenger thread each.
const demoCustomers=[
  {session:'2'.repeat(64),country:'saudi',service:'driver'},
  {session:'3'.repeat(64),country:'uae',service:'driver-uae'},
  {session:'4'.repeat(64),country:'saudi',service:'driver'},
  {session:'5'.repeat(64),country:'uae',service:'driver-uae'},
  {session:'6'.repeat(64),country:'saudi',service:'driver'},
  {session:'7'.repeat(64),country:'uae',service:'driver-uae'},
];
for(const customer of demoCustomers){
  await db.query("select public.app_marketplace_web_inquiry($1,$2,$3,'drive',$4,$5,'Mock preview')",
    [customer.session,randomUUID(),customer.country,customer.service,agency]);
}
await db.exec('alter table lead_routing.conversation disable trigger journal_owner');
await db.query("update lead_routing.conversation set staff=$1 where agency=$2 and kind='inquiry' and staff is distinct from $1",[owner.staff,agency]);
await db.exec('alter table lead_routing.conversation enable trigger journal_owner');
const demoPeers=[];
{
  const extra=(await db.query("select id from lead_routing.conversation where agency=$1 and kind='inquiry' and id<>$2 order by id",[agency,owner.id])).rows;
  for(const [index,row] of extra.entries()){
    const waPeer='1555000010'+(index+1), msPeer='1555000020'+(index+1);
    await db.query('insert into lead_routing.official_meta_thread(channel,account,peer,inquiry) values ($1,$2,$3,$4)',['whatsapp',sources.whatsapp.account,waPeer,row.id]);
    await db.query('insert into lead_routing.official_meta_thread(channel,account,peer,inquiry) values ($1,$2,$3,$4)',['messenger',sources.messenger.account,msPeer,row.id]);
    demoPeers.push({whatsapp:waPeer,messenger:msPeer});
  }
}
const demoLines=[
  'Mock · আসসালামু আলাইকুম, ভিসার আপডেট জানতে চাই',
  'Mock · মেডিকেল রিপোর্ট কবে পাব?',
  'Mock · পাসপোর্ট জমা দিয়েছি, পরের ধাপ কী?',
  'Mock · ফ্লাইটের তারিখ কি ঠিক হয়েছে?',
  'Mock · টাকা পাঠানোর রসিদ পাঠালাম',
  'Mock · অফিসে কখন আসতে পারি?',
  'Mock · ধন্যবাদ, অপেক্ষায় আছি',
];
let demoTurn=0;
const rehearsal=process.argv.includes('--readiness');
const templateDraft=rehearsal
  ? JSON.parse(await readFile(new URL('./official-meta-template-draft.json',import.meta.url),'utf8'))
  : null;
let templateStatus='APPROVED';
let mockResponses=[];
let templateAttempts=0;
const dispatchedInteractions=[];
const config={
  SUPABASE_URL:'https://mock-db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture-only',
  OFFICIAL_META_ENABLED_CHANNELS:'whatsapp,messenger,comment,call',
 OFFICIAL_META_INGRESS_ENABLED:'true',OFFICIAL_META_APP_SECRET:randomUUID(),
  OFFICIAL_META_VERIFY_TOKEN:randomUUID(),OFFICIAL_META_SEND_ENABLED:'true',OFFICIAL_META_WORKER_TOKEN:randomUUID(),
  OFFICIAL_META_GRAPH_VERSION:'v27.0',OFFICIAL_META_WHATSAPP_TOKEN:'fixture-wa',OFFICIAL_META_PAGE_TOKEN:'fixture-page',OFFICIAL_META_WABA_MANAGEMENT_TOKEN:'fixture-management',
};
const env=name=>config[name];

async function fixtureTransport(url,options){
  const target=new URL(url);
  const args=JSON.parse(options.body??'{}');
  if(target.origin===config.SUPABASE_URL){
    switch(target.pathname.split('/').at(-1)){
      case 'official_meta_accept_interactions':
        await db.query('select public.official_meta_accept_interactions($1::jsonb)',[JSON.stringify(args.events)]);
        return new Response(null,{status:204});
      case 'official_meta_accept':
        await db.query('select public.official_meta_accept($1::jsonb)',[JSON.stringify(args.events)]);
        return new Response(null,{status:204});
      case 'official_meta_recover_replies':
        return Response.json((await db.query('select public.official_meta_recover_replies() v')).rows[0].v);
      case 'official_meta_claim_reply':
        return Response.json((await db.query('select public.official_meta_claim_reply() v')).rows[0].v);
      case 'official_meta_catalog_for_claim':
        return Response.json((await db.query('select public.official_meta_catalog_for_claim($1,$2) v',[args.p_key,args.p_attempt])).rows[0].v);
      case 'official_meta_finish_reply':
        await db.query('select public.official_meta_finish_reply($1,$2,$3,$4)',[args.p_key,args.p_attempt,args.p_status,args.p_provider_id]);
        return new Response(null,{status:204});
    }
  }
  if(target.origin==='https://graph.facebook.com'){
    if(/^\/v27\.0\/1444015505466912_900[0-9]+\/comments$/.test(target.pathname)){
      dispatchedInteractions.push({path:target.pathname,body:args});
      return Response.json({id:'1444015505466912_99001'});
    }
    if(target.pathname==='/v27.0/'+sources.whatsapp.account+'/calls'&&String(args.call_id).startsWith('wacid.mock.')){
      dispatchedInteractions.push({path:target.pathname,body:args});
      return Response.json({success:true});
    }
    if(rehearsal&&target.pathname==='/v27.0/1124770890155238/message_templates'){
      if(target.searchParams.get('name')!==templateDraft.name||target.searchParams.get('language')!==templateDraft.language)
        throw Error('MOCK_TEMPLATE_QUERY_MISMATCH');
      return Response.json({data:[{...templateDraft,status:templateStatus}]});
    }
    if(target.pathname==='/v27.0/'+sources.whatsapp.account+'/messages'&&args.to===sources.whatsapp.peer){
      if(args.type==='template'){
        if(!rehearsal||args.template?.name!==templateDraft.name||args.template?.language?.code!==templateDraft.language)
          throw Error('MOCK_TEMPLATE_MISMATCH');
        templateAttempts++;
        const status=mockResponses.shift();
        if(status)return new Response(null,{status});
      }
      return Response.json({contacts:[{wa_id:args.to}],messages:[{id:'wamid.mock.'+randomUUID()}]});
    }
    if(target.pathname==='/v27.0/'+sources.messenger.account+'/messages'&&args.recipient?.id===sources.messenger.peer)
      return Response.json({recipient_id:args.recipient.id,message_id:'mid.mock.'+randomUUID()});
  }
  throw Error('MOCK_DESTINATION_DENIED');
}

const inbound=createOfficialMetaInbox(env,fixtureTransport);
const dispatch=createOfficialMetaSender(env,fixtureTransport);
async function webhook(payload){
  const body=JSON.stringify(payload);
  const response=await inbound(new Request('http://mock.invalid/webhook',{method:'POST',body,headers:{
    'x-hub-signature-256':'sha256='+createHmac('sha256',config.OFFICIAL_META_APP_SECRET).update(body).digest('hex'),
  }}));
  if(response.status!==200)throw Error('MOCK_WEBHOOK_FAILED');
}
function whatsapp(value){
  return {object:'whatsapp_business_account',entry:[{id:'1124770890155238',changes:[{field:'messages',
    value:{messaging_product:'whatsapp',metadata:{phone_number_id:sources.whatsapp.account},...value}}]}]};
}
function messenger(event,peer=sources.messenger.peer){
  const {account}=sources.messenger;
  return {object:'page',entry:[{id:account,messaging:[{sender:{id:peer},recipient:{id:account},...event}]}]};
}
async function seed(key){
  for(const channel of ['whatsapp','messenger']){
    const message=channel==='whatsapp'
      ? whatsapp({messages:[{id:'wamid.mock.in.'+key,from:sources.whatsapp.peer,type:'image',
        image:{id:'15550012345',caption:'Mock WhatsApp attachment'},timestamp:String(Math.floor(Date.now()/1000))}]})
      : messenger({timestamp:Date.now(),message:{mid:'mid.mock.in.'+key,text:'Mock Messenger · Inquiry follow-up'}});
    await webhook(message);
    await webhook(message);
  }
  // Rotate a text message through the extra demo customers so every thread has something new.
  if(demoPeers.length){
    const peers=demoPeers[demoTurn%demoPeers.length];
    const line=demoLines[demoTurn%demoLines.length];
    demoTurn+=1;
    await webhook(whatsapp({messages:[{id:'wamid.mock.demo.'+key,from:peers.whatsapp,type:'text',text:{body:line},
      timestamp:String(Math.floor(Date.now()/1000))}]}));
    await webhook(messenger({timestamp:Date.now(),message:{mid:'mid.mock.demo.'+key,text:line}},peers.messenger));
  }
}
await seed('initial');
for(let round=0;round<demoPeers.length*2;round++)await seed('warmup-'+round);

async function asStaff(operation,actor=users[agency+owner.staff]){
  return db.transaction(async tx=>{
    await tx.query("select set_config('test.subject',$1,true)",[actor]);
    await tx.exec('set local role authenticated');
    return operation(tx);
  });
}
const fixtureOffer=['v=0','m=audio 9 UDP/TLS/RTP/SAVPF 111','a=ice-ufrag:test','a=ice-pwd:fixture',
  'a=fingerprint:sha-256 00',''].join('\r\n');
const commentId='1444015505466912_90001';
const postId='1444015505466912_80001';
const commentPacket=(verb,time,body='Is more information available?',actor='15550000003',id=commentId)=>({
  object:'page',entry:[{id:sources.messenger.account,time,changes:[{field:'feed',value:{
    item:'comment',verb,comment_id:id,post_id:postId,parent_id:postId,from:{id:actor},message:body,
  }}]}],
});
async function seedComment(){
  const packet=commentPacket('add',Math.floor(Date.now()/1000));
  await webhook(packet);await webhook(packet);
  const version=(await db.query('select version from lead_routing.conversation where id=$1',[owner.id])).rows[0].version;
  await db.query("select public.official_meta_bind_interaction('comment',$1,$2,$3)",[commentId,owner.id,version]);
}
const listInteractions=(actor)=>asStaff(async tx=>(await tx.query('select public.official_meta_staff_interactions($1) v',[agency])).rows[0].v,actor);
async function seedCall(offer=fixtureOffer,secondsAgo=0){
  const callId='wacid.mock.'+randomUUID();
  const packet={object:'whatsapp_business_account',entry:[{id:'1124770890155238',changes:[{field:'calls',value:{
    metadata:{phone_number_id:sources.whatsapp.account},calls:[{id:callId,from:sources.whatsapp.peer,event:'connect',
      timestamp:String(Math.floor(Date.now()/1000)-secondsAgo),session:{sdp_type:'offer',sdp:offer}}],
  }}]}]};
  await webhook(packet);await webhook(packet);
  return callId;
}
async function act(input,actor){
  const action=interactionRequest(input);
  if(!action)throw Error('INVALID_MOCK_ACTION');
  return runInteraction(action,{version:'v27.0',token:'fixture-interaction',transport:fixtureTransport,
    reserve:()=>asStaff(async tx=>(await tx.query('select public.official_meta_reserve_interaction($1,$2,$3,$4,$5) v',
      [agency,action.surface,action.id,action.action,action.key])).rows[0].v,actor),
    finish:async(success,id)=>{await db.query('select public.official_meta_finish_interaction($1,$2,$3)',[action.key,success,id]);},
  });
}

const read=()=>asStaff(async tx=>(await tx.query('select * from public.official_meta_staff_messages($1)',[agency])).rows);
const tick=async()=>{
  const response=await dispatch(new Request('http://mock.invalid/dispatch',{method:'POST',
    headers:{authorization:'Bearer '+config.OFFICIAL_META_WORKER_TOKEN}}));
  if(response.status!==204)throw Error('MOCK_DISPATCH_FAILED');
  const jobs=(await db.query(`select r.provider_id,t.channel from lead_routing.official_meta_reply r
    join lead_routing.official_meta_thread t on t.id=r.thread where r.status='accepted'`)).rows;
  for(const job of jobs){
    if(job.channel==='whatsapp'){
      await webhook(whatsapp({statuses:[{id:job.provider_id,recipient_id:sources.whatsapp.peer,status:'delivered',
        timestamp:String(Math.floor(Date.now()/1000))}]}));
    }else{
      await webhook(messenger({delivery:{mids:[job.provider_id],watermark:Date.now()}}));
    }
  }
};
async function verify(){
  const initial=await read();
  if(initial.length!==2||new Set(initial.map(r=>r.channel)).size!==2)throw Error('MOCK_INBOUND_OR_DEDUPE_FAILED');
  const other=await asStaff(async tx=>(await tx.query('select * from public.official_meta_staff_messages($1)',[agency])).rows,
    users['agency-sevenone']);
  if(other.length)throw Error('MOCK_ISOLATION_FAILED');
  const initialRevision=(await db.query('select revision from public.official_meta_revision')).rows[0].revision;
  for(const entry of initial){
    const key=randomUUID();
    await asStaff(tx=>tx.query('select public.official_meta_queue_reply($1,$2,$3,$4)',[agency,entry.thread,key,'Mock QA reply']));
    if(!(await read()).some(row=>row.id===key&&row.delivery_status==='queued'))throw Error('MOCK_QUEUE_FAILED');
    await tick();
    if(!(await read()).some(row=>row.id===key&&row.delivery_status==='delivered'))throw Error('MOCK_RECEIPT_FAILED');
  }
  const audit=(await db.query('select status from lead_routing.official_meta_reply_audit order by id')).rows.map(r=>r.status);
  if(audit.join(',')!=='queued,sending,accepted,queued,sending,accepted')throw Error('MOCK_AUDIT_FAILED');
  const revision=(await db.query('select revision from public.official_meta_revision')).rows[0].revision;
  if(initialRevision===revision)throw Error('MOCK_REVISION_FAILED');
  console.log('PASS: WhatsApp and Messenger signed ingress, dedupe, owner scope, queue, audit, receipts, revision');
}
if(rehearsal){
  try{
    const {runReadiness}=await import('./official-meta-readiness.mjs');
    await runReadiness({db,agency,owner,users,asStaff,seed,tick,read,webhook,workerToken:config.OFFICIAL_META_WORKER_TOKEN,
      templateDraft,provider:{attempts:()=>templateAttempts,setResponses:values=>{mockResponses=values;},setStatus:value=>{templateStatus=value;}}});
  }finally{await db.close();}
  process.exit(0);
}
if(process.argv.includes('--test')){
  await verify();
  await db.close();
  process.exit(0);
}

if(process.argv.includes('--interactions-test')){
  const {default:assert}=await import('node:assert/strict');
  await seedComment();
  const outsider=users['agency-sevenone'];
  const unassigned=users[agency+(owner.staff==='one'?'two':'one')];
  assert.equal((await listInteractions()).length,1);
  assert.deepEqual(await listInteractions(outsider),[]);
  assert.deepEqual(await listInteractions(unassigned),[]);
  const reply={surface:'comment',id:commentId,action:'reply',key:randomUUID(),body:'Public fixture reply'};
  await assert.rejects(act(reply,outsider),/INQUIRY_ACCESS_REQUIRED/);
  await assert.rejects(act(reply,unassigned),/INQUIRY_ACCESS_REQUIRED/);
  assert.equal(await act(reply),true);
  assert.equal(await act(reply),false);
  assert.equal(dispatchedInteractions[0].path,'/v27.0/'+commentId+'/comments');
  await webhook(commentPacket('add',Math.floor(Date.now()/1000),'Own Page echo',sources.messenger.account,'1444015505466912_99001'));
  assert.equal((await listInteractions()).length,1);
  const stamp=Math.floor(Date.now()/1000);
  await webhook(commentPacket('edit',stamp+1,'Edited public fixture'));
  assert.equal((await listInteractions())[0].body,'Edited public fixture');
  await webhook(commentPacket('remove',stamp+2));
  assert.equal((await listInteractions())[0].state,'removed');
  assert.equal(await act({...reply,key:randomUUID()}),false);
  const initial=await read();
  assert.equal(initial.length,2);
  for(const row of initial){
    await asStaff(tx=>tx.query('select public.official_meta_queue_reply($1,$2,$3,$4)',[agency,row.thread,randomUUID(),'Private fixture reply']));
    await tick();
  }
  assert.equal((await read()).filter(row=>row.delivery_status==='delivered').length,2);
  const call=await seedCall();
  const answer={surface:'call',id:call,action:'accept',key:randomUUID(),sdp:fixtureOffer};
  await assert.rejects(act(answer,outsider),/INQUIRY_ACCESS_REQUIRED/);
  await assert.rejects(act(answer,unassigned),/INQUIRY_ACCESS_REQUIRED/);
  const accepted=await Promise.all([act(answer),act({...answer,key:randomUUID()})]);
  assert.equal(accepted.filter(Boolean).length,1);
  assert.equal((await listInteractions()).find(row=>row.provider_id===call).state,'active');
  assert.equal(await act({...answer,action:'terminate',key:randomUUID()}),true);
  await seedCall(fixtureOffer,60);
  assert.ok((await listInteractions()).some(row=>row.state==='missed'));
  assert.equal(dispatchedInteractions.length,3);
  console.log('PASS: signed comments add/edit/remove/echo, public thread reply, both private channels, denied unassigned Staff, single call accept, hangup and missed call');
  await db.close();
  process.exit(0);
}

await seedComment();
const access=process.env.OFFICIAL_META_MOCK_PROXY_TOKEN;
if(!access||access.length<24)throw Error('LOCAL_PROXY_TOKEN_REQUIRED');
const server=createServer(async(req,res)=>{
  if(req.headers.authorization!=='Bearer '+access){res.writeHead(403).end();return;}
  res.setHeader('Cache-Control','no-store');
  try{
    if(req.method==='GET'&&req.url==='/events'){
      res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'});
      res.write(': ready\n\n');
      clients.add(res);
      res.on('close',()=>clients.delete(res));
      return;
    }
    if(req.method==='GET'&&req.url==='/interactions'){
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(await listInteractions()));return;
    }
    if(req.method==='POST'&&['/interaction','/ring'].includes(req.url)){
      let raw='';
      for await(const chunk of req){raw+=chunk;if(raw.length>75000)throw Error('MOCK_LIMIT');}
      const input=JSON.parse(raw);
      if(req.url==='/ring'){
        if(typeof input.offer!=='string')throw Error('INVALID_OFFER');
        await seedCall(input.offer);
        res.writeHead(204).end();return;
      }
      res.writeHead(await act(input)?204:409).end();return;
    }
    if(req.method==='GET'&&req.url==='/'){
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(await read()));return;
    }
    if(req.method==='POST'&&req.url==='/inbound'){
      await seed(randomUUID());
      res.writeHead(204).end();return;
    }
    if(req.method==='POST'&&req.url==='/reply'){
      let contents='';
      for await(const chunk of req){contents+=chunk;if(contents.length>10000)throw Error('MOCK_LIMIT');}
      const {thread,key,body}=JSON.parse(contents);
      if(typeof body!=='string'||typeof thread!=='string'||typeof key!=='string')throw Error('MOCK_REPLY_INVALID');
      await asStaff(tx=>tx.query('select public.official_meta_queue_reply($1,$2,$3,$4)',[agency,thread,key,body]));
      setTimeout(()=>void tick().catch(()=>console.error('Mock dispatch failed')),1800);
      res.writeHead(204).end();return;
    }
    res.writeHead(404).end();
  }catch{res.writeHead(422).end();}
});
setInterval(()=>{for(const client of clients)client.write(': heartbeat\n\n');},15000).unref();
server.listen(39946,'127.0.0.1',()=>console.log('Isolated official Meta inbox mock is listening on 127.0.0.1:39946'));

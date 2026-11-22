import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {createJiti} from 'jiti';
import ts from 'typescript';
import {acceptedWhatsAppId,whatsappSubmission} from '../../supabase/functions/_shared/official-meta/whatsapp-ack.ts';

const jiti=createJiti(import.meta.url,{alias:{'@':path.resolve('src')},tryNative:false});
const {richTemplateBody}=await jiti.import('../../supabase/functions/ai-channel/notification-payload.ts');
const {workflowNotificationDraft,followupNotificationDraft}=await jiti.import('../../src/lib/staff-work/notification-draft.ts');
const {workflowTasks}=await jiti.import('../../src/lib/staff-work/tasks.ts');
const peer='5550100037';
const approved={contacts:[{wa_id:peer}],messages:[{id:'wamid.fixture'}]};

test('WhatsApp acknowledgement binds exactly one message and contact',async()=>{
  assert.deepEqual(await whatsappSubmission(Response.json(approved),peer,true),{state:'accepted',providerId:'wamid.fixture'});
  for(const value of [null,{...approved,contacts:[{wa_id:'5550100038'}]}, {...approved,messages:[...approved.messages,...approved.messages]},
    {...approved,contacts:[]},{...approved,messages:[{id:'ultramsg:1234'}]},{messages:approved.messages}]){
    assert.deepEqual(await whatsappSubmission(Response.json(value),peer,true),{state:'uncertain'});
  }
  assert.equal(acceptedWhatsAppId({messages:approved.messages},peer),'wamid.fixture');
});

test('only a structured Meta throughput refusal is eligible for the existing rate-limit retry',async()=>{
  const rate=Response.json({error:{code:130429}},{status:429});
  assert.equal((await whatsappSubmission(rate,peer)).state,'rate_limited');
  for(const r of [
    new Response(null,{status:429}),new Response('not-json',{status:429}),Response.json({error:{code:999}},{status:429}),
    Response.json({...approved,error:{code:130429}},{status:429}),Response.json({error:{code:130429}},{status:502}),
    Response.json({error:{code:100}},{status:408}),
  ])assert.equal((await whatsappSubmission(r,peer)).state,'uncertain');
  assert.equal((await whatsappSubmission(Response.json({error:{code:100}},{status:400}),peer)).state,'rejected');
});

test('workflow and lead notification drafts are tenant-bound, repeatable and internal',()=>{
  const row={id:82,staff:'Fixture Staff',status:'Active',country:'Saudi Arabia',medical_status:'UNFIT',
    visa_status:'DONE',flight_date:'2026-11-21',passport_no:'synthetic-private',iqama_no:'fixture-private'};
  const tasks=workflowTasks('srp',[row],'2026-11-23');
  for(const task of tasks.filter(task=>task.state!=='completed')){
    const draft=workflowNotificationDraft('srp',task,'en');
    assert.equal(draft.state,'internal_review');
    assert.equal(workflowNotificationDraft('srp',task,'bn').key,draft.key);
    assert.equal(workflowNotificationDraft('ayman',task,'en'),null);
    assert.doesNotMatch(JSON.stringify(draft),/fixture-private|synthetic-private|Fixture Staff/);
  }
  assert.equal(workflowNotificationDraft('srp',tasks.find(task=>task.stage==='flight'),'en').audience,'management');
  const pendingIqama=workflowTasks('thawabet',[{...row,status:'Delivered',iqama_no:null}],'2026-11-23').find(task=>task.stage==='iqama');
  assert.equal(workflowNotificationDraft('thawabet',pendingIqama,'en').audience,'assigned_staff');
  assert.equal(workflowNotificationDraft('srp',tasks.find(task=>task.stage==='visa'),'en'),null);
  assert.notEqual(followupNotificationDraft('srp',82,'pending',null,'en').key,followupNotificationDraft('ayman',82,'pending',null,'en').key);
});

function load(path,deps) {
  const source=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const loaded={exports:{}};
  vm.runInNewContext(code,{module:loaded,exports:loaded.exports,require(name){assert.ok(Object.hasOwn(deps,name),name);return deps[name];},
    Error,Response,AbortSignal,FormData,Blob,Uint8Array,URLSearchParams,console:{error(){}}},{filename:path});
  return loaded.exports;
}

for (const kind of ['receipt','slip'])test('medical '+kind+' retains ambiguous begin and reconciles acknowledgement',async()=>{
  const runName=kind==='receipt'?'runMedicalReceiptDelivery':'runMedicalSlipDelivery';
  const api=load('src/lib/medical-payments/'+kind+'-delivery.ts',{
    'server-only':{},'node:crypto':{},'../../../supabase/functions/_shared/official-meta/whatsapp-ack':{whatsappSubmission},
    '@/lib/security/policy':{isUuid:value=>typeof value==='string'&&/^[a-z0-9-]{36}$/.test(value)},
    '@/lib/passport-reader/file-validation':{},'./assigned-center':{},'./document-brand':{},['./'+kind+'-artifact']:{},
  });
  const id='00000000-0000-4000-8000-000000000001',lease='00000000-0000-4000-8000-000000000002';
  const at='2026-11-21T08:00:00Z';
  const template=kind==='receipt'?'alislah_medical_payment_receipt':'alislah_medical_slip_delivery';
  const sender={phoneId:'1316430438228100',wabaId:'1388377416316756',version:'v25.0',template,language:'bn',token:'synthetic-test-fixture-only'};
  const job={company:'alislah',paymentId:id,leaseToken:lease,destination:peer,language:'en',
    passenger:{name:'Fixture Applicant',passportNo:'FIXTURE'},document:{reference:(kind==='receipt'?'MED-':'MS-')+id.replaceAll('-',''),issuedAt:at},
    receipt:{status:'completed',amountMinor:42,currency:'BDT',transactionReference:'fixture-ref',completedAt:at},
    photo:{bucket:'passport-reader-private',path:'alislah/'+id+'/'+lease,mimeType:'image/png',byteSize:12,sha256:'a'.repeat(64)}};
  const templateRow={name:template,status:'APPROVED',language:'bn',category:'UTILITY',components:[
    {type:'HEADER',format:'DOCUMENT'},{type:'BODY',text:api[kind+'TemplateBody']},{type:'FOOTER',text:api.medicalTemplateFooter},
  ]};
  async function scenario(mode) {
    const transitions=[];let sends=0;
    const result=await api[runName]({rpc:async(name,input)=>{
      if(name.endsWith('_sender'))return {data:sender,error:null};
      if(name.endsWith('_claim'))return {data:job,error:null};
      assert.ok(name.endsWith('_transition'));
      transitions.push(input.p_action);
      if(input.p_action==='begin'&&mode==='begin-lost')throw Error('synthetic timeout');
      if(input.p_action==='begin'&&mode==='denied')return {data:false,error:null};
      if(input.p_action==='uncertain'&&mode==='finish-refused')return {data:false,error:null};
      return {data:true,error:null};
    }},async target=>{
      const url=new URL(target);
      assert.equal(url.origin,'https://graph.facebook.com');
      if(url.pathname.endsWith('/message_templates'))return Response.json({data:mode==='duplicate-template'?[templateRow,templateRow]:[templateRow]});
      if(url.pathname.endsWith('/media'))return Response.json({id:'123456'});
      assert.ok(url.pathname.endsWith('/messages'));
      sends++;
      if(mode==='finish-refused')throw Error('synthetic timeout');
      return Response.json(mode==='wrong-contact'?{...approved,contacts:[{wa_id:'5550100038'}]}:approved);
    },async()=>({bytes:new Uint8Array([1]),sha256:'b'.repeat(64)}));
    return {state:result.state,transitions,sends};
  }
  assert.deepEqual(await scenario('begin-lost'),{state:'pending_reconciliation',transitions:['begin'],sends:0});
  assert.deepEqual(await scenario('denied'),{state:'deferred',transitions:['begin'],sends:0});
  assert.deepEqual(await scenario('wrong-contact'),{state:'uncertain',transitions:['begin','uncertain'],sends:1});
  assert.deepEqual(await scenario('finish-refused'),{state:'pending_reconciliation',transitions:['begin','uncertain'],sends:1});
  assert.deepEqual(await scenario('duplicate-template'),{state:'template_pending',transitions:[],sends:0});
  assert.deepEqual(await scenario('accepted'),{state:'accepted',transitions:['begin','accepted'],sends:1});
});

test('the legacy notification worker ignores the removed sender option and continues approved Meta sends',async t=>{
  const base='https://database.example.invalid',secret='e'.repeat(64);
  const background=[],operations=[],unexpected=[];
  let handler,templateApproved=false,richEnabled=true;
  t.mock.method(globalThis,'fetch',async(target,init={})=>{
    const url=new URL(target);
    if(url.origin==='https://graph.facebook.com'){
      if(url.pathname.endsWith('/message_templates')){
        return Response.json({data:templateApproved?[
          {name:'alislah_receipt_ready',language:'en_US',status:'APPROVED',category:'UTILITY',components:[{type:'BODY',
            text:'Your AL ISLAH payment receipt has been recorded. Please contact your assigned AL ISLAH representative to receive your receipt.'}]},
          {name:'alislah_workflow_text_v2',language:'en_US',status:'APPROVED',category:'UTILITY',components:[{type:'BODY',text:richTemplateBody('workflow')}]},
        ]:[]});
      }
      if(url.pathname.endsWith('/messages')){
        operations.push(['submit',JSON.parse(init.body).template.name]);return Response.json(approved);
      }
    }
    const name=url.pathname.split('/').at(-1);
    const body=init.body?JSON.parse(init.body):null;
    if(url.origin===base){
      if(name==='ai_settings')return Response.json([
        {key:'wa_business_account_id',value:'1000001'},{key:'wa_token',value:'synthetic-token'},
        {key:'wa_rich_notifications_enabled',value:String(richEnabled)},
        {key:'ultramsg_fallback_enabled',value:'true'},
      ]);
      if(name==='ai_channel_delivery'){
        if(body.p_action==='worker_secret')return Response.json(secret);
        if(body.p_action==='finish'){
          operations.push(['finish',body.p_data.id]);return Response.json(true);
        }
      }
      if(name==='app_operations_tick'||name==='app_operations_allow_send')return Response.json(true);
      if(name==='app_whatsapp_notifications'||name==='app_rich_notifications'){
        const isRich=name==='app_rich_notifications',id=isRich?'rich':'basic';
        if(body.p_action==='pending')return Response.json([{id,notification_kind:isRich?'workflow':'receipt'}]);
        if(body.p_action==='prepare'){
          operations.push(['prepare',id]);
          return Response.json({id,peer,lease:'fixture-lease',account_id:'1000002',notification_payload:{text:'Fixture event'}});
        }
      }
    }
    unexpected.push([url.origin,name]);throw Error('Unexpected offline fixture call');
  });
  globalThis.Deno={env:{get:name=>name==='SUPABASE_URL'?base:undefined},serve:fn=>{handler=fn;}};
  globalThis.EdgeRuntime={waitUntil:promise=>background.push(promise)};
  t.after(()=>{delete globalThis.Deno;delete globalThis.EdgeRuntime;});
  await jiti.import('../../supabase/functions/ai-channel/index.ts');
  async function tick(){
    const response=await handler(new Request('https://worker.example.invalid/worker',{method:'POST',headers:{Authorization:'Bearer '+secret}}));
    assert.equal(response.status,200);
    await Promise.all(background.splice(0));
  }
  await tick();
  assert.deepEqual(operations,[]);
  templateApproved=true;
  richEnabled=false;
  await tick();
  assert.deepEqual(operations,[['prepare','basic'],['submit','alislah_receipt_ready'],['finish','basic']]);
  operations.length=0;
  richEnabled=true;
  await tick();
  assert.deepEqual(operations,[['prepare','basic'],['submit','alislah_receipt_ready'],['finish','basic'],
    ['prepare','rich'],['submit','alislah_workflow_text_v2'],['finish','rich']]);
  assert.deepEqual(unexpected,[]);
});

test('flight holds a malformed provider acknowledgement and skips a revoked context',async()=>{
  const model=await jiti.import('../../src/lib/ksa-flight-notices/model.ts');
  const {dispatchFlightNotices,manifestVersion}=load('src/lib/ksa-flight-notices/worker.ts',{
    'server-only':{},'node:crypto':{createHash},'./model':model,'./attachment':{},
    '../../../supabase/functions/_shared/official-meta/whatsapp-ack':{whatsappSubmission},
  });
  const rows=Object.entries(model.templates).map(([key,spec],i)=>({id:'10000'+i,name:spec.name,language:'bn',
    status:'APPROVED',category:'UTILITY',components:[
      ...(spec.document?[{type:'HEADER',format:'DOCUMENT'}]:[]),{type:'BODY',text:spec.body},
      {type:'BUTTONS',buttons:[{type:key==='arrival'?'QUICK_REPLY':'URL',text:spec.button,...(spec.document?{url:model.TRIP_URL}:{})}]},
    ]}));
  const uuid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
  const job={jobId:uuid(1),leaseId:uuid(2),linkToken:uuid(3),replyToken:uuid(4),role:'saudi_rep',kind:'arrival',
    key:'passport:42',assignmentVersion:1,passengerName:'Fixture Applicant',representative:'Fixture Staff',
    departureAirport:'Dhaka',arrivalAirport:'Riyadh',flightAt:'2026-11-22T08:00:00Z',arrivalAt:'2026-11-22T12:00:00Z',
    ticketPath:'alislah/passport/42/'+uuid(5)+'.pdf',phone:'+'+peer,bindingRef:'fixture'};
  async function scenario(revoked){
    let claimed=false,posts=0;
    const outcomes=[];
    const store={rpc:async(name,args)=>{
      const actions={
        alislah_ksa_template_probe:()=>({manifestVersion,enabled:true}),alislah_ksa_notice_gate:()=>true,
        alislah_ksa_notice_sender:()=>({company:'alislah',enabled:true,phoneId:model.FLIGHT_PHONE,wabaId:model.FLIGHT_WABA,version:'v25.0',token:'synthetic-test-fixture-only'}),
        alislah_ksa_notice_claim:()=>{const result=claimed?[]:[job];claimed=true;return result;},
        alislah_ksa_notice_bind:()=>({ok:true}),alislah_ksa_notice_context:()=>revoked?null:job,
        alislah_ksa_notice_finish:()=>{outcomes.push(args.p_outcome);return {ok:true};},
      };
      assert.ok(actions[name]);
      return {data:actions[name](),error:null};
    }};
    const transport=async target=>{
      const url=new URL(target);
      assert.equal(url.origin,'https://graph.facebook.com');
      if(url.pathname.endsWith('/message_templates'))return Response.json({data:rows});
      assert.ok(url.pathname.endsWith('/messages'));posts++;
      return Response.json(null);
    };
    await dispatchFlightNotices(store,transport,Date.now()+80000,false);
    await dispatchFlightNotices(store,transport,Date.now()+80000,false);
    return {outcomes,posts};
  }
  assert.deepEqual(await scenario(false),{outcomes:['unknown'],posts:1});
  assert.deepEqual(await scenario(true),{outcomes:['blocked'],posts:0});
});

test('visa never sends after an unconfirmed durable begin or retries a recipient mismatch',async()=>{
  const plan=await jiti.import('../../src/lib/okala-visa/notice-plan.ts');
  const manifest=JSON.parse(readFileSync(new URL('../../src/lib/okala-visa/notice-template-manifest.json',import.meta.url),'utf8'));
  const {deliverVisaNotice}=load('src/lib/okala-visa/delivery.ts',{
    'server-only':{},'node:crypto':{createHash},'./notice-plan':plan,'./notice-template-manifest.json':{default:manifest},
    '@/lib/takamol/delivery':{templateComponentsHash:()=>manifest.componentsSha256},
    '../../../supabase/functions/_shared/official-meta/whatsapp-ack':{whatsappSubmission},
  });
  const uuid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
  const context={noticeId:uuid(1),issuanceId:uuid(2),memberId:uuid(3),companyId:'alislah',
    passportId:42,name:'Fixture Applicant',passport:'FIXTURE',issueDate:'2026-11-21',recipients:[peer],
    media:{id:uuid(4),kind:'visa',bucket:'okala-visa-documents',path:'alislah/'+uuid(2)+'/'+uuid(4),size:12,sha256:'a'.repeat(64),mime:'application/pdf'}};
  let sends=0,claimed=false,lost=true;
  const ports={
    sender:async()=>({enabled:true,company:'alislah',phoneId:'1316430438228100',wabaId:'1388377416316756',version:'v25.0',token:'synthetic-test-fixture-only'}),
    begin:async()=>{if(lost)throw Error('synthetic timeout');if(claimed)return false;claimed=true;return true;},
    finish:async(_key,state,id)=>{assert.equal(state,'uncertain');assert.equal(id,null);return false;},
    transport:async target=>{
      const url=new URL(target);
      if(url.pathname.endsWith('/message_templates'))return Response.json({data:[manifest]});
      assert.ok(url.pathname.endsWith('/messages'));sends++;
      return Response.json({...approved,contacts:[{wa_id:'5550100038'}]});
    },
  };
  const dispatch=async()=> (await deliverVisaNotice(context,peer,'123456',ports)).state;
  assert.equal(await dispatch(),'pending_reconciliation');assert.equal(sends,0);
  lost=false;
  assert.equal(await dispatch(),'pending_reconciliation');assert.equal(sends,1);
  assert.equal(await dispatch(),'deferred');assert.equal(sends,1);
});

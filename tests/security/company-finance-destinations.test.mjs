import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

class AccessError extends Error {constructor(status,message){super(message);this.status=status;}}
const ids=['alislah','thawabet','srp','mahmuda','ayman'];
const refs={thawabet:'yuiwevtkskpnadgxshoz',srp:'ubeopzisaiymwguqchvm',mahmuda:'pkvklrqjievifymscozs',ayman:'xwrkcgiqbeksczvwqgux'};
const origins=Object.fromEntries(Object.entries(refs).map(([c,r])=>[c,'https://'+r+'.supabase.co']));
const central='https://qxuxaymcsrjpzjserwzd.supabase.co';
const catalog={companies:Object.fromEntries(ids.map(id=>[id,{}])),isCompanyId:c=>ids.includes(c),isIsolatedCompanyId:c=>Object.hasOwn(refs,c)};
const modules={'server-only':{},'@/lib/security/owner-pilot':{ownerPilotOrigin:central},'@/lib/security/access':{AccessError},'@/lib/companies/catalog':catalog,'./catalog':catalog,'@/lib/security/preview-write-policy':{previewRuntime:env=>env.APP_ENV==='isolated'||env.UPGRADE_PREVIEW==='true'}};
function load(path,stubs={},env={},extra={}){
 const source=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}}, imports={...modules,...stubs};
 vm.runInNewContext(js,{module:mod,exports:mod.exports,require:key=>{assert.ok(Object.hasOwn(imports,key),key);return imports[key];},process:{env},Error,Buffer,URL,Request,Response,Headers,AbortSignal,Date,console,fetch:()=>{throw Error('unexpected network');},...extra});
 return mod.exports;
}

test('service transport accepts the verified service credential for one fixed project and rejects shared credentials, redirects and preview writes',async()=>{
 const env={NEXT_PUBLIC_SUPABASE_URL:central,SUPABASE_SERVICE_ROLE_KEY:'sb_secret_central',...Object.fromEntries(Object.keys(refs).map(c=>[c.toUpperCase()+'_DATA_SERVICE_ROLE_KEY','sb_secret_'+c]))};
 const calls=[];
 const factory=load('src/lib/companies/business-service.ts',{'./business-project':{companyProjectRefs:refs,businessProject:c=>({url:origins[c]})},'@/lib/security/owner-pilot':{ownerPilotOrigin:central},'@supabase/supabase-js':{createClient:(origin,key,options)=>({origin,key,send:options.global.fetch})}},env,{fetch:async(input,init)=>{calls.push({input,init});return new Response();}}).companyBusinessService;
 for(const c of ids){const client=factory(c,false);assert.equal(client.origin,c==='alislah'?central:origins[c]);await client.send(client.origin+'/rest/v1/rpc/test',{headers:{apikey:client.key,authorization:'Bearer '+client.key}});assert.equal(calls.at(-1).init.redirect,'error');assert.equal(calls.at(-1).init.headers.get('authorization'),null);assert.throws(()=>client.send('https://fixture.invalid/rest/v1/test'),/NOT_CONFIGURED/);}
 env.SRP_DATA_SERVICE_ROLE_KEY=env.MAHMUDA_DATA_SERVICE_ROLE_KEY;assert.throws(()=>factory('srp',false));assert.throws(()=>factory('mahmuda',false));
 env.THAWABET_DATA_SERVICE_ROLE_KEY=env.SUPABASE_SERVICE_ROLE_KEY;assert.throws(()=>factory('thawabet',false));env.VERCEL_ENV='preview';assert.throws(()=>factory('ayman',true),/PREVIEW_READ_ONLY/);
 env.SUPABASE_SERVICE_ROLE_KEY='sb_publishable_fixture';assert.throws(()=>factory('alislah',false));
});

test('merchant metadata requires the same destination/module/origin and unique provider key before checkout',async()=>{
 const env={UDDOKTAPAY_API_KEY:'test-central',MAHMUDA_UDDOKTAPAY_API_KEY:'fixture-mahmuda',MAHMUDA_ONLINE_PAYMENTS_ENABLED:'true',MAHMUDA_PAYMENT_ORIGIN:'https://mahmuda.test'};
 let approved={company:'mahmuda',module:'finance',origin:env.MAHMUDA_PAYMENT_ORIGIN};
 const calls=[];
 const {companyMerchant}=load('src/lib/paid-services/company-merchant.ts',{'./provider':{merchantOrigin:'https://alislah.test',normalizePaymentKey:k=>k},'@/lib/companies/business-service':{companyBusinessService:(c,w)=>({rpc:async(name,args)=>{calls.push({c,w,name,args});return {data:approved,error:null};}})}},env);
 assert.equal((await companyMerchant('mahmuda','finance')).key,'fixture-mahmuda');assert.equal(calls[0].c,'mahmuda');
 await assert.rejects(companyMerchant('mahmuda','paid_services'));approved={...approved,origin:'https://different.test'};await assert.rejects(companyMerchant('mahmuda','finance'));
 env.MAHMUDA_UDDOKTAPAY_API_KEY=env.UDDOKTAPAY_API_KEY;await assert.rejects(companyMerchant('mahmuda','finance'));assert.equal((await companyMerchant('alislah','paid_services')).key,'test-central');
 env.VERCEL_ENV='preview';await assert.rejects(companyMerchant('alislah','paid_services'));
});

test('paid-service context, request and staff workflow RPCs use the same caller-bound company, while AL stays on its authorized business client',async()=>{
 const seen=[], data=new Map();
 const db=company=>({rpc:async(name,args)=>{seen.push([company,name,args.p_company]);if(name==='app_paid_service_context')return {data:{company,role:'Staff',name:'Fixture',username:'fixture'}};if(name==='app_paid_service_create')data.set(company,args.p_request_id);return {data:data.get(company)};}});
 const centralAccess=async()=>({user:{id:'u'},supabase:db('alislah')});
 const env={PAID_SERVICES_ENABLED:'true'};
 const {paidServiceAccess,paidRpc}=load('src/lib/paid-services/server.ts',{
  '@/lib/security/access':{AccessError,requirePermission:centralAccess},
  '@/lib/companies/access':{requireCompanyAccess:async company=>({...await centralAccess(),company,companyRole:'staff'})},
  '@/lib/companies/business-data':{companyBusinessData:async a=>({client:db(a.company)})},
  '@/lib/companies/business-service':{},'./company-merchant':{},'./provider':{},'./model':{},
 },env);
 for(const company of ids.filter(c=>c!=='ayman')){
  const request=new Request('https://fixture.invalid/api/paid-services?company='+company,{method:'POST'});
  const actor=await paidServiceAccess(company,request);
  const id='synthetic-'+company;
  await paidRpc(actor,'app_paid_service_create',{p_company:'different',p_request_id:id});
  assert.equal(await paidRpc(actor,'app_paid_service_requests'),id);
 }
 assert.ok(seen.every(([database,,arg])=>database===arg));assert.equal(new Set(data.values()).size,4);
 await assert.rejects(paidServiceAccess('ayman',new Request('https://fixture.invalid')),/AYMAN_FINANCE_REQUIRED/);
});

test('native MA and AY finance use target actor context for read/command and company service for settlement; Master-only actions still require the same subject',async()=>{
 for(const c of ['mahmuda','ayman']){
  const calls=[],user={id:'own-subject'},env={[c.toUpperCase()+'_FINANCE_ENABLED']:'true'};
  let data={context:{company:c,userId:user.id,isMaster:false},passports:[],services:[]};
  const actor={user,company:c,isMaster:false,client:{rpc:async(name,args)=>{calls.push([name,args]);return {data};}}};
  const methods=load('src/lib/'+c+'-finance/server.ts',{
   'node:crypto':{},'@/lib/companies/business-service':{},'@/lib/companies/finance-actor':{companyFinanceActor:async key=>{assert.equal(key,c);return actor;}},
   '@/lib/paid-services/company-merchant':{availablePaymentOrigin:async()=>null},
   '@/lib/security/master-owner':{requireMasterOwner:async()=>({user:{id:'other'}})},'@/lib/security/workspace-origin':{},'@/lib/documents/format':{},'@/lib/paid-services/provider':{},
   './input':{financeEnvelope:v=>v,financeObject:v=>v&&typeof v==='object'},
  },env);
  const req=new Request('https://fixture.invalid',{method:'POST'});
  const authenticated=await methods.financeAccess(req);assert.equal((await methods.financeRead(authenticated,null)).context.company,c);
  data={saved:true};await methods.financeCommand(authenticated,{requestId:'fixture',action:'open_regular',payload:{},expectedRevision:3},req);
  assert.deepEqual(calls.map(([n])=>n),['app_'+c+'_finance_read','app_'+c+'_finance_command']);
  await assert.rejects(methods.financeCommand(authenticated,{action:'approve_manual_payment'},req),/MASTER_ACCESS_DENIED/);
 }
});

test('THAWABET plain police clearance retries the same same-company operation, verifies returned field/value and rejects stale edits',async()=>{
 const calls=[];let response=504,override={};const {thawabetPoliceUpdater}=load('src/lib/companies/thawabet-workflow.ts',{}, {},{crypto});
 const save=thawabetPoliceUpdater(async (url,init)=>{const data=JSON.parse(init.body);calls.push({url,data});return Response.json({company:'thawabet',id:data.id,saved:true,field:data.field,value:data.value,...override},{status:response});});
 await assert.rejects(save(5,null,'YES'));response=200;await save(5,null,'YES');
 assert.ok(calls.every(x=>x.url==='/api/companies/thawabet/update'&&x.data.action==='workflow.update'&&x.data.field==='police_status'&&x.data.expected===null));
 assert.equal(calls[0].data.requestId,calls[1].data.requestId);override={company:'alislah'};await assert.rejects(save(5,'YES','NO'));response=409;await assert.rejects(save(5,'YES','NO'),/বদলেছে/);
});

test('Master medical queue omits a failed or mismatched company and keeps its partial page distinct from a complete empty queue',async()=>{
 const user={id:'verified-master'},rows=new Map();let failed;
 const record=(company,i,createdAt)=>({company,id:'72070f1b-9a4f-4255-9d1c-'+String(i).padStart(12,'0'),createdAt,state:'pending'});
 const client=c=>({rpc:async(name,args)=>{assert.equal(name,'app_medical_payment_company_list');assert.equal(args.p_company,c);if(c===failed)throw Error('offline');return {data:{company:c,payments:rows.get(c)||[]}};}});
 const {masterMedicalList,medicalListCursor}=load('src/lib/medical-payments/master-list.ts',{
   '@/lib/security/master-owner':{requireMasterOwner:async()=>({user,organizationId:'own',supabase:client('alislah')})},
   '@/lib/companies/access':{requireCompanyAccess:async company=>({company,user,profile:{identityScope:'management',organizationId:'own'}})},
   '@/lib/companies/business-data':{companyBusinessData:async a=>({client:client(a.company)})},
   '@/lib/security/policy':{isUuid:v=>typeof v==='string'&&v.length===36},
   './server':{validatePayment:(p,c)=>{assert.equal(p.company,c);return p;}},
 });
 const req=new Request('https://example.invalid');assert.equal((await masterMedicalList(req,'pending',null)).payments.length,0);
 rows.set('mahmuda',[record('mahmuda',7,'2026-11-19T00:00:00.000123Z')]);rows.set('srp',[record('srp',7,'2026-11-19T00:00:00.000999Z')]);failed='thawabet';
 let result=await masterMedicalList(req,'pending',null);assert.deepEqual(Array.from(result.payments,p=>p.company),['srp','mahmuda']);assert.deepEqual(Array.from(result.unavailable),['thawabet']);assert.equal(result.nextCursor,null);
 rows.set('ayman',[record('alislah',3,'2026-11-18T00:00:00Z')]);result=await masterMedicalList(req,'pending',null);assert.ok(result.unavailable.includes('ayman'));
 const legacy=medicalListCursor(JSON.stringify({id:result.payments[0].id,createdAt:result.payments[0].createdAt}));assert.equal(legacy.company,'alislah');
 failed=undefined;rows.delete('ayman');rows.set('alislah',Array.from({length:201},(_,i)=>record('alislah',i,'2026-11-19T02:00:00Z')));
 result=await masterMedicalList(req,'pending',null);assert.equal(result.payments.length,200);assert.equal(result.nextCursor.id,result.payments.at(-1).id);assert.equal(result.nextCursor.company,'alislah');
});

test('Central Services queue maintains independent company cursors when two projects use the same record ID and timestamp',()=>{
 const {mergeCentralCompanyPages}=load('src/lib/central-services/company-queue.ts');
 const id='same',createdAt='2026-11-19T12:10:00.000111Z';
 const source=(company,orders)=>({company,page:{orders,config:{company},nextCursor:null}});
 const row=company=>({id,company,createdAt});
 const page=mergeCentralCompanyPages('master',[source('ayman',[row('ayman')]),source('srp',[row('srp')])],1,null);
 assert.deepEqual(Array.from(page.orders,x=>x.company),['srp']);assert.equal(page.nextCursor.positions.srp.id,id);assert.equal(page.nextCursor.positions.ayman,undefined);
 const second=mergeCentralCompanyPages('master',[source('ayman',[row('ayman')]),source('srp',[])],1,page.nextCursor);
 assert.equal(second.orders[0].company,'ayman');assert.equal(second.nextCursor,null);
 const partial=mergeCentralCompanyPages('master',[source('alislah',[]),{company:'mahmuda',page:null}],30,null);
 assert.deepEqual(Array.from(partial.unavailable),['mahmuda']);assert.equal(partial.config.length,1);assert.equal(partial.nextCursor,null);
});

test('Central Services medical dispatch refuses a foreign queue candidate before claiming, reading Storage or contacting Meta',async()=>{
 const calls=[],send=()=>{throw Error('No provider contact permitted');};
 const delivery=load('src/lib/central-services/delivery.ts',{'node:crypto':{},'./model':{centralCompanies:ids},'./contracts':{centralCompany:catalog.isCompanyId,centralUUID:s=>typeof s==='string'&&s.length===36}});
 const env={SRP_CENTRAL_MEDICAL_NOTIFICATIONS_ENABLED:'true',SRP_CENTRAL_MEDICAL_WHATSAPP_SOURCE:'dedicated',SRP_CENTRAL_MEDICAL_WHATSAPP_PHONE_ID:'88665555',SRP_CENTRAL_MEDICAL_WHATSAPP_TOKEN:'fixture-token-'+'x'.repeat(20),SRP_CENTRAL_MEDICAL_WHATSAPP_VERSION:'v25.0',SRP_CENTRAL_MEDICAL_WHATSAPP_TEMPLATE:'fixture_medical',SRP_CENTRAL_MEDICAL_WHATSAPP_LANGUAGE:'bn'};
 const selected=delivery.companyMedicalSender('srp',env);assert.ok(selected);assert.equal(delivery.companyMedicalSender('ayman',env),null);
 env.CENTRAL_MEDICAL_WHATSAPP_PHONE_ID=env.SRP_CENTRAL_MEDICAL_WHATSAPP_PHONE_ID;assert.equal(delivery.companyMedicalSender('srp',env),null);
 const store={rpc:async(name,args)=>{calls.push({name,args});return {data:[{company:'mahmuda',jobId:'9930c0cc-cd48-4bf1-9712-13775cd2b82a',requestId:'160e237d-c70e-402c-b375-a1906ee99098',revision:1,queuedAt:'2026-11-19T00:00:00Z'}]};},storage:{from:send}};
 await assert.rejects(delivery.runCentralMedicalDelivery(store,selected.config,'srp',send),/DELIVERY_QUEUE_NOT_VERIFIED/);assert.deepEqual(calls.map(c=>c.name),['company_medical_delivery_candidates']);assert.equal(calls[0].args.p_company,'srp');
});

test('THAWABET company Edge forwards an allowed police transition to its destination after caller identity, and HR cannot revise a completed clearance',async()=>{
 const env={},auth='https://identity.test',database='https://thawabet.test',cfg={allowWrites:true,centralUrl:auth,centralPublicKey:'fixture-public',databaseUrl:database,serviceKey:'fixture-service'};
 let role='hr',network=[];
 const {handleCompanyMutation}=load('supabase/functions/company-workspace/mutations.ts',{'./handler.ts':{handleCompanyOverview:async()=>Response.json({role})}},env);
 const actor='c4433643-1df1-414d-91de-5686059add12';
 const send=async(url,init)=>{
  network.push(url);
  if(url===auth+'/auth/v1/user')return Response.json({id:actor});
  assert.equal(url,database+'/rest/v1/rpc/company_workspace_update_workflow');const args=JSON.parse(init.body);
  assert.equal(args.p_auth_user_id,actor);assert.equal(args.p_field,'police_status');
  return Response.json({company:'thawabet',id:5,saved:true,field:'police_status',value:args.p_value});
 };
 const req=(expected,value)=>new Request('https://thawabet.test/functions/v1/company-workspace',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer fixture'},body:JSON.stringify({action:'workflow.update',id:5,requestId:'f99420a8-ef25-40c5-8b34-e82cfc3485c2',field:'police_status',expected,value})});
 assert.equal((await handleCompanyMutation(req(null,'YES'),cfg,send)).status,200);assert.deepEqual(network,[auth+'/auth/v1/user',database+'/rest/v1/rpc/company_workspace_update_workflow']);
 network=[];assert.equal((await handleCompanyMutation(req('YES','NO'),cfg,send)).status,403);assert.equal(network.length,0);
 role='operations';assert.equal((await handleCompanyMutation(req(null,'YES'),cfg,send)).status,403);assert.equal(network.length,0);
});

test('medical receipt and slip artifacts use the authorized company project, immutable key and approved legal brand before reading or writing a PDF',async()=>{
 const {createHash}=await import('node:crypto');
 const brand=load('src/lib/medical-payments/document-brand.ts');
 const objects=new Map(),calls=[],id='31951768-b54e-4650-aaf8-7a8fbfa6f98e';
 const pdf=Buffer.from('%PDF-1.7\n'+'0'.repeat(101));
 const service=(company,write)=>({storage:{from:bucket=>({download:async key=>{
  calls.push([company,'read',bucket,key]);const existing=objects.get(bucket+'/'+key);return existing?{data:existing}:{error:{statusCode:'404',message:'Object not found'}};
 },upload:async(key,bytes,options)=>{assert.equal(write,true);assert.equal(options.upsert,false);calls.push([company,'write',bucket,key]);objects.set(bucket+'/'+key,new Blob([bytes]));return {error:null};}})}});
 const {medicalDocumentArtifact}=load('src/lib/medical-payments/document-artifact.ts',{
  'node:crypto':{createHash},'@/lib/security/policy':{isUuid:s=>s===id},'@/lib/companies/business-service':{companyBusinessService:service},'./document-brand':brand,
  './pdf':{generateMedicalPaymentReceiptPdf:async()=>pdf,generateMedicalSlipPdf:async()=>pdf},
 });
 const data={company:brand.medicalDocumentBrand('alislah'),language:'en'};
 for(const c of ids.filter(x=>x!=='alislah'))await assert.rejects(medicalDocumentArtifact(c,id,'en','slip',async()=>data),/BRANDING_NOT_CONFIGURED/);
 assert.equal(calls.length,0);
 await assert.rejects(medicalDocumentArtifact('alislah',id,'en','slip',async()=>({...data,company:{...data.company,rl:'9999'}})),/BRANDING_MISMATCH/);assert.equal(calls.filter(x=>x[1]==='write').length,0);
 for(const kind of ['receipt','slip']){
  const payload=kind==='receipt'?{...data,receipt:{status:'completed'}}:data;
  const saved=await medicalDocumentArtifact('alislah',id,'en',kind,async()=>payload);
  const read=await medicalDocumentArtifact('alislah',id,'en',kind,async()=>{throw Error('should use existing immutable bytes')});
  assert.equal(read.sha256,saved.sha256);assert.ok(saved.bytes.equals(pdf));assert.equal(calls.filter(([,a,b])=>a==='write'&&b==='medical-'+kind+'-pdfs').length,1);
 }
 assert.ok(calls.every(([company,,,key])=>company==='alislah'&&key==='alislah/'+id+'/en.pdf'));
});

test('public pricing reads only the selected agency public projection on the configured project',async()=>{
 const fee={policyVersion:'synthetic',baseFee:10,medicalFee:20,takamulNormalFee:30,takamulPremiumFee:40,trainingFee:50,manpowerFee:60};
 for(const company of ['mahmuda','ayman']){
  const env={[company.toUpperCase()+'_FINANCE_ENABLED']:'true'};
  let rpcResult=fee;
  let chosen=null;
  const data=load('src/lib/'+company+'-finance/public-pricing.ts',{
   '@/lib/companies/business-project':{
    centralBusinessMode:e=>e.PROBASHLINK_DATABASE_MODE==='central',
    centralBusinessProject:write=>{assert.equal(write,false);return {url:central,key:'public-central'};},
    businessProject:(c,write)=>{assert.equal(c,company);assert.equal(write,false);return {url:origins[c],key:'public-'+c};},
   },
   '@supabase/supabase-js':{createClient:(url,key)=>{chosen={url,key};return {rpc:async name=>{assert.equal(name,'app_'+company+'_public_pricing');return {data:rpcResult};}};}},
  },env);
  const prices=data[company==='mahmuda'?'publicMahmudaPrices':'publicAymanPrices'];
  assert.deepEqual({...await prices()},fee); assert.deepEqual(chosen,{url:origins[company],key:'public-'+company});
  env.PROBASHLINK_DATABASE_MODE='central';
  assert.deepEqual({...await prices()},fee); assert.deepEqual(chosen,{url:central,key:'public-central'});
  rpcResult={...fee,privateCost:0}; assert.equal(await prices(),null);
  rpcResult={...fee,baseFee:null}; assert.equal(await prices(),null);
 }
});

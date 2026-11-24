import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';
import sharp from 'sharp';
import {createHash} from 'node:crypto';

const origin='https://qxuxaymcsrjpzjserwzd.supabase.co';
const env={NEXT_PUBLIC_SUPABASE_URL:origin,SUPABASE_SERVICE_ROLE_KEY:'fixture-only'};
const object='sec01/alislah/passport/19/33400000-0000-4000-8000-000000000001.png';
async function load(file,modules){
 const text=await readFile(new URL('../../'+file,import.meta.url),'utf8');
 const exports={};
 const js=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(js,{exports,require:key=>{assert.ok(key in modules,key);return modules[key];},
  Request,Response,FormData,File,Uint8Array,Buffer,URL,URLSearchParams,AbortSignal,process:{env}});
 return exports;
}
const ref=await load('src/lib/documents/legacy-reference.ts',{});
const format=await load('src/lib/documents/format.ts',{});
const handler=await load('src/lib/documents/legacy-handler.ts',{'./format':format,'./legacy-reference':ref});
const png=await sharp({create:{width:1,height:1,channels:3,background:'#112233'}}).png().toBuffer();

test('the dedicated withdrawal route attaches and retries a private immutable proof with no payment action', async () => {
 const proofHandler=await load('src/lib/documents/withdrawal-proof.ts',{'node:crypto':{createHash},'./legacy-handler':handler,'./legacy-reference':ref});
 const requestId='aa511111-2222-4333-8444-000000000001';
 const name='sec03/alislah/interview/21/22211111-2222-4333-8444-000000000002.png';
 const expected=createHash('sha256').update('previous fixture reference').digest('hex');
 const digest=createHash('sha256').update(png).digest('hex');
 let authenticated=true, allowed=true, stored=false, committed=false, lostResponse=true, revoked=false;
 let physicalWrites=0;
 const entry=()=>({company:'alislah',bucket:'payment_proofs',name,requestId,state:committed?'committed':'reserved'});
 const rpc=async (routine,args)=>{
  if (routine==='phase03_withdrawal_proof_access') {
   assert.equal(args.p_name,name);
   return revoked?{error:{code:'42501'}}:{data:entry()};
  }
  assert.equal(args.p_organization_id,'fixture-org');assert.equal(args.p_record_id,21);assert.equal(args.p_request_id,requestId);
  if (routine==='phase03_withdrawal_proof_reserve') {
   assert.equal(args.p_expected_sha256,expected);assert.equal(args.p_sha256,digest);assert.equal(args.p_bytes,png.length);assert.equal(args.p_extension,'png');
   return allowed?{data:entry()}:{error:{code:'42501'}};
  }
  assert.equal(routine,'phase03_withdrawal_proof_commit');
  if (revoked) return {error:{code:'42501'}};
  assert.ok(stored);committed=true;return {data:entry()};
 };
 const storage={
  async getBucket(bucket){return {data:{id:bucket,public:false}};},
  from(bucket){assert.equal(bucket,'payment_proofs');return {
   async upload(path,bytes,options){
    assert.equal(path,name);assert.equal(options.upsert,false);assert.equal(options.metadata.phase03_sha256,digest);
    assert.equal(options.metadata.phase03_request_id,requestId);assert.deepEqual(Buffer.from(bytes),png);
    if(stored)return {error:{code:'ResourceAlreadyExists',status:400}};
    physicalWrites++;stored=true;
    if(lostResponse){lostResponse=false;throw Error('synthetic lost acknowledgement');}
    return {error:null};
   }
  };}
 };
 const server=await load('src/lib/documents/legacy-server.ts',{
  'server-only':{},'@supabase/supabase-js':{createClient:()=>({storage})},
  '@/utils/supabase/server':{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user:authenticated?{id:'fixture'}:null}})},rpc})},
  '@/lib/security/auth-config':{configuredIdentityAllowed:async()=>true},'@/lib/security/access':{
    requirePermission:async()=>({supabase:{rpc},organizationId:'fixture-org'}),authenticationFailureStatus:()=>401},
  '@/lib/security/policy':{isUuid:()=>true},'@/lib/security/workspace-origin':{workspaceSameOrigin:()=>true},
  '@/lib/security/preview-write-policy':{previewRuntime:()=>false},'./format':format,'./legacy-reference':ref,'./legacy-handler':handler,sharp:{default:sharp}
 });
 const route=await load('src/app/api/remote-staff/withdrawal-proof/route.ts',{
  '@/lib/documents/legacy-server':server,'@/lib/documents/withdrawal-proof':proofHandler
 });
 async function post(extra){
  const body=new FormData();body.set('file',new File([png],'fixture.png'));body.set('recordId','21');
  body.set('requestId',requestId.toUpperCase());body.set('expected',expected);
  if(extra)body.set('path',extra);
  return route.POST(new Request('https://fixture.invalid/api/remote-staff/withdrawal-proof',{method:'POST',body}));
 }
 authenticated=false;assert.equal((await post()).status,401);
 authenticated=true;assert.equal((await post('custom')).status,400);
 allowed=false;assert.equal((await post()).status,403);assert.equal(physicalWrites,0);
 allowed=true;assert.equal((await post()).status,503);assert.equal(physicalWrites,1);assert.equal(committed,false);
 revoked=true;assert.equal((await post()).status,403);assert.equal(committed,false);
 revoked=false;const response=await post();assert.equal(response.status,201);assert.equal((await response.json()).url,ref.legacyGatewayUrl(entry(),true));
 assert.equal((await post()).status,200);assert.equal(physicalWrites,1);
 await server.authorizeLegacyDocument({supabase:{rpc}},entry());
 revoked=true;await assert.rejects(server.authorizeLegacyDocument({supabase:{rpc}},entry()),{code:'DOCUMENT_ACCESS_DENIED'});
});
async function exercise(states,bucket='passport_docs',options={}){
 const recordType=options.recordType??'passport',recordId=options.recordId??19;
 const name=object.replace('/passport/19/',`/${recordType}/${recordId}/`);
 const calls=[];
 const rpc=async(routine,args)=>{
  if(routine==='app_legacy_document_reserve'||routine==='app_withdrawal_proof_reserve'){
   calls.push('reserve');
   if(options.denied)return {error:{code:'42501'}};
   if(recordType==='interview'){assert.equal(routine,'app_withdrawal_proof_reserve');assert.equal(args.p_record_id,recordId);}
   return {data:{company:'alislah',bucket,name:object.replace('/passport/19/',`/${recordType}/${recordId}/`)}};
  }
  assert.equal(routine,'app_legacy_document_access');assert.equal(args.p_bucket,bucket);
  calls.push('access');return {data:{bucket,name}};
 };
 const storage={
  async getBucket(id){assert.equal(id,bucket);calls.push('metadata');return states.shift();},
  from(id){assert.equal(id,bucket);return {async upload(path,bytes,options){
   assert.equal(path,name);assert.deepEqual(Buffer.from(bytes),png);assert.equal(options.upsert,false);calls.push('upload');return {error:null};
  }};}
 };
 const server=await load('src/lib/documents/legacy-server.ts',{
  'server-only':{},'@supabase/supabase-js':{createClient:()=>({storage})},
  '@/utils/supabase/server':{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user:{id:'fixture'}}})},rpc})},
  '@/lib/security/auth-config':{configuredIdentityAllowed:async()=>true},'@/lib/security/access':{requirePermission:async()=>({supabase:{rpc},organizationId:'fixture-org'})},'@/lib/security/policy':{isUuid:()=>false},
  '@/lib/security/workspace-origin':{workspaceSameOrigin:()=>true},'@/lib/security/preview-write-policy':{previewRuntime:()=>false},
  './format':format,'./legacy-reference':ref,'./legacy-handler':handler,sharp:{default:sharp}
 });
 const route=await load('src/app/api/legacy-documents/route.ts',{'@/lib/documents/legacy-handler':handler,'@/lib/documents/legacy-server':server});
 const form=new FormData();form.append('file',new File([png],'fixture.png',{type:'image/png'}));
 form.set('bucket',bucket);form.set('recordType',recordType);form.set('recordId',String(recordId));
 if(options.purpose)form.set('purpose',options.purpose);
 const response=await route.POST(new Request('https://fixture.invalid/api/legacy-documents',{method:'POST',body:form}));
 return {calls,status:response.status,body:await response.json()};
}
const flag=(id,access)=>({data:{id,public:access},error:null});
test('new legacy uploads reject public, missing, mismatched and unknown bucket visibility before reserving',async()=>{
 for(const bucket of ref.legacyBuckets){
  for(const denied of [flag(bucket,true),{data:null,error:{message:'missing'}},flag('unrelated',false),{data:{id:bucket},error:null}]){
   const result=await exercise([denied],bucket);
   assert.deepEqual(result.calls,['metadata']);assert.equal(result.status,503);
   assert.equal(result.body.error,'LEGACY_DOCUMENT_BUCKET_NOT_PRIVATE');
  }
 }
});
test('bucket visibility is re-read after record authorization and before writing bytes',async()=>{
 const bucket='passport_docs',privateState=flag(bucket,false);
 const denied=await exercise([privateState,flag(bucket,true)],bucket);
 assert.deepEqual(denied.calls,['metadata','reserve','access','metadata']);assert.equal(denied.status,503);
 const allowed=await exercise([privateState,privateState],bucket);
 assert.deepEqual(allowed.calls,['metadata','reserve','access','metadata','upload']);assert.equal(allowed.status,201);
 assert.ok(allowed.body.url.includes('/api/legacy-documents?'));
 assert.ok(!allowed.body.url.includes('/storage/v1/'));
});

test('withdrawal and receipt use bound private uploads and a stable gateway reference',async()=>{
 for(const [bucket,options] of [
   ['payment_proofs',{recordType:'interview',recordId:21,purpose:'commission-proof'}],
   ['receipts',{recordType:'passport',recordId:19,purpose:'receipt'}],
 ]){
   const state=flag(bucket,false);
   const allowed=await exercise([state,state],bucket,options);
   assert.deepEqual(allowed.calls,['metadata','reserve','access','metadata','upload']);
   assert.equal(allowed.status,201);
   assert.equal(ref.parseLegacyDocument(allowed.body.url).bucket,bucket);
   const denied=await exercise([state],bucket,{...options,denied:true});
   assert.equal(denied.status,403);
   assert.deepEqual(denied.calls,['metadata','reserve']);
 }
});

test('custom API domain links resolve to the same document gateway on both domains', () => {
 const path = '/storage/v1/object/public/tickets/fixture/ticket.pdf';
 const expected = ref.legacyGatewayUrl(ref.parseLegacyDocument(origin + path));
 for (const host of ['api.alislahint.com', 'api.probashlink.com']) {
   assert.equal(ref.legacyGatewayUrl(ref.parseLegacyDocument('https://' + host + path)), expected);
 }
 assert.equal(ref.parseLegacyDocument('https://api.probashlink.com.example.invalid' + path), null);
});

test('historical links for all six buckets resolve only after record authorization', async()=>{
 for(const bucket of ref.legacyBuckets) {
   const historical=`${origin}/storage/v1/object/public/${bucket}/fixture/old.pdf?t=123`;
   const link=ref.legacyGatewayUrl(ref.parseLegacyDocument(historical));
   let signed=0;
   const deps={
      authenticate:async()=>({agency:'alislah'}),
      authorize:async(actor,ref)=>{
        assert.equal(actor.agency,'alislah');
        assert.equal(ref.name,'fixture/old.pdf');
        assert.equal(ref.bucket,bucket);
      },
      signedUrl:async()=>{signed++;return `${origin}/storage/v1/object/sign/${bucket}/fixture/old.pdf?token=fixture`;},
   };
   const request=new Request('https://probashlink.com'+link);
   const response=await handler.legacyGet(request,deps);
   assert.equal(response.status,302);
   assert.match(response.headers.get('cache-control'),/no-store/);
   const denied=await handler.legacyGet(request,{
      ...deps,authorize:async()=>{throw new handler.LegacyDocumentError(403,'DOCUMENT_ACCESS_DENIED');},
   });
   assert.equal(denied.status,403);
   assert.equal(signed,1);
 }
});

test('a document grant revoked while Storage is signing withholds the redirect',async()=>{
 const document={bucket:'tickets',name:'fixture/old.pdf'};
 let allowed=true;
 const response=await handler.legacyGet(new Request('https://probashlink.com'+ref.legacyGatewayUrl(document)),{
   authenticate:async()=>({}),
   authorize:async()=>{if(!allowed)throw new handler.LegacyDocumentError(403,'DOCUMENT_ACCESS_DENIED');},
   signedUrl:async()=>{
     allowed=false;
     return origin+'/storage/v1/object/sign/tickets/fixture/old.pdf?token=fixture';
   },
 });
 assert.equal(response.status,403);
 assert.equal(response.headers.get('location'),null);
 assert.equal((await response.json()).error,'DOCUMENT_ACCESS_DENIED');
});

test('displaying stored provider links discards delivery credentials and preserves strict write references',async()=>{
 const client=await load('src/lib/documents/legacy-client.ts',{'./legacy-reference':ref});
 for(const bucket of ref.legacyBuckets){
   const path='/'+bucket+'/fixture/document.pdf';
   const expected=ref.legacyGatewayUrl({bucket,name:'fixture/document.pdf'});
   for(const url of [
     origin+'/storage/v1/object/public'+path+'?download=document.pdf',
     'https://api.probashlink.com/storage/v1/object/sign'+path+'?token=fixture',
     'https://api.alislahint.com/storage/v1/render/image/public'+path+'?width=200',
   ]){
     assert.equal(client.legacyDocumentUrl(url),expected);
     assert.equal(ref.parseLegacyDocument(url),null);
   }
   assert.equal(client.legacyDocumentUrl(origin+'/storage/v1/object/public/'+bucket+'/fixture%'), '');
 }
 assert.equal(client.legacyDocumentUrl('https://example.test/archive.pdf'),'https://example.test/archive.pdf');
});

test('notification attachments from protected buckets require a live reader even with an existing delivery link',async()=>{
 class AccessError extends Error {
   constructor(status,code){super(code);this.status=status;}
 }
 const server=await load('src/lib/documents/legacy-server.ts',{
   'server-only':{},'@supabase/supabase-js':{},
   '@/utils/supabase/server':{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user:null}})}})},
   '@/lib/security/auth-config':{},'@/lib/security/access':{AccessError,authenticationFailureStatus:()=>401},
   '@/lib/security/policy':{},'@/lib/security/workspace-origin':{workspaceSameOrigin:()=>true},
   '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
   './format':format,'./legacy-reference':ref,'./legacy-handler':handler,
 });
 const request=new Request('https://probashlink.com/api/legacy-documents');
 await assert.rejects(server.legacyNotificationSource(request,origin+'/storage/v1/object/sign/receipts/fixture.pdf?token=fixture'),{message:'SIGN_IN_REQUIRED'});
 await assert.rejects(server.legacyNotificationSource(request,origin+'/storage/v1/object/public/receipts/fixture%'),{message:'INVALID_DOCUMENT'});
});

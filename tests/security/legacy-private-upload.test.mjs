import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';
import sharp from 'sharp';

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
async function exercise(states,bucket='passport_docs'){
 const calls=[];
 const rpc=async(name,args)=>{
  if(name==='app_legacy_document_reserve'){calls.push('reserve');return {data:{company:'alislah',bucket,name:object}};}
  assert.equal(name,'app_legacy_document_access');assert.equal(args.p_bucket,bucket);
  calls.push('access');return {data:{bucket,name:object}};
 };
 const storage={
  async getBucket(id){assert.equal(id,bucket);calls.push('metadata');return states.shift();},
  from(id){assert.equal(id,bucket);return {async upload(path,bytes,options){
   assert.equal(path,object);assert.deepEqual(Buffer.from(bytes),png);assert.equal(options.upsert,false);calls.push('upload');return {error:null};
  }};}
 };
 const server=await load('src/lib/documents/legacy-server.ts',{
  'server-only':{},'@supabase/supabase-js':{createClient:()=>({storage})},
  '@/utils/supabase/server':{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user:{id:'fixture'}}})},rpc})},
  '@/lib/security/auth-config':{configuredIdentityAllowed:async()=>true},'@/lib/security/access':{},
  '@/lib/security/workspace-origin':{workspaceSameOrigin:()=>true},'@/lib/security/preview-write-policy':{previewRuntime:()=>false},
  './format':format,'./legacy-reference':ref,'./legacy-handler':handler,sharp:{default:sharp}
 });
 const route=await load('src/app/api/legacy-documents/route.ts',{'@/lib/documents/legacy-handler':handler,'@/lib/documents/legacy-server':server});
 const form=new FormData();form.append('file',new File([png],'fixture.png',{type:'image/png'}));
 form.set('bucket',bucket);form.set('recordType','passport');form.set('recordId','19');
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

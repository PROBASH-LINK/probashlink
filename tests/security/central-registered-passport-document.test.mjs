import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {isUuid} from '../../src/lib/security/policy.ts';
import {PASSPORT_READER_BUCKET, PASSPORT_READER_MAX_BYTES, passportFileExtension} from '../../src/lib/passport-reader/registration-model.ts';

const fileId = '63000000-0000-4000-8000-000000000001';
const uploader = '63000000-0000-4000-8000-000000000002';
const viewer = '63000000-0000-4000-8000-000000000003';
const bytes = Buffer.from('synthetic registered file');
const digest = createHash('sha256').update(bytes).digest('hex');

class AccessError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function load(path, dependencies, env) {
  const source = readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
  const exports = {};
  const js = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(js, {exports, module:{exports}, require:key => {
    assert.ok(Object.hasOwn(dependencies,key),key);
    return dependencies[key];
  }, process:{env}, Buffer, URL, Response, Uint8Array, Error});
  return exports;
}

function documentRoute(company, {mode='central', initial={}, subsequent={}, contents=bytes}={}) {
  const env = mode === 'secondary' ? {} : {PROBASHLINK_DATABASE_MODE:mode};
  const downloads = [];
  const record = {company,id:fileId,actor_id:uploader,kind:'passport',passport_id:15,path:[company,uploader,fileId].join('/'),
    mime_type:'application/pdf',byte_size:bytes.length,sha256:digest,verified_at:'2026-11-19T00:00:00Z'};
  let count=0;
  const actor={company,user:{id:viewer},supabase:{rpc:async(name,args)=>{
    assert.equal(name,'app_passport_reader_file');
    assert.deepEqual({...args},{p_company:company,p_ref:fileId,p_registered:true});
    const data = {...record,...initial,...(count++ ? subsequent : {})};
    return data.denied ? {error:{code:'42501'},data:null} : {data,error:null};
  }}};
  const model={PASSPORT_READER_BUCKET,PASSPORT_READER_MAX_BYTES,passportFileExtension};
  const server=load('src/lib/passport-reader/server.ts',{
    'server-only':{},'node:crypto':{createHash},'@supabase/supabase-js':{},'@/lib/security/access':{AccessError},
    '@/lib/security/auth-config':{},'@/lib/security/preview-write-policy':{},'@/lib/security/owner-pilot':{},
    '@/lib/companies/access':{},'@/lib/companies/business-data':{},'@/lib/companies/business-service':{},'@/lib/companies/catalog':{},
    '@/lib/security/policy':{isUuid},'./file-validation':{},'./registration-model':model,
  },env);
  const route=load('src/app/api/passport-reader/document/[file]/route.ts',{
    'node:crypto':{createHash},'@/lib/security/access':{AccessError,accessFailure:e=>{assert.ok(e instanceof AccessError);return new Response(null,{status:e.status});}},
    '@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'}},'@/lib/passport-reader/registration-model':model,
    '@/lib/passport-reader/server':{requirePassportReaderActor:async c=>{assert.equal(c,company);return actor;},passportReaderFileMetadata:server.passportReaderFileMetadata},
    '@/lib/companies/business-service':{companyBusinessService(project,write){
      assert.equal(write,false);
      return {storage:{from(bucket){return {async download(path){downloads.push({project,bucket,path});return {data:new Blob([contents]),error:null};}};}}};
    }},
  },env);
  return {downloads, read:()=>route.GET(new Request('https://unit.invalid/api/passport-reader/document/'+fileId+'.pdf?company='+company+'&passport=15'),{params:Promise.resolve({file:fileId+'.pdf'})})};
}

for(const company of ['thawabet','srp','mahmuda','ayman','alislah']){
  test(company+' registered document reads exactly its verified Central object',async()=>{
    const call=documentRoute(company);
    const resp=await call.read();
    assert.equal(resp.status,200);
    assert.deepEqual(Buffer.from(await resp.arrayBuffer()),bytes);
    assert.deepEqual(call.downloads,[{project:'alislah',bucket:PASSPORT_READER_BUCKET,path:[company,uploader,fileId].join('/')}]);
  });
}
test('a registered document uses the selected secondary storage when Central mode is off',async()=>{
  const call=documentRoute('srp',{mode:'secondary'});
  assert.equal((await call.read()).status,200);
  assert.equal(call.downloads[0].project,'srp');
});
test('an unverified agency, path, passport, digest or grant cannot trigger an object read',async()=>{
  for(const initial of [{company:'srp'},{path:['srp',uploader,fileId].join('/')},{passport_id:16},{sha256:'invalid'},{verified_at:null},{denied:true}]){
    const call=documentRoute('thawabet',{initial});
    assert.ok((await call.read()).status>=400);
    assert.deepEqual(call.downloads,[]);
  }
});
test('a changed object or revoked record authorization is withheld before streaming',async()=>{
  for(const options of [{contents:Buffer.from(bytes).fill(1)},{subsequent:{denied:true}},{subsequent:{passport_id:16}},
    {subsequent:{byte_size:bytes.length+1}},{subsequent:{kind:'photo'}},{subsequent:{mime_type:'image/png'}}]){
    const call=documentRoute('mahmuda',options);
    const response=await call.read();
    assert.ok(response.status>=400);
    assert.equal(await response.text(),'');
    assert.equal(call.downloads.length,1);
  }
});

test('the normal upload route signs only its authorized Central reservation and byte verification records the server digest',async()=>{
  const env={PROBASHLINK_DATABASE_MODE:'central'};
  const company='srp',path=[company,viewer,fileId].join('/'),hash=createHash('sha256').update(bytes).digest('hex');
  const model={PASSPORT_READER_BUCKET,PASSPORT_READER_MAX_BYTES,validPassportUpload:()=>true};
  const record={company,id:fileId,actor_id:viewer,kind:'passport',passport_id:null,path,mime_type:'image/png',byte_size:bytes.length,sha256:null};
  const calls=[];
  const actor={company,user:{id:viewer},supabase:{rpc:async(name,args)=>{
    assert.equal(args.p_company,company); calls.push(name);
    if(name==='probashlink_passport_reader_reserve'){
      assert.equal(args.p_sha256,hash);return {data:{company,id:fileId,path}};
    }
    assert.equal(name,'app_passport_reader_file');assert.equal(args.p_registered,false);return {data:record};
  }}};
  const url='https://qxuxaymcsrjpzjserwzd.supabase.co/storage/v1/object/upload/sign/'+PASSPORT_READER_BUCKET+'/'+path+'?token=fixture';
  const business={companyBusinessService(project,write){
    assert.equal(project,'alislah');assert.equal(write,true);
    return {storage:{from(bucket){
      assert.equal(bucket,PASSPORT_READER_BUCKET);
      return {
        createSignedUploadUrl:async(key,options)=>{assert.equal(key,path);assert.equal(options.upsert,false);calls.push('sign');return {data:{path,signedUrl:url}};},
        download:async(key)=>{assert.equal(key,path);calls.push('download');return {data:new Blob([bytes])};},
      };
    }},rpc:async(name,args)=>{
      assert.equal(name,'probashlink_passport_reader_verify');assert.deepEqual({...args},{p_company:company,p_actor:viewer,p_file:fileId,p_path:path,p_mime:'image/png',p_size:bytes.length,p_hash:hash});
      calls.push(name);return {data:true};
    }};
  }};
  const ticket=load('src/lib/passport-reader/storage-ticket.ts',{
    '@/lib/companies/business-project':{companyDataOrigin:()=>{throw Error('secondary routing');}},
    '@/lib/security/owner-pilot':{ownerPilotOrigin:'https://qxuxaymcsrjpzjserwzd.supabase.co'},
    '@/lib/security/policy':{isUuid},'./registration-model':model,
  },env);
  const server=load('src/lib/passport-reader/server.ts',{
    'server-only':{},'node:crypto':{createHash},'@supabase/supabase-js':{},'@/lib/security/access':{AccessError},
    '@/lib/security/auth-config':{},'@/lib/security/preview-write-policy':{},'@/lib/security/owner-pilot':{},
    '@/lib/companies/access':{},'@/lib/companies/business-data':{},'@/lib/companies/business-service':business,'@/lib/companies/catalog':{},
    '@/lib/security/policy':{isUuid},'./registration-model':model,'./file-validation':{validatePassportReaderBytes:async received=>assert.deepEqual(Buffer.from(received),bytes)},
  },env);
  const route=load('src/app/api/passport-reader/uploads/route.ts',{
    '@/lib/security/access':{AccessError,accessFailure:e=>{throw e;}},
    '@/lib/security/http':{readJson:r=>r.json(),privateHeaders:{}},'@/lib/security/policy':{isUuid},
    '@/lib/companies/business-service':business,'@/lib/passport-reader/registration-model':model,'@/lib/passport-reader/storage-ticket':ticket,
    '@/lib/passport-reader/server':{...server,requirePassportReaderActor:async c=>{assert.equal(c,company);return actor;}},
  },env);
  const res=await route.POST(new Request('http://localhost/api/passport-reader/uploads',{method:'POST',
    headers:{'Idempotency-Key':fileId,'X-Content-SHA256':hash},body:JSON.stringify({company,kind:'passport',mimeType:'image/png',byteSize:bytes.length,fileName:'fixture.png'})}));
  assert.deepEqual(await res.json(),{ref:fileId,uploadUrl:url,storageMode:'central'});
  const proof=await server.loadPassportReaderFile(actor,company,fileId,'passport');
  assert.equal(proof.sha256,hash);
  assert.deepEqual(calls,['probashlink_passport_reader_reserve','sign','app_passport_reader_file','download','app_passport_reader_file','probashlink_passport_reader_verify']);
});

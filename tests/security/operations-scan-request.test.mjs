import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';

const uuid='8fc6510e-0aaa-45eb-bb40-1f03731b7407';
const version='b'.repeat(32);
class AccessError extends Error{constructor(status,reason){super(reason);this.status=status;}}
async function setup(file,{role='Operations',fail=false,capability=true,writes=false,mismatch=false,central=false}={}){
  const calls=[];
  const exports={};
  const source=await readFile(new URL('../../src/app/api/operations/'+file+'/route.ts',import.meta.url),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const modules={
    '@/lib/operations/business-client':{operationsBusinessClient:async company=>{
      calls.push({check:company});if(role!=='Operations')throw new AccessError(403,'DENIED');
      return {rpc:async(name,args)=>{
        calls.push({name,args});
        const company=mismatch?'ayman':args.p_company;
        if(name==='app_operations_attachment_capabilities')return {data:{company,scan:capability,registration:capability}};
        return fail?{error:{code:'PT409',message:'RECORD_CHANGED'}}:{data:{company,id:17,fileId:args.p_file,status:'saved'}};
      }};
    }},
    '@/lib/security/access':{AccessError,accessFailure:e=>Response.json({error:e.message},{status:e.status??503})},
    '@/lib/security/http':{readJson:r=>r.json(),privateHeaders:{'Cache-Control':'private, no-store'}},
    '@/lib/security/auth-config':{authConfiguration:async()=>({preview:false})},
    '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
    '@/lib/operations/thawabet-passport-rehearsal':{},
    '@/lib/companies/catalog':{isCompanyId:c=>['alislah','thawabet','srp','mahmuda','ayman'].includes(c),isIsolatedCompanyId:c=>['thawabet','srp','mahmuda','ayman'].includes(c)},
    '@/lib/security/policy':{isUuid:s=>s===uuid},
    '@/lib/passport-reader/server':{requirePassportReaderActor:async company=>({company,role}),loadPassportReaderFile:async(actor,company,id,kind)=>{calls.push({company,id,kind});if(fail)throw new AccessError(409,'FILE_CHANGED');}},
  };
  const env=central?{PROBASHLINK_DATABASE_MODE:'central',PROBASHLINK_CENTRAL_WRITES_ENABLED:String(writes)}:{SRP_DATA_WRITES_ENABLED:String(writes)};
  vm.runInNewContext(code,{exports,require:name=>modules[name],Response,Request,URL,process:{env}});
  return {routes:exports,calls};
}
const request=body=>new Request('http://localhost/api/operations',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
test('Operations verification reads actual bytes only after the Operations gate and never accepts a user-supplied object path',async()=>{
  for(const opts of [{role:'Staff'}, {fail:true}, {}]){
    const {routes,calls}=await setup('scan/verify',opts);
    const res=await routes.POST(request({company:'srp',fileId:uuid}));
    assert.equal(res.status,opts.role?403:opts.fail?409:200);
    if(opts.role)assert.equal(calls.length,1);
    assert.equal((await routes.POST(request({company:'srp',fileId:uuid,path:'other'}))).status,400);
  }
});
test('an isolated edit calls only its file-reference transaction and preserves stale-write failure',async()=>{
  const body={company:'srp',id:17,expected:version,input:{scan:uuid}};
  for(const opts of [{},{fail:true},{mismatch:true}]){
    const {routes,calls}=await setup('passports',opts);
    assert.equal((await routes.POST(request(body))).status,opts.fail?409:opts.mismatch?503:200);
    assert.equal(calls[1].name,'app_operations_passport_attach');assert.equal(calls[1].args.p_file,uuid);
    assert.equal((await routes.POST(request({...body,input:{scan:'https://unused.invalid/file'}}))).status,400);
  }
});
test('registration and scan have one transaction; edited forms cannot insert first and attach later',async()=>{
  const body={company:'srp',requestId:uuid,confirmed:true,input:{name:'synthetic'},scanFile:uuid};
  const {routes,calls}=await setup('registration');
  assert.equal((await routes.POST(request(body))).status,200);
  assert.deepEqual(calls.map(x=>x.name).filter(Boolean),['app_operations_register_with_scan']);
  const {routes:plain,calls:legacy}=await setup('registration');
  const {scanFile,...unchanged}=body;
  assert.equal((await plain.POST(request(unchanged))).status,200);assert.equal(legacy.at(-1).name,'app_operations_register_passport');
  assert.equal((await plain.POST(request({...body,company:'alislah'}))).status,400);
});
test('normal list advertises only destination-confirmed actions when the matching write controls are enabled',async()=>{
  for(const [opts,expected] of [[{},false],[{writes:true,capability:false},false],[{writes:true},true]]){
    const {routes}=await setup('passports',opts);
    const res=await routes.GET(new Request('http://localhost/api/operations/passports?company=srp&view=list'));
    assert.equal(res.status,200);const body=await res.json();assert.equal(body.operationsScanReady,expected);assert.equal(body.operationsRegistrationReady,expected);
  }
});

test('Central Operations registration shares the authority-checked transaction with and without a scan',async()=>{
  for(const company of ['thawabet','srp','mahmuda','ayman']){
    for(const scanFile of [undefined,uuid]){
      const {routes,calls}=await setup('registration',{central:true,writes:true});
      const response=await routes.POST(request({company,requestId:uuid,confirmed:true,input:{name:'fixture'},scanFile}));
      assert.equal(response.status,200);
      assert.equal(calls.at(-1).name,'app_operations_register_with_scan');
      assert.equal(calls.at(-1).args.p_company,company);
      assert.equal(calls.at(-1).args.p_file,scanFile??null);
    }
  }
});

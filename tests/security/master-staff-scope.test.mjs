import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {isCompanyId} from '../../src/lib/companies/catalog.ts';
import {isUuid} from '../../src/lib/security/policy.ts';

class AccessError extends Error {
 constructor(status,code){super(code);this.status=status;}
}
const access={AccessError,accessFailure:error=>Response.json({error:error.message},{status:error.status??503})};
const privateHeaders={'Cache-Control':'private, no-store'};
const requestId='f44dc53d-3184-4297-ab42-e57cf8792c9f';
const central='https://central.fixture.invalid';
const staff={id:'23',username:'fixture-staff',name:'Fixture Staff',role:'Staff',protected:false,
 active:true,status:'Active',request_id:requestId,unrecognized:'fixture-internal-field'};
const page=(company,row=staff)=>({company,page:1,total:1,pageSize:25,rows:[row]});

function load(path,dependencies,globals={}) {
 const filename=new URL('../../src/'+path,import.meta.url);
 const {outputText}=ts.transpileModule(readFileSync(filename,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
 });
 const exports={};
 vm.runInNewContext(outputText,{exports,URL,Response,AbortSignal,require:name=>{
  assert.ok(Object.hasOwn(dependencies,name),name);return dependencies[name];
 },...globals},{filename:filename.pathname});
 return exports;
}

const catalog={isCompanyId};
const model=load('lib/master-staff/model.ts',{'@/lib/companies/catalog':catalog});
const contracts=load('lib/master-staff/contracts.ts',{'server-only':{},'@/lib/security/access':access,
 '@/lib/security/policy':{isUuid},'./model':model});

function fixture(options={}) {
 const calls=[];
 const actor={user:{id:'fixture-master'},supabase:{
  async rpc(name,args) {
   calls.push({name,args});
   if(name==='app_master_staff_directory')return {data:options.directory??page(args.p_company)};
   if(name==='app_master_staff_history')return {data:options.history??[]};
   if(name==='app_master_staff_reserve')return {data:{state:'reserved'}};
   return {data:{success:true}};
  },
  auth:{getSession:async()=>({data:{session:{user:{id:'fixture-master'},access_token:'synthetic-bearer'}}})},
 }};
 const route=load('app/api/admin/staff/route.ts',{
  '@/lib/security/master-owner':{requireMasterOwner:async()=>{
   if(options.denied)throw new AccessError(403,'MASTER_ACCESS_DENIED');
   return actor;
  }},
  '@/lib/security/access':access,'@/lib/security/auth-config':{authConfiguration:async()=>({url:options.origin??central,preview:false})},
  '@/lib/security/owner-pilot':{ownerPilotOrigin:central},
  '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
  '@/lib/security/http':{readJson:request=>request.json(),privateHeaders},
  '@/lib/companies/catalog':catalog,'@/lib/master-staff/model':model,'@/lib/master-staff/contracts':contracts,
  '@/lib/security/policy':{isUuid},
 },{
  process:{env:options.preview?{VERCEL_ENV:'preview'}:{}},
  fetch:async(url,init)=>{
   assert.equal(url,central+'/functions/v1/master-staff');
   const body=JSON.parse(init.body);
   calls.push({name:'invitation',args:body});
   return Response.json({state:'invited',internal:'fixture-internal-field'});
  },
 });
 const endpoint='https://app.fixture.invalid/api/admin/staff';
 return {calls,get:query=>route.GET(new Request(endpoint+'?'+query)),
  send:body=>route.POST(new Request(endpoint,{method:'POST',body:JSON.stringify(body)}))};
}

test('staff reads reject a different agency and project only the requested roster and audit fields',async()=>{
 const mixed=fixture({directory:page('thawabet')});
 assert.equal((await mixed.get('company=srp')).status,503);
 const timestamp='2026-11-23T00:00:00.000Z';
 const valid=fixture({history:[{company:'srp',staff_id:staff.id,action:'role_change',created_at:timestamp,
  detail:{private:'fixture-internal-field'}}]});
 const selection=await (await valid.get('company=srp')).json();
 assert.equal(selection.rows[0].id,staff.id);
 assert.equal(selection.rows[0].unrecognized,undefined);
 assert.deepEqual(await (await valid.get('company=srp&history=23')).json(),
  {company:'srp',staff:'23',history:[{action:'role_change',created_at:timestamp}]});
 assert.equal((await valid.get('company=srp&company=thawabet')).status,400);
});

test('invitation follow-up requires the matching company, staff record and request',async()=>{
 const payload={action:'invite',company:'srp',staffId:staff.id,expectedUsername:staff.username,requestId};
 const mismatched=fixture({directory:page('srp',{...staff,request_id:'89d0d6b0-c845-4609-b805-1264a177e728'})});
 assert.equal((await mismatched.send(payload)).status,409);
 assert.deepEqual(mismatched.calls.map(call=>call.name),['app_master_staff_directory']);
 const match=fixture();
 assert.deepEqual(await (await match.send(payload)).json(),{state:'invited'});
 assert.deepEqual(match.calls.map(call=>call.name),['app_master_staff_directory','invitation']);
 assert.equal(match.calls[0].args.p_company,'srp');
});

test('access changes require confirmation and a fresh match of current agency state',async()=>{
 const payload={action:'disable',company:'srp',staffId:staff.id,confirmed:true,expectedActive:true,expectedUsername:staff.username};
 const changed=fixture({directory:page('srp',{...staff,active:false})});
 assert.equal((await changed.send(payload)).status,409);
 assert.deepEqual(changed.calls.map(call=>call.name),['app_master_staff_directory']);
 const intended=fixture();
 assert.equal((await intended.send({...payload,confirmed:false})).status,400);
 assert.equal(intended.calls.length,0);
 assert.equal((await intended.send(payload)).status,200);
 assert.deepEqual(intended.calls.map(call=>[call.name,call.args.p_company]),
  [['app_master_staff_directory','srp'],['app_master_staff_manage','srp']]);
});

test('ordinary sessions, hosted Preview and a different Auth origin cannot dispatch staff actions',async()=>{
 const payload={action:'invite',company:'srp',staffId:staff.id,expectedUsername:staff.username,requestId};
 for(const [options,status] of [[{denied:true},403],[{preview:true},403],[{origin:'https://other.fixture.invalid'},503]]) {
  const restricted=fixture(options);
  assert.equal((await restricted.send(payload)).status,status);
  assert.deepEqual(restricted.calls,[]);
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {isMasterOwner,isVerifiedManagementAdmin} from '../../src/lib/security/master-owner-policy.ts';

class AccessError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
const compiled=ts.transpileModule(readFileSync(new URL('../../src/lib/security/master-access.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const sandboxModule={exports:{}};
vm.runInNewContext(compiled,{module:sandboxModule,exports:sandboxModule.exports,require(name){
 if(name==='server-only')return {};
 if(name==='./access')return {AccessError};
 if(name==='./master-owner-policy')return {isMasterOwner,isVerifiedManagementAdmin};
 throw Error(`Unexpected policy dependency ${name}`);
}});
const {verifiedMasterAccess}=sandboxModule.exports;
const user='fixture-auth-user',organization='fixture-organization';
const mapping={legacy_table:'staff_list',legacy_id:'8',verified_at:'fixture-verified-time'};
function client({staff={id:8,role:'Admin'},staffError=null,grant={master:true,userId:user,organizationId:organization,staffId:8},grantError=null}={}){
 const calls={staff:0,rpc:0,requestedStaff:null,arguments:null};
 const query={select(columns){assert.equal(columns,'id,role');return query;},eq(field,value){assert.equal(field,'id');calls.requestedStaff=value;return query;},async maybeSingle(){calls.staff++;return {data:staff,error:staffError};}};
 return {calls,from(table){assert.equal(table,'staff_list');return query;},async rpc(name,args){assert.equal(name,'app_master_access');calls.rpc++;calls.arguments=args;return {data:grant,error:grantError};}};
}

test('original verified owner keeps Master without requiring the new grant RPC',async()=>{
 const store=client({staff:{id:7,role:'Admin'},grantError:{code:'PGRST202'}});
 assert.equal(await verifiedMasterAccess(store,user,organization,{...mapping,legacy_id:7}),true);
 assert.equal(store.calls.staff,1);assert.equal(store.calls.rpc,0);
});
test('an additional Master requires a fresh exact user, organization and distinct staff result',async()=>{
 const store=client();assert.equal(await verifiedMasterAccess(store,user,organization,mapping),true);
 assert.equal(store.calls.requestedStaff,'8');assert.equal(store.calls.rpc,1);
 assert.deepEqual(Object.keys(store.calls.arguments),['p_organization_id']);assert.equal(store.calls.arguments.p_organization_id,organization);
 for(const grant of [null,{master:false},{master:'true',userId:user,organizationId:organization,staffId:8},{master:true,userId:'another-user',organizationId:organization,staffId:8},{master:true,userId:user,organizationId:'another-company',staffId:8},{master:true,userId:user,organizationId:organization,staffId:7}]){
  assert.equal(await verifiedMasterAccess(client({grant}),user,organization,mapping),false);
 }
});
test('invalid, unverified, mismatched or non-Admin identity cannot use browser role flags',async()=>{
 for(const invalid of [null,{...mapping,legacy_table:'remote_staff_list'},{...mapping,legacy_id:'0'},{...mapping,legacy_id:'08'},{...mapping,verified_at:null}]){
  const store=client();assert.equal(await verifiedMasterAccess(store,user,organization,invalid),false);assert.equal(store.calls.rpc,0);
 }
 for(const staff of [null,{id:9,role:'Admin'},{id:8,role:'Staff'},{id:8,role:'admin'}]){
  const store=client({staff});assert.equal(await verifiedMasterAccess(store,user,organization,{...mapping,role:'Admin',is_master:true,is_owner:true,email:'owner@example.invalid'}),false);assert.equal(store.calls.rpc,0);
 }
});
test('missing migration denies delegation without turning ordinary Admin login into an outage',async()=>{
 const store=client({grantError:{code:'PGRST202'}});assert.equal(await verifiedMasterAccess(store,user,organization,mapping),false);
});
test('unavailable mapping or grant lookup cannot silently authorize a Master',async()=>{
 await assert.rejects(verifiedMasterAccess(client({staffError:{message:'fixture outage'}}),user,organization,mapping),error=>error.status===503&&error.code==='ACCESS_MAPPING_NOT_READY');
 await assert.rejects(verifiedMasterAccess(client({grantError:{code:'PGRST000'}}),user,organization,mapping),error=>error.status===503&&error.code==='MASTER_ACCESS_NOT_READY');
 await assert.rejects(verifiedMasterAccess(client({grantError:{code:'42501'}}),user,organization,mapping),error=>error.status===403&&error.code==='MASTER_ACCESS_DENIED');
});

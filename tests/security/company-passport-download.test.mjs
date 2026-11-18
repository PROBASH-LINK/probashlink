import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import ts from 'typescript';

const load=async(file,modules,globals={})=>{
  const source=await readFile(file,'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  vm.runInNewContext(code,{exports,require:id=>modules[id],Buffer,URL,URLSearchParams,Response,Request,AbortSignal,Uint8Array,...globals});
  return exports;
};
class AccessError extends Error{constructor(status,message){super(message);this.status=status;}}
const security={AccessError,accessFailure:error=>Response.json({error:error.message},{status:error.status||503})};
const policy=await load('src/lib/security/policy.ts',{});
const http=await load('src/lib/security/http.ts',{'./access':security,'./policy':policy});
const project=await load('src/lib/companies/business-project.ts',{'../security/public-auth-config':{}});
const tickets=await load('src/lib/companies/document-ticket.ts',{'./business-project':project});
const {passportDocumentLink,signedPassportAttachment}=await load('src/lib/companies/passport-document.ts',{'../security/policy':policy,'./document-ticket':tickets});
const legacy=await load('src/lib/documents/legacy-reference.ts',{});
const legacyDoc=await load('src/lib/operations/passport-document.ts',{'@/lib/documents/legacy-reference':legacy});
const actorId='71d8c553-80d7-4ee2-adab-42b00267ad39',fileId='3c323237-dacd-4253-b0dd-25dd4442731f';
const buffers=new TextEncoder().encode('synthetic read confirmation');
function fixture(company,{target,expectedRecord=22,revoke=false,ref,scan,documents=[],role='Admin',readerCheck}={}){
  const origin=project.companyDataOrigin(company),calls=[];
  const url=target??origin+'/storage/v1/object/sign/'+company+'-operations/'+actorId+'/'+fileId+'?token=fixture';
  let handled=0;
  return {
    calls,
    async get(document){
      const {GET}=await load('src/app/api/companies/[company]/passport-document/[id]/route.ts',{
        'node:crypto':{createHash},'@/lib/companies/access':{requireCompanyAccess:async()=>{
          if(revoke&&handled>0)throw new AccessError(403,'REVOKED');return {company,profile:{role},user:{id:actorId}};
        }},
        '@/lib/companies/business-data':{companyBusinessData:async()=>({publicKey:'fixture',accessToken:'fixture',edgeUrl:()=>origin+'/workspace'})},
        '@/lib/companies/request-company':{requestCompany:()=>company},'@/lib/companies/server-config':{requireCompanyWorkspaces(){}},
        '@/lib/companies/passport-document':{signedPassportAttachment},'@/lib/operations/passport-document':legacyDoc,
        '@/lib/passport-reader/file-validation':{validatePassportReaderBytes:readerCheck??(async data=>assert.deepEqual([...data],[...buffers]))},
        '@/lib/security/access':security,'@/lib/security/policy':policy,'@/lib/security/http':http,
      },{fetch:async(input,init)=>{
        calls.push(input);assert.equal(init.redirect,'error');
        if(input.startsWith(origin+'/workspace?')){
          handled++;
          return Response.json(company==='thawabet'?{company,id:expectedRecord,scan}:{company,passport:{id:expectedRecord,scanRef:ref??company+'doc:'+fileId,passport_scan:url,documents}});
        }
        assert.equal(input,url);return new Response(buffers,{headers:{'Content-Type':'image/jpeg'}});
      }});
      return GET(new Request('http://localhost'+passportDocumentLink(company,22,document)),{params:Promise.resolve({id:'22'})});
    },
  };
}
for(const company of ['srp','mahmuda','ayman'])test(company+' private download loads the matched object and checks permission again',async()=>{
 const ready=fixture(company);const response=await ready.get();assert.equal(response.status,200);
 assert.deepEqual([...new Uint8Array(await response.arrayBuffer())],[...buffers]);assert.equal(ready.calls.length,3);
 const changed=fixture(company,{revoke:true});assert.equal((await changed.get()).status,403);
 const missing=fixture(company);assert.equal((await missing.get(fileId)).status,404);assert.equal(missing.calls.length,1);
 const another=fixture(company,{expectedRecord:91});assert.equal((await another.get()).status,503);assert.equal(another.calls.length,1);
 const wrong=fixture(company,{target:'https://invalid.example/file'});assert.equal((await wrong.get()).status,503);assert.equal(wrong.calls.length,1);
});
test('THAWABET links preserve the authorized reader record and quarantine unresolved legacy origins',async()=>{
 const reader='/api/passport-reader/document/'+fileId+'.jpg?company=thawabet';
 const ok=await fixture('thawabet',{scan:reader}).get();assert.equal(ok.status,307);assert.equal(ok.headers.get('location'),reader+'&passport=22');
 const incorrect=fixture('thawabet',{scan:reader.replace('thawabet','srp')});assert.equal((await incorrect.get()).status,409);
 const legacy=fixture('thawabet',{scan:'https://invalid.example/legacy.jpg'});assert.equal((await legacy.get()).status,409);assert.equal(legacy.calls.length,1);
 const embedded=fixture('thawabet',{scan:'data:image/jpeg;base64,'+Buffer.from(buffers).toString('base64')});assert.equal((await embedded.get()).status,200);
 const otherRole=fixture('thawabet',{role:'Operations'});assert.equal((await otherRole.get()).status,403);assert.equal(otherRole.calls.length,0);
});

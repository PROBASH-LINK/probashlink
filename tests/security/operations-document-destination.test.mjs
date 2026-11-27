import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const load=async(file,modules,globals={})=>{
  const source=await readFile(new URL('../../'+file,import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports={};
  vm.runInNewContext(outputText,{exports,require:key=>modules[key],URL,URLSearchParams,Response,Request,AbortSignal,Uint8Array,...globals});
  return exports;
};
const id='be38c5e2-f375-47a2-b329-397f8de7c630';
const legacy=await load('src/lib/documents/legacy-reference.ts',{});
const {operationDocumentUrl}=await load('src/lib/operations/passport-document.ts',{'@/lib/documents/legacy-reference':legacy});
const context={company:'srp',id:17,field:'passport_scan'};
test('stored AL passport scans use a newly authorized read without old transforms or signed credentials',()=>{
 const root='https://qxuxaymcsrjpzjserwzd.supabase.co/storage/v1';
 const expected='/api/legacy-documents?bucket=tickets&name=fixture%2Fscan.jpg';
 for(const stored of [root+'/object/sign/tickets/fixture/scan.jpg?token=fixture',root+'/render/image/public/tickets/fixture/scan.jpg?width=120']){
  assert.equal(operationDocumentUrl(stored,{...context,company:'alislah'}),expected);
  assert.equal(operationDocumentUrl(stored,context),null);
 }
 for(const stored of [root+'/object/sign/tickets/fixture/%2e%2e/scan.jpg?token=fixture','https://other.invalid/storage/v1/object/sign/tickets/scan.jpg?token=fixture']){
  assert.equal(operationDocumentUrl(stored,{...context,company:'alislah'}),null);
 }
});
test('Operations record API emits an authorized gateway for legacy storage and suppresses foreign scan links',async()=>{
 const stored='https://qxuxaymcsrjpzjserwzd.supabase.co/storage/v1/object/public/passport_docs/fixture.jpg';
 for(const [company,raw,expected] of [
  ['alislah',stored,operationDocumentUrl(stored,{...context,company:'alislah'})],
  ['srp',stored,null],['srp','srpdoc:'+id,'srpdoc:'+id],
  ['srp','aymandoc:'+id,null],['ayman','https://unrelated.invalid/fixture',null],
 ]){
  const route=await load('src/app/api/operations/passports/route.ts',{
   '@/lib/operations/passport-document':{operationDocumentUrl},
   '@/lib/companies/catalog':{isCompanyId:c=>['srp','ayman','alislah'].includes(c)},
   '@/lib/operations/business-client':{operationsBusinessClient:async()=>({rpc:async()=>({data:{company,passport:{id:17,passport_scan:raw}}})})},
   '@/lib/security/access':{accessFailure:()=>new Response(null,{status:503})},
   '@/lib/security/http':{privateHeaders:{'cache-control':'private, no-store'}},
   '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
  },{process:{env:{}}});
  const res=await route.GET(new Request('https://fixture.invalid/api/operations/passports?view=record&id=17&company='+company));
  assert.equal(res.status,200);assert.equal((await res.json()).passport.passport_scan,expected);
 }
});
test('operations links retain native references, bind reader URLs to the company, and route AL legacy files through the record gateway',()=>{
  const reader='/api/passport-reader/document/'+id+'.jpg';
  const central='https://qxuxaymcsrjpzjserwzd.supabase.co/storage/v1/object/public/passport_docs/test.jpg';
  assert.equal(operationDocumentUrl('srpdoc:'+id,context),'/api/operations/document?company=srp&id=17&field=passport_scan');
  assert.equal(operationDocumentUrl(reader+'?company=srp',context),reader+'?company=srp');
  assert.match(operationDocumentUrl(central,{...context,company:'alislah'}),/^\/api\/legacy-documents\?/);
  for(const url of [central,'mahmudadoc:'+id,reader+'?company=ayman',reader+'?company=srp&company=srp','https://unused.invalid'+reader+'?company=srp'])assert.equal(operationDocumentUrl(url,context),null);
});
class AccessError extends Error{constructor(status,message){super(message);this.status=status;}}
const http=await load('src/lib/security/http.ts',{'./access':{AccessError},'./policy':{}});
const origin='https://ubeopzisaiymwguqchvm.supabase.co';
const signed=origin+'/storage/v1/object/sign/srp-operations/'+id+'/'+id+'?token=fixture';
const access={AccessError,accessFailure:e=>Response.json({error:e.message},{status:e.status||503})};
async function handler(events,{role='Operations',link=signed,response=()=>new Response('fixture',{headers:{'Content-Type':'image/jpeg'}})}={}){
  return (await load('src/app/api/operations/document/route.ts',{
    '@/lib/companies/business-data':{companyBusinessData:async()=>({origin,publicKey:'public-fixture',accessToken:'session-fixture',edgeUrl:()=>origin+'/functions/v1/srp-workspace'})},
    '@/lib/companies/access':{requireCompanyAccess:async()=>({profile:{role}})},
    '@/lib/companies/catalog':{isIsolatedCompanyId:c=>c==='srp'},'@/lib/security/access':access,'@/lib/security/http':http,'@/lib/companies/server-config':{requireCompanyWorkspaces(){}},
  },{fetch:async(url,init)=>{events.push({url:String(url),init});return events.length===1?Response.json({url:link}):response();}})).GET;
}
const req=()=>new Request('https://probashlink.com/api/operations/document?company=srp&id=17&field=passport_scan');
test('application reauthorizes each read and returns private bytes without exposing a bearer URL',async()=>{
  const events=[];const get=await handler(events);
  const result=await get(req());
  assert.equal(result.status,200);assert.equal(await result.text(),'fixture');
  assert.equal(result.headers.get('location'),null);assert.match(result.headers.get('cache-control'),/no-store/);
  assert.equal(events[1].init.redirect,'error');assert.equal(events[1].init.headers,undefined);
  const denied=await handler([],{role:'Staff'});assert.equal((await denied(req())).status,403);
});
test('wrong storage origin or bucket, excess bytes and unapproved content types do not reach the user',async()=>{
  for(const link of [signed.replace('srp-operations','ayman-operations'),signed.replace(origin,'https://unused.invalid')]){
    const events=[];const get=await handler(events,{link});assert.equal((await get(req())).status,503);assert.equal(events.length,1);
  }
  for(const [mime,length] of [['text/html',13],['image/png',5*1024*1024+1]]){
    const get=await handler([],{response:()=>new Response(new Uint8Array(length),{headers:{'Content-Type':mime}})});
    assert.ok((await get(req())).status>=400);
  }
});

test('receipt dashboards retain AL private proof and legacy receipts and accept only the selected destination',async()=>{
  const project=await load('src/lib/companies/business-project.ts',{});
  const tickets=await load('src/lib/companies/document-ticket.ts',{'./business-project':project});
  const receipt=await load('src/lib/documents/receipt-attachment.ts',{'../companies/document-ticket':tickets,'./legacy-reference':legacy});
  const data=await load('src/components/accounts/receipt-data.ts',{'@/lib/documents/receipt-attachment':receipt});
  const parse=receipt.receiptAttachmentUrl;
  const proof='/api/receipt-accounts/proofs/'+id;
  const gateway='/api/legacy-documents?bucket=receipts&name=folder%2Fproof.jpg';
  const alternate='https://qxuxaymcsrjpzjserwzd.supabase.co/storage/v1/object/public/receipts/folder/proof.jpg';
  for(const value of [alternate,'https://probashlink.com'+gateway,gateway])assert.equal(parse('alislah',value),gateway);
  for(const stored of [
    alternate+'?download=proof.jpg',
    alternate.replace('/public/','/sign/')+'?token=fixture',
    alternate.replace('/object/public/','/render/image/authenticated/')+'?width=120',
  ]){
    assert.equal(parse('alislah',stored),gateway);
    assert.equal(parse('srp',stored),null);
    assert.equal(parse('alislah',stored.replace('/receipts/','/tickets/')),null);
  }
  assert.equal(parse('alislah',alternate.replace('/folder/','/folder/%2e%2e/')+'?download=1'),null);
  assert.equal(parse('alislah',proof),proof);
  const record={id:2,voucher_no:'SYN',amount:20,status:'Approved',country:'Example',attachment_url:proof};
  assert.equal(data.parseAlAccountsReceipts([record],1,'Example',0).rows[0].attachmentUrl,proof);
  assert.equal(data.parseCompanyAccountsReceipts({company:'ayman',page:0,total:1,rows:[record]},'ayman',0).rows[0].attachmentUrl,null);
  for(const c of Object.keys(project.companyProjectRefs)){
    const bucket=c==='thawabet'?'thawabet-receipts':c+'-operations';
    const link=project.companyDataOrigin(c)+'/storage/v1/object/sign/'+bucket+'/'+id+'/'+id+'?token=fixture';
    assert.equal(parse(c,link),link);
    for(const other of ['alislah',...Object.keys(project.companyProjectRefs)].filter(x=>x!==c))assert.equal(parse(other,link),null);
    for(const value of [alternate,proof,gateway,'https://example.test'+proof,link+'&extra=1',link.replace('/sign/','/public/')])assert.equal(parse(c,value),null);
  }
  assert.equal(parse('thawabet','/api/companies/thawabet/receipts?document='+id),'/api/companies/thawabet/receipts?document='+id);
  for(const value of [proof+'?company=ayman',gateway.replace('receipts','tickets'),'//example.test'+proof,'https://unknown.test/proof.jpg'])assert.equal(parse('alislah',value),null);
});

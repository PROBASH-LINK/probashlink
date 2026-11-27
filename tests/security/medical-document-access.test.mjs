import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import ts from 'typescript';
import * as storage from '../../src/lib/medical/partner-session-store.mjs';

const host='localhost:3000';
const origin='http://'+host;
const offerId='OFFER-'+randomUUID();
const compiled=new Map();
class AccessError extends Error {constructor(status,code){super(code);this.status=status;this.code=code;}}
function setup(t) {
  const dir=mkdtempSync(join(tmpdir(),'pl-medical-doc-api-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const env={APP_ENV:'localqa',NODE_ENV:'development',PL_MEDICAL_LOCAL_PREVIEW:'1',PROBASHLINK_LOCAL_READ_ONLY:'true'};
  function load(path,deps={}) {
    if (!compiled.has(path)) compiled.set(path,ts.transpileModule(readFileSync(new URL('../../src/'+path+'.ts',import.meta.url),'utf8'),
      {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText);
    const exports={};
    vm.runInNewContext(compiled.get(path),{exports,require:id=>{assert.ok(Object.hasOwn(deps,id),id);return deps[id];},
      process:{env},URL,Request,Response,Headers,TextDecoder,Uint8Array,Buffer},{filename:path+'.ts'});
    return exports;
  }
  const task=load('lib/medical/task'),policy=load('lib/security/policy');
  const foundation=load('lib/medical/foundation',{'server-only':{},'./task':task});
  const sessions=load('lib/medical/partner-session',{'server-only':{},'./foundation':foundation,
    './customer-order-directory':{customerPreviewDirectory:()=>dir},'./partner-session-store.mjs':storage});
  const http=load('lib/security/http',{'./policy':policy,'./access':{AccessError}});
  const types=load('lib/medical/document-types');
  const orders=load('lib/medical/customer-order',{'./integrations':load('lib/medical/integrations')});
  const events=[];
  const store={
    partnerTasks(actor){events.push(['partner',actor]);return [];},
    reviewQueue(actor){events.push(['manager',actor]);return [];},
    authorizeUpload(actor,offer){events.push(['authorize',actor.subject]);if(offer!==offerId)throw new types.DocumentError('not_found');},
    upload(actor,offer,kind,revision,token,result){
      if (token!==null && token!=='t'.repeat(43)) throw new types.DocumentError('capture_expired');
      events.push(['upload',actor.subject,offer,kind,revision,token,result.bytes.length]);return {offerId:offer};},
    review(actor){events.push(['review',actor]);return {offerId};},
    recordUploadFailure(actor,offer,kind,version,reason){events.push(['validation_error',reason]);},
    captureTicket(actor){events.push(['capture',actor]);return {token:'synthetic-capture',expiresAt:'fixture-expiry'};},
    issueRead(actor,offer,kind,revision,purpose){events.push(['access',actor,purpose]);return {token:'synthetic',expiresAt:'fixture-expiry'};},
    readPrivate(actor,token){events.push(['read',actor]);if(token!=='synthetic')throw new types.DocumentError('access_expired');
      return {bytes:Uint8Array.of(1,2,3),mime:'image/png'};},
  };
  const validator={maxMedicalDocumentBytes:6*1024*1024,async validateMedicalDocument(kind,bytes,descriptor){
    events.push(['validate',kind,descriptor.guidedSource]);return {bytes};
  }};
  const deps={'@/lib/security/access':{AccessError},'@/lib/security/http':http,'@/lib/security/policy':policy,
    '@/lib/medical/customer-order':orders,'@/lib/medical/partner-session':sessions};
  const parent=load('app/api/medical/partner/route',{'@/lib/medical/finance-session':{FinanceSessionError:class extends Error{}},...deps,'@/lib/medical/partner-registry':{},'@/lib/medical/partner-registry-store':{}});
  const route=load('app/api/medical/documents/route',{...deps,'@/lib/medical/document-types':types,
    '@/lib/medical/document-store':{documentStore:()=>store},'@/lib/medical/document-validation':validator,'@/lib/medical/task':task});
  function call(path,{body,cookie,view,query='',extra={},target=host}={}) {
    const method=body===undefined?'GET':'POST';
    const headers=new Headers({host,origin,'sec-fetch-site':'same-origin',...extra});
    if (cookie) headers.set('cookie',cookie);
    const multipart=body instanceof FormData;
    if (method==='POST'&&!multipart&&!headers.has('content-type')) headers.set('content-type','application/json');
    return (path==='partner'?parent:route)[method](new Request('http://'+target+'/api/medical/'+path+(view?'?view='+view:query),
      {method,headers,body:multipart?body:JSON.stringify(body)}));
  }
  const cookie=r=>r.headers.get('set-cookie').split(';')[0];
  async function login(role) {
    const body=role==='manager'?{action:'manager',code:storage.issueLocalManagerInvite(dir)}:{action:'start'};
    const response=await call('partner',{body});assert.equal(response.status,200);return cookie(response);
  }
  async function bridge(parent,code) {
    return call('partner',{cookie:parent,body:{action:'document_access',...(code?{reviewCode:code}:{})}});
  }
  return {call,login,bridge,cookie,env,events,dir,validator};
}
function form(kind='passport_scan',offer=offerId) {
  const f=new FormData();
  for (const [k,v] of Object.entries({action:'upload',offerId:offer,kind,expectedRevision:'0',idempotencyKey:'fixture-upload'})) f.set(k,v);
  f.set('file',new Blob([Uint8Array.of(1,2,3)],{type:'image/png'}),'synthetic.png');
  return f;
}

test('diagnostic authority needs a distinct one-use operator code and a live same-origin session',async t=>{
  const {call,login,bridge,cookie,env,dir,events}=setup(t);
  const p=await login('partner'),m=await login('manager');
  const reviewCode=storage.issueLocalDocumentReviewerInvite(dir);
  assert.equal((await bridge(p,reviewCode)).status,403);
  assert.equal((await bridge(m)).status,403);
  assert.equal((await bridge(m,storage.issueLocalManagerInvite(dir))).status,403);
  assert.equal((await call('partner',{body:{action:'manager',code:reviewCode}})).status,403);
  const issued=await bridge(m,reviewCode);assert.equal(issued.status,200);
  assert.match(issued.headers.get('set-cookie'),/Path=\/api\/medical\/documents; HttpOnly; SameSite=Strict/);
  assert.deepEqual(await issued.json(),{ready:true});
  const manager=cookie(issued),partner=cookie(await bridge(p));
  assert.equal(cookie(await bridge(m)),manager);
  assert.equal((await bridge(await login('manager'),reviewCode)).status,403);
  assert.equal((await call('documents',{view:'manager',cookie:partner})).status,403);
  for (const c of [p,m,'pl_medical_documents_fixture='+m.split('=')[1],manager+'; '+partner])
    assert.equal((await call('documents',{view:'manager',cookie:c})).status,401);
  assert.equal((await call('documents',{view:'manager',cookie:manager})).status,200);
  assert.deepEqual([...events.at(-1)[1].permissions],['registry_read','document_review']);
  const body={action:'capture',offerId,idempotencyKey:'capture-fixture'};
  for(const extra of [{origin:'https://invalid.example'},{'sec-fetch-site':'cross-site'}])
    assert.equal((await call('documents',{cookie:partner,body,extra})).status,403);
  assert.equal((await call('documents',{cookie:partner,body,query:'?token=fixture'})).status,400);
  assert.equal((await call('documents',{cookie:partner,body:{...body,subject:'client'} })).status,400);
  const deadline=Date.now()+3600_001;
  assert.throws(()=>storage.documentFixtureActor(dir,host,manager.split('=')[1],'manager',false,deadline),e=>e.status===401);
  assert.equal((await call('partner',{cookie:m,body:{action:'end'}})).status,200);
  assert.equal((await call('documents',{view:'manager',cookie:manager})).status,401);
  env.NODE_ENV='production';assert.equal((await call('documents',{view:'partner',cookie:partner})).status,404);
});

test('bounded multipart authorizes the assigned actor before validating and rechecks the parent before storing',async t=>{
  const {call,login,bridge,cookie,events,validator}=setup(t);
  const parent=await login('partner'),partner=cookie(await bridge(parent));
  const send=(body,extra)=>call('documents',{cookie:partner,body,extra});
  assert.equal((await call('documents',{body:form()})).status,401);
  assert.equal((await send(form(),{'content-length':String(7*1024*1024)})).status,413);
  assert.equal((await send(form('passport_scan','OFFER-'+randomUUID()))).status,404);
  assert.equal(events.filter(([op])=>op==='validate').length,0);
  const dup=form();dup.append('kind','passport_scan');assert.equal((await send(dup)).status,400);
  const spoof=form();spoof.set('verified','true');assert.equal((await send(spoof)).status,400);
  const ordinary=form();ordinary.set('captureToken','unused');assert.equal((await send(ordinary)).status,400);
  const response=await send(form());assert.equal(response.status,200);assert.deepEqual(await response.json(),{task:{offerId}});
  assert.deepEqual(events.map(([op])=>op),['authorize','authorize','validate','upload']);
  validator.validateMedicalDocument=async()=>{throw new AccessError(422,'DOCUMENT_FILE_MALFORMED');};
  assert.equal((await send(form())).status,422);assert.deepEqual(events.at(-1),['validation_error','document_file_malformed']);
  validator.validateMedicalDocument=async(kind,bytes)=>{await call('partner',{cookie:parent,body:{action:'end'}});return {bytes};};
  assert.equal((await send(form())).status,401);
  assert.equal(events.filter(([op])=>op==='upload').length,1);
});

test('guided slot preserves whether an authorized upload came from gallery or camera; invalid capture never becomes gallery',async t=>{
  const {call,login,bridge,cookie,events}=setup(t);
  const partner=cookie(await bridge(await login('partner')));
  const send=body=>call('documents',{cookie:partner,body});
  const guided=()=>form('guided_camera_photo');
  assert.equal((await send(guided())).status,200);
  assert.equal(events.findLast(([action])=>action==='validate')[2],'gallery');
  assert.equal(events.at(-1)[5],null);
  const valid=guided();valid.set('captureToken','t'.repeat(43));assert.equal((await send(valid)).status,200);
  assert.equal(events.findLast(([action])=>action==='validate')[2],'camera');
  assert.equal(events.at(-1)[5],'t'.repeat(43));
  for(const token of ['', 'invalid', 'u'.repeat(43)]){
    const denied=guided();denied.set('captureToken',token);
    const response=await send(denied);assert.equal(response.status,409);
    assert.deepEqual(await response.json(),{error:'capture_expired'});
  }
  const duplicate=guided();duplicate.append('captureToken','t'.repeat(43));duplicate.append('captureToken','t'.repeat(43));
  assert.equal((await send(duplicate)).status,400);
  const extra=guided();extra.set('guidedSource','camera');assert.equal((await send(extra)).status,400);
  const foreign=form('guided_camera_photo','OFFER-'+randomUUID());
  assert.equal((await send(foreign)).status,404);
  assert.equal(events.filter(([action])=>action==='upload').length,2);
});

test('read tickets stay out of URLs, private contents are uncached and each operation requires its scoped role',async t=>{
  const {call,login,bridge,cookie,dir,events}=setup(t);
  const partner=cookie(await bridge(await login('partner')));
  const manager=cookie(await bridge(await login('manager'),storage.issueLocalDocumentReviewerInvite(dir)));
  const body={action:'access',role:'partner',offerId,kind:'passport_scan',revision:1,purpose:'own_submission',idempotencyKey:'fixture-access'};
  const send=(c,b)=>call('documents',{cookie:c,body:b});
  assert.equal((await send(partner,{...body,purpose:'document_review'})).status,403);
  assert.equal((await send(manager,{...body,role:'manager',purpose:'document_review'})).status,200);
  const ticket=await (await send(partner,body)).json();assert.deepEqual(ticket,{token:'synthetic',expiresAt:'fixture-expiry'});
  const read={action:'read',role:'partner',token:ticket.token};
  assert.equal((await call('documents',{cookie:partner,query:'?token=synthetic'})).status,400);
  assert.equal((await send(manager,read)).status,403);
  assert.equal((await send(partner,{...read,token:'expired'})).status,410);
  const result=await send(partner,read);assert.equal(result.status,200);
  assert.match(result.headers.get('cache-control'),/private, no-store/);assert.equal(result.headers.get('referrer-policy'),'no-referrer');
  assert.equal(result.headers.get('content-disposition'),'attachment');assert.match(result.headers.get('content-security-policy'),/sandbox/);
  assert.equal(result.headers.get('x-content-type-options'),'nosniff');assert.deepEqual([...new Uint8Array(await result.arrayBuffer())],[1,2,3]);
  const review={action:'review',offerId,kind:'passport_scan',revision:1,decision:'verify',reason:'fixture_checks_completed',idempotencyKey:'fixture-review'};
  assert.equal((await send(partner,review)).status,403);
  assert.equal((await send(manager,{...review,reason:'unknown'})).status,400);
  assert.equal((await send(manager,review)).status,200);
  assert.ok(events.at(-1)[1].permissions.includes('document_review'));
});

test('each browser actor shares the existing change budget and a different actor can still submit',async t=>{
  const {call,login,bridge,cookie}=setup(t);
  const a=cookie(await bridge(await login('partner'))), b=cookie(await bridge(await login('partner')));
  const submit=c=>call('documents',{cookie:c,body:form()});
  for (let i=0;i<59;i++) assert.equal((await submit(a)).status,200);
  const denied=await submit(a);assert.equal(denied.status,429);assert.equal(denied.headers.get('retry-after'),'60');
  assert.equal((await submit(b)).status,200);
});

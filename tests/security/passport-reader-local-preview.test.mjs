import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync, rmSync} from 'node:fs';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

// Local preview of the passport registration wizard (owner, 27 Nov 2026): under the Medical local-preview gate the
// upload ticket, the bytes, the extraction and the registration are served from a disposable SQLite file. These tests
// drive the store directly; the gate itself is the Medical one (medicalPreviewEnabled), tested in medical-foundation.

const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
class AccessError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
const isUuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const companies=['alislah','thawabet','srp','mahmuda','ayman'];
function load(path,stubs){
  const js=ts.transpileModule(read(path),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,process,Buffer,Uint8Array,Date,Intl,JSON,Number,String,Math,require(name){
    if(name.startsWith('node:'))return process.getBuiltinModule(name);
    assert.ok(Object.hasOwn(stubs,name),'Unexpected import '+name);return stubs[name];
  }});
  return exports;
}
const temp=mkdtempSync(join(tmpdir(),'pl-passport-local-'));
test.after(()=>rmSync(temp,{recursive:true,force:true}));
const registration=load('src/lib/passport-reader/registration-model.ts',{});
let previewOpen=true;
const local=load('src/lib/passport-reader/local-preview.ts',{
  'server-only':{},'@/lib/medical/customer-order-directory':{customerPreviewDirectory:()=>temp},
  '@/lib/medical/foundation':{medicalPreviewEnabled:host=>previewOpen&&host==='localhost:3000'},
  '@/lib/security/access':{AccessError},'@/lib/security/policy':{isUuid},'@/lib/companies/catalog':{isCompanyId:v=>companies.includes(v)},
  './registration-model':registration,
});
const store=()=>local.localPassportStore(join(temp,'passports.sqlite'));
const plain=value=>JSON.parse(JSON.stringify(value)); // values built inside the vm context
const png=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
const description=(kind,byteSize=png.byteLength,company='alislah')=>({company,kind,fileName:kind+'.png',mimeType:'image/png',byteSize});
const sampleInput={mobile:'01700000000',category:'FACTORY WORKER',rateType:'Normal',date:'2026-11-27',medical_fee:'0',staff:'MIRAJ',country:'Saudi Arabia'};

test('the gate is the Medical local-preview gate on the local host only',()=>{
  assert.equal(local.passportReaderLocalPreview('localhost:3000'),true);
  assert.equal(local.passportReaderLocalPreview('probashlink.com'),false);
  assert.equal(local.passportReaderLocalPreview(null),false);
  previewOpen=false;assert.equal(local.passportReaderLocalPreview('localhost:3000'),false);previewOpen=true;
});

test('a ticket names a same-origin upload URL; the bytes must match the reservation and are kept once',()=>{
  const s=store();
  const ticket=s.reserveUpload(description('passport'));
  assert.ok(isUuid(ticket.ref));assert.equal(ticket.storageMode,'local');assert.equal(ticket.uploadUrl,'/api/passport-reader/local-upload?ref='+ticket.ref);
  for(const bad of [description('passport',0),description('passport',6*1024*1024),{...description('passport'),mimeType:'text/plain'},{...description('passport'),company:'nowhere'},{...description('passport'),extra:1}])
    assert.throws(()=>s.reserveUpload(bad),e=>e.code==='INVALID_PASSPORT_UPLOAD',JSON.stringify(bad));
  assert.throws(()=>s.storeUpload(randomUUID(),png,'image/png'),e=>e.code==='PASSPORT_FILE_NOT_FOUND');
  assert.throws(()=>s.storeUpload(ticket.ref,png.slice(0,4),'image/png'),e=>e.code==='INVALID_PASSPORT_UPLOAD','size differs from the reservation');
  assert.throws(()=>s.storeUpload(ticket.ref,png,'image/jpeg'),e=>e.code==='INVALID_PASSPORT_UPLOAD','type differs from the reservation');
  assert.deepEqual(plain(s.storeUpload(ticket.ref,png,'image/png')),{ok:true,ref:ticket.ref});
  assert.deepEqual(plain(s.storeUpload(ticket.ref,png,'image/png')),{ok:true,ref:ticket.ref},'the same bytes again are fine');
  assert.throws(()=>s.storeUpload(ticket.ref,new Uint8Array([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]),'image/png'),e=>e.code==='PASSPORT_FILE_EXISTS');
});

test('extraction returns a readable sample passport for an uploaded passport file only',()=>{
  const s=store();
  const passport=s.reserveUpload(description('passport')),photo=s.reserveUpload(description('photo'));
  assert.throws(()=>s.extraction('alislah',passport.ref),e=>e.code==='PASSPORT_FILE_NOT_UPLOADED');
  s.storeUpload(passport.ref,png,'image/png');s.storeUpload(photo.ref,png,'image/png');
  assert.throws(()=>s.extraction('alislah',photo.ref),e=>e.code==='PASSPORT_FILE_DENIED');
  assert.throws(()=>s.extraction('srp',passport.ref),e=>e.code==='PASSPORT_FILE_DENIED');
  const result=s.extraction('alislah',passport.ref);
  assert.equal(result.status,'ready');assert.deepEqual(plain(result.reviewFields),[]);assert.deepEqual(plain(result.warnings),[]);assert.ok(isUuid(result.extractionId));
  assert.equal(result.provider,'local-fixture');
  const fields=registration.parsePassportRegistrationFields(result.fields);
  assert.match(fields.passportNo,/^LP[0-9]{7}$/);assert.equal(fields.lastName,'JATRI');
  assert.equal(s.extraction('alislah',passport.ref).fields.passportNo,fields.passportNo,'stable per file');
});

test('registration needs both uploaded files and valid details, replays by request id, and reports the AL ISLAH counter',()=>{
  const s=store();
  const passport=s.reserveUpload(description('passport')),photo=s.reserveUpload(description('photo'));
  s.storeUpload(passport.ref,png,'image/png');
  const fields=s.extraction('alislah',passport.ref).fields;
  const requestId=randomUUID();
  const body={company:'alislah',requestId,passportRef:passport.ref,photoRef:photo.ref,fields,input:sampleInput,medicalMode:'new'};
  assert.throws(()=>s.register(body),e=>e.code==='PASSPORT_FILE_NOT_UPLOADED','the photo is not uploaded yet');
  s.storeUpload(photo.ref,png,'image/png');
  assert.throws(()=>s.register({...body,fields:{...fields,passportNo:'x'}}),e=>e.code==='INVALID_PASSPORT_DETAILS');
  assert.throws(()=>s.register({...body,company:'srp',medicalMode:'new'}),e=>e.code==='INVALID_PASSPORT_REGISTRATION','medicalMode is AL ISLAH only');
  const saved=s.register(body);
  assert.equal(saved.status,'saved');assert.equal(saved.company,'alislah');assert.ok(Number.isInteger(saved.id)&&saved.id>0);
  assert.equal(saved.unique_id,'LOCAL-'+String(saved.id).padStart(4,'0'));assert.equal(saved.name,'NOMUNA JATRI');assert.equal(saved.medicalMode,'new');assert.equal(saved.localPreview,true);
  assert.deepEqual(plain(s.register(body)),plain(saved),'same request id, same answer');
  const quota=s.medicalEntryState();
  assert.equal(quota.company,'alislah');assert.equal(quota.limit,10);assert.equal(quota.canRegister,true);assert.match(quota.month,/^\d{4}-\d{2}$/);
  assert.deepEqual(plain(s.medicalEntryState(saved.id)),{company:'alislah',passportId:saved.id,medicalMode:'new'});
  const exempt=s.register({...body,requestId:randomUUID(),medicalMode:'already_completed'});
  assert.equal(exempt.medicalMode,'already_completed');
  assert.equal(s.medicalEntryState().used,quota.used+1);
  assert.equal(s.medicalEntryState(exempt.id).registeredMonth,quota.month);
});

test('Saudi Hub services are recorded with the hosted rules: one open order per service, replayable requests',()=>{
  const s=store();
  const order={role:null,agency:'alislah',requestId:randomUUID(),passportNo:'LP1234567',passportId:7,channel:'b2b',priceBookVersion:'saudi-hub-20261127',
    items:[{service:'medical',quantity:1,unitAmountMinor:2_000_000},{service:'mofa_attestation',quantity:2,unitAmountMinor:1_000_000}]};
  const first=s.recordServices(order);
  assert.equal(first.ok,true);assert.equal(first.localPreview,true);assert.deepEqual(plain(first.skipped),[]);
  assert.deepEqual(plain(first.items.map(i=>[i.service,i.cycle,i.quantity,i.amountMinor,i.status,i.channel,i.priceBookVersion])),[['medical',1,1,2_000_000,'requested','b2b','saudi-hub-20261127'],['mofa_attestation',1,2,2_000_000,'requested','b2b','saudi-hub-20261127']]);
  assert.deepEqual(plain(s.recordServices(order)),plain(first));
  assert.throws(()=>s.recordServices({...order,items:order.items.slice(0,1)}),e=>e.code==='REQUEST_CONFLICT');
  const again=s.recordServices({...order,requestId:randomUUID(),items:[{service:'medical',quantity:1,unitAmountMinor:2_000_000},{service:'takamol',quantity:1,unitAmountMinor:2_500_000}]});
  assert.deepEqual(plain(again.skipped),['medical']);assert.deepEqual(plain(again.items.map(i=>i.service)),['medical','takamol']);
  const listed=s.listServices('alislah','LP1234567');
  assert.equal(listed.total,3);assert.equal(s.listServices('srp',null).total,0);
});

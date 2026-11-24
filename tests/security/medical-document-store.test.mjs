import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {root,owner,manager,reviewer,fakeNow,key,fixture,files,uploadSlot,previewSlot,approveSlot} from './medical-document-store-fixtures.mjs';

const kinds=['passport_scan','passport_size_photo','guided_camera_photo'];
const rejects=code=>error=>error?.code===code;
function setup(name,config={}){
  const f=fixture(name,{...config,feeMinor:42500});
  const supplier=f.enroll('original-supplier'),unassigned=f.enroll('unassigned-supplier','Gazipur');
  const order=f.create();f.store.syncOrder(owner,order.id);
  const offer=f.store.partnerView(supplier.actor)[0];
  f.store.respond(supplier.actor,offer.offerId,'confirm','partner_confirmed',key());
  return {...f,supplier,unassigned,order,offerId:offer.offerId,actor:supplier.actor};
}

test('exact confirmed order, own partner and independent reviewer scopes; no protected data from other identities',()=>{
  const f=setup('document-ownership');
  const {documents:d,actor,offerId}=f;
  assert.equal(d.customerProgress(owner,f.order.id),'collecting');
  assert.deepEqual(d.partnerTasks(actor)[0].slots.map(s=>[s.kind,s.status,s.revision]),kinds.map(k=>[k,'missing',0]));
  assert.equal(d.partnerTasks(f.unassigned.actor).length,0);
  assert.throws(()=>d.authorizeUpload(f.unassigned.actor,offerId,'passport_scan'),rejects('not_found'));
  assert.throws(()=>d.reviewQueue(manager),rejects('forbidden'));
  assert.throws(()=>d.reviewQueue({...reviewer,sector:'other'}),rejects('forbidden'));
  assert.throws(()=>d.customerProgress({...owner,organization:'other'},f.order.id),rejects('not_found'));
  assert.throws(()=>d.customerProgress({...owner,subject:'other'},f.order.id),rejects('not_found'));
  uploadSlot(f,actor,offerId,'passport_scan');
  assert.equal(d.reviewQueue(reviewer)[0].slots[0].checks.width,640);
  assert.equal('checks' in d.partnerTasks(actor)[0].slots[0],false);
  assert.throws(()=>d.review(actor,offerId,'passport_scan',1,'verify','fixture_checks_completed',key()),rejects('forbidden'));
  assert.throws(()=>d.review({...reviewer,subject:actor.subject},offerId,'passport_scan',1,'verify','fixture_checks_completed',key()),rejects('forbidden'));
  assert.throws(()=>d.review(reviewer,offerId,'passport_scan',1,'verify','fixture_checks_completed',key()),rejects('invalid_transition'));
});

test('guided challenge binds exact actor, order and base revision; retry cannot duplicate the upload or reuse a consumed capture',()=>{
  const f=setup('capture');const d=f.documents,kind='guided_camera_photo';
  assert.throws(()=>d.upload(f.actor,f.offerId,kind,0,'',files[kind],key()),rejects('invalid_input'));
  const ticket=d.captureTicket(f.actor,f.offerId,key());
  f.advance(5);assert.throws(()=>d.upload(f.actor,f.offerId,kind,0,ticket.token,files[kind],key()),rejects('capture_expired'));
  const second=d.captureTicket(f.actor,f.offerId,key()).token;
  assert.throws(()=>d.upload(f.unassigned.actor,f.offerId,kind,0,second,files[kind],key()),rejects('not_found'));
  const request=key(),one=d.upload(f.actor,f.offerId,kind,0,second,files[kind],request);
  const retry=d.upload(f.actor,f.offerId,kind,0,second,files[kind],request);
  assert.deepEqual(retry,one);
  assert.throws(()=>d.upload(f.actor,f.offerId,kind,1,second,files.replacement,key()),rejects('capture_expired'));
  assert.equal(f.sql('SELECT count(*) n FROM md_revisions')[0].n,1);
  assert.equal(f.sql('SELECT count(*) n FROM ma_payables')[0].n,0);
});

test('quarantine and integrity checks block raw access and verification, with a verified synthetic replacement isolated to the affected slot',()=>{
  const f=setup('quarantine'),d=f.documents;
  assert.throws(()=>d.upload(f.actor,f.offerId,'passport_scan',0,null,{...files.passport_scan,sha256:'0'.repeat(64)},key()),rejects('invalid_input'));
  uploadSlot(f,f.actor,f.offerId,'passport_scan',0,{...files.passport_scan,disposition:'quarantined'});
  assert.equal(d.reviewQueue(reviewer)[0].slots[0].status,'quarantined');
  assert.throws(()=>d.issueRead(reviewer,f.offerId,'passport_scan',1,'document_review',key()),rejects('not_found'));
  assert.throws(()=>d.review(reviewer,f.offerId,'passport_scan',1,'verify','fixture_checks_completed',key()),rejects('invalid_transition'));
  d.review(reviewer,f.offerId,'passport_scan',1,'replace','wrong_page',key());
  uploadSlot(f,f.actor,f.offerId,'passport_size_photo');approveSlot(f,f.offerId,'passport_size_photo');
  assert.throws(()=>uploadSlot(f,f.actor,f.offerId,'passport_scan',1,files.passport_size_photo),rejects('conflict'));
  const next=uploadSlot(f,f.actor,f.offerId,'passport_scan',1,files.replacement);
  assert.deepEqual(next.slots.map(s=>s.status),['verification_pending','verified','missing']);
  assert.throws(()=>d.review(reviewer,f.offerId,'passport_scan',1,'verify','fixture_checks_completed',key()),rejects('revision_conflict'));
  approveSlot(f,f.offerId,'passport_scan',2);
  assert.equal(f.sql("SELECT count(*) n FROM md_revisions WHERE state='superseded'")[0].n,1);
  assert.ok(f.sql('SELECT bytes FROM md_revisions').every(row=>row.bytes.length>0));
  assert.equal(f.sql('SELECT count(*) n FROM ma_payables')[0].n,0);
});

test('private read tickets expire, are single use, and cannot cross actor, current revision or reassignment boundaries',()=>{
  const f=setup('private'),d=f.documents;const kind='passport_scan';
  uploadSlot(f,f.actor,f.offerId,kind);
  const token=()=>d.issueRead(f.actor,f.offerId,kind,1,'own_submission',key()).token;
  let access=token();
  assert.throws(()=>d.readPrivate(f.unassigned.actor,access),rejects('access_expired'));
  assert.deepEqual(Buffer.from(d.readPrivate(f.actor,access).bytes),files[kind].bytes);
  assert.throws(()=>d.readPrivate(f.actor,access),rejects('access_expired'));
  access=token();f.advance(1);assert.throws(()=>d.readPrivate(f.actor,access),rejects('access_expired'));
  access=token();uploadSlot(f,f.actor,f.offerId,kind,1,files.replacement);
  assert.throws(()=>d.readPrivate(f.actor,access),rejects('access_expired'));
  access=d.issueRead(f.actor,f.offerId,kind,2,'own_submission',key()).token;
  f.supplier.review('suspend');
  assert.throws(()=>d.readPrivate(f.actor,access),rejects('forbidden'));
  assert.throws(()=>d.authorizeUpload(f.actor,f.offerId,kind),rejects('forbidden'));
  f.store.tickLocalWorker();assert.equal(d.customerProgress(owner,f.order.id),'adjustment_review');
  assert.equal(d.partnerTasks(f.actor).length,0);
});

test('two real OS workers verifying the last current revision issue one task completion, one payable and idempotent events; reopening preserves history',async()=>{
  const f=setup('race-and-correction');const d=f.documents;
  const first=kinds.slice(0,2);
  for(const kind of first){uploadSlot(f,f.actor,f.offerId,kind);approveSlot(f,f.offerId,kind);}
  assert.equal(d.customerProgress(owner,f.order.id),'collecting');
  assert.equal(f.sql('SELECT count(*) n FROM ma_payables')[0].n,0);
  const last=kinds[2];uploadSlot(f,f.actor,f.offerId,last);
  previewSlot(f,f.offerId,last,1);
  const program="const s=require(process.argv[1]).createDocumentStore(process.argv[2],()=>Number(process.argv[3]));const a=JSON.parse(process.argv[4]);"+
    "s.review(a,process.argv[5],'guided_camera_photo',1,'verify','fixture_checks_completed',process.argv[6]);";
  await Promise.all(Array.from({length:2},()=>promisify(execFile)(process.execPath,['--no-warnings','-e',program,join(root,'medical/document-store.js'),f.path,
    String(fakeNow),JSON.stringify(reviewer),f.offerId,key()])));
  assert.equal(d.customerProgress(owner,f.order.id),'complete');
  const payable=f.sql('SELECT ref,data FROM ma_payables');assert.equal(payable.length,1);assert.equal(JSON.parse(payable[0].data).amountMinor,42500);
  assert.equal(f.sql("SELECT count(*) n FROM ma_outbox WHERE kind='document_collection_completed'")[0].n,1);
  assert.equal(f.sql("SELECT count(*) n FROM ma_outbox WHERE kind='partner_payable_eligibility'")[0].n,1);
  const corrected=d.review(reviewer,f.offerId,'passport_size_photo',1,'replace','face_not_visible',key());
  assert.equal(corrected.state,'adjustment_review');assert.equal(d.customerProgress(owner,f.order.id),'correction_required');
  assert.deepEqual(corrected.slots.map(s=>s.status),['verified','replacement_required','verified']);
  uploadSlot(f,f.actor,f.offerId,'passport_size_photo',1,files.replacement);approveSlot(f,f.offerId,'passport_size_photo',2);
  assert.equal(d.customerProgress(owner,f.order.id),'complete');assert.equal(f.sql('SELECT count(*) n FROM md_adjustment')[0].n,1);
  assert.deepEqual(f.sql('SELECT ref,data FROM ma_payables'),payable);
  assert.equal(f.sql("SELECT count(*) n FROM ma_outbox WHERE kind='partner_payable_eligibility'")[0].n,1);
});

test('bounded retry failures store safe reason codes and one escalation without storing failed bytes or losing other revisions',()=>{
  const f=setup('failures');const d=f.documents;
  for(let i=0;i<4;i++)d.recordUploadFailure(f.actor,f.offerId,'passport_scan',0,'document_file_invalid',key());
  const visible=d.partnerTasks(f.actor)[0].slots;
  assert.equal(visible[0].status,'replacement_required');assert.equal(visible[0].reason,'document_file_invalid');
  assert.equal(f.sql('SELECT count(*) n FROM md_revisions')[0].n,0);
  assert.equal(f.sql("SELECT count(*) n FROM ma_outbox WHERE kind='manager_escalation'")[0].n,1);
  uploadSlot(f,f.actor,f.offerId,'passport_scan');
  const row=d.partnerTasks(f.actor)[0].slots[0];assert.equal(row.status,'verification_pending');assert.equal(row.reason,null);
});

test('guided gallery photo and direct capture share one slot and require an independent current review',()=>{
  const f=setup('guide-gallery'), d=f.documents, kind='guided_camera_photo';
  const foreign=f.unassigned.actor;
  assert.throws(()=>d.upload(foreign,f.offerId,kind,0,null,files[kind],key()),rejects('not_found'));
  const retry=key(), pending=d.upload(f.actor,f.offerId,kind,0,null,files[kind],retry);
  assert.deepEqual(d.upload(f.actor,f.offerId,kind,0,null,files[kind],retry),pending);
  assert.equal(pending.slots[2].source,'gallery');
  assert.equal(pending.slots[2].status,'verification_pending');
  assert.equal(f.sql("SELECT count(*) n FROM md_tickets WHERE purpose='capture'")[0].n,0);
  assert.equal(f.sql('SELECT count(*) n FROM ma_payables')[0].n,0);
  const live=d.captureTicket(f.actor,f.offerId,key());
  const direct=d.upload(f.actor,f.offerId,kind,1,live.token,files.replacement,key());
  assert.equal(direct.slots[2].source,'guided_camera');
  assert.equal(direct.slots[2].revision,2);
  assert.equal(f.sql('SELECT count(*) n FROM md_revisions')[0].n,2);
  assert.throws(()=>d.review(reviewer,f.offerId,kind,1,'verify','fixture_checks_completed',key()),rejects('revision_conflict'));
  const current=d.upload(f.actor,f.offerId,kind,2,null,files[kind],key());
  assert.equal(current.slots[2].source,'gallery');
  for(const other of kinds.slice(0,2)){uploadSlot(f,f.actor,f.offerId,other);approveSlot(f,f.offerId,other);}
  assert.equal(f.sql('SELECT count(*) n FROM ma_payables')[0].n,0);
  approveSlot(f,f.offerId,kind,3);
  assert.equal(d.customerProgress(owner,f.order.id),'complete');
  assert.equal(f.sql('SELECT count(*) n FROM ma_payables')[0].n,1);
});

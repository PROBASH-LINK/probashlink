import assert from 'node:assert/strict';
import { createHash,randomBytes } from 'node:crypto';
import { mkdtempSync,rmSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { sealCapture } from '../../scripts/agency-recovery.mjs';
import { computeScopedControl, recordDigest, rehearseAgencyRecovery, verifyRecoveryPackage } from '../../scripts/agency-recovery-rehearse.mjs';

const sha=v=>createHash('sha256').update(v).digest('hex');
const src='qxuxaymcsrjpzjserwzd',dst='pkvklrqjievifymscozs',company='mahmuda',bytes=Buffer.from('PRIVATE SYNTHETIC FILE');
const names=['source','destination','cutover','accepted','rollback-source','recovered'];
const original='https://'+src+'.supabase.co/storage/v1/object/authenticated/docs/original/synthetic.pdf';
const remapped='https://'+dst+'.supabase.co/storage/v1/object/authenticated/privateproof/verified/synthetic.pdf';
const clone=x=>structuredClone(x);
function fixture() {
  const files=new Map(), key=randomBytes(32);
  const evidence=fields=>{
    const authority=Buffer.from('Synthetic independent registry / authorized trace '+JSON.stringify(fields));
    const authorityRecordSha256=sha(authority);files.set('authority/'+authorityRecordSha256,authority);
    const data=Buffer.from(JSON.stringify({...fields,authorityRecordSha256})),pin=sha(data);
    files.set('evidence/'+pin,data);return pin;
  };
  const boundaries=Object.fromEntries(['source','destination','cutover','accepted','rollbackSource','recovered'].map(n=>[n,sha(n)]));
  const plan={version:1,company,sourceProject:src,destinationProject:dst,currency:'BDT',scale:2,boundaries,admitted:[],delta:[],documentTranslations:[],controls:{},
    currencyEvidence:evidence({kind:'company_currency',company,currency:'BDT',scale:2})};
  const passport=(id,scan)=>({table:'passport_list',values:{id,status:'Active',amount:'20.50',paid:'1.10',due:'19.40',wallet_balance:null,passport_scan:scan,person_photo:null}});
  const receipt=(id,value)=>({table:'money_receipts',values:{id,passport_id:'1',amount:value,gross_amount:'1.02',charge_amount:'0.02',status:'Approved',attachment_url:null}});
  const sr=passport('1',original),tr=passport('1',remapped),existing=receipt('2','1.00'),adjusted=receipt('2','1.20'),newReceipt=receipt('3','0.10'),unrelated=passport('99',null);
  const obj=(ref,bucket,path)=>({referenceSha256:sha(ref),bucket,pathSha256:sha(path),size:bytes.length,sha256:sha(bytes),private:true});
  const sourceObject=obj(original,'docs','original/synthetic.pdf'),targetObject=obj(remapped,'privateproof','verified/synthetic.pdf');
  const snapshot=(name,project,records,object)=>({project,boundary:boundaries[name],records:clone(records),documents:[clone(object)]});
  const images={source:snapshot('source',src,[sr,existing],sourceObject),destination:snapshot('destination',dst,[tr],targetObject),
    cutover:snapshot('cutover',dst,[tr,existing],targetObject),accepted:snapshot('accepted',dst,[tr,adjusted,newReceipt],targetObject),
    'rollback-source':snapshot('rollbackSource',src,[sr,existing,unrelated],sourceObject),recovered:snapshot('recovered',src,[sr,adjusted,newReceipt,unrelated],sourceObject)};
  for(const row of [sr,existing]){
    const v={table:row.table,id:row.values.id,sha256:recordDigest(row)};
    v.evidence=evidence({kind:'verified_ownership',company,project:src,table:v.table,id:v.id,rowSha256:v.sha256,basis:'verified_organization_registry',organizationId:'00000000-0000-4000-8000-000000000001'});plan.admitted.push(v);
  }
  for(const [prior,next] of [[existing,adjusted],[null,newReceipt]]){
    const v={table:next.table,id:next.values.id,before:prior ? recordDigest(prior):null,after:recordDigest(next)};
    v.evidence=evidence({kind:'accepted_write',company,project:dst,...v,from:boundaries.cutover,to:boundaries.accepted});plan.delta.push(v);
  }
  plan.documentTranslations.push({source:original,destination:remapped,sha256:sha(bytes),evidence:evidence({
    kind:'document_binding',company,sourceProject:src,destinationProject:dst,sourceReference:sha(original),destinationReference:sha(remapped),sha256:sha(bytes)})});
  const columns=(spec)=>Object.entries(spec).map(([name,type])=>({name,type,notNull:name==='id'}));
  for(const [project,attr] of [[src,'sourceCatalog'],[dst,'destinationCatalog']]){
    const tables={passport_list:columns({id:'bigint',status:'text',amount:'numeric(14,2)',paid:'numeric(14,2)',due:'numeric(14,2)',wallet_balance:'numeric(14,2)',passport_scan:'text',person_photo:'text'}),
      money_receipts:columns({id:'bigint',passport_id:'bigint',status:'text',amount:'numeric(14,2)',gross_amount:'numeric(14,2)',charge_amount:'numeric(14,2)',attachment_url:'text'}),
      staff_commissions:columns({id:'bigint',passport_id:'bigint',status:'text',amount:'numeric(14,2)'})};
    const data=Buffer.from(JSON.stringify({company,project,schema:company,tables}));
    plan[attr]=sha(data);files.set('catalog/'+sha(data),data);
  }
  const recalc=()=>{for(const [n,s] of Object.entries(images)) plan.controls[n==='destination'?'target':n==='rollback-source'?'rollback':n]=computeScopedControl(s,plan).fingerprint;};
  recalc();
  for(const n of names) files.set('objects/'+n+'/'+sha(bytes),Buffer.from(bytes));
  function sealed() {
    for(const n of names) files.set(n+'.json',Buffer.from(JSON.stringify(images[n])));
    files.set('plan.json',Buffer.from(JSON.stringify(plan)));
    const manifest={project:src,snapshot:boundaries.source,entries:[...files].map(([path,b])=>({path,sha256:sha(b)}))};
    const bundle=sealCapture(manifest,files,key);
    return {manifest,bundle,key,run:()=>rehearseAgencyRecovery(bundle,manifest,key,recordDigest(manifest))};
  }
  return {plan,images,files,evidence,recalc,sealed};
}
test('actual byte remap, verified parent, previous identical row, retries and reverse payment delta retain unrelated rows',()=>{
  const f=fixture();const result=f.sealed().run();
  assert.deepEqual([result.admitted,result.copied,result.alreadyIdentical,result.acceptedDelta],[2,1,1,2]);
  assert.equal(result.cutover.records,2);assert.equal(result.restored.records,4);assert.equal(result.restored.documents,1);
  const amount=result.restored.financial.find(row=>row[0]==='money_receipts' && row[3]==='amount');
  assert.deepEqual(amount,['money_receipts','Approved','BDT','amount',2,2,'130']);
  assert.equal(result.hostedWrites,0);
});
test('independent byte loss or content drift blocks; matching length and source bytes alone cannot pass',()=>{
  for(const n of names) {
    let f=fixture();f.files.delete('objects/'+n+'/'+sha(bytes));assert.throws(f.sealed().run,/DOCUMENT_BYTES_MISMATCH/);
    f=fixture();f.files.set('objects/'+n+'/'+sha(bytes),Buffer.alloc(bytes.length));assert.throws(f.sealed().run,/DOCUMENT_BYTES_MISMATCH/);
  }
});
test('refuses destination collisions, incomplete deltas, stale reversals and unconfirmed record owners',()=>{
  let f=fixture();f.images.destination.records[0].values.due='1.00';f.recalc();assert.throws(f.sealed().run,/EXISTING_DESTINATION_CONFLICT/);
  f=fixture();f.plan.delta.pop();assert.throws(f.sealed().run,/INCOMPLETE_ACCEPTED_DELTA/);
  f=fixture();f.images['rollback-source'].records[1].values.amount='2.99';f.recalc();assert.throws(f.sealed().run,/CONCURRENT_OR_STALE_DELTA/);
  f=fixture();f.plan.admitted[0].evidence=f.plan.admitted[1].evidence; assert.throws(f.sealed().run,/EVIDENCE_SCOPE_MISMATCH/);
  f=fixture();const e=JSON.parse(f.files.get('evidence/'+f.plan.admitted[0].evidence));f.files.delete('authority/'+e.authorityRecordSha256);assert.throws(f.sealed().run,/INDEPENDENT_AUTHORITY_REQUIRED/);
});
test('requires the registered projects, accounted file links, private destination, precise decimal, and independently observed control totals',()=>{
  let f=fixture();f.plan.destinationProject=src;assert.throws(f.sealed().run,/UNVERIFIED_COMPANY/);
  f=fixture();f.plan.documentTranslations=[];assert.throws(f.sealed().run,/DOCUMENT_REMAP_REQUIRED/);
  f=fixture();f.images.cutover.documents[0].private=false;assert.throws(f.sealed().run,/DESTINATION_BUCKET_IS_PUBLIC/);
  f=fixture();f.images.source.records[1].values.amount=1;assert.throws(f.sealed().run,/EXACT_DECIMAL/);
  f=fixture();f.images.source.records[1].values.amount='1.001';assert.throws(f.sealed().run,/CURRENCY_PRECISION/);
  f=fixture();f.images.source.records[1].values.passport_id='999';assert.throws(f.sealed().run,/MISSING_PASSPORT_PARENT/);
  f=fixture();f.images.accepted.records[1].values.amount='1.33';assert.throws(f.sealed().run,/INDEPENDENT_SNAPSHOT_CONTROL_MISMATCH/);
});
test('offline executable authenticates the external manifest and emits only aggregate figures',()=>{
  const {manifest,bundle,key}=fixture().sealed(),dir=mkdtempSync(join(tmpdir(),'agency-recovery-fixture-'));
  try{
    const m=join(dir,'manifest.json'),b=join(dir,'encrypted.bin'),raw=Buffer.from(JSON.stringify(manifest));
    writeFileSync(m,raw);writeFileSync(b,bundle);
    const exe=fileURLToPath(new URL('../../scripts/agency-recovery-rehearse.mjs',import.meta.url));
    const run=(pin,data)=>spawnSync(process.execPath,[exe,m,b,pin],{input:data,encoding:'utf8'});
    const success=run(sha(raw),key);assert.equal(success.status,0,success.stderr);
    const summary=JSON.parse(success.stdout);assert.equal(summary.hostedWrites,0);assert.equal(summary.restoredObjects,1);assert.deepEqual(summary.postgres.map(s=>s.restoredRecords),[2,2,4]);
    assert.doesNotMatch(success.stdout,/privateproof|synthetic|Approved|"financial"|supabase.co/);
    assert.notEqual(run(sha('wrong'),key).status,0);assert.notEqual(run(sha(raw),randomBytes(32)).status,0);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('single AL source-only pilot restores one owned parent and approved receipt plus every referenced byte without a hosted clone',async()=>{
  const f=fixture(),p=f.plan;
  Object.assign(p,{mode:'source_only_recovery',company:'alislah',destinationProject:src});
  p.boundaries.restored=sha('independent isolated restore');p.currencyEvidence=f.evidence({kind:'company_currency',company:'alislah',currency:'BDT',scale:2});
  for(const item of p.admitted) item.evidence=f.evidence({kind:'verified_ownership',company:'alislah',project:src,
    table:item.table,id:item.id,rowSha256:item.sha256,basis:'verified_organization_registry',organizationId:'ceac8c67-f7a0-4e80-8c0f-75cb9d68df05'});
  const m=JSON.parse(f.files.get('catalog/'+p.sourceCatalog));m.company='alislah';m.schema='public';
  const col=Buffer.from(JSON.stringify(m));p.sourceCatalog=sha(col);f.files.set('catalog/'+p.sourceCatalog,col);
  f.images.source.documents[0].private=false; // Historical source ACL is observed, never promoted to destination access.
  p.controls.source=computeScopedControl(f.images.source,p).fingerprint;
  const recovered=clone(f.images.source);recovered.boundary=p.boundaries.restored;
  f.files.set('restored-source.json',Buffer.from(JSON.stringify(recovered)));
  f.files.set('objects/restored-source/'+sha(bytes),Buffer.from(bytes));
  let signed=f.sealed();const result=await verifyRecoveryPackage(signed.bundle,signed.manifest,signed.key,recordDigest(signed.manifest));
  assert.equal(result.mode,'offline_source_pilot');assert.equal(result.postgres[0].restoredRecords,2);
  f.files.delete('objects/restored-source/'+sha(bytes));signed=f.sealed();
  await assert.rejects(verifyRecoveryPackage(signed.bundle,signed.manifest,signed.key,recordDigest(signed.manifest)),/DOCUMENT_BYTES_MISMATCH/);
});

test('historical AL receipt gateway and verified private proof survive a source-only restore', async () => {
  for (const kind of ['gateway', 'proof']) {
    const f = fixture(), p = f.plan, source = f.images.source;
    const proofId = '00000000-0000-4000-8000-000000000010';
    const actorId = '00000000-0000-4000-8000-000000000020';
    const organization = 'ceac8c67-f7a0-4e80-8c0f-75cb9d68df05';
    const path = kind === 'gateway' ? 'synthetic receipt.pdf' : ['alislah', actorId, proofId].join('/');
    const ref = kind === 'gateway' ? 'https://probashlink.com/api/legacy-documents?bucket=receipts&name=synthetic+receipt.pdf' :
      '/api/receipt-accounts/proofs/' + proofId;
    Object.assign(p, {mode:'source_only_recovery', company:'alislah', destinationProject:src});
    p.boundaries.restored = sha('independent restored file image');
    p.currencyEvidence = f.evidence({kind:'company_currency',company:p.company,currency:p.currency,scale:p.scale});
    source.records[0].values.passport_scan = null;
    source.records[1].values.attachment_url = ref;
    const object = source.documents[0];
    Object.assign(object, {referenceSha256:sha(ref), pathSha256:sha(path), private:kind==='proof',
      bucket:kind==='proof'?'receipt-transfer-proofs':'receipts'});
    if (kind === 'proof') {
      const proof = {project:src, relation:'receipt_accounts_private.proofs', id:proofId, actor_id:actorId,
        organization_id:organization, purpose:'receipt', receipt_id:'2', passport_id:'1', path, verified_at:'2026-01-01T00:00:00Z',
        sha256:sha(bytes), byte_size:bytes.length};
      const authority = Buffer.from(JSON.stringify(proof));
      object.receiptProof = proof;
      object.proofAuthoritySha256 = sha(authority);
      f.files.set('authority/' + object.proofAuthoritySha256, authority);
    }
    p.admitted = source.records.map(row => {
      const table=row.table, id=row.values.id, sha256=recordDigest(row);
      return {table,id,sha256,evidence:f.evidence({kind:'verified_ownership',company:p.company,project:src,table,id,
        rowSha256:sha256,basis:'verified_organization_registry',organizationId:organization})};
    });
    const catalog = JSON.parse(f.files.get('catalog/' + p.sourceCatalog));
    Object.assign(catalog, {company:p.company,schema:'public'});
    const encoded = Buffer.from(JSON.stringify(catalog));
    p.sourceCatalog = sha(encoded);
    f.files.set('catalog/' + p.sourceCatalog, encoded);
    p.controls.source = computeScopedControl(source,p).fingerprint;
    f.files.set('restored-source.json', Buffer.from(JSON.stringify({...source,boundary:p.boundaries.restored})));
    f.files.set('objects/restored-source/'+sha(bytes), Buffer.from(bytes));
    const run = () => { const s=f.sealed(); return verifyRecoveryPackage(s.bundle,s.manifest,s.key,recordDigest(s.manifest)); };
    const result = await run();
    assert.equal(result.postgres[0].restoredRecords,2);
    assert.equal(result.restored.documents,1);
    if (kind === 'proof') {
      for (const [key,value] of Object.entries({organization_id:actorId,receipt_id:'8',passport_id:'9',path:'wrong',
        sha256:sha('other'),byte_size:0,purpose:'transfer',verified_at:null,project:dst})) {
        const wrong = clone(source);
        wrong.documents[0].receiptProof[key] = value;
        assert.throws(() => computeScopedControl(wrong,p),/RECEIPT_PROOF_BINDING_MISMATCH/);
      }
      f.files.delete('authority/'+object.proofAuthoritySha256);
      await assert.rejects(run(),/RECEIPT_PROOF_AUTHORITY_MISMATCH/);
    } else {
      for (const invalid of [ref+'&bucket=receipts',ref+'#fragment',ref.replace('synthetic+','%252e%252e%252f'),
        ref.replace('synthetic+','..%2F'),ref.replace('probashlink.com','example.invalid')]) {
        const wrong = clone(source);
        wrong.records[1].values.attachment_url=invalid;
        wrong.documents[0].referenceSha256=sha(invalid);
        assert.throws(() => computeScopedControl(wrong,p),/DOCUMENT|RECEIPT/);
      }
      assert.throws(() => computeScopedControl(source,{...p,company:'ayman'}),/RECEIPT_SCOPE_MISMATCH/);
    }
  }
});

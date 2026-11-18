// Offline, bounded recovery rehearsal. The executable never opens a hosted database or file URL.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { restoreCapture } from './agency-recovery.mjs';

const projects = {
  alislah: 'qxuxaymcsrjpzjserwzd', srp: 'ubeopzisaiymwguqchvm', thawabet: 'yuiwevtkskpnadgxshoz',
  mahmuda: 'pkvklrqjievifymscozs', ayman: 'xwrkcgiqbeksczvwqgux',
};
const money = {
  passport_list: ['amount', 'paid', 'due', 'wallet_balance'],
  money_receipts: ['amount', 'gross_amount', 'charge_amount'],
  staff_commissions: ['amount'],
};
const mandatoryDocs = { passport_list: ['passport_scan', 'person_photo'], money_receipts: ['attachment_url'], staff_commissions: [] };
const extraDocs = {passport_list:['visa_pdf'],money_receipts:['attachment'],staff_commissions:[]};
const extraMoney = {passport_list:['medical_fee','manpower_fee','bmet_cost_actual','takamol_cost_actual','medical_cost_actual','takamol_fee'],money_receipts:[],staff_commissions:[]};
const docFields = (table,values) => [...mandatoryDocs[table], ...extraDocs[table].filter(field=>Object.hasOwn(values,field))];
const sha = value => createHash('sha256').update(value).digest('hex');
const digest = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const alOrganization = 'ceac8c67-f7a0-4e80-8c0f-75cb9d68df05';
const receiptProofPrefix = '/api/receipt-accounts/proofs/';
const legacyReceipts = 'https://probashlink.com/api/legacy-documents?bucket=receipts&name=';
function requireFact(condition, code) { if (!condition) throw Error(code); }

function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, ordered(value[k])]));
  requireFact(typeof value !== 'number' || Number.isSafeInteger(value), 'UNSAFE_JSON_NUMBER');
  return value;
}
export const recordDigest = value => sha(JSON.stringify(ordered(value)));
const idKey = (table, id) => {
  requireFact(Object.hasOwn(money, table) && typeof id === 'string' && /^[1-9][0-9]*$/.test(id), 'INVALID_RECORD_KEY');
  return table + '/' + id;
};
function decimalMinor(value, scale) {
  requireFact(typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value), 'EXACT_DECIMAL_STRING_REQUIRED');
  const [whole, raw = ''] = value.replace(/^-/, '').split('.');
  const fraction = raw.replace(/0+$/, '');
  requireFact(fraction.length <= scale, 'CURRENCY_PRECISION_MISMATCH');
  return BigInt(whole + fraction.padEnd(scale, '0')) * (value.startsWith('-') ? -1n : 1n);
}
function readJson(files, name) {
  const bytes = files.get(name);
  requireFact(bytes, 'CAPTURE_PART_MISSING');
  try { return JSON.parse(bytes.toString('utf8')); } catch { throw Error('CAPTURE_PART_INVALID'); }
}
function loadSnapshot(files, label, expectedRef, boundary) {
  const snapshot = readJson(files, label + '.json');
  requireFact(digest(boundary) && snapshot.project === expectedRef && snapshot.boundary === boundary &&
    Array.isArray(snapshot.records) && Array.isArray(snapshot.documents), 'SNAPSHOT_BOUNDARY_MISMATCH');
  const rows = new Map(), documents = new Map();
  for (const record of snapshot.records) {
    const key = idKey(record.table, record.values.id);
    requireFact(!rows.has(key), 'DUPLICATE_RECORD_KEY');
    rows.set(key, record);
  }
  for (const object of snapshot.documents) {
    requireFact(digest(object.referenceSha256) && digest(object.pathSha256) && digest(object.sha256) &&
      typeof object.bucket === 'string' && /^[A-Za-z0-9_-]+$/.test(object.bucket) &&
      Number.isSafeInteger(object.size) && object.size >= 0, 'INVALID_DOCUMENT_EVIDENCE');
    const bytes = files.get('objects/' + label + '/' + object.sha256);
    requireFact(bytes && bytes.length === object.size && sha(bytes) === object.sha256, 'DOCUMENT_BYTES_MISMATCH');
    if (object.receiptProof || object.proofAuthoritySha256) {
      const pin = object.proofAuthoritySha256;
      const authority = files.get('authority/' + pin);
      requireFact(digest(pin) && authority && sha(authority) === pin &&
        object.receiptProof && recordDigest(readJson(files, 'authority/' + pin)) === recordDigest(object.receiptProof),
        'RECEIPT_PROOF_AUTHORITY_MISMATCH');
    }
    requireFact(!documents.has(object.referenceSha256), 'DUPLICATE_DOCUMENT_REFERENCE');
    documents.set(object.referenceSha256, object);
  }
  return { project:expectedRef, requirePrivate:!['source','rollback-source','restored-source'].includes(label), rows, documents };
}
function assertion(files, pin, expected) {
  requireFact(digest(pin), 'MISSING_EVIDENCE_PIN');
  const bytes = files.get('evidence/' + pin);
  requireFact(bytes && sha(bytes) === pin, 'EVIDENCE_DIGEST_MISMATCH');
  const p = readJson(files, 'evidence/' + pin);
  for (const [key, value] of Object.entries(expected)) requireFact(p[key] === value, 'EVIDENCE_SCOPE_MISMATCH');
  const authority = files.get('authority/' + p.authorityRecordSha256);
  requireFact(digest(p.authorityRecordSha256) && authority && sha(authority) === p.authorityRecordSha256, 'INDEPENDENT_AUTHORITY_REQUIRED');
  if (p.kind === 'verified_ownership') requireFact(
    ['verified_organization_registry', 'verified_agency_and_staff_assignment'].includes(p.basis) &&
    typeof p.organizationId === 'string' && /^[0-9a-f-]{36}$/.test(p.organizationId), 'UNRESOLVED_OWNERSHIP');

}
function compareDocument(object, rawReference, project, company, record, field) {
  requireFact(typeof rawReference === 'string' && !rawReference.includes('\\') && !/[\x00-\x1f]/.test(rawReference), 'INVALID_DOCUMENT_REFERENCE');
  let path;
  if (rawReference.startsWith(receiptProofPrefix) || rawReference.startsWith(legacyReceipts)) {
    requireFact(project === projects.alislah && company === 'alislah' &&
      record.table === 'money_receipts' && field === 'attachment_url', 'RECEIPT_SCOPE_MISMATCH');
    if (rawReference.startsWith(receiptProofPrefix)) {
      const proofId = rawReference.slice(receiptProofPrefix.length);
      const proof = object.receiptProof;
      requireFact(uuid.test(proofId) && digest(object.proofAuthoritySha256) && proof &&
        proof.project === project && proof.relation === 'receipt_accounts_private.proofs' &&
        proof.id === proofId && proof.purpose === 'receipt' && proof.organization_id === alOrganization &&
        proof.receipt_id === record.values.id && proof.passport_id === record.values.passport_id &&
        uuid.test(proof.actor_id) && proof.path === ['alislah', proof.actor_id, proofId].join('/') &&
        typeof proof.verified_at === 'string' && Number.isFinite(Date.parse(proof.verified_at)) &&
        object.private === true && object.bucket === 'receipt-transfer-proofs' &&
        proof.sha256 === object.sha256 && proof.byte_size === object.size && object.size > 0,
        'RECEIPT_PROOF_BINDING_MISMATCH');
      path = proof.path.split('/');
    } else {
      const encoded = rawReference.slice(legacyReceipts.length);
      requireFact(object.bucket === 'receipts' && /^(?:[A-Za-z0-9_.~+-]|%[A-Fa-f0-9]{2})+$/.test(encoded),
        'INVALID_RECEIPT_GATEWAY_REFERENCE');
      let name;
      try { name = decodeURIComponent(encoded.replaceAll('+', ' ')); }
      catch { throw Error('INVALID_RECEIPT_GATEWAY_REFERENCE'); }
      requireFact(name.length <= 1024 && !/[%\x7f]/.test(name), 'INVALID_RECEIPT_GATEWAY_REFERENCE');
      path = name.split('/');
    }
  } else if (rawReference.startsWith('https://')) {
    let url;
    try { url = new URL(rawReference); } catch { throw Error('UNRESOLVED_DOCUMENT_REFERENCE'); }
    requireFact(url.origin === 'https://' + project + '.supabase.co' &&
      rawReference === url.origin + url.pathname, 'UNVERIFIED_DOCUMENT_ORIGIN');
    const match = /^\/storage\/v1\/object\/(?:authenticated|public)\/([^/]+)\/(.+)$/.exec(url.pathname);
    requireFact(match && match[1] === object.bucket, 'DOCUMENT_BUCKET_MISMATCH');
    try { path = match[2].split('/').map(decodeURIComponent); } catch { throw Error('INVALID_DOCUMENT_PATH'); }
  } else {
    // Existing storage://bucket/key and bucket/key locators are relative to the independently pinned snapshot project.
    const raw = rawReference.startsWith('storage://') ? rawReference.slice('storage://'.length) : rawReference;
    requireFact(!raw.includes('://') && !raw.includes('?') && !raw.includes('#') &&
      raw.startsWith(object.bucket + '/'), 'DOCUMENT_BUCKET_MISMATCH');
    path = raw.slice(object.bucket.length + 1).split('/');
  }
  const parts=path;
  requireFact(parts.every(p => p && p !== '.' && p !== '..' && !/[\\/\x00-\x1f]/.test(p)) &&
    sha(parts.join('/')) === object.pathSha256, 'DOCUMENT_PATH_MISMATCH');
}
function controls(state, plan) {
  const amounts = new Map(), usedDocuments = new Set();
  requireFact([plan.sourceProject,plan.destinationProject].includes(state.project), 'UNKNOWN_SNAPSHOT_PROJECT');
  for (const record of state.rows.values()) {
    const { table, values } = record;
    if (table !== 'passport_list') requireFact(state.rows.has(idKey('passport_list', values.passport_id)), 'MISSING_PASSPORT_PARENT');
    const status = values.status;
    requireFact(status === null || typeof status === 'string', 'STATUS_MISSING');
    for (const field of [...money[table],...extraMoney[table].filter(name=>Object.hasOwn(values,name))]) {
      requireFact(Object.hasOwn(values, field), 'MISSING_FINANCIAL_FIELD');
      const key = JSON.stringify([table, status, plan.currency, field]);
      const t = amounts.get(key) ?? { count: 0, nonnull: 0, total: 0n };
      if (values[field] !== null) { t.total += decimalMinor(values[field], plan.scale); t.nonnull++; }
      t.count++; amounts.set(key, t);
    }
    for (const field of docFields(table,values)) {
      requireFact(Object.hasOwn(values, field), 'MISSING_DOCUMENT_FIELD');
      const reference = values[field];
      if (reference === null || reference === '') continue;
      const key = sha(reference), object = state.documents.get(key);
      requireFact(object, 'UNRESOLVED_DOCUMENT_REFERENCE');
      compareDocument(object, reference, state.project, plan.company, record, field);
      requireFact(typeof object.private === 'boolean', 'BUCKET_PRIVACY_UNKNOWN');
      if (state.requirePrivate) requireFact(object.private, 'DESTINATION_BUCKET_IS_PUBLIC');
      usedDocuments.add(key);
    }
  }
  requireFact(usedDocuments.size === state.documents.size, 'UNREFERENCED_DOCUMENT_IN_SCOPED_CAPTURE');
  const financial = [...amounts].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, a]) => [...JSON.parse(key), a.count, a.nonnull, a.total.toString()]);
  const rowKeys = [...state.rows].map(([key, row]) => [key, recordDigest(row)]).sort();
  const objectKeys = [...state.documents].map(([key, file]) => [key, recordDigest(file)]).sort();
  return { records: rowKeys.length, documents: objectKeys.length, financial, fingerprint: recordDigest({rowKeys, objectKeys, financial}) };
}
function rowHash(state, key) { return state.rows.has(key) ? recordDigest(state.rows.get(key)) : null; }
function projectDocuments(state, ...sources) {
  const merged = new Map();
  for (const {table, values} of state.rows.values()) {
    for (const field of docFields(table,values)) {
      if (values[field] === null || values[field] === '') continue;
      const key = sha(values[field]);
      const candidates = sources.map(s => s.documents.get(key)).filter(Boolean);
      requireFact(candidates.length && candidates.every(c => recordDigest(c) === recordDigest(candidates[0])), 'DOCUMENT_REVISION_CONFLICT');
      merged.set(key, candidates[0]);
    }
  }
  state.documents = merged;
}
function applyDelta(target, accepted, delta) {
  const copy = { project:target.project, requirePrivate:true, rows: new Map(target.rows), documents: new Map() };
  for (const item of delta) {
    const key = idKey(item.table, item.id), actual = rowHash(copy, key);
    if (actual === item.after) continue;
    requireFact(actual === item.before, 'CONCURRENT_OR_STALE_DELTA');
    copy.rows.set(key, accepted.rows.get(key));
  }
  projectDocuments(copy, target, accepted);
  return copy;
}

function documentTranslations(plan, files, sourceStates, destinationStates) {
  const toSource = new Map(), toDestination = new Map();
  for (const link of plan.documentTranslations) {
    requireFact(link.source !== link.destination && typeof link.source === 'string' && typeof link.destination === 'string' &&
      !toSource.has(link.destination) && !toDestination.has(link.source), 'AMBIGUOUS_DOCUMENT_MAPPING');
    const sourceKey = sha(link.source), destKey = sha(link.destination);
    const source = sourceStates.map(s=>s.documents.get(sourceKey)).filter(Boolean);
    const destination = destinationStates.map(s=>s.documents.get(destKey)).filter(Boolean);
    requireFact(source.length && destination.length && digest(link.sha256) &&
      [...source,...destination].every(o=>o.sha256===link.sha256 && o.size===source[0].size), 'UNVERIFIED_RESTORED_BYTES');
    // controls() has resolved every object in all six images against its consuming row and project.
    requireFact(destination.every(o => o.private), 'DESTINATION_BUCKET_IS_PUBLIC');
    assertion(files,link.evidence,{kind:'document_binding',company:plan.company,sourceProject:plan.sourceProject,
      destinationProject:plan.destinationProject,sourceReference:sourceKey,destinationReference:destKey,sha256:link.sha256});
    toSource.set(link.destination,link.source);toDestination.set(link.source,link.destination);
  }
  return {toSource,toDestination};
}
function translate(row, map, plan) {
  const image = structuredClone(row);
  for (const field of docFields(row.table,row.values)) {
    const current = row.values[field];
    if (current === null || current === '') continue;
    if (map.has(current)) image.values[field] = map.get(current);
    else requireFact(plan.sourceProject === plan.destinationProject, 'DOCUMENT_REMAP_REQUIRED');
  }
  return image;
}

export function rehearseAgencyRecovery(bundle, manifest, key, trustedManifestSha256) {
  requireFact(digest(trustedManifestSha256) && recordDigest(manifest) === trustedManifestSha256, 'EXTERNAL_MANIFEST_PIN_MISMATCH');
  const files = restoreCapture(bundle, manifest, key);
  const plan = readJson(files, 'plan.json');
  requireFact(plan.version === 1 && Object.hasOwn(projects, plan.company) && plan.sourceProject === projects.alislah &&
    plan.destinationProject === projects[plan.company] && manifest.project === plan.sourceProject &&
    manifest.snapshot === plan.boundaries.source && /^[A-Z]{3}$/.test(plan.currency) &&
    Number.isInteger(plan.scale) && plan.scale >= 0 && plan.scale <= 6, 'UNVERIFIED_COMPANY_OR_CURRENCY');
  requireFact(Array.isArray(plan.admitted) && plan.admitted.length > 0 && Array.isArray(plan.delta) &&
    Array.isArray(plan.documentTranslations) && new Set(Object.values(plan.boundaries)).size===6, 'NO_DISTINCT_REVIEWED_RECOVERY_SCOPE');
  assertion(files, plan.currencyEvidence, { kind: 'company_currency', company: plan.company, currency: plan.currency, scale: plan.scale });
  const source = loadSnapshot(files,'source',plan.sourceProject,plan.boundaries.source);
  const target = loadSnapshot(files,'destination',plan.destinationProject,plan.boundaries.destination);
  const accepted = loadSnapshot(files,'accepted',plan.destinationProject,plan.boundaries.accepted);
  const rollback = loadSnapshot(files,'rollback-source',plan.sourceProject,plan.boundaries.rollbackSource);
  const observedCutover = loadSnapshot(files,'cutover',plan.destinationProject,plan.boundaries.cutover);
  const observedRecovery = loadSnapshot(files,'recovered',plan.sourceProject,plan.boundaries.recovered);
  for (const [name, state] of Object.entries({source,target,accepted,rollback,cutover:observedCutover,recovered:observedRecovery})) {
    requireFact(controls(state,plan).fingerprint === plan.controls[name], 'INDEPENDENT_SNAPSHOT_CONTROL_MISMATCH');
  }
  const {toSource,toDestination} = documentTranslations(plan,files,[source,rollback,observedRecovery],[target,accepted,observedCutover]);
  const admitted = new Set(), changed = new Set(), transfer = {project:plan.destinationProject,requirePrivate:true,rows:new Map(target.rows), documents:new Map()};
  let identical = 0;
  for (const item of plan.admitted) {
    const key = idKey(item.table,item.id);
    requireFact(!admitted.has(key) && digest(item.sha256) && rowHash(source,key) === item.sha256, 'STALE_OR_DUPLICATE_ADMISSION');
    assertion(files,item.evidence,{kind:'verified_ownership',company:plan.company,project:plan.sourceProject,table:item.table,id:item.id,rowSha256:item.sha256});
    const translated = translate(source.rows.get(key),toDestination,plan);
    const existing = rowHash(target,key);
    requireFact(existing === null || existing === recordDigest(translated),'EXISTING_DESTINATION_CONFLICT');
    if (existing !== null) identical++;
    transfer.rows.set(key,translated); admitted.add(key);
  }
  projectDocuments(transfer,target,observedCutover);
  const cutover = controls(transfer,plan);
  requireFact(cutover.fingerprint === plan.controls.cutover, 'CUTOVER_RECONCILIATION_MISMATCH');
  for (const item of plan.delta) {
    const key = idKey(item.table,item.id);
    requireFact(!changed.has(key) && (item.before === null || digest(item.before)) &&
      digest(item.after) && item.after !== item.before && rowHash(transfer,key) === item.before &&
      rowHash(accepted,key) === item.after, 'INVALID_OR_STALE_DELTA');
    assertion(files,item.evidence,{kind:'accepted_write',company:plan.company,project:plan.destinationProject,
      table:item.table,id:item.id,before:item.before,after:item.after,from:plan.boundaries.cutover,to:plan.boundaries.accepted});
    changed.add(key);
  }
  const forwarded = applyDelta(transfer,accepted,plan.delta);
  const expected = controls(accepted,plan).fingerprint;
  requireFact(controls(forwarded,plan).fingerprint === expected &&
    controls(applyDelta(forwarded,accepted,plan.delta),plan).fingerprint === expected, 'INCOMPLETE_ACCEPTED_DELTA');
  // Compare and merge on a copy of a freshly observed rollback-side snapshot. Keep all unrelated rows.
  const reverseAccepted = {project:plan.sourceProject,requirePrivate:true,rows:new Map(),documents:observedRecovery.documents};
  for (const [key,row] of accepted.rows) reverseAccepted.rows.set(key,translate(row,toSource,plan));
  const reverseDelta = plan.delta.map(item => {
    const key = idKey(item.table,item.id), prior = transfer.rows.get(key);
    return {...item,before:prior ? recordDigest(translate(prior,toSource,plan)) : null,after:rowHash(reverseAccepted,key)};
  });
  const recovered = applyDelta(rollback,reverseAccepted,reverseDelta);
  for (const [key,row] of reverseAccepted.rows) requireFact(rowHash(recovered,key)===recordDigest(row),'ROLLBACK_MISSING_ACCEPTED_RECORD');
  const restored = controls(recovered,plan);
  requireFact(restored.fingerprint === plan.controls.recovered &&
    controls(applyDelta(recovered,reverseAccepted,reverseDelta),plan).fingerprint === restored.fingerprint, 'ROLLBACK_RECONCILIATION_MISMATCH');
  return {mode:'offline_rehearsal',company:plan.company,sourceRecords:source.rows.size,admitted:admitted.size,alreadyIdentical:identical,
    copied:admitted.size-identical,acceptedDelta:changed.size,cutover,restored,hostedWrites:0};
}

// Allows the independent capture operator to build control digests from a protected local export.
export function computeScopedControl(snapshot, plan) {
  const rows=new Map(), documents=new Map();
  for(const row of snapshot.records){const k=idKey(row.table,row.values.id);requireFact(!rows.has(k),'DUPLICATE_RECORD_KEY');rows.set(k,row);}
  for(const file of snapshot.documents){requireFact(!documents.has(file.referenceSha256),'DUPLICATE_DOCUMENT_REFERENCE');documents.set(file.referenceSha256,file);}
  return controls({project:snapshot.project,requirePrivate:false,rows,documents},plan);
}
export async function verifyRecoveryPackage(bundle,manifest,key,pin) {
  requireFact(recordDigest(manifest)===pin,'EXTERNAL_MANIFEST_PIN_MISMATCH');
  const files=restoreCapture(bundle,manifest,key), plan=readJson(files,'plan.json');
  const {verifyTypedRestores,verifySourceDatabase}=await import('./agency-recovery-postgres.mjs');
  if (plan.mode==='source_only_recovery') {
    requireFact(plan.version===1 && plan.company==='alislah' && plan.sourceProject===projects.alislah &&
      plan.destinationProject===projects.alislah && manifest.project===projects.alislah &&
      manifest.snapshot===plan.boundaries.source && plan.boundaries.source!==plan.boundaries.restored &&
      /^[A-Z]{3}$/.test(plan.currency) && Number.isInteger(plan.scale) && plan.scale>=0 && plan.scale<=6,
      'INVALID_SOURCE_PILOT');
    assertion(files,plan.currencyEvidence,{kind:'company_currency',company:plan.company,currency:plan.currency,scale:plan.scale});
    const source=loadSnapshot(files,'source',projects.alislah,plan.boundaries.source);
    const copy=loadSnapshot(files,'restored-source',projects.alislah,plan.boundaries.restored);
    const before=controls(source,plan), after=controls(copy,plan);
    requireFact(before.fingerprint===plan.controls.source && after.fingerprint===before.fingerprint &&
      before.documents>0 && before.records===2 && plan.admitted.length===2 &&
      [...source.rows.values()].filter(r=>r.table==='money_receipts' && r.values.status==='Approved').length===1 &&
      [...source.rows.values()].filter(r=>r.table==='passport_list').length===1, 'PILOT_SCOPE_OR_RESTORED_IMAGE_MISMATCH');
    const reviewed=new Set();
    for (const item of plan.admitted) {
      const key=idKey(item.table,item.id);
      requireFact(!reviewed.has(key) && rowHash(source,key)===item.sha256, 'PILOT_RECORD_SCOPE_MISMATCH');
      reviewed.add(key);
      assertion(files,item.evidence,{kind:'verified_ownership',company:'alislah',project:projects.alislah,
        table:item.table,id:item.id,rowSha256:item.sha256,basis:'verified_organization_registry',
        organizationId:'ceac8c67-f7a0-4e80-8c0f-75cb9d68df05'});
    }
    const postgres=await verifySourceDatabase(files,plan,before);
    return {mode:'offline_source_pilot',company:plan.company,admitted:2,hostedWrites:0,postgres,
      cutover:{fingerprint:null,documents:0},restored:after};
  }
  const summary=rehearseAgencyRecovery(bundle,manifest,key,pin);
  const expectedControls=Object.fromEntries(['source','cutover','recovered'].map(name=>[name,computeScopedControl(readJson(files,name+'.json'),plan)]));
  summary.postgres=await verifyTypedRestores(files,plan,expectedControls);
  return summary;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    requireFact(process.argv.length === 5,'USAGE: node scripts/agency-recovery-rehearse.mjs MANIFEST.json ARCHIVE.bin EXTERNAL_MANIFEST_SHA256 (raw 32-byte key on stdin)');
    const [, , manifestPath,bundlePath,pin]=process.argv;
    const rawManifest=readFileSync(manifestPath);
    requireFact(digest(pin) && sha(rawManifest)===pin,'EXTERNAL_MANIFEST_PIN_MISMATCH');
    const manifest=JSON.parse(rawManifest.toString('utf8')), key=readFileSync(0);
    requireFact(key.length===32,'INVALID_KEY_LENGTH');
    try { const result=await verifyRecoveryPackage(readFileSync(bundlePath),manifest,key,recordDigest(manifest));
      // Financial balances stay inside the protected rehearsal. The CLI prints aggregate counts only.
      const {cutover,restored,...summary}=result;
      console.log(JSON.stringify({...summary,cutoverFingerprint:cutover.fingerprint,restoredFingerprint:restored.fingerprint,
        cutoverObjects:cutover.documents,restoredObjects:restored.documents}));
    } finally { key.fill(0); }
  } catch(error) {
    const message=error instanceof Error && /^[A-Z][A-Z0-9_]+$/.test(error.message)?error.message:'INCOMPLETE_OR_INVALID_LOCAL_RECOVERY_INPUT';
    console.error(message);process.exitCode=1;
  }
}

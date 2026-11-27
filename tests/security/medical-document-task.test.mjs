import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

// Compile the two side-effect-free modules using the same installed compiler
// as the foundation tests. This also works on Node without native TS loading.
async function loadMedicalModule(name) {
  const source = readFileSync(new URL('../../src/lib/medical/' + name + '.ts', import.meta.url), 'utf8');
  const {outputText} = ts.transpileModule(source, {
    compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022},
  });
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
}
const {collectionDeadline, documentCollectionStatus, maximumCollectionFeeMinor, planCollectionPayable, requiredDocumentKinds}
  = await loadMedicalModule('task');
const {geographicAssignmentSequence} = await loadMedicalModule('integrations');

const confirmedAt = '2026-11-01T10:00:00.000Z';
const observedAt = '2026-11-01T10:05:00.000Z';
const task = Object.freeze({
  kind: 'document_collection', id: 'collection-1', orderId: 'order-1', organizationId: 'org-a',
  partnerId: 'partner-a', confirmedAt, agreedFeeMinor: 50_000,
});
const documents = requiredDocumentKinds.map(kind => Object.freeze({
  kind, taskId: task.id, orderId: task.orderId, organizationId: task.organizationId, partnerId: task.partnerId,
  objectRef: 'synthetic-' + kind, revision: 2, reviewedRevision: 2, review: 'verified',
  source: kind === 'guided_camera_photo' ? 'guided_camera' : 'upload',
}));
const replaceDocument = (index, overrides) => documents.map((doc, i) => i === index ? {...doc, ...overrides} : doc);

test('confirmation plus the exact three current verified uploads automatically completes only the collection task', () => {
  assert.deepEqual(requiredDocumentKinds, ['passport_scan', 'passport_size_photo', 'guided_camera_photo']);
  assert.equal(documentCollectionStatus({...task, confirmedAt: null}, documents), 'awaiting_confirmation');
  assert.equal(documentCollectionStatus({...task, confirmedAt: '2026-02-30T10:00:00.000Z'}, documents), 'awaiting_confirmation');
  assert.equal(documentCollectionStatus(task, documents), 'complete');
  assert.equal(documentCollectionStatus(task, [...documents].reverse()), 'complete');
  assert.equal(documentCollectionStatus(task, replaceDocument(2, {source:'gallery'})), 'complete');
  assert.equal(documentCollectionStatus(task, replaceDocument(2, {source:'gallery', review:'pending'})), 'pending_documents');
  const decision = planCollectionPayable(task, documents, null, observedAt);
  for (const unwarranted of ['fitness', 'clinicalResult', 'medicalCompletion', 'paymentExecuted']) {
    assert.equal(unwarranted in decision, false);
  }
});

test('incomplete, superseded, rejected, wrong-source, reused and foreign files stay pending', () => {
  const invalidInputs = [
    [], documents.slice(0, 2), [...documents, documents[0]], replaceDocument(2, {kind: 'other'}),
    replaceDocument(2, {kind: 'passport_scan'}), replaceDocument(2, {source: 'upload'}),
    replaceDocument(0, {source: 'other'}), replaceDocument(1, {review: 'rejected'}),
    replaceDocument(1, {review: 'pending'}), replaceDocument(1, {reviewedRevision: 1}),
    replaceDocument(1, {revision: 0, reviewedRevision: 0}), replaceDocument(1, {objectRef: ' '}),
    replaceDocument(1, {objectRef: documents[0].objectRef}), replaceDocument(1, {orderId: 'other'}),
    replaceDocument(1, {taskId: 'other'}), replaceDocument(1, {organizationId: 'org-b'}),
    replaceDocument(1, {partnerId: 'previous-partner'}),
  ];
  for (const docs of invalidInputs) {
    assert.equal(documentCollectionStatus(task, docs), 'pending_documents');
    assert.deepEqual(planCollectionPayable(task, docs, null, observedAt), {effect: 'pending', payable: null});
  }
});

test('payable uses the agreed fee as integer poisha, with a BDT 500 maximum total for document collection', () => {
  assert.equal(maximumCollectionFeeMinor, 50_000);
  for (const agreedFeeMinor of [0, 1, 37_550, 50_000]) {
    const decision = planCollectionPayable({...task, agreedFeeMinor}, documents, null, observedAt);
    assert.equal(decision.effect, 'create');
    assert.equal(decision.payable.amountMinor, agreedFeeMinor);
    assert.equal(decision.payable.currency, 'BDT');
    assert.equal(decision.payable.purpose, 'medical_document_collection');
    assert.equal(decision.audit.occurredAt, observedAt);
    assert.equal(decision.audit.documentRevisions.length, 3);
    assert.equal(decision.audit.eventKey, decision.payable.key);
  }
  for (const agreedFeeMinor of [50_001, -1, 2.5, NaN, Infinity, '500']) {
    assert.throws(() => planCollectionPayable({...task, agreedFeeMinor}, documents, null, observedAt));
  }
  for (const kind of ['medical_sample_collection', 'transport', null]) {
    assert.throws(() => planCollectionPayable({...task, kind}, documents, null, observedAt));
  }
  assert.throws(() => planCollectionPayable(task, documents, null, '2026-10-01T10:00:00.000Z'));
});

test('retry reuses one payable, emits no duplicate audit and preserves previously created history on review', () => {
  const first = planCollectionPayable(task, documents, null, observedAt);
  const replay = planCollectionPayable(task, [...documents].reverse(), first.payable, observedAt);
  assert.deepEqual(replay, {effect: 'existing', payable: first.payable});
  const projectedAgain = planCollectionPayable(task, [...documents].reverse(), null, observedAt);
  assert.deepEqual(projectedAgain, first);
  assert.deepEqual(planCollectionPayable(task, [], first.payable, observedAt),
    {effect: 'review_required', payable: first.payable});
  for (const mismatch of [{partnerId: 'other'}, {amountMinor: 100}, {key: 'other'}, {orderId: 'other'}, {currency: 'USD'}]) {
    assert.throws(() => planCollectionPayable(task, documents, {...first.payable, ...mismatch}, observedAt), /Conflicting/);
  }
});

test('only partner confirmation starts the configured collection deadline', () => {
  assert.equal(collectionDeadline({...task, confirmedAt: null}, 30), null);
  assert.equal(collectionDeadline(task, 90), '2026-11-01T11:30:00.000Z');
  for (const minutes of [0, -15, 1.5, Infinity]) assert.throws(() => collectionDeadline(task, minutes));
});

test('geographic assignment contract progresses to nationwide eligible search in six ordered tiers', () => {
  assert.deepEqual(geographicAssignmentSequence, [
    'local_area_or_upazila', 'same_district', 'neighboring_districts',
    'other_districts_same_division', 'neighboring_divisions', 'nationwide',
  ]);
});

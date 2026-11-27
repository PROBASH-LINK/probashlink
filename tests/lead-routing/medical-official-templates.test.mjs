import test from 'node:test';
import assert from 'node:assert/strict';
import { medicalNoticeDrafts, prepareMedicalNotice } from '../../supabase/functions/_shared/official-meta/medical-notices.ts';

const event = { company: 'one', orderId: 'order-a', subject: 'subject-a', eventId: 'receipt-a', kind: 'payment_verified' };
const grant = { ...event, role: 'customer', active: true, serviceConsent: true, optedOut: false };

test('nine Bengali draft families use fixed first-party destinations and a static Utility body', () => {
  assert.equal(medicalNoticeDrafts.length, 9);
  const events = new Set();
  for (const draft of medicalNoticeDrafts) {
    assert.match(draft.name, /^pl_medical_[a-z_]+_bn_v1$/);
    assert.equal(draft.status, 'DRAFT');
    assert.equal(draft.language, 'bn');
    assert.equal(draft.category, 'UTILITY');
    assert.match(draft.body, /[\u0980-\u09ff].* https:\/\/probashlink\.com\/(medical\/|admin\/medical)/);
    assert.ok(!draft.body.includes('{{'));
    for (const kind of draft.events) {
      assert.equal(events.has(kind), false);
      events.add(kind);
      assert.equal(prepareMedicalNotice({...event, kind}, {...grant, role: draft.recipient})?.dispatch, 'held');
    }
  }
});
test('a repeat decision is stable and a withdrawn or mismatched binding is held back', () => {
  const first = prepareMedicalNotice(event, grant);
  assert.ok(first);
  assert.deepEqual(prepareMedicalNotice(event, grant), first);
  for (const changed of [{company:'two'}, {orderId:'other'}, {subject:'other'}, {role:'partner'},
    {active:false}, {serviceConsent:false}, {optedOut:true}]) {
    assert.equal(prepareMedicalNotice(event, {...grant, ...changed}), null);
  }
  assert.equal(prepareMedicalNotice({...event, kind:'clinical_result'}, grant), null);
});

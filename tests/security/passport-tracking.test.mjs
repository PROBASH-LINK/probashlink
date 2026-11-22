import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createJiti} from 'jiti';
import {flightTrackingState, passportTracking, visaCopyStatus} from '../../src/lib/passports/tracking.ts';

const jiti = createJiti(import.meta.url, {alias: {'@': fileURLToPath(new URL('../../src', import.meta.url))}});
const {assignedTrackingIdentities, readAssignedTracking} = await jiti.import('../../src/lib/passports/assigned-tracking.ts');
const country = 'Saudi Arabia';
const example = {id: 41, staff: 'Fixture Staff', country, status: 'Active'};

test('visa status uses recorded states and preserves the passport handback distinction', () => {
  assert.equal(passportTracking({...example, status: 'Visa Requested'}, country).visa, 'processing');
  assert.equal(passportTracking({...example, visa_submission_status: 'SEND TO OFFICE'}, country).visa, 'processing');
  assert.equal(passportTracking({...example, visa_issued_date: '2026-10-01'}, country).visa, null);
  const issued = {...example, visa_status: 'DONE', is_pp_received: false};
  assert.equal(passportTracking(issued, country).officePassportPending, true);
  assert.equal(passportTracking({...issued, is_delivered: true}, country).officePassportPending, false);
  assert.equal(passportTracking({...issued, is_pp_received: null}, country).officePassportPending, false);
});

test('missing visa-copy sources never create a false pending-document task', () => {
  assert.equal(visaCopyStatus({visa_pdf: null, visa_copy: ''}), 'pending');
  assert.equal(visaCopyStatus({visa_pdf: null, visa_copy: '/fixture'}), 'recorded');
  assert.equal(visaCopyStatus({visa_pdf: '/fixture'}), 'recorded');
  assert.equal(visaCopyStatus({visa_pdf: null}), 'unavailable');
  assert.equal(visaCopyStatus({visa_pdf: null, visa_copy: undefined}), 'unavailable');
});

test('medical workflow distinguishes FIT, UNFIT, pending and unavailable', () => {
  const read = medical_status => passportTracking({...example, medical_status}, country).medical;
  assert.equal(read(' FIT '), 'fit');
  assert.equal(read('UNFIT'), 'unfit');
  for (const value of ['PENDING', 'IN-PROGRESS', 'UNDER REVIEW', null]) assert.equal(read(value), 'pending');
  assert.equal(read(undefined), null);
  assert.equal(read('unknown'), null);
  assert.equal(passportTracking({...example, status: 'Delivered', medical_status: null}, country).medical, null);
});

test('legacy Iqama tracking requires Saudi delivery and retains only presence', () => {
  assert.equal(passportTracking({...example, iqama_no: null}, country).iqama, null);
  assert.equal(passportTracking({...example, status: 'Delivered'}, country).iqama, null);
  assert.equal(passportTracking({...example, status: 'Delivered', iqama_no: 'null'}, country).iqama, 'pending');
  const result = passportTracking({...example, is_delivered: true, iqama_no: 'fixture-iqama'}, country);
  assert.equal(result.iqama, 'recorded');
  assert.ok(!JSON.stringify(result).includes('fixture-iqama'));
  assert.equal(passportTracking({...example, country: 'Other', is_delivered: true, iqama_no: null}, country).iqama, null);
});

test('a flight date does not count as confirmation, Iqama follow-up requires a recorded pickup', () => {
  assert.equal(passportTracking({...example, flight_date: '2026-11-20'}, country).flightDate, '2026-11-20');
  assert.deepEqual(flightTrackingState(), {completed: false, receiptPending: false, iqamaPending: false});
  assert.deepEqual(flightTrackingState({received: false, left: false, iqamaIssued: false}), {
    completed: false, receiptPending: true, iqamaPending: false,
  });
  assert.equal(flightTrackingState({received: true, left: false, iqamaIssued: false}).iqamaPending, true);
  assert.equal(flightTrackingState({received: true, left: false, iqamaIssued: true}).iqamaPending, false);
  assert.equal(flightTrackingState({received: true, left: true, iqamaIssued: false}).iqamaPending, false);
});

function mockClient(rows, error = null) {
  const queries = [];
  const client = {from(table) {
    let head = false;
    const clauses = [['from', table]];
    queries.push(clauses);
    const query = {
      select(fields, options) { head = options.head; clauses.push(['select', fields]); return query; },
      eq(...args) { clauses.push(['eq', ...args]); return query; },
      or(...args) { clauses.push(['or', ...args]); return query; },
      in(...args) { clauses.push(['in', ...args]); return query; },
      order() { return query; },
      range() { return query; },
      overrideTypes() { return query; },
      abortSignal() { return query; },
      then(resolve) { resolve({data: head ? null : rows, count: rows.length, error}); },
    };
    return query;
  }};
  return {client, queries};
}

test('assigned tracking fails closed for unsupported profiles and out-of-scope responses', async () => {
  assert.deepEqual(assignedTrackingIdentities({role: 'Agent', name: 'Fixture Staff'}), []);
  assert.deepEqual(assignedTrackingIdentities({role: 'Staff', username: ' fixture-staff ', name: 'Fixture Staff'}), ['Fixture Staff', 'fixture-staff']);
  const {client, queries} = mockClient([example]);
  const signal = new AbortController().signal;
  await assert.rejects(readAssignedTracking(client, [], signal), /ASSIGNMENT_REQUIRED/);
  assert.equal(queries.length, 0);
  assert.deepEqual(await readAssignedTracking(client, ['Fixture Staff'], signal), [example]);
  for (const q of queries) {
    assert.deepEqual(q[0], ['from', 'passport_list']);
    assert.ok(q.some(clause => clause[0] === 'eq' && clause[1] === 'country' && clause[2] === country));
    assert.ok(q.some(clause => clause[0] === 'in' && clause[1] === 'staff' && clause[2][0] === 'Fixture Staff'));
    assert.doesNotMatch(q[1][1], /passport_no|passport_scan|visa_pdf|visa_copy|mobile|amount/);
  }
  for (const other of [{...example, staff: 'Other'}, {...example, country: 'Other'}]) {
    await assert.rejects(readAssignedTracking(mockClient([other]).client, ['Fixture Staff'], signal), /SCOPE_NOT_VERIFIED/);
  }
  assert.deepEqual(await readAssignedTracking(mockClient([]).client, ['Fixture Staff'], signal), []);
  await assert.rejects(readAssignedTracking(mockClient([], {message: 'fixture failure'}).client, ['Fixture Staff'], signal));
});

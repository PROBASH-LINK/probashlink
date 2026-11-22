import assert from 'node:assert/strict';
import test from 'node:test';
import {
  demoAgencies, demoAgencyPath, demoAsOf, demoSections, readDemoRecords, summarizeDemo,
} from '../../src/app/demo/demo-data.ts';

test('five distinct agency demo routes contain only the expected dashboard sections', () => {
  assert.deepEqual(demoAgencies.map(agency => demoAgencyPath(agency)),
    ['/demo/alislah', '/demo/thawabet', '/demo/srp', '/demo/mahmuda', '/demo/fly-ayman']);
  const paths = demoAgencies.flatMap(agency => demoSections.map(section => demoAgencyPath(agency, section.id)));
  assert.equal(paths.length, 40);
  assert.equal(new Set(paths).size, paths.length);
  assert.ok(paths.every(path => /^\/demo\/[a-z-]+(?:\/[a-z-]+)?$/.test(path)));
});

test('passport, task and receipt references are unique and pinned to the selected demo agency', () => {
  const fileIds = new Set();
  for (const agency of demoAgencies) {
    const { applicants, tasks, receipts } = readDemoRecords(agency);
    const applicantIds = new Set(applicants.map(record => record.id));
    for (const row of [...applicants, ...tasks, ...receipts]) {
      assert.ok(row.id.startsWith('DEMO-' + agency.code + '-'));
      assert.ok(!fileIds.has(row.id), row.id);
      fileIds.add(row.id);
    }
    for (const row of [...tasks, ...receipts]) assert.ok(applicantIds.has(row.applicant));
    for (const applicant of applicants) {
      assert.match(applicant.name, /^Demo applicant \d+$/);
      if (applicant.flight === 'Completed') {
        assert.equal(applicant.visa, 'Visa Issue');
        assert.equal(applicant.medical, 'FIT');
      }
    }
    for (const task of tasks.filter(item => item.status === 'Overdue')) assert.ok(task.due < demoAsOf);
  }
});

test('the synthetic report reconciles receipt totals and does not mix pending amounts into paid totals', () => {
  const expected = {
    alislah: [6, 2, 3, 1, 27500, 7500],
    thawabet: [7, 2, 3, 1, 54500, 10500],
    srp: [5, 1, 2, 0, 17000, 8500],
    mahmuda: [8, 2, 4, 1, 70000, 9500],
    'fly-ayman': [6, 2, 3, 1, 39500, 11500],
  };
  for (const agency of demoAgencies) {
    const { passports, visaIssued, medicalFit, flightsCompleted, openTasks, overdueTasks, paidTotal, pendingTotal } =
      summarizeDemo(readDemoRecords(agency));
    assert.deepEqual([passports, visaIssued, medicalFit, flightsCompleted, paidTotal, pendingTotal], expected[agency.slug]);
    assert.equal(openTasks, 3);
    assert.equal(overdueTasks, 1);
  }
});

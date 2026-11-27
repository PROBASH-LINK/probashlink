import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { medicalPostgresConfigured, withMedicalPostgres } from './medical-postgres-fixture.mjs';

test(
  'native PostgreSQL serializes same-order retries and concurrent capacity reservations',
  {
    skip: !medicalPostgresConfigured && 'Requires local PostgreSQL binaries and pg client',
  },
  async () =>
    withMedicalPostgres(5, async (clients) => {
      const [admin, ...workers] = clients;
      await admin.query(
        await readFile(
          new URL('../../docs/medical/assignment-reservation-proposal.sql', import.meta.url),
          'utf8',
        ),
      );
      const orders = Array.from({ length: 5 }, () => randomUUID());
      const partner = randomUUID(),
        org = randomUUID();
      await admin.query(
        'insert into medical_assignment_review.eligible_order select unnest($1::uuid[]),$2,true',
        [orders, org],
      );
      await admin.query('insert into medical_assignment_review.partner_capacity values($1,true,2)', [
        partner,
      ]);
      const reserve = async (worker, order, key = randomUUID()) =>
        (
          await worker.query(
            `select medical_assignment_review.reserve($1,$2,$3,$4,clock_timestamp()+interval '10 minutes') as id`,
            [order, partner, key, randomUUID()],
          )
        ).rows[0].id;
      const key = randomUUID();
      const same = await Promise.all(workers.map((worker) => reserve(worker, orders[0], key)));
      assert.ok(same[0]);
      assert.equal(new Set(same).size, 1);
      const contended = await Promise.all(workers.map((worker, index) => reserve(worker, orders[index + 1])));
      assert.equal(contended.filter(Boolean).length, 1);
      assert.equal(
        (await admin.query('select count(*)::int n from medical_assignment_review.outbox')).rows[0].n,
        2,
      );
      await admin.query("update medical_assignment_review.offer set state='expired' where id=$1", [same[0]]);
      const pending = orders.find((_, index) => index > 0 && !contended[index - 1]);
      assert.ok(await reserve(workers[0], pending));
      assert.equal(
        (
          await admin.query(
            "select count(*)::int n from medical_assignment_review.offer where state='offered'",
          )
        ).rows[0].n,
        2,
      );
      await admin.query('create role no_medical_access; set role no_medical_access');
      await assert.rejects(
        admin.query('select * from medical_assignment_review.offer'),
        (error) => error.code === '42501',
      );
    }),
);

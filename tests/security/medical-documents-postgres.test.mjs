import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { medicalPostgresConfigured, withMedicalPostgres } from './medical-postgres-fixture.mjs';

test(
  'disposable native PostgreSQL enforces document RLS, current revisions and exactly-once completion',
  {
    skip: !medicalPostgresConfigured && 'Requires local PostgreSQL binaries and pg client',
  },
  async () =>
    withMedicalPostgres(6, async ([admin, ...clients]) => {
      await admin.query(`
    create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated;
  `);
      const ns = 'medical_documents_review';
      await admin.query(
        await readFile(new URL('../../docs/medical/document-revision-proposal.sql', import.meta.url), 'utf8'),
      );
      await admin.query(`grant usage on schema ${ns} to authenticated;
    grant select on ${ns}.task,${ns}.reviewer,${ns}.revision to authenticated;`);
      const [task, order, org, customer, partner, reviewer, otherPartner, otherOrder, otherTask, foreignOrg] =
        Array.from({ length: 10 }, () => randomUUID());
      await admin.query(
        `insert into ${ns}.task values ($1,$2,$3,'medical',$4,$5,true,50000,null),
    ($6,$7,$8,'medical',$4,$9,true,50000,null)`,
        [task, order, org, customer, partner, otherTask, otherOrder, foreignOrg, otherPartner],
      );
      await admin.query(
        `insert into ${ns}.reviewer values ($1,$2,'document_review',now()+interval '5 minutes')`,
        [task, reviewer],
      );
      await admin.query(
        `insert into ${ns}.revision values
    ($1,'passport_scan',1,$2,true,'verification_pending',null),
    ($1,'passport_size_photo',1,$2,true,'verification_pending',null),
    ($1,'guided_camera_photo',1,$2,false,'superseded',$3),
    ($1,'guided_camera_photo',2,$2,true,'verification_pending',$4)`,
        [task, partner, randomUUID(), randomUUID()],
      );
      const [ownerClient, partnerClient, foreignClient, ...reviewWorkers] = clients;
      async function as(client, actor) {
        await client.query('set role authenticated');
        await client.query("select set_config('request.jwt.claim.sub',$1,false)", [actor]);
        const result = await client.query(`select count(*)::int n from ${ns}.revision where task_id=$1`, [
          task,
        ]);
        return result.rows[0].n;
      }
      assert.equal(await as(ownerClient, customer), 0);
      assert.equal(await as(partnerClient, partner), 3);
      assert.equal(await as(foreignClient, otherPartner), 0);
      assert.equal(await as(foreignClient, reviewer), 3);
      const verify = async (client, kind, rev, actor = reviewer) =>
        (await client.query(`select ${ns}.verify_current($1,$2,$3,$4) ok`, [task, kind, rev, actor])).rows[0]
          .ok;
      await assert.rejects(verify(partnerClient, 'passport_scan', 1, partner), (e) => e.code === '42501');
      assert.equal(await verify(admin, 'passport_scan', 1, partner), false);
      assert.equal(await verify(admin, 'guided_camera_photo', 1), false);
      const kinds = ['passport_scan', 'passport_size_photo', 'guided_camera_photo'];
      const attempts = await Promise.all(
        [admin, ...reviewWorkers].map((client, i) => verify(client, kinds[i], i === 2 ? 2 : 1)),
      );
      assert.deepEqual(attempts, [true, true, true]);
      assert.equal(await verify(admin, 'guided_camera_photo', 2), false);
      assert.deepEqual((await admin.query(`select amount_minor from ${ns}.payable`)).rows, [
        { amount_minor: 50000 },
      ]);
      assert.equal((await admin.query(`select count(*)::int n from ${ns}.outbox`)).rows[0].n, 1);
      await admin.query(`update ${ns}.task set assigned=false where id=$1`, [task]);
      assert.equal(await as(partnerClient, partner), 0);
    }),
);

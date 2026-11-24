import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { medicalPostgresConfigured, withMedicalPostgres } from './medical-postgres-fixture.mjs';

test(
  'native PostgreSQL enforces the same review, RLS and completion rules for camera and gallery revisions',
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
      // A second task preserves an older direct-camera revision. Its current
      // gallery replacement cannot claim camera provenance or skip review.
      const oldCapture = randomUUID();
      const foreignReviewer = randomUUID();
      const invalid = (query) => assert.rejects(query, (e) => e.code === '23514');
      await invalid(
        admin.query(
          `insert into ${ns}.revision values ($1,'guided_camera_photo',1,$2,true,'verification_pending',null)`,
          [otherTask, otherPartner],
        ),
      );
      await invalid(
        admin.query(
          `insert into ${ns}.revision values ($1,'guided_camera_photo',1,$2,true,'verification_pending',$3,true)`,
          [otherTask, otherPartner, oldCapture],
        ),
      );
      await invalid(
        admin.query(
          `insert into ${ns}.revision values ($1,'passport_scan',1,$2,true,'verification_pending',null,true)`,
          [otherTask, otherPartner],
        ),
      );
      await admin.query(
        `insert into ${ns}.revision values
          ($1,'passport_scan',1,$2,true,'verification_pending',null,false),
          ($1,'passport_size_photo',1,$2,true,'verification_pending',null,false),
          ($1,'guided_camera_photo',1,$2,false,'superseded',$3,false),
          ($1,'guided_camera_photo',2,$2,true,'verification_pending',null,true)`,
        [otherTask, otherPartner, oldCapture],
      );
      const readProvenance = async () =>
        (
          await admin.query(
            `select revision,acquisition_source,capture_session from ${ns}.revision
            where task_id=$1 and kind='guided_camera_photo' order by revision`,
            [otherTask],
          )
        ).rows;
      const expectedProvenance = [
        { revision: 1, acquisition_source: 'guided_camera', capture_session: oldCapture },
        { revision: 2, acquisition_source: 'gallery', capture_session: null },
      ];
      assert.deepEqual(await readProvenance(), expectedProvenance);
      const gallerySources = async (client) =>
        (
          await client.query(
            `select acquisition_source from ${ns}.revision
           where task_id=$1 and kind='guided_camera_photo'`,
            [otherTask],
          )
        ).rows;
      assert.deepEqual(await gallerySources(ownerClient), []);
      assert.deepEqual(await gallerySources(partnerClient), []);
      assert.deepEqual(await gallerySources(foreignClient), []);
      await as(foreignClient, otherPartner);
      assert.deepEqual(await gallerySources(foreignClient), [{ acquisition_source: 'gallery' }]);
      await invalid(
        admin.query(
          `update ${ns}.revision set capture_session=null,gallery_selected=true
          where task_id=$1 and kind='guided_camera_photo' and revision=1`,
          [otherTask],
        ),
      );
      const galleryReview = async (kind, revision, actor = foreignReviewer) =>
        (await admin.query(`select ${ns}.verify_current($1,$2,$3,$4) ok`, [otherTask, kind, revision, actor]))
          .rows[0].ok;
      assert.equal(await galleryReview('guided_camera_photo', 2, reviewer), false);
      await admin.query(
        `insert into ${ns}.reviewer values ($1,$2,'document_review',now()+interval '5 minutes'),
          ($1,$3,'document_review',now()+interval '5 minutes')`,
        [otherTask, foreignReviewer, otherPartner],
      );
      assert.equal(await galleryReview('guided_camera_photo', 2, otherPartner), false);
      assert.equal(await galleryReview('guided_camera_photo', 1), false);
      assert.equal(await galleryReview('passport_scan', 1), true);
      assert.equal(await galleryReview('passport_size_photo', 1), true);
      const galleryOutcome = async () =>
        (
          await admin.query(
            `select completed_at is not null as complete,
          (select count(*)::int from ${ns}.payable where task_id=$1) as payables,
          (select count(*)::int from ${ns}.outbox where task_id=$1) as events
          from ${ns}.task where id=$1`,
            [otherTask],
          )
        ).rows[0];
      assert.deepEqual(await galleryOutcome(), { complete: false, payables: 0, events: 0 });
      assert.equal(await galleryReview('guided_camera_photo', 2), true);
      assert.equal(await galleryReview('guided_camera_photo', 2), false);
      assert.deepEqual(await galleryOutcome(), { complete: true, payables: 1, events: 1 });
      assert.deepEqual(await readProvenance(), expectedProvenance);
      await admin.query(`update ${ns}.task set assigned=false where id=$1`, [task]);
      assert.equal(await as(partnerClient, partner), 0);
    }),
);

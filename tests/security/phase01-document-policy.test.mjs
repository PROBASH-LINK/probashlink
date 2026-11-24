import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { policyReceipt, renderDocumentPolicy } from '../../scripts/phase01-documents/render.mjs';

test('per-bucket gateway policy restricts ordinary roles, preserves other buckets, and guards cancellation', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA storage;
      CREATE TABLE storage.buckets(id text PRIMARY KEY, public boolean NOT NULL);
      CREATE TABLE storage.objects(bucket_id text NOT NULL, name text NOT NULL);
      INSERT INTO storage.buckets VALUES ('receipts',true),('other',true);
      INSERT INTO storage.objects VALUES ('receipts','fixture.pdf'),('other','fixture.pdf');
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      GRANT USAGE ON SCHEMA storage TO anon,authenticated;
      GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon,authenticated;
      CREATE POLICY previous_access ON storage.objects FOR ALL TO anon,authenticated USING (true) WITH CHECK (true);
    `);
    const digest = async () => (await db.query(policyReceipt)).rows[0].policy_sha256;
    const before = await digest();
    await db.exec(renderDocumentPolicy('restrict', 'receipts', before));
    const restricted = await digest();
    assert.notEqual(restricted, before);
    for (const role of ['anon', 'authenticated']) {
      await db.exec('SET ROLE ' + role);
      assert.deepEqual((await db.query('SELECT bucket_id FROM storage.objects')).rows, [{ bucket_id: 'other' }]);
      await assert.rejects(db.exec("INSERT INTO storage.objects VALUES ('receipts','test')"), /row-level security/);
      await assert.rejects(db.exec("UPDATE storage.objects SET bucket_id='receipts' WHERE bucket_id='other'"), /row-level security/);
      assert.equal((await db.query("DELETE FROM storage.objects WHERE bucket_id='receipts'")).affectedRows, 0);
      await db.exec('RESET ROLE');
    }
    const cancel = async (hash) => {
      try { await db.exec(renderDocumentPolicy('cancel-before-cutover', 'receipts', hash)); }
      catch (error) { await db.exec('ROLLBACK'); throw error; }
    };
    await assert.rejects(cancel(before), /differ from the reviewed/);
    await db.exec("UPDATE storage.buckets SET public=false WHERE id='receipts'");
    await assert.rejects(cancel(restricted), /still-public bucket/);
    await db.exec("UPDATE storage.buckets SET public=true WHERE id='receipts'");
    await cancel(restricted);
    assert.equal(await digest(), before);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM storage.objects')).rows[0].n, 2);
    assert.throws(() => renderDocumentPolicy('restrict','other',before));
  } finally {
    await db.close();
  }
});

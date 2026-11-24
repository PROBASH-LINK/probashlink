import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const buckets = new Set([
  'passport_docs', 'payment_proofs', 'agent_docs', 'remote_docs', 'receipts', 'tickets',
]);
export const policyReceipt = readFileSync(new URL('./policies.sql', import.meta.url), 'utf8').trim();

export function renderDocumentPolicy(action, bucket, expectedDigest) {
  if (!['restrict', 'cancel-before-cutover'].includes(action) || !buckets.has(bucket)
      || !/^[0-9a-f]{64}$/.test(expectedDigest)) {
    throw new Error('Expected restrict or cancel-before-cutover, one reviewed bucket, and the approved pre-operation policy SHA-256.');
  }

  const name = 'pl_signed_gateway_' + bucket;
  const receiptQuery = policyReceipt.slice(policyReceipt.indexOf('SELECT'), -1);
  const change = action === 'restrict'
    ? `CREATE POLICY ${name} ON storage.objects AS RESTRICTIVE
       FOR ALL TO anon, authenticated
       USING (bucket_id <> '${bucket}') WITH CHECK (bucket_id <> '${bucket}');`
    : `DROP POLICY ${name} ON storage.objects;`;

  return `BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
LOCK TABLE storage.objects IN SHARE ROW EXCLUSIVE MODE;
DO $preflight$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_class WHERE oid = 'storage.objects'::regclass AND relrowsecurity)
     OR NOT EXISTS (SELECT FROM storage.buckets WHERE id = '${bucket}' AND public FOR SHARE) THEN
    RAISE EXCEPTION 'Expected an RLS-enabled object catalog and a still-public bucket';
  END IF;
  IF (${receiptQuery}) IS DISTINCT FROM '${expectedDigest}' THEN
    RAISE EXCEPTION 'Storage object policies differ from the reviewed receipt';
  END IF;
END
$preflight$;
${change}
${policyReceipt}
COMMIT;
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.stdout.write(renderDocumentPolicy(...process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

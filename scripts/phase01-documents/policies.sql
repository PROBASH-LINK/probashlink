-- This read-only receipt includes policies on storage.objects. A later bucket
-- must be reviewed against the policy set actually present at that time.
SELECT encode(sha256(convert_to(coalesce(jsonb_agg(
  jsonb_build_array(policyname, permissive, roles, cmd, qual, with_check)
  ORDER BY policyname COLLATE "C")::text, '[]'), 'UTF8')), 'hex') AS policy_sha256
FROM pg_catalog.pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects';

-- Targeted write containment. Retain the private bucket, history, objects and authorized reader.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
SET LOCAL search_path=pg_catalog;
DO $guard$
BEGIN
  IF current_user<>'postgres' OR NOT EXISTS (SELECT FROM storage.buckets WHERE id='payment_proofs' AND public IS FALSE)
     OR NOT EXISTS (SELECT FROM pg_class WHERE oid='legacy_documents_private.withdrawal_proof_versions'::regclass
       AND relowner='postgres'::regrole AND relrowsecurity)
     OR NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='legacy_documents_private.bindings'::regclass
       AND conname='phase03_separate_withdrawal_proofs' AND convalidated)
     OR EXISTS (SELECT FROM (VALUES
      ('public.phase03_withdrawal_proof_reserve(uuid,bigint,uuid,text,text,integer,text)'::regprocedure,'af6fafc941522e70f89755daa485fbda2840722bf1bd1fdfc8d8dfabfd7e46a0'),
      ('public.phase03_withdrawal_proof_commit(uuid,bigint,uuid)'::regprocedure,'f176aadc5c4118a1deaf026c74943cd8b7e7d23c3dacc688f3bd1efafc8f7f29'),
      ('public.phase03_withdrawal_proof_access(text)'::regprocedure,'a45ff2db38053c6651e6ecb7358afe9db13e0627bdb89e40f622675ec185f52b')
       ) pinned(id,expected_body) JOIN pg_proc p ON p.oid=pinned.id
       WHERE p.proowner<>'postgres'::regrole OR NOT p.prosecdef OR p.proconfig IS DISTINCT FROM ARRAY['search_path=""']
         OR encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')<>pinned.expected_body
         OR NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
         OR EXISTS (SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
           WHERE a.privilege_type='EXECUTE' AND a.grantee NOT IN ('postgres'::regrole::oid,'authenticated'::regrole::oid)))
  THEN RAISE EXCEPTION 'WITHDRAWAL_PROOF_ROLLBACK_DRIFT'; END IF;
END $guard$;
REVOKE EXECUTE ON FUNCTION public.phase03_withdrawal_proof_reserve(uuid,bigint,uuid,text,text,integer,text),
  public.phase03_withdrawal_proof_commit(uuid,bigint,uuid) FROM authenticated;
COMMIT;

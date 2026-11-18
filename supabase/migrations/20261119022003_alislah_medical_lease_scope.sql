-- Scope expired lease handling to the same AL ISLAH queue as job selection.
BEGIN;
DO $migration$
DECLARE
  marker regprocedure := to_regprocedure('public.company_medical_delivery_candidates(text,integer)');
  item record;
  claim regprocedure;
  definition text;
  checksum text;
  service_acl constant text := '{postgres=X/postgres,service_role=X/postgres}';
BEGIN
  IF to_regclass('lead_inbox.installation') IS NOT NULL THEN
    IF EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency IS DISTINCT FROM 'alislah') THEN
      RAISE EXCEPTION 'WRONG_AL_MEDICAL_PROJECT';
    END IF;
  END IF;
  IF marker IS NULL OR md5(pg_get_functiondef(marker)) <> 'f14e65810d5bfa6709f0a5913e1e1a0a' THEN
    RAISE EXCEPTION 'AL_MEDICAL_SELECTOR_NOT_VERIFIED';
  END IF;

  FOR item IN SELECT * FROM (VALUES
    ('public.app_medical_receipt_claim()', 'c2136fe82b2af1e6af98ad095d8611c1', '28fad8e7b7527b86a729ddde27f3c285'),
    ('public.app_medical_slip_claim()', '85379d6cce067944d9d450f5ce02dcc4', '33743a15b6b757bc88874e8d25367beb')
  ) AS expected(signature, predecessor, successor) LOOP
    claim := to_regprocedure(item.signature);
    IF claim IS NULL OR NOT EXISTS (
      SELECT FROM pg_proc WHERE oid = claim AND proowner = 'postgres'::regrole AND proacl::text = service_acl
    ) THEN
      RAISE EXCEPTION 'AL_MEDICAL_CLAIM_AUTHORIZATION_CHANGED %', item.signature;
    END IF;
    definition := pg_get_functiondef(claim);
    checksum := md5(definition);
    IF checksum = item.successor THEN CONTINUE; END IF;
    IF checksum <> item.predecessor THEN RAISE EXCEPTION 'AL_MEDICAL_CLAIM_DEFINITION_CHANGED %', item.signature; END IF;
    definition := replace(definition, 'where state=''sending'' and lease_until<now()', 'where company=''alislah'' and state=''sending'' and lease_until<now()');
    definition := replace(definition, 'where state=''claimed'' and lease_until<now()', 'where company=''alislah'' and state=''claimed'' and lease_until<now()');
    IF md5(definition) <> item.successor THEN RAISE EXCEPTION 'AL_MEDICAL_CLAIM_PATCH_MISMATCH %', item.signature; END IF;
    EXECUTE definition;
    IF md5(pg_get_functiondef(claim)) <> item.successor OR NOT EXISTS (
      SELECT FROM pg_proc WHERE oid = claim AND proowner = 'postgres'::regrole AND proacl::text = service_acl
    ) THEN RAISE EXCEPTION 'AL_MEDICAL_CLAIM_POSTCONDITION %', item.signature; END IF;
  END LOOP;
END $migration$;
COMMIT;

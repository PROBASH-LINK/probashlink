-- Reviewed local candidate for Central. Apply only with separate production database approval.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $fix$
DECLARE
  authority regprocedure := to_regprocedure('public.company_master_workspace_caller(text)');
  routine regprocedure := to_regprocedure('public.master_company_finance_read(text,text,text)');
  definition text;
  original_acl aclitem[];
  before_hash constant text := 'bdeb1fade177939a372adaba9150173c';
  after_hash constant text := 'b890a86aa5b379a295ddc81ddb6dd1fa';
BEGIN
  IF authority IS NULL OR NOT EXISTS (
    SELECT FROM pg_proc WHERE oid=authority AND proowner='postgres'::regrole
      AND md5(prosrc)='0b7c8ac514b0d756e7973b9d4fc55ad2'
  ) THEN RAISE EXCEPTION 'CENTRAL_PROJECT_NOT_VERIFIED'; END IF;
  IF routine IS NULL THEN RAISE EXCEPTION 'FINANCE_RPC_MISSING'; END IF;
  SELECT pg_get_functiondef(oid),proacl INTO STRICT definition,original_acl
    FROM pg_proc WHERE oid=routine AND proowner='postgres'::regrole AND prosecdef AND provolatile='s';
  IF md5(definition)=after_hash THEN RETURN; END IF;
  IF md5(definition)<>before_hash THEN RAISE EXCEPTION 'FINANCE_READ_REVISION_MISMATCH'; END IF;
  definition := regexp_replace(definition,
    E'  -- BEGIN AL ISLAH FINANCE TYPED FILTERS\n(.|\n)*?  -- END AL ISLAH FINANCE TYPED FILTERS\n','');
  IF md5(definition)<>after_hash THEN RAISE EXCEPTION 'FINANCE_READ_PATCH_MISMATCH'; END IF;
  EXECUTE definition;
  IF NOT EXISTS (
    SELECT FROM pg_proc WHERE oid=routine AND md5(pg_get_functiondef(oid))=after_hash
      AND proacl IS NOT DISTINCT FROM original_acl AND proowner='postgres'::regrole
      AND prosecdef AND provolatile='s'
  ) THEN RAISE EXCEPTION 'FINANCE_READ_FUNCTION_OR_GRANTS_CHANGED'; END IF;
END $fix$;
COMMIT;

-- Operator release step for the existing Central-hosted company finance writer.
-- Apply after callers send all seven KSA fields from the previously displayed record.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 routine regprocedure:=to_regprocedure('public.master_company_finance_save(text,uuid,text,text,jsonb,bigint,jsonb)');
 central regprocedure:=to_regprocedure('public.company_master_workspace_caller(text)');
 definition text;
 old_acl aclitem[];
 anchor text:=$line$  IF p_input?'ksa_status' AND p_input->>'ksa_status' NOT IN$line$;
BEGIN
 IF central IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=central AND proowner='postgres'::regrole AND md5(prosrc)='0b7c8ac514b0d756e7973b9d4fc55ad2') OR routine IS NULL THEN RAISE EXCEPTION 'CENTRAL_PROJECT_NOT_VERIFIED';END IF;
 SELECT pg_get_functiondef(oid),proacl INTO STRICT definition,old_acl FROM pg_proc WHERE oid=routine AND proowner='postgres'::regrole AND prosecdef;
 IF md5(definition)='3d16fefe2be57cd9e0c9d7b1c19e2e17' THEN RETURN;END IF;
 IF md5(definition)<>'f5527d4550915853c78487e0a212c27f' THEN RAISE EXCEPTION 'FINANCE_RPC_REVISION_MISMATCH';END IF;
 definition:=replace(definition,anchor,$delta$  -- Compare the persisted KSA fields after taking the row lock. The idempotency
  -- check above still returns the original success when the same save is retried.
  IF jsonb_typeof(p_expected) IS DISTINCT FROM 'object' OR EXISTS (
   SELECT 1 FROM unnest(ARRAY['id','passport_no','status','ksa_status','ksa_status_note','in_room_date','in_work_date']) AS field(key)
   WHERE NOT (p_expected ? field.key) OR (p_expected -> field.key) IS DISTINCT FROM (row -> field.key)
  ) THEN RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='40001'; END IF;
$delta$||anchor);
 IF md5(definition)<>'3d16fefe2be57cd9e0c9d7b1c19e2e17' THEN RAISE EXCEPTION 'FINANCE_PATCH_MISMATCH';END IF;
 EXECUTE definition;
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=routine AND proowner='postgres'::regrole AND prosecdef AND proacl IS NOT DISTINCT FROM old_acl AND md5(pg_get_functiondef(oid))='3d16fefe2be57cd9e0c9d7b1c19e2e17') THEN RAISE EXCEPTION 'FINANCE_POSTFLIGHT_FAILED';END IF;
END $patch$;
COMMIT;

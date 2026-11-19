-- Central only. Keep the installed role grants, owner, signature and current conflict contract.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $fix$
DECLARE
 authority regprocedure := to_regprocedure('public.company_master_workspace_caller(text)');
 routine regprocedure := to_regprocedure('public.master_company_finance_save(text,uuid,text,text,jsonb,bigint,jsonb)');
 definition text;
 copied_acl aclitem[];
 next_hash text;
BEGIN
 IF authority IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=authority AND md5(prosrc)='0b7c8ac514b0d756e7973b9d4fc55ad2' AND proowner='postgres'::regrole) THEN
  RAISE EXCEPTION 'CENTRAL_PROJECT_NOT_VERIFIED';
 END IF;
 IF routine IS NULL THEN RAISE EXCEPTION 'FINANCE_RPC_MISSING';END IF;
 SELECT pg_get_functiondef(oid),proacl INTO STRICT definition,copied_acl FROM pg_proc WHERE oid=routine AND proowner='postgres'::regrole AND prosecdef;
 IF md5(definition) IN ('f5527d4550915853c78487e0a212c27f','3d16fefe2be57cd9e0c9d7b1c19e2e17') THEN RETURN;END IF;
 next_hash := CASE md5(definition) WHEN '874b837cb67347420f9c8817694f5e5e' THEN 'f5527d4550915853c78487e0a212c27f' WHEN 'e040ef23885c68538acdd18c5932b0da' THEN '3d16fefe2be57cd9e0c9d7b1c19e2e17' END;
 IF next_hash IS NULL THEN RAISE EXCEPTION 'FINANCE_RPC_REVISION_MISMATCH';END IF;
 definition:=replace(definition,$before$coalesce(nullif(row->>'country',''),row->>'target_country') NOT IN('Saudi Arabia','Malaysia')$before$,$after$coalesce(nullif(row->>'country',''),row->>'target_country','') NOT IN('Saudi Arabia','Malaysia')$after$);
 definition:=replace(definition,$before$coalesce(nullif(row->>'country',''),row->>'target_country')<>'Saudi Arabia'$before$,$after$coalesce(nullif(row->>'country',''),row->>'target_country') IS DISTINCT FROM 'Saudi Arabia'$after$);
 IF md5(definition)<>next_hash THEN RAISE EXCEPTION 'FINANCE_PATCH_MISMATCH';END IF;
 EXECUTE definition;
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=routine AND md5(pg_get_functiondef(oid))=next_hash AND proacl IS NOT DISTINCT FROM copied_acl AND proowner='postgres'::regrole AND prosecdef) THEN
  RAISE EXCEPTION 'FINANCE_FUNCTION_OR_GRANTS_CHANGED';
 END IF;
END $fix$;
COMMIT;

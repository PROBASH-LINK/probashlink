-- Independent metadata verification for thawabet / yuiwevtkskpnadgxshoz; returns two rows, no business data.
BEGIN READ ONLY;
SET LOCAL search_path TO pg_catalog;
DO $identity$
BEGIN
 IF (SELECT count(*) FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz')<>1 THEN
  RAISE EXCEPTION 'DESTINATION_BINDING_MISMATCH';
 END IF;
END $identity$;
WITH expected(name,row_type,source_hash) AS (VALUES
 ('paid_services_private.present','paid_services_private.requests','44f4eac2d892f36739047990ac7bb4be'),
 ('receipt_accounts_private.label','receipt_accounts_private.accounts','2fcc5a5266466021bdb3a41099c21a80')
), compared AS (
 SELECT e.*,p.oid,p.prosecdef,p.provolatile,p.proowner,p.proacl,
        md5(pg_get_functiondef(p.oid)) AS actual_hash
 FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.name||'('||e.row_type||')')
)
SELECT 'thawabet'::text AS company,'yuiwevtkskpnadgxshoz'::text AS project_ref,name,row_type,actual_hash,source_hash,
 COALESCE(actual_hash=source_hash AND NOT prosecdef AND provolatile='i'
    AND pg_get_userbyid(proowner)='postgres' AND proacl::text='{postgres=X/postgres}'
    AND NOT has_function_privilege('anon',oid,'EXECUTE')
    AND NOT has_function_privilege('authenticated',oid,'EXECUTE')
    AND NOT has_function_privilege('service_role',oid,'EXECUTE'),false) AS verified_owner_only,
 (SELECT count(*) FROM pg_trigger t WHERE t.tgfoid=compared.oid AND NOT t.tgisinternal) AS attached_triggers
FROM compared ORDER BY name;
COMMIT;

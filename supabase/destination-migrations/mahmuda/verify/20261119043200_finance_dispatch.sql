WITH expected(signature,fingerprint,acl) AS (VALUES
 ('public.company_finance_dispatch(jsonb, text, jsonb)','c735f6a98467a6e3452195e35d9bb1bc','{postgres=X/postgres,service_role=X/postgres}')
)
SELECT e.signature, EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') AS project_matches,
 md5(pg_get_functiondef(p.oid)) IS NOT DISTINCT FROM e.fingerprint AS definition_matches,
 p.proowner IS NOT DISTINCT FROM 'postgres'::regrole::oid AND p.proacl::text IS NOT DISTINCT FROM e.acl AS grants_match,
 (SELECT count(*)=16 FROM pg_constraint WHERE connamespace='mahmuda_private'::regnamespace AND convalidated AND confrelid='company_binding_private.finance_staff'::regclass) AS references_match,
 (SELECT count(*)=2 FROM pg_class WHERE oid IN ('company_binding_private.finance_staff'::regclass,'company_binding_private.finance_request'::regclass) AND relrowsecurity) AS private_rls
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature) ORDER BY e.signature;

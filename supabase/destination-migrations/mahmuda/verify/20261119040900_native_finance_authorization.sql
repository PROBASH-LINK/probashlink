WITH expected(signature,fingerprint,acl) AS (VALUES
 ('app_private.staff_edit_aliases(text, bigint)','6a2344b64ae174afc5b0334ff86ad9c4','{postgres=X/postgres}'),
 ('mahmuda_private.finance_actor()','85fb15bed18aec32f5f8f6c7f970faf3','{postgres=X/postgres}'),
 ('mahmuda_private.finance_can_operate(uuid, bigint)','4cfca558467516a0f6a35715efa42f88','{postgres=X/postgres}'),
 ('mahmuda_private.finance_can_view(uuid, bigint)','b87ec7246bb1f94d605e77f71b933e3b','{postgres=X/postgres}'),
 ('mahmuda_private.finance_is_master(uuid)','bc031885ab3a5462a644fdde4b99390e','{postgres=X/postgres}'),
 ('mahmuda_private.staff_role(uuid)','a42d060b7bc3dcd75e401a686f25876d','{postgres=X/postgres}')
)
SELECT e.signature, EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') AS project_matches,
 md5(pg_get_functiondef(p.oid)) IS NOT DISTINCT FROM e.fingerprint AS definition_matches,
 p.proowner IS NOT DISTINCT FROM 'postgres'::regrole::oid AND p.proacl::text IS NOT DISTINCT FROM e.acl AS grants_match,
 (SELECT count(*)=16 FROM pg_constraint WHERE connamespace='mahmuda_private'::regnamespace AND convalidated AND confrelid='company_binding_private.finance_staff'::regclass) AS references_match,
 (SELECT count(*)=2 FROM pg_class WHERE oid IN ('company_binding_private.finance_staff'::regclass,'company_binding_private.finance_request'::regclass) AND relrowsecurity) AS private_rls
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature) ORDER BY e.signature;

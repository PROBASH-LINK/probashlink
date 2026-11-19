WITH expected(signature,fingerprint,acl) AS (VALUES
 ('app_private.staff_edit_aliases(text, bigint)','5f41d476d39f63873e392caa19158e36','{postgres=X/postgres}'),
 ('ayman_private.finance_actor()','eecc742814e34a2ab4f9f3a72b0d8bc5','{postgres=X/postgres}'),
 ('ayman_private.finance_can_operate(uuid, bigint)','efb4568b5c5a905e36e71a81093f2c0f','{postgres=X/postgres}'),
 ('ayman_private.finance_can_view(uuid, bigint)','e5f5a0d09c8d581a69456cd48994fdcb','{postgres=X/postgres}'),
 ('ayman_private.finance_is_master(uuid)','f88dc2ca6abbc623fb8e646a7c3c0466','{postgres=X/postgres}'),
 ('ayman_private.staff_role(uuid)','fce109f6878f2626dc0d3a61eab1d511','{postgres=X/postgres}')
)
SELECT e.signature, EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux') AS project_matches,
 md5(pg_get_functiondef(p.oid)) IS NOT DISTINCT FROM e.fingerprint AS definition_matches,
 p.proowner IS NOT DISTINCT FROM 'postgres'::regrole::oid AND p.proacl::text IS NOT DISTINCT FROM e.acl AS grants_match,
 (SELECT count(*)=16 FROM pg_constraint WHERE connamespace='ayman_private'::regnamespace AND convalidated AND confrelid='company_binding_private.finance_staff'::regclass) AS references_match,
 (SELECT count(*)=2 FROM pg_class WHERE oid IN ('company_binding_private.finance_staff'::regclass,'company_binding_private.finance_request'::regclass) AND relrowsecurity) AS private_rls
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature) ORDER BY e.signature;

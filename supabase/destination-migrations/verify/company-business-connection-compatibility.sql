-- Read-only classifier for the 20261118185001 per-project package.
-- Run after verifying the selected project and its own versioned verify query.
BEGIN READ ONLY;
WITH expected(company,ref) AS (VALUES
  ('thawabet','yuiwevtkskpnadgxshoz'),('srp','ubeopzisaiymwguqchvm'),
  ('mahmuda','pkvklrqjievifymscozs'),('ayman','xwrkcgiqbeksczvwqgux')
), marker AS (
  SELECT e.company,e.ref FROM expected e
  JOIN lead_inbox.installation i ON i.singleton AND (i.agency,i.project_ref)=(e.company,e.ref)
), objects AS (
  SELECT to_regnamespace('company_binding_private') AS ns,
    to_regclass('company_binding_private.member') AS member,
    to_regprocedure('public.company_business_binding(text)') AS binding,
    to_regprocedure('public.company_bound_website_reply(text,text,uuid,text,text,text,uuid,uuid,uuid,text)') AS reply
), checks AS (
  SELECT m.company,m.ref,o.ns,o.member,o.binding,o.reply,
    EXISTS (SELECT FROM pg_constraint c WHERE c.conrelid=o.member AND c.conname='verified_project_only'
      AND c.contype='c' AND c.convalidated AND pg_get_constraintdef(c.oid,false)=
        format('CHECK (((company = %L::text) AND (project_ref = %L::text)))',m.company,m.ref)) AS exact_project_constraint,
    EXISTS (SELECT FROM pg_proc p WHERE p.oid=o.binding AND NOT p.prosecdef
      AND md5(pg_get_functiondef(p.oid))='4ac63de1ee17ffd1d32fc30ebcf8c174') AS verified_binding_body,
    EXISTS (SELECT FROM pg_class WHERE oid=o.member AND relrowsecurity) AS binding_rls,
    (SELECT count(*)=1 AND bool_and(p.polname='own_verified_binding' AND p.polcmd='r' AND p.polpermissive
       AND p.polroles=ARRAY['authenticated'::regrole::oid] AND p.polwithcheck IS NULL
       AND md5(pg_get_expr(p.polqual,p.polrelid))='8a391bed22bc49206f746592aeddd04f')
     FROM pg_policy p WHERE p.polrelid=o.member) AS scoped_select_policy,
    (has_schema_privilege('authenticated',o.ns,'USAGE') AND NOT has_schema_privilege('anon',o.ns,'USAGE')
       AND has_table_privilege('authenticated',o.member,'SELECT')
       AND NOT has_table_privilege('authenticated',o.member,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       AND NOT has_table_privilege('anon',o.member,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       AND has_function_privilege('authenticated',o.binding,'EXECUTE')
       AND NOT has_function_privilege('anon',o.binding,'EXECUTE')) AS browser_grants_match
  FROM objects o LEFT JOIN marker m ON true
)
SELECT company,ref AS project_ref,exact_project_constraint,verified_binding_body,binding_rls,scoped_select_policy,browser_grants_match,
       reply IS NOT NULL AS website_reply_present,
       CASE WHEN company IS NULL OR (SELECT count(*) FROM marker)<>1 THEN 'unverified_project'
            WHEN ns IS NULL AND member IS NULL AND binding IS NULL AND reply IS NULL THEN 'absent'
            WHEN exact_project_constraint AND verified_binding_body AND binding_rls AND scoped_select_policy AND browser_grants_match AND reply IS NULL THEN 'scoped_base'
            WHEN verified_binding_body AND NOT exact_project_constraint AND reply IS NOT NULL THEN 'legacy_broad_review'
            ELSE 'existing_contract_review' END AS contract_state
FROM checks;
COMMIT;

-- Use the verified AL ISLAH project in the browser SQL Editor. Catalog metadata only.
-- Each row describes an actual schema or an exact public RPC used by a normal route.
-- No passenger data, grants, session tokens, function bodies or business writes.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path TO pg_catalog;

WITH agencies(agency, base_schema, private_schema, rpc_prefix) AS (
  VALUES ('alislah', 'public', 'app_private', NULL::text),
         ('thawabet', 'thawabet', 'thawabet_private', 'company'),
         ('srp', 'srp', 'srp_private', 'srp_company'),
         ('mahmuda', 'mahmuda', 'mahmuda_private', 'mahmuda_company'),
         ('ayman', 'ayman', 'ayman_private', 'ayman_company')
), schema_scope AS (
  SELECT agency, scope.name AS schema_name, n.oid AS schema_oid
  FROM agencies CROSS JOIN LATERAL (VALUES (base_schema), (private_schema)) scope(name)
  LEFT JOIN pg_namespace n ON n.nspname = scope.name
), roles AS (
  SELECT to_regrole('anon') AS guest, to_regrole('authenticated') AS staff,
         to_regrole('service_role') AS server
), tables AS (
  SELECT s.agency, s.schema_name, s.schema_oid, c.oid, c.relname, c.relrowsecurity,
    (has_schema_privilege(r.guest,s.schema_oid,'USAGE') AND has_table_privilege(r.guest,c.oid,'TRUNCATE'))
      OR (has_schema_privilege(r.staff,s.schema_oid,'USAGE') AND has_table_privilege(r.staff,c.oid,'TRUNCATE'))
      AS client_truncate,
    has_schema_privilege(r.guest,s.schema_oid,'USAGE') AND
      (has_any_column_privilege(r.guest,c.oid,'SELECT,INSERT,UPDATE') OR
       has_table_privilege(r.guest,c.oid,'DELETE,TRUNCATE')) AS guest_access,
    has_schema_privilege(r.staff,s.schema_oid,'USAGE') AND
      (has_any_column_privilege(r.staff,c.oid,'SELECT,INSERT,UPDATE') OR
       has_table_privilege(r.staff,c.oid,'DELETE,TRUNCATE')) AS staff_access
  FROM schema_scope s CROSS JOIN roles r
  LEFT JOIN pg_class c ON c.relnamespace=s.schema_oid AND c.relkind IN ('r','p')
), required(agency, signature, caller) AS (
  SELECT agency, 'public.app_my_' || agency || '_access()', 'authenticated'
  FROM agencies WHERE rpc_prefix IS NOT NULL
  UNION ALL
  SELECT agency, 'public.' || rpc_prefix || '_' || operation, 'service_role'
  FROM agencies CROSS JOIN (VALUES
    ('workspace_overview(uuid)'), ('workspace_report(uuid)'), ('chat_inbox_page(uuid,jsonb)'),
    ('lead_inbox(uuid,jsonb)'), ('customer_context(uuid,uuid)')
  ) methods(operation) WHERE rpc_prefix IS NOT NULL
  UNION ALL
  SELECT agency, 'public.' || operation, 'authenticated'
  FROM agencies CROSS JOIN (VALUES
    ('app_master_company_access(text)'), ('probashlink_staff_account(text,boolean,text,text)')
  ) methods(operation) WHERE rpc_prefix IS NOT NULL
  UNION ALL
  SELECT agency, 'public.probashlink_finance_document(text,uuid,uuid)', 'authenticated'
  FROM agencies WHERE agency IN ('mahmuda','ayman')
  UNION ALL
  SELECT 'alislah', 'public.app_can_access_record(text,text,text,uuid)', 'authenticated'
), routines AS (
  SELECT req.*, p.oid, p.prosecdef, r.guest, r.staff, r.server,
    has_function_privilege(r.guest,p.oid,'EXECUTE') AS guest_execute,
    has_function_privilege(r.staff,p.oid,'EXECUTE') AS staff_execute,
    has_function_privilege(r.server,p.oid,'EXECUTE') AS server_execute
  FROM required req CROSS JOIN roles r
  LEFT JOIN pg_proc p ON p.oid = to_regprocedure(req.signature)
), results AS (
  SELECT agency, 'schema' AS kind, schema_name AS object_name,
    jsonb_build_object('present', schema_oid IS NOT NULL,
      'table_count', count(oid),
      'rls_disabled', coalesce(jsonb_agg(relname ORDER BY relname) FILTER (WHERE NOT relrowsecurity),'[]'),
      'client_grant_without_rls', coalesce(jsonb_agg(relname ORDER BY relname)
          FILTER (WHERE NOT relrowsecurity AND (guest_access OR staff_access)),'[]'),
      'client_grant_with_rls', count(oid) FILTER (WHERE relrowsecurity AND (guest_access OR staff_access)),
      'client_truncate', coalesce(jsonb_agg(relname ORDER BY relname) FILTER (WHERE client_truncate),'[]'),
      'expected_roles_present', (SELECT guest IS NOT NULL AND staff IS NOT NULL AND server IS NOT NULL FROM roles)
    ) AS evidence
  FROM tables GROUP BY agency,schema_name,schema_oid
  UNION ALL
  SELECT agency, 'rpc', signature, jsonb_build_object(
    'present',oid IS NOT NULL,'expected_caller',caller,'security_definer',prosecdef,
    'anon_execute',guest_execute,'authenticated_execute',staff_execute,'service_role_execute',server_execute,
    'grant_matches_route', coalesce(oid IS NOT NULL AND guest IS NOT NULL AND staff IS NOT NULL AND server IS NOT NULL
        AND NOT guest_execute AND CASE WHEN caller='service_role' THEN server_execute AND NOT staff_execute
                                        ELSE staff_execute END,false))
  FROM routines
)
SELECT agency,kind,object_name,evidence FROM results ORDER BY agency,kind,object_name;
COMMIT;

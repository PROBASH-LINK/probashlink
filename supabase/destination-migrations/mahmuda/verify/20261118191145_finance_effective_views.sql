BEGIN READ ONLY;
SET LOCAL search_path=pg_catalog;
WITH expected(name,signature,columns,dependencies) AS (
 VALUES ('finance_costs_effective', '4b668ee2805f76c2abf5aef9ba2eaad5', '[["id","uuid"],["event_key","text"],["passport_id","bigint"],["service_id","uuid"],["expense_date","date"],["campaign","text"],["amount","numeric"],["category","text"],["note","text"],["proof","text"],["covered_elsewhere","boolean"],["actor","uuid"],["created_at","timestamp with time zone"]]'::jsonb, '[["mahmuda_private","finance_adjustments"],["mahmuda_private","finance_costs"]]'::jsonb), ('finance_events_effective', '237d050813bd58603fd645945a038168', '[["event_key","text"],["passport_id","bigint"],["service_id","uuid"],["kind","text"],["metadata","jsonb"],["milestone","text"],["amount","numeric"],["actor","uuid"],["proof","text"],["due_at","timestamp with time zone"],["created_at","timestamp with time zone"]]'::jsonb, '[["mahmuda_private","finance_adjustments"],["mahmuda_private","finance_events"],["mahmuda_private","finance_service_refunds"]]'::jsonb), ('finance_office_costs_effective', 'defc71a9ebc99cebbe9b7507124cc09f', '[["id","uuid"],["passport_id","bigint"],["amount","numeric"],["category","text"],["note","text"],["proof","text"],["expense_date","date"],["actor","uuid"],["created_at","timestamp with time zone"]]'::jsonb, '[["mahmuda_private","finance_adjustments"],["mahmuda_private","finance_office_costs"]]'::jsonb)
), observed AS (
 SELECT e.*, c.oid,c.relkind,c.reloptions,c.relowner,
    (SELECT jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod)) ORDER BY a.attnum)
     FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped) AS actual_columns,
    (SELECT jsonb_agg(jsonb_build_array(x.nspname,x.relname) ORDER BY x.nspname,x.relname)
     FROM (SELECT DISTINCT n.nspname,r.relname FROM pg_rewrite w JOIN pg_depend p ON p.classid='pg_rewrite'::regclass AND p.objid=w.oid
       JOIN pg_class r ON p.refclassid='pg_class'::regclass AND r.oid=p.refobjid JOIN pg_namespace n ON n.oid=r.relnamespace
       WHERE w.ev_class=c.oid AND r.oid<>c.oid) x) AS actual_dependencies,
    NOT EXISTS(SELECT FROM aclexplode(c.relacl) a WHERE a.grantee<>c.relowner)
      AND NOT EXISTS(SELECT FROM pg_attribute col CROSS JOIN LATERAL aclexplode(col.attacl) a WHERE col.attrelid=c.oid AND a.grantee<>c.relowner) AS owner_grants_only,
    NOT EXISTS(SELECT FROM pg_rewrite w JOIN pg_depend p ON p.classid='pg_rewrite'::regclass AND p.objid=w.oid
       WHERE w.ev_class=c.oid AND p.refclassid='pg_proc'::regclass) AS no_application_functions
 FROM expected e LEFT JOIN pg_class c ON c.relnamespace=to_regnamespace('mahmuda_private') AND c.relname=e.name
), result AS (
 SELECT name, COALESCE(relkind='v' AND md5(pg_get_viewdef(oid,false))=signature,false) AS source_definition,
      COALESCE(reloptions=ARRAY['security_invoker=true'],false) AS invokes_as_reader,
      COALESCE(actual_columns=columns AND actual_dependencies=dependencies,false) AS columns_and_inputs,
      owner_grants_only AND no_application_functions AND COALESCE(pg_get_userbyid(relowner)=current_user,false) AS closed,
      EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') AS correct_project,
      NOT EXISTS(SELECT FROM unnest(ARRAY['finance_adjustments', 'finance_costs', 'finance_events', 'finance_office_costs', 'finance_service_refunds']) t(name) LEFT JOIN pg_class r ON r.relnamespace=to_regnamespace('mahmuda_private') AND r.relname=t.name
         WHERE r.oid IS NULL OR r.relkind<>'r' OR NOT r.relrowsecurity) AS inputs_rls_enabled
 FROM observed
)
SELECT * FROM result ORDER BY name;
COMMIT;

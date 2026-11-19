-- Project-bound, ungranted finance views. Existing definitions must match or the transaction aborts.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $views$
DECLARE granted oid; unresolved text;
BEGIN
 IF NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux')
 THEN RAISE EXCEPTION 'Finance view destination mismatch'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('probashlink-closed-finance-views-ayman',0));
 
 IF to_regclass('ayman_private.finance_costs_effective') IS NULL THEN
   CREATE VIEW ayman_private.finance_costs_effective WITH (security_invoker=true) AS
 SELECT id,
    event_key,
    passport_id,
    service_id,
    expense_date,
    campaign,
    (amount + COALESCE(( SELECT sum(a.delta) AS sum
           FROM ayman_private.finance_adjustments a
          WHERE ((a.target_type = 'cost'::text) AND (a.target_id = (c.id)::text))), (0)::numeric)) AS amount,
    category,
    note,
    proof,
    covered_elsewhere,
    actor,
    created_at
   FROM ayman_private.finance_costs c;
   FOR granted IN SELECT DISTINCT g.grantee FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) g
     WHERE c.oid='ayman_private.finance_costs_effective'::regclass AND g.grantee<>c.relowner
   LOOP
     EXECUTE format('REVOKE ALL ON ayman_private.finance_costs_effective FROM %s',CASE WHEN granted=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(granted)) END);
   END LOOP;
 END IF;
 IF to_regclass('ayman_private.finance_events_effective') IS NULL THEN
   CREATE VIEW ayman_private.finance_events_effective WITH (security_invoker=true) AS
 SELECT e.event_key,
    e.passport_id,
    e.service_id,
    e.kind,
    e.metadata,
    e.milestone,
    (e.amount + COALESCE(( SELECT sum(a.delta) AS sum
           FROM ayman_private.finance_adjustments a
          WHERE ((a.target_type = 'ledger'::text) AND (a.target_id = e.event_key))), (0)::numeric)) AS amount,
    e.actor,
    e.proof,
    e.due_at,
    e.created_at
   FROM ayman_private.finance_events e
UNION ALL
 SELECT ('confirmed-refund:'::text || r.id) AS event_key,
    r.passport_id,
    r.service_id,
    'service_revenue'::text AS kind,
    '{}'::jsonb AS metadata,
    'refund'::text AS milestone,
    (- r.amount) AS amount,
    r.confirmed_by AS actor,
    r.proof,
    r.paid_at AS due_at,
    r.confirmed_at AS created_at
   FROM ayman_private.finance_service_refunds r
  WHERE (r.state = 'confirmed'::text);
   FOR granted IN SELECT DISTINCT g.grantee FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) g
     WHERE c.oid='ayman_private.finance_events_effective'::regclass AND g.grantee<>c.relowner
   LOOP
     EXECUTE format('REVOKE ALL ON ayman_private.finance_events_effective FROM %s',CASE WHEN granted=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(granted)) END);
   END LOOP;
 END IF;
 IF to_regclass('ayman_private.finance_office_costs_effective') IS NULL THEN
   CREATE VIEW ayman_private.finance_office_costs_effective WITH (security_invoker=true) AS
 SELECT id,
    passport_id,
    (amount + COALESCE(( SELECT sum(a.delta) AS sum
           FROM ayman_private.finance_adjustments a
          WHERE ((a.target_type = 'office_cost'::text) AND (a.target_id = (c.id)::text))), (0)::numeric)) AS amount,
    category,
    note,
    proof,
    expense_date,
    actor,
    created_at
   FROM ayman_private.finance_office_costs c;
   FOR granted IN SELECT DISTINCT g.grantee FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) g
     WHERE c.oid='ayman_private.finance_office_costs_effective'::regclass AND g.grantee<>c.relowner
   LOOP
     EXECUTE format('REVOKE ALL ON ayman_private.finance_office_costs_effective FROM %s',CASE WHEN granted=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(granted)) END);
   END LOOP;
 END IF;
 WITH expected(name,signature,columns,dependencies) AS (
 VALUES ('finance_costs_effective', '2cfe6ccf29c2e2301e1a09ecef3f0046', '[["id","uuid"],["event_key","text"],["passport_id","bigint"],["service_id","uuid"],["expense_date","date"],["campaign","text"],["amount","numeric"],["category","text"],["note","text"],["proof","text"],["covered_elsewhere","boolean"],["actor","uuid"],["created_at","timestamp with time zone"]]'::jsonb, '[["ayman_private","finance_adjustments"],["ayman_private","finance_costs"]]'::jsonb), ('finance_events_effective', 'c0517a251cc234590d8acce3baa317d4', '[["event_key","text"],["passport_id","bigint"],["service_id","uuid"],["kind","text"],["metadata","jsonb"],["milestone","text"],["amount","numeric"],["actor","uuid"],["proof","text"],["due_at","timestamp with time zone"],["created_at","timestamp with time zone"]]'::jsonb, '[["ayman_private","finance_adjustments"],["ayman_private","finance_events"],["ayman_private","finance_service_refunds"]]'::jsonb), ('finance_office_costs_effective', '21e93ac13fb6124b537a8aec927322fd', '[["id","uuid"],["passport_id","bigint"],["amount","numeric"],["category","text"],["note","text"],["proof","text"],["expense_date","date"],["actor","uuid"],["created_at","timestamp with time zone"]]'::jsonb, '[["ayman_private","finance_adjustments"],["ayman_private","finance_office_costs"]]'::jsonb)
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
 FROM expected e LEFT JOIN pg_class c ON c.relnamespace=to_regnamespace('ayman_private') AND c.relname=e.name
), result AS (
 SELECT name, COALESCE(relkind='v' AND md5(pg_get_viewdef(oid,false))=signature,false) AS source_definition,
      COALESCE(reloptions=ARRAY['security_invoker=true'],false) AS invokes_as_reader,
      COALESCE(actual_columns=columns AND actual_dependencies=dependencies,false) AS columns_and_inputs,
      owner_grants_only AND no_application_functions AND COALESCE(pg_get_userbyid(relowner)=current_user,false) AS closed,
      EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux') AS correct_project,
      NOT EXISTS(SELECT FROM unnest(ARRAY['finance_adjustments', 'finance_costs', 'finance_events', 'finance_office_costs', 'finance_service_refunds']) t(name) LEFT JOIN pg_class r ON r.relnamespace=to_regnamespace('ayman_private') AND r.relname=t.name
         WHERE r.oid IS NULL OR r.relkind<>'r' OR NOT r.relrowsecurity) AS inputs_rls_enabled
 FROM observed
)
 SELECT string_agg(name,', ' ORDER BY name) INTO unresolved FROM result
 WHERE NOT (source_definition AND invokes_as_reader AND columns_and_inputs AND closed AND correct_project AND inputs_rls_enabled);
 IF unresolved IS NOT NULL THEN RAISE EXCEPTION 'Closed finance view mismatch on %',unresolved; END IF;
END $views$;
COMMIT;

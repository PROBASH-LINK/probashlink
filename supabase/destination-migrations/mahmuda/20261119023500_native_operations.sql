-- Owner-only native Operations contracts for mahmuda. The install performs no business DML.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $guard$ BEGIN
 IF NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') THEN
  RAISE EXCEPTION 'WRONG_DESTINATION_PROJECT';
 END IF;
END $guard$;


DO $table$ BEGIN
 IF to_regclass('app_private.operations_passport_requests') IS NULL THEN
  CREATE TABLE app_private.operations_passport_requests(
    actor uuid NOT NULL,
    request_id uuid NOT NULL,
    company text NOT NULL,
    input jsonb NOT NULL,
    result jsonb NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT operations_passport_requests_actor_fkey FOREIGN KEY (actor) REFERENCES auth.users(id),
    CONSTRAINT operations_passport_requests_pkey PRIMARY KEY (actor, request_id),
    CONSTRAINT operations_passport_requests_company_check CHECK ((company = 'mahmuda'::text))
  );
  ALTER TABLE app_private.operations_passport_requests ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE app_private.operations_passport_requests FROM PUBLIC,anon,authenticated,service_role;
  
 END IF;
 IF (EXISTS (SELECT FROM pg_class WHERE oid='app_private.operations_passport_requests'::regclass AND relkind='r' AND relrowsecurity AND relowner='postgres'::regrole)
   AND (SELECT array_agg(attname||':'||format_type(atttypid,atttypmod)||':'||attnotnull::text||':'||attidentity::text||':'||coalesce(pg_get_expr(d.adbin,d.adrelid),'') ORDER BY attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid='app_private.operations_passport_requests'::regclass AND a.attnum>0 AND NOT a.attisdropped) = ARRAY['actor:uuid:true::','request_id:uuid:true::','company:text:true::','input:jsonb:true::','result:jsonb:true::','created_at:timestamp with time zone:true::now()']
   AND (SELECT count(*)=3 AND bool_and(convalidated AND ((conname='operations_passport_requests_actor_fkey' AND pg_get_constraintdef(oid)='FOREIGN KEY (actor) REFERENCES auth.users(id)') OR (conname='operations_passport_requests_pkey' AND pg_get_constraintdef(oid)='PRIMARY KEY (actor, request_id)') OR (conname='operations_passport_requests_company_check' AND pg_get_constraintdef(oid)='CHECK ((company = ''mahmuda''::text))'))) FROM pg_constraint WHERE conrelid='app_private.operations_passport_requests'::regclass AND contype IN ('p','c','f','u','x'))
   AND NOT EXISTS (SELECT FROM pg_policy WHERE polrelid='app_private.operations_passport_requests'::regclass)
   AND NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='app_private.operations_passport_requests'::regclass AND NOT tgisinternal)
   AND NOT EXISTS (SELECT FROM pg_class t CROSS JOIN LATERAL aclexplode(coalesce(t.relacl,acldefault('r',t.relowner))) e WHERE t.oid='app_private.operations_passport_requests'::regclass AND e.grantee<>t.relowner)) IS NOT TRUE THEN RAISE EXCEPTION 'OPERATIONS_TABLE_CHANGED operations_passport_requests'; END IF;
END $table$;

DO $table$ BEGIN
 IF to_regclass('app_private.operations_work_audit') IS NULL THEN
  CREATE TABLE app_private.operations_work_audit(
    id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    company text NOT NULL,
    actor_id uuid NOT NULL,
    passport_id bigint NOT NULL,
    field text NOT NULL,
    previous_value text,
    new_value text NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT operations_work_audit_pkey PRIMARY KEY (id),
    CONSTRAINT operations_work_audit_company_check CHECK ((company = 'mahmuda'::text))
  );
  ALTER TABLE app_private.operations_work_audit ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE app_private.operations_work_audit FROM PUBLIC,anon,authenticated,service_role;
  REVOKE ALL ON SEQUENCE app_private.operations_work_audit_id_seq FROM PUBLIC,anon,authenticated,service_role;
 END IF;
 IF (EXISTS (SELECT FROM pg_class WHERE oid='app_private.operations_work_audit'::regclass AND relkind='r' AND relrowsecurity AND relowner='postgres'::regrole)
   AND (SELECT array_agg(attname||':'||format_type(atttypid,atttypmod)||':'||attnotnull::text||':'||attidentity::text||':'||coalesce(pg_get_expr(d.adbin,d.adrelid),'') ORDER BY attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid='app_private.operations_work_audit'::regclass AND a.attnum>0 AND NOT a.attisdropped) = ARRAY['id:bigint:true:a:','company:text:true::','actor_id:uuid:true::','passport_id:bigint:true::','field:text:true::','previous_value:text:false::','new_value:text:true::','created_at:timestamp with time zone:true::now()']
   AND (SELECT count(*)=2 AND bool_and(convalidated AND ((conname='operations_work_audit_pkey' AND pg_get_constraintdef(oid)='PRIMARY KEY (id)') OR (conname='operations_work_audit_company_check' AND pg_get_constraintdef(oid)='CHECK ((company = ''mahmuda''::text))'))) FROM pg_constraint WHERE conrelid='app_private.operations_work_audit'::regclass AND contype IN ('p','c','f','u','x'))
   AND NOT EXISTS (SELECT FROM pg_policy WHERE polrelid='app_private.operations_work_audit'::regclass)
   AND NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='app_private.operations_work_audit'::regclass AND NOT tgisinternal)
   AND NOT EXISTS (SELECT FROM pg_class t CROSS JOIN LATERAL aclexplode(coalesce(t.relacl,acldefault('r',t.relowner))) e WHERE t.oid='app_private.operations_work_audit'::regclass AND e.grantee<>t.relowner)
   AND EXISTS (SELECT FROM pg_class seq WHERE seq.oid=to_regclass(pg_get_serial_sequence('app_private.operations_work_audit','id')) AND seq.relowner='postgres'::regrole AND NOT EXISTS (SELECT FROM aclexplode(coalesce(seq.relacl,acldefault('s',seq.relowner))) e WHERE e.grantee<>seq.relowner))) IS NOT TRUE THEN RAISE EXCEPTION 'OPERATIONS_TABLE_CHANGED operations_work_audit'; END IF;
END $table$;

DO $install$
DECLARE proc regprocedure := to_regprocedure('app_private.operations_local_staff_aliases(text,bigint)');
BEGIN
 IF proc IS NULL THEN
  EXECUTE $create$CREATE OR REPLACE FUNCTION app_private.operations_local_staff_aliases(p_company text, p_staff bigint)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result text[];
BEGIN
 IF p_company IS DISTINCT FROM 'mahmuda' OR p_staff IS NULL THEN RETURN ARRAY[]::text[]; END IF;
 SELECT coalesce(array_agg(DISTINCT alias),'{}') INTO result FROM (
   SELECT lower(btrim(username)) AS alias FROM mahmuda.staff_list WHERE id=p_staff
   UNION SELECT lower(btrim(name)) FROM mahmuda.staff_list WHERE id=p_staff
   UNION SELECT a.alias FROM app_private.employee_name_aliases a WHERE a.company=p_company AND a.staff_id=p_staff
 ) a WHERE nullif(alias,'') IS NOT NULL;
 RETURN result;
END
$function$$create$;
  REVOKE ALL ON FUNCTION app_private.operations_local_staff_aliases(text,bigint) FROM PUBLIC,anon,authenticated,service_role;
  proc := to_regprocedure('app_private.operations_local_staff_aliases(text,bigint)');
 END IF;
 IF md5(pg_get_functiondef(proc)) IS DISTINCT FROM '2be8904c80a990783049cad3fc4bc102' OR NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid=proc AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
 ) THEN RAISE EXCEPTION 'OPERATIONS_FUNCTION_CHANGED app_private.operations_local_staff_aliases(text,bigint)'; END IF;
END $install$;

DO $install$
DECLARE proc regprocedure := to_regprocedure('app_private.operations_staff_aliases(text,bigint)');
BEGIN
 IF proc IS NULL THEN
  EXECUTE $create$CREATE OR REPLACE FUNCTION app_private.operations_staff_aliases(p_company text, p_staff bigint)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE schema_name text;result text[];
BEGIN
 IF p_company IS NULL OR p_company<>'mahmuda' OR p_staff IS NULL THEN RETURN ARRAY[]::text[];END IF;
 schema_name:='mahmuda';
 EXECUTE format($query$
  SELECT coalesce(array_agg(a.alias ORDER BY a.alias),ARRAY[]::text[])
  FROM unnest(app_private.operations_local_staff_aliases($1,$2)) a(alias)
  WHERE EXISTS(SELECT 1 FROM %I.staff_list current_staff WHERE current_staff.id=$2)
   AND NOT EXISTS(SELECT 1 FROM %I.staff_list other_staff WHERE other_staff.id<>$2
    AND a.alias=ANY(app_private.operations_local_staff_aliases($1,other_staff.id)))
 $query$,schema_name,schema_name) INTO result USING p_company,p_staff;
 RETURN coalesce(result,ARRAY[]::text[]);
END $function$$create$;
  REVOKE ALL ON FUNCTION app_private.operations_staff_aliases(text,bigint) FROM PUBLIC,anon,authenticated,service_role;
  proc := to_regprocedure('app_private.operations_staff_aliases(text,bigint)');
 END IF;
 IF md5(pg_get_functiondef(proc)) IS DISTINCT FROM '675ba4dbd82b8ae722f7d7d956b212dd' OR NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid=proc AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
 ) THEN RAISE EXCEPTION 'OPERATIONS_FUNCTION_CHANGED app_private.operations_staff_aliases(text,bigint)'; END IF;
END $install$;

DO $install$
DECLARE proc regprocedure := to_regprocedure('app_private.operations_actor(text)');
BEGIN
 IF proc IS NULL THEN
  EXECUTE $create$CREATE OR REPLACE FUNCTION app_private.operations_actor(p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE binding jsonb; sid bigint; aliases text[];
BEGIN
 IF p_company IS DISTINCT FROM 'mahmuda' OR auth.uid() IS NULL OR NOT EXISTS (
   SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs'
 ) THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 binding:=public.company_business_binding(p_company);
 IF binding->>'subject' IS DISTINCT FROM auth.uid()::text OR binding->>'company' IS DISTINCT FROM p_company
   OR binding->>'project_ref' IS DISTINCT FROM 'pkvklrqjievifymscozs' OR binding->>'identity_scope' IS DISTINCT FROM 'company'
   OR binding->>'company_role' IS DISTINCT FROM 'operations' OR app_private.session_is_active() IS NOT TRUE
   OR app_private.employee_account_ready(auth.uid()) IS NOT TRUE OR mahmuda_private.staff_role(auth.uid()) IS DISTINCT FROM 'operations'
 THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 SELECT s.id INTO sid FROM mahmuda_private.memberships m JOIN mahmuda.staff_list s ON s.id=m.staff_id
 WHERE m.auth_user_id=auth.uid() AND m.active AND m.access_role='operations' AND m.verified_at IS NOT NULL
 AND m.verified_by IS NOT NULL AND s.role='Operations' AND s.id::text=binding->>'target_staff';
 IF sid IS NULL THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 aliases:=app_private.operations_staff_aliases(p_company,sid);
 IF coalesce(cardinality(aliases),0)=0 THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('id',sid,'company',p_company,'aliases',to_jsonb(aliases));
END
$function$$create$;
  REVOKE ALL ON FUNCTION app_private.operations_actor(text) FROM PUBLIC,anon,authenticated,service_role;
  proc := to_regprocedure('app_private.operations_actor(text)');
 END IF;
 IF md5(pg_get_functiondef(proc)) IS DISTINCT FROM 'ecc5da2cd11347beceaf43c36957ee77' OR NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid=proc AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
 ) THEN RAISE EXCEPTION 'OPERATIONS_FUNCTION_CHANGED app_private.operations_actor(text)'; END IF;
END $install$;

DO $install$
DECLARE proc regprocedure := to_regprocedure('app_private.operations_entry_staffs(text)');
BEGIN
 IF proc IS NULL THEN
  EXECUTE $create$CREATE OR REPLACE FUNCTION app_private.operations_entry_staffs(p_company text)
 RETURNS TABLE(id bigint, name text, username text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF p_company IS DISTINCT FROM 'mahmuda' THEN RAISE EXCEPTION 'INVALID_COMPANY' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT s.id::bigint,s.name::text,s.username::text FROM mahmuda.staff_list s
 WHERE s.role IN ('Admin','HR','Operations','Staff') AND nullif(btrim(s.name),'') IS NOT NULL
 AND NOT EXISTS(SELECT FROM mahmuda_private.memberships m WHERE m.staff_id=s.id AND (NOT m.active OR m.access_role='owner'))
 AND NOT EXISTS(SELECT FROM app_private.employee_deletions d WHERE d.company=p_company AND d.staff_id=s.id)
 AND NOT EXISTS(SELECT FROM app_private.employee_transfers t WHERE t.company=p_company AND t.staff_id=s.id)
 AND (SELECT count(*) FROM mahmuda.staff_list other WHERE lower(btrim(other.name))=lower(btrim(s.name)))=1
 ORDER BY s.name,s.id;
END
$function$$create$;
  REVOKE ALL ON FUNCTION app_private.operations_entry_staffs(text) FROM PUBLIC,anon,authenticated,service_role;
  proc := to_regprocedure('app_private.operations_entry_staffs(text)');
 END IF;
 IF md5(pg_get_functiondef(proc)) IS DISTINCT FROM '285789154e0ea5972752eb7aca1a5e17' OR NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid=proc AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
 ) THEN RAISE EXCEPTION 'OPERATIONS_FUNCTION_CHANGED app_private.operations_entry_staffs(text)'; END IF;
END $install$;

DO $install$
DECLARE proc regprocedure := to_regprocedure('app_private.operations_work_record(jsonb)');
BEGIN
 IF proc IS NULL THEN
  EXECUTE $create$CREATE OR REPLACE FUNCTION app_private.operations_work_record(p_record jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 SELECT jsonb_object_agg(k,p_record->k) FROM unnest(ARRAY[
 'id','name','passport_no','staff','country','medical_status','takamol_ticket_status','takamol_status',
 'visa_status','bmet_training_status','bmet_status','police_status','fit_card_status','ticket_status','tasheer_status'
 ]) k
$function$$create$;
  REVOKE ALL ON FUNCTION app_private.operations_work_record(jsonb) FROM PUBLIC,anon,authenticated,service_role;
  proc := to_regprocedure('app_private.operations_work_record(jsonb)');
 END IF;
 IF md5(pg_get_functiondef(proc)) IS DISTINCT FROM '14d8cc47a7fd810154b0ac60ffb3fd07' OR NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid=proc AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
 ) THEN RAISE EXCEPTION 'OPERATIONS_FUNCTION_CHANGED app_private.operations_work_record(jsonb)'; END IF;
END $install$;

DO $install$
DECLARE proc regprocedure := to_regprocedure('app_private.operations_require_write_contracts()');
BEGIN
 IF proc IS NULL THEN
  EXECUTE $create$CREATE OR REPLACE FUNCTION app_private.operations_require_write_contracts()
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
 IF current_setting('session_replication_role')<>'origin' OR EXISTS (
  SELECT FROM (VALUES
  ('mahmuda.passport_list','mahmuda_finance_contract_guard','CREATE TRIGGER mahmuda_finance_contract_guard BEFORE INSERT OR UPDATE ON mahmuda.passport_list FOR EACH ROW EXECUTE FUNCTION mahmuda_private.finance_guard_passport()','1717055d7b4bf3c0adcf6a478f47c4c5'),
  ('mahmuda.passport_list','mahmuda_finance_passport_events','CREATE TRIGGER mahmuda_finance_passport_events AFTER INSERT OR UPDATE ON mahmuda.passport_list FOR EACH ROW EXECUTE FUNCTION mahmuda_private.finance_passport_changed()','b4af85311582ffb43cec706fd6d39a76'),
  ('mahmuda.passport_list','passport_reader_attach_uploads','CREATE TRIGGER passport_reader_attach_uploads BEFORE INSERT ON mahmuda.passport_list FOR EACH ROW EXECUTE FUNCTION app_private.passport_reader_attach_uploads(''mahmuda'')','e54be2632c3931bde3ca1d02a4cdd8b7'),
  ('mahmuda.passport_list','staff_transfer_assignment','CREATE TRIGGER staff_transfer_assignment BEFORE INSERT OR UPDATE OF staff ON mahmuda.passport_list FOR EACH ROW EXECUTE FUNCTION app_private.staff_transfer_assignment_guard(''staff'', ''mahmuda'')','ed7abbfd157a662e63d22ffb4cfcec3b'),
  ('mahmuda.passport_list','zzzz_central_services_guard','CREATE TRIGGER zzzz_central_services_guard BEFORE INSERT OR DELETE OR UPDATE ON mahmuda.passport_list FOR EACH ROW EXECUTE FUNCTION central_services_private.passport_guard(''mahmuda'')','cd5320834c2f2f79caf8a19733bd5dcb'),
  ('mahmuda.staff_commissions','mahmuda_finance_legacy_commission','CREATE TRIGGER mahmuda_finance_legacy_commission BEFORE INSERT OR UPDATE ON mahmuda.staff_commissions FOR EACH ROW EXECUTE FUNCTION mahmuda_private.finance_legacy_commission_guard()','1407e77470ef6f7628785da8acb55545')
  ) AS e(relation,trigger_name,definition,function_hash)
  WHERE NOT EXISTS (SELECT FROM pg_catalog.pg_trigger t WHERE t.tgrelid=to_regclass(e.relation)
   AND t.tgname=e.trigger_name AND t.tgenabled IN ('O','A') AND NOT t.tgisinternal
   AND pg_get_triggerdef(t.oid,false)=e.definition AND md5(pg_get_functiondef(t.tgfoid))=e.function_hash)
 ) THEN RAISE EXCEPTION 'OPERATIONS_WRITE_CONTRACTS_UNAVAILABLE' USING ERRCODE='55000'; END IF;
END
$function$$create$;
  REVOKE ALL ON FUNCTION app_private.operations_require_write_contracts() FROM PUBLIC,anon,authenticated,service_role;
  proc := to_regprocedure('app_private.operations_require_write_contracts()');
 END IF;
 IF md5(pg_get_functiondef(proc)) IS DISTINCT FROM '76b3527dca9f13d86d3986f9216eefad' OR NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid=proc AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
 ) THEN RAISE EXCEPTION 'OPERATIONS_FUNCTION_CHANGED app_private.operations_require_write_contracts()'; END IF;
END $install$;

DO $install$
DECLARE proc regprocedure := to_regprocedure('public.app_operations_registration_options(text)');
BEGIN
 IF proc IS NULL THEN
  EXECUTE $create$CREATE OR REPLACE FUNCTION public.app_operations_registration_options(p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor jsonb:=app_private.operations_actor(p_company);target text;categories jsonb;label text;policy_rate text;
begin
 target:='mahmuda';
 execute format('select name from %I.staff_list where id=$1',target) into label using (actor->>'id')::bigint;
 execute format('select coalesce(jsonb_agg(jsonb_build_object(''trade'',w.trade,''type'',coalesce(w.type,''Normal''),''rate'',w.rate) order by w.trade,w.type),''[]''::jsonb) from %I.work_categories w where coalesce(to_jsonb(w)->>''destination'',to_jsonb(w)->>''country'',''Saudi Arabia'')=''Saudi Arabia'' and replace(w.rate,'','','''')~''^[0-9]+(\.[0-9]{1,2})?$'' and replace(w.rate,'','','''')::numeric>0',target) into categories;
 if p_company in ('mahmuda','ayman') then
  execute format('select (f.terms->>''baseAmount'') from %I.finance_policy_versions f where f.id=(select id from %I.finance_current_policy()) and exists(select 1 from %I.finance_settings where singleton and enabled)',p_company||'_private',p_company||'_private',p_company||'_private') into policy_rate;
  if policy_rate is not null then select coalesce(jsonb_agg(j||jsonb_build_object('rate',policy_rate)),'[]'::jsonb) into categories from jsonb_array_elements(categories) j;end if;
 end if;
 return jsonb_build_object('company',p_company,'staff',label,'staffs',coalesce((select jsonb_agg(to_jsonb(st)) from app_private.operations_entry_staffs(p_company) st),'[]'::jsonb),'categories',categories);
end $function$$create$;
  REVOKE ALL ON FUNCTION public.app_operations_registration_options(text) FROM PUBLIC,anon,authenticated,service_role;
  proc := to_regprocedure('public.app_operations_registration_options(text)');
 END IF;
 IF md5(pg_get_functiondef(proc)) IS DISTINCT FROM 'fa338e245e08add9379f8fd797ad1401' OR NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid=proc AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
 ) THEN RAISE EXCEPTION 'OPERATIONS_FUNCTION_CHANGED public.app_operations_registration_options(text)'; END IF;
END $install$;

DO $install$
DECLARE proc regprocedure := to_regprocedure('public.app_operations_passport_page(text,text,integer,text,text,text,bigint)');
BEGIN
 IF proc IS NULL THEN
  EXECUTE $create$CREATE OR REPLACE FUNCTION public.app_operations_passport_page(p_company text, p_view text, p_page integer DEFAULT 0, p_search text DEFAULT ''::text, p_status text DEFAULT 'All'::text, p_staff text DEFAULT ''::text, p_id bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor jsonb:=app_private.operations_actor(p_company); target text:='mahmuda'; fields text[]; projection text; predicate text; country_clause text:='true'; age_clause text:='true'; rows jsonb;total bigint;stats jsonb;options jsonb;page_size integer;record jsonb;version text;
BEGIN
 IF p_view IS NULL OR p_status IS NULL OR p_view NOT IN ('list','workflow','record') OR p_page IS NULL OR p_page<0 OR p_page>10000 OR length(coalesce(p_search,''))>80 OR length(coalesce(p_staff,''))>160 OR p_status NOT IN ('All','Active','Processing','Issued','Delivered') THEN RAISE EXCEPTION 'INVALID_FILTER' USING errcode='22023';END IF;
 fields:=ARRAY['id','unique_id','name','passport_no','mobile','whatsapp_no','category','staff','due','status','amount','paid','date','age','referred_by','is_free_medical','takamol_status','country'];
 IF p_view='workflow' THEN fields:=fields||ARRAY['visa_issued_date','medical_status','takamol_ticket_status','takamol_type','takamol_fee','police_status','visa_status','bmet_training_status','bmet_status','ticket_status','tasheer_status','fit_card_status','flight_date','ksa_status_note','ksa_status','in_room_date','in_work_date','iqama_no'];END IF;
 IF p_view='record' THEN fields:=fields||ARRAY['passport_scan'];END IF;
 SELECT string_agg(format('%L,p.%I',column_name,column_name),',') INTO projection FROM information_schema.columns WHERE table_schema=target AND table_name='passport_list' AND column_name=ANY(fields);
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=target AND table_name='passport_list' AND column_name='country') THEN country_clause:='p.country=''Saudi Arabia''';END IF;
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=target AND table_name='passport_list' AND column_name='age') THEN age_clause:='(p.age IS NULL OR p.age::text<>''9999'')';END IF;
 IF p_view='record' THEN
  IF p_id IS NULL OR p_id<=0 THEN RAISE EXCEPTION 'INVALID_PASSPORT' USING errcode='22023';END IF;
  EXECUTE format('select jsonb_build_object(%s) from %I.passport_list p where p.id=$1 and %s and %s',projection,target,country_clause,age_clause) INTO record USING p_id;
  IF record IS NULL THEN RAISE EXCEPTION 'PASSPORT_ACCESS_DENIED' USING errcode='42501';END IF;
  version:=md5(jsonb_build_array(record->'name',record->'passport_no',record->'mobile',record->'staff',record->'passport_scan')::text);
  RETURN jsonb_build_object('company',p_company,'passport',(record-'passport_scan')||jsonb_build_object('editVersion',version));
 END IF;
 options:=public.app_operations_registration_options(p_company);
 predicate:=format('%s AND %s AND ($1='''' OR p.name ILIKE ''%%''||$1||''%%'' OR p.passport_no ILIKE ''%%''||$1||''%%'' OR p.unique_id ILIKE ''%%''||$1||''%%'') AND ($2='''' OR p.staff=$2) AND ($3=''All'' OR ($3=''Active'' AND p.status IN (''Active'',''Pending'')) OR ($3=''Processing'' AND p.status IN (''Visa Requested'',''Processing'')) OR ($3=''Issued'' AND p.status IN (''Visa Issued'',''Issued'')) OR ($3=''Delivered'' AND p.status=''Delivered''))',country_clause,age_clause);
 EXECUTE format('select count(*) from %I.passport_list p where %s',target,predicate) INTO total USING coalesce(p_search,''),coalesce(p_staff,''),p_status;
 page_size:=CASE WHEN p_view='workflow' THEN 10000 ELSE 10 END;
 IF p_view='workflow' AND total>10000 THEN RAISE EXCEPTION 'WORKFLOW_LIST_TOO_LARGE' USING errcode='54000';END IF;
 EXECUTE format('select coalesce(jsonb_agg(j order by id desc),''[]''::jsonb) from (select p.id,jsonb_build_object(%s) j from %I.passport_list p where %s order by p.id desc limit $4 offset $5) x',projection,target,predicate) INTO rows USING coalesce(p_search,''),coalesce(p_staff,''),p_status,page_size,CASE WHEN p_view='workflow' THEN 0 ELSE p_page*10 END;
 EXECUTE format('select jsonb_build_object(''total'',count(*),''currentMonth'',count(*) filter(where left(p.date::text,7)=to_char(now() at time zone ''Asia/Dhaka'',''YYYY-MM'')),''previousMonth'',count(*) filter(where left(p.date::text,7)=to_char((now() at time zone ''Asia/Dhaka'')-interval ''1 month'',''YYYY-MM''))) from %I.passport_list p where %s and %s',target,country_clause,age_clause) INTO stats;
 RETURN jsonb_build_object('company',p_company,'page',p_page,'pageSize',page_size,'total',total,'rows',rows,'stats',stats,'staff',options->'staffs','categories',options->'categories');
END $function$$create$;
  REVOKE ALL ON FUNCTION public.app_operations_passport_page(text,text,integer,text,text,text,bigint) FROM PUBLIC,anon,authenticated,service_role;
  proc := to_regprocedure('public.app_operations_passport_page(text,text,integer,text,text,text,bigint)');
 END IF;
 IF md5(pg_get_functiondef(proc)) IS DISTINCT FROM '75e835601653ec87a4cee4273d15488f' OR NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid=proc AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
 ) THEN RAISE EXCEPTION 'OPERATIONS_FUNCTION_CHANGED public.app_operations_passport_page(text,text,integer,text,text,text,bigint)'; END IF;
END $install$;

DO $install$
DECLARE proc regprocedure := to_regprocedure('public.app_operations_work(text,bigint,integer)');
BEGIN
 IF proc IS NULL THEN
  EXECUTE $create$CREATE OR REPLACE FUNCTION public.app_operations_work(p_company text, p_after bigint DEFAULT 0, p_limit integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
DECLARE a jsonb; aliases text[]; target_schema text; items jsonb; result jsonb;
BEGIN
 a:=app_private.operations_actor(p_company);
 IF p_after IS NULL OR p_after<0 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'INVALID_FILTER' USING ERRCODE='22023'; END IF;
 SELECT array_agg(value) INTO aliases FROM jsonb_array_elements_text(a->'aliases');
 target_schema:='mahmuda';
 EXECUTE format('SELECT coalesce(jsonb_agg((app_private.operations_work_record(to_jsonb(p))||jsonb_build_object(''can_update'',lower(btrim(p.staff))=ANY($2))) ORDER BY p.id),''[]''::jsonb) FROM (SELECT * FROM %I.passport_list WHERE id>$1 ORDER BY id LIMIT $3) p',target_schema)
  INTO items USING p_after,aliases,p_limit+1;
 SELECT coalesce(jsonb_agg(value ORDER BY ordinal),'[]'::jsonb) INTO result FROM jsonb_array_elements(items) WITH ORDINALITY e(value,ordinal) WHERE ordinal<=p_limit;
 RETURN jsonb_build_object('rows',result,'nextCursor',CASE WHEN jsonb_array_length(items)>p_limit THEN result->(p_limit-1)->>'id' ELSE NULL END);
END $function$$create$;
  REVOKE ALL ON FUNCTION public.app_operations_work(text,bigint,integer) FROM PUBLIC,anon,authenticated,service_role;
  proc := to_regprocedure('public.app_operations_work(text,bigint,integer)');
 END IF;
 IF md5(pg_get_functiondef(proc)) IS DISTINCT FROM 'bebc89863e795e647473aef5c3c9a61e' OR NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid=proc AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
 ) THEN RAISE EXCEPTION 'OPERATIONS_FUNCTION_CHANGED public.app_operations_work(text,bigint,integer)'; END IF;
END $install$;

DO $install$
DECLARE proc regprocedure := to_regprocedure('public.app_operations_work_update(text,bigint,text,text,text)');
BEGIN
 IF proc IS NULL THEN
  EXECUTE $create$CREATE OR REPLACE FUNCTION public.app_operations_work_update(p_company text, p_id bigint, p_field text, p_value text, p_expected text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
DECLARE a jsonb; aliases text[]; target_schema text; previous jsonb; saved jsonb;
 allowed constant jsonb='{"medical_status":["FIT","UNFIT","IN-PROGRESS","UNDER REVIEW"],"takamol_ticket_status":["LOAD-UNLOAD WORKER","WAREHOUSE WORKER","TRANSPORT CAR WORKER","PACKAGING WORKER"],"takamol_status":["LOAD-UNLOAD WORKER","WAREHOUSE WORKER","TRANSPORT CAR WORKER","PACKAGING WORKER"],"tasheer_status":["MISSED","DONE"],"police_status":["NO","YES"],"fit_card_status":["NOT UPDATE","UPDATED"],"visa_status":["DONE"],"bmet_training_status":["DONE"],"bmet_status":["COMPLETE"],"ticket_status":["BOOKING","ISSUE"]}';
BEGIN
 a:=app_private.operations_actor(p_company);
 IF p_id IS NULL OR p_id<1 OR p_field IS NULL OR NOT(allowed?p_field) OR p_value IS NULL OR NOT((allowed->p_field)?p_value) OR length(p_expected)>300 THEN
  RAISE EXCEPTION 'INVALID_WORKFLOW_VALUE' USING ERRCODE='22023';
 END IF;
 SELECT array_agg(value) INTO aliases FROM jsonb_array_elements_text(a->'aliases');
 target_schema:='mahmuda';
 EXECUTE format('SELECT to_jsonb(p) FROM %I.passport_list p WHERE id=$1 AND lower(btrim(staff))=ANY($2) FOR UPDATE',target_schema) INTO previous USING p_id,aliases;
 IF previous IS NULL THEN RAISE EXCEPTION 'OPERATIONS_RECORD_DENIED' USING ERRCODE='42501'; END IF;
 IF previous->>p_field IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='PT409'; END IF;
 -- The existing central-service and workflow triggers still run and may reject guarded stages.
 IF previous->>p_field IS DISTINCT FROM p_value THEN
  PERFORM app_private.operations_require_write_contracts();
  EXECUTE format('UPDATE %I.passport_list p SET %I=$1 WHERE id=$2 RETURNING to_jsonb(p)',target_schema,p_field) INTO saved USING p_value,p_id;
  INSERT INTO app_private.operations_work_audit(company,actor_id,passport_id,field,previous_value,new_value)
   VALUES(p_company,auth.uid(),p_id,p_field,p_expected,p_value);
 ELSE saved:=previous;
 END IF;
 RETURN jsonb_build_object('record',app_private.operations_work_record(saved)||jsonb_build_object('can_update',true));
END $function$$create$;
  REVOKE ALL ON FUNCTION public.app_operations_work_update(text,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
  proc := to_regprocedure('public.app_operations_work_update(text,bigint,text,text,text)');
 END IF;
 IF md5(pg_get_functiondef(proc)) IS DISTINCT FROM 'd53bdd6af6cd6df30eca484c9a40e4c6' OR NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid=proc AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
 ) THEN RAISE EXCEPTION 'OPERATIONS_FUNCTION_CHANGED public.app_operations_work_update(text,bigint,text,text,text)'; END IF;
END $install$;

DO $install$
DECLARE proc regprocedure := to_regprocedure('public.app_operations_register_passport(text,uuid,jsonb)');
BEGIN
 IF proc IS NULL THEN
  EXECUTE $create$CREATE OR REPLACE FUNCTION public.app_operations_register_passport(p_company text, p_request_id uuid, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor jsonb:=app_private.operations_actor(p_company);target text;label text;payload jsonb;old app_private.operations_passport_requests%rowtype;result jsonb;rate numeric;commission numeric;pid bigint;number text;stamp date;medical numeric;
begin
 if p_request_id is null or p_input is null or jsonb_typeof(p_input)<>'object' or length(p_input::text)>2048 or exists(select 1 from jsonb_object_keys(p_input) k where k not in ('name','passport_no','mobile','category','rateType','date','staffId','medical_fee')) then raise exception 'INVALID_PASSPORT' using errcode='22023';end if;
 if coalesce(p_input->>'staffId','') !~ '^[1-9][0-9]{0,17}$' or coalesce(btrim(p_input->>'name'),'') !~ '^.{2,160}$' or coalesce(p_input->>'name','')~'[[:cntrl:]]' or coalesce(p_input->>'passport_no','')!~'^[A-Z0-9]{5,20}$' or coalesce(p_input->>'mobile','')!~'^\+?[0-9 ()-]{7,24}$' or coalesce(p_input->>'category','')='' or length(p_input->>'category')>160 or (coalesce(p_input->>'rateType','')='' or length(p_input->>'rateType')>50) then raise exception 'INVALID_PASSPORT' using errcode='22023';end if;
 if p_input?'medical_fee' and (jsonb_typeof(p_input->'medical_fee') not in ('string','number') or coalesce(p_input->>'medical_fee','')!~'^[0-9]{1,7}(\.[0-9]{1,2})?$') then raise exception 'INVALID_MEDICAL_FEE' using errcode='22023';end if;
 medical:=coalesce(p_input->>'medical_fee',medical::text)::numeric;
 if medical<0 or medical>1000000 then raise exception 'INVALID_MEDICAL_FEE' using errcode='22023';end if;
 stamp:=(p_input->>'date')::date;if stamp is null or stamp>(now() at time zone 'Asia/Dhaka')::date then raise exception 'INVALID_DATE' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('operations-passport-request:'||auth.uid()::text||':'||p_request_id::text,0));
 select * into old from app_private.operations_passport_requests q where q.actor=auth.uid() and q.request_id=p_request_id;
 if found then if old.company<>p_company or old.input<>p_input then raise exception 'REQUEST_CONFLICT' using errcode='PT409';end if;return old.result;end if;
 perform app_private.operations_require_write_contracts();
 target:='mahmuda';
 perform pg_advisory_xact_lock(hashtextextended('operations-passport-entry:'||p_company,0));
 select st.name into label from app_private.operations_entry_staffs(p_company) st where st.id=(p_input->>'staffId')::bigint;
 if label is null then raise exception 'SELECT_COMPANY_STAFF' using errcode='22023';end if;
 execute format('select count(*) from %I.passport_list where upper(btrim(passport_no))=$1',target) into pid using p_input->>'passport_no';
 if pid>0 then raise exception 'PASSPORT_ALREADY_EXISTS' using errcode='PT409';end if;
 payload:=(p_input-'staffId'-'medical_fee')||jsonb_build_object('staff',label,'medical_fee',medical::text,'scan',null);
  IF to_regprocedure('public.mahmuda_company_operations_save(uuid,uuid,text,jsonb)') IS NULL OR
     md5(pg_get_functiondef(to_regprocedure('public.mahmuda_company_operations_save(uuid,uuid,text,jsonb)'))) IS DISTINCT FROM '39309ce00dfaac86ba695c7a34b8615a'
  THEN RAISE EXCEPTION 'NATIVE_OPERATIONS_SAVE_UNAVAILABLE' USING ERRCODE='55000'; END IF;
  execute 'select public.mahmuda_company_operations_save($1,$2,$3,$4)' into result using auth.uid(),p_request_id,'passport-create',payload;
 IF result->>'company' IS DISTINCT FROM p_company OR coalesce(result->>'id','') !~ '^[1-9][0-9]{0,17}$' OR NOT EXISTS (
  SELECT FROM mahmuda.passport_list registered WHERE registered.id=(result->>'id')::bigint
  AND upper(btrim(registered.passport_no))=p_input->>'passport_no' AND registered.staff=label
 ) THEN RAISE EXCEPTION 'OPERATIONS_REGISTRATION_RECEIPT_MISMATCH' USING ERRCODE='55000'; END IF;
 insert into app_private.operations_passport_requests(actor,request_id,company,input,result) values(auth.uid(),p_request_id,p_company,p_input,result);
 insert into app_private.operations_work_audit(company,actor_id,passport_id,field,previous_value,new_value) values(p_company,auth.uid(),(result->>'id')::bigint,'passport_created',null,p_input->>'passport_no');
 return result;
end $function$$create$;
  REVOKE ALL ON FUNCTION public.app_operations_register_passport(text,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
  proc := to_regprocedure('public.app_operations_register_passport(text,uuid,jsonb)');
 END IF;
 IF md5(pg_get_functiondef(proc)) IS DISTINCT FROM 'b8c63209558830058699a95bd0b9aca1' OR NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid=proc AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
 ) THEN RAISE EXCEPTION 'OPERATIONS_FUNCTION_CHANGED public.app_operations_register_passport(text,uuid,jsonb)'; END IF;
END $install$;
COMMIT;

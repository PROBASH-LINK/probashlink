-- Owner-only private file attachment and atomic registration. No grants, files or registrations are created on install.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $guard$ BEGIN
 IF NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') THEN RAISE EXCEPTION 'WRONG_DESTINATION_PROJECT'; END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.company_reader_verify_bytes(text,uuid,uuid,text,text,integer,text)') AND md5(pg_get_functiondef(p.oid))='b5e99b67952923897ddb311ab9a66bf3' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres,service_role=X/postgres}') THEN RAISE EXCEPTION 'READER_BYTE_VERIFIER_NOT_READY'; END IF;
 IF coalesce(md5(pg_get_functiondef(to_regprocedure('public.app_operations_register_passport(text,uuid,jsonb)'))),'') NOT IN ('b8c63209558830058699a95bd0b9aca1','8cfdd39ed496c7c347f9a0c521b061bf') THEN RAISE EXCEPTION 'NATIVE_OPERATIONS_PREDECESSOR_CHANGED'; END IF;
END $guard$;


DO $table$ BEGIN
 IF to_regclass('app_private.operations_registration_scans') IS NULL THEN
  CREATE TABLE app_private.operations_registration_scans(
   actor uuid NOT NULL, request_id uuid NOT NULL, file_id uuid NOT NULL, receipt jsonb NOT NULL,
   CONSTRAINT operations_registration_scans_pkey PRIMARY KEY(actor,request_id),
   CONSTRAINT operations_registration_scans_file_key UNIQUE(file_id),
   CONSTRAINT operations_registration_scans_request_fkey FOREIGN KEY(actor,request_id) REFERENCES app_private.operations_passport_requests(actor,request_id),
   CONSTRAINT operations_registration_scans_file_fkey FOREIGN KEY(file_id) REFERENCES public.passport_reader_files(id)
  );
  ALTER TABLE app_private.operations_registration_scans ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE app_private.operations_registration_scans FROM PUBLIC,anon,authenticated,service_role;
 END IF;
 IF (EXISTS (SELECT FROM pg_class WHERE oid='app_private.operations_registration_scans'::regclass AND relrowsecurity AND relkind='r' AND relowner='postgres'::regrole)
 AND (SELECT array_agg(attname||':'||format_type(atttypid,atttypmod) ORDER BY attnum)=ARRAY['actor:uuid','request_id:uuid','file_id:uuid','receipt:jsonb'] AND bool_and(attnotnull AND NOT atthasdef) FROM pg_attribute WHERE attrelid='app_private.operations_registration_scans'::regclass AND attnum>0 AND NOT attisdropped)
 AND (SELECT count(*)=4 AND bool_and(convalidated AND ((conname='operations_registration_scans_pkey' AND regexp_replace(pg_get_constraintdef(oid),'REFERENCES public[.]','REFERENCES ')='PRIMARY KEY (actor, request_id)') OR (conname='operations_registration_scans_file_key' AND regexp_replace(pg_get_constraintdef(oid),'REFERENCES public[.]','REFERENCES ')='UNIQUE (file_id)') OR (conname='operations_registration_scans_request_fkey' AND regexp_replace(pg_get_constraintdef(oid),'REFERENCES public[.]','REFERENCES ')='FOREIGN KEY (actor, request_id) REFERENCES app_private.operations_passport_requests(actor, request_id)') OR (conname='operations_registration_scans_file_fkey' AND regexp_replace(pg_get_constraintdef(oid),'REFERENCES public[.]','REFERENCES ')='FOREIGN KEY (file_id) REFERENCES passport_reader_files(id)'))) FROM pg_constraint WHERE conrelid='app_private.operations_registration_scans'::regclass AND contype IN('p','c','u','f','x'))
 AND NOT EXISTS(SELECT FROM pg_policy WHERE polrelid='app_private.operations_registration_scans'::regclass)
 AND NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='app_private.operations_registration_scans'::regclass AND NOT tgisinternal)
 AND NOT EXISTS(SELECT FROM pg_class t CROSS JOIN LATERAL aclexplode(coalesce(t.relacl,acldefault('r',t.relowner))) p WHERE t.oid='app_private.operations_registration_scans'::regclass AND p.grantee<>t.relowner)) IS NOT TRUE THEN RAISE EXCEPTION 'OPERATIONS_SCAN_REQUEST_MAPPING_CHANGED'; END IF;
END $table$;

DO $install$ DECLARE fn regprocedure:=to_regprocedure('public.app_operations_passport_page(text,text,integer,text,text,text,bigint)'); BEGIN
 IF fn IS NULL OR NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=fn AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}' AND md5(pg_get_functiondef(p.oid)) IN ('75e835601653ec87a4cee4273d15488f','bfcc3a6b7d97940a1a568f50c9b694cb')) THEN RAISE EXCEPTION 'OPERATIONS_SCAN_PREDECESSOR_CHANGED'; END IF;
 IF md5(pg_get_functiondef(fn))='75e835601653ec87a4cee4273d15488f' THEN EXECUTE $ddl$CREATE OR REPLACE FUNCTION public.app_operations_passport_page(p_company text, p_view text, p_page integer DEFAULT 0, p_search text DEFAULT ''::text, p_status text DEFAULT 'All'::text, p_staff text DEFAULT ''::text, p_id bigint DEFAULT NULL::bigint)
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
  SELECT jsonb_build_object('company',p_company,'passport',(record-'passport_scan')||jsonb_build_object('editVersion',version)||coalesce((
   SELECT jsonb_build_object('passport_scan','/api/passport-reader/document/'||f.id::text||'.'||(CASE f.mime_type WHEN 'image/jpeg' THEN 'jpg' WHEN 'image/png' THEN 'png' WHEN 'image/webp' THEN 'webp' WHEN 'application/pdf' THEN 'pdf' END)||'?company='||p_company) FROM public.passport_reader_files f
   WHERE f.passport_id=p_id AND f.company=p_company AND f.kind='passport' AND f.path=f.company||'/'||f.actor_id::text||'/'||f.id::text AND f.byte_size BETWEEN 1 AND 5242880
   AND f.verified_at IS NOT NULL AND f.sha256~'^[a-f0-9]{64}$' AND f.mime_type IN('image/jpeg','image/png','image/webp','application/pdf') AND (record->>'passport_scan')=('/api/passport-reader/document/'||f.id::text||'.'||(CASE f.mime_type WHEN 'image/jpeg' THEN 'jpg' WHEN 'image/png' THEN 'png' WHEN 'image/webp' THEN 'webp' WHEN 'application/pdf' THEN 'pdf' END)||'?company='||p_company) LIMIT 1
  ),'{}'::jsonb)) INTO record;
  RETURN record;
 END IF;
 options:=public.app_operations_registration_options(p_company);
 predicate:=format('%s AND %s AND ($1='''' OR p.name ILIKE ''%%''||$1||''%%'' OR p.passport_no ILIKE ''%%''||$1||''%%'' OR p.unique_id ILIKE ''%%''||$1||''%%'') AND ($2='''' OR p.staff=$2) AND ($3=''All'' OR ($3=''Active'' AND p.status IN (''Active'',''Pending'')) OR ($3=''Processing'' AND p.status IN (''Visa Requested'',''Processing'')) OR ($3=''Issued'' AND p.status IN (''Visa Issued'',''Issued'')) OR ($3=''Delivered'' AND p.status=''Delivered''))',country_clause,age_clause);
 EXECUTE format('select count(*) from %I.passport_list p where %s',target,predicate) INTO total USING coalesce(p_search,''),coalesce(p_staff,''),p_status;
 page_size:=CASE WHEN p_view='workflow' THEN 10000 ELSE 10 END;
 IF p_view='workflow' AND total>10000 THEN RAISE EXCEPTION 'WORKFLOW_LIST_TOO_LARGE' USING errcode='54000';END IF;
 EXECUTE format('select coalesce(jsonb_agg(j order by id desc),''[]''::jsonb) from (select p.id,jsonb_build_object(%s) j from %I.passport_list p where %s order by p.id desc limit $4 offset $5) x',projection,target,predicate) INTO rows USING coalesce(p_search,''),coalesce(p_staff,''),p_status,page_size,CASE WHEN p_view='workflow' THEN 0 ELSE p_page*10 END;
 EXECUTE format('select jsonb_build_object(''total'',count(*),''currentMonth'',count(*) filter(where left(p.date::text,7)=to_char(now() at time zone ''Asia/Dhaka'',''YYYY-MM'')),''previousMonth'',count(*) filter(where left(p.date::text,7)=to_char((now() at time zone ''Asia/Dhaka'')-interval ''1 month'',''YYYY-MM''))) from %I.passport_list p where %s and %s',target,country_clause,age_clause) INTO stats;
 RETURN jsonb_build_object('company',p_company,'page',p_page,'pageSize',page_size,'total',total,'rows',rows,'stats',stats,'staff',options->'staffs','categories',options->'categories');
END $function$$ddl$; END IF;
 IF NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.app_operations_passport_page(text,text,integer,text,text,text,bigint)') AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}' AND md5(pg_get_functiondef(p.oid))='bfcc3a6b7d97940a1a568f50c9b694cb') THEN RAISE EXCEPTION 'OPERATIONS_SCAN_FUNCTION_CHANGED public.app_operations_passport_page(text,text,integer,text,text,text,bigint)'; END IF;
END $install$;

DO $install$ DECLARE fn regprocedure:=to_regprocedure('public.app_operations_register_passport(text,uuid,jsonb)'); BEGIN
 IF fn IS NULL OR NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=fn AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}' AND md5(pg_get_functiondef(p.oid)) IN ('b8c63209558830058699a95bd0b9aca1','8cfdd39ed496c7c347f9a0c521b061bf')) THEN RAISE EXCEPTION 'OPERATIONS_SCAN_PREDECESSOR_CHANGED'; END IF;
 IF md5(pg_get_functiondef(fn))='b8c63209558830058699a95bd0b9aca1' THEN EXECUTE $ddl$CREATE OR REPLACE FUNCTION public.app_operations_register_passport(p_company text, p_request_id uuid, p_input jsonb)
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
 if found then if exists(select from app_private.operations_registration_scans s where s.actor=auth.uid() and s.request_id=p_request_id) then raise exception 'REQUEST_CONFLICT' using errcode='PT409';end if; if old.company<>p_company or old.input<>p_input then raise exception 'REQUEST_CONFLICT' using errcode='PT409';end if;return old.result;end if;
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
end $function$$ddl$; END IF;
 IF NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.app_operations_register_passport(text,uuid,jsonb)') AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}' AND md5(pg_get_functiondef(p.oid))='8cfdd39ed496c7c347f9a0c521b061bf') THEN RAISE EXCEPTION 'OPERATIONS_SCAN_FUNCTION_CHANGED public.app_operations_register_passport(text,uuid,jsonb)'; END IF;
END $install$;

DO $install$ DECLARE fn regprocedure:=to_regprocedure('public.app_operations_passport_attach(text,bigint,uuid,text)'); BEGIN
 IF fn IS NULL THEN
  EXECUTE $ddl$CREATE OR REPLACE FUNCTION public.app_operations_passport_attach(p_company text, p_id bigint, p_file uuid, p_expected text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor jsonb:=app_private.operations_actor(p_company); subject uuid:=auth.uid();
 f public.passport_reader_files%ROWTYPE; previous jsonb; current_version text; next_version text; document_path text;
BEGIN
 IF p_company IS DISTINCT FROM 'mahmuda' OR actor->>'company' IS DISTINCT FROM p_company OR subject IS NULL THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL OR p_id<=0 OR p_file IS NULL OR coalesce(p_expected,'')!~'^[a-f0-9]{32}$' THEN RAISE EXCEPTION 'INVALID_PASSPORT_EDIT' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('operations-passport-profile:'||p_company||':'||p_id::text,0));
 SELECT jsonb_build_object('name',p.name,'passport_no',p.passport_no,'mobile',p.mobile,'staff',p.staff,'passport_scan',p.passport_scan)
 INTO previous FROM mahmuda.passport_list p WHERE id=p_id FOR UPDATE;
 IF previous IS NULL OR app_private.passport_reader_can_read(p_company,p_id) IS NOT TRUE THEN RAISE EXCEPTION 'PASSPORT_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO f FROM public.passport_reader_files file WHERE file.id=p_file AND file.company=p_company AND file.actor_id=subject FOR UPDATE;
 IF NOT FOUND OR (f.company=p_company AND f.kind='passport' AND f.path=f.company||'/'||f.actor_id::text||'/'||f.id::text AND f.byte_size BETWEEN 1 AND 5242880
   AND f.verified_at IS NOT NULL AND f.sha256~'^[a-f0-9]{64}$' AND f.mime_type IN('image/jpeg','image/png','image/webp','application/pdf')) IS NOT TRUE OR (f.passport_id IS NOT NULL AND f.passport_id<>p_id)
 THEN RAISE EXCEPTION 'PASSPORT_FILE_REQUIRED' USING ERRCODE='42501'; END IF;
 current_version:=md5(jsonb_build_array(previous->'name',previous->'passport_no',previous->'mobile',previous->'staff',previous->'passport_scan')::text);
 document_path:='/api/passport-reader/document/'||f.id::text||'.'||(CASE f.mime_type WHEN 'image/jpeg' THEN 'jpg' WHEN 'image/png' THEN 'png' WHEN 'image/webp' THEN 'webp' WHEN 'application/pdf' THEN 'pdf' END)||'?company='||p_company;
 IF f.passport_id=p_id THEN
  PERFORM public.app_passport_reader_file(p_company,p_file,true);
  IF previous->>'passport_scan' IS DISTINCT FROM document_path THEN RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='PT409'; END IF;
  RETURN jsonb_build_object('company',p_company,'id',p_id,'status','saved','fileId',p_file,'document',document_path,'editVersion',current_version);
 END IF;
 IF f.expires_at IS NULL OR f.expires_at<=now() THEN RAISE EXCEPTION 'PASSPORT_FILE_EXPIRED' USING ERRCODE='PT409'; END IF;
 PERFORM public.app_passport_reader_file(p_company,p_file,false);
 IF current_version IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='PT409'; END IF;
 PERFORM app_private.operations_require_write_contracts();
 UPDATE public.passport_reader_files SET passport_id=p_id WHERE id=p_file AND company=p_company AND actor_id=subject AND passport_id IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='PT409'; END IF;
 UPDATE mahmuda.passport_list SET passport_scan=document_path WHERE id=p_id AND passport_scan IS NOT DISTINCT FROM (previous->>'passport_scan');
 IF NOT FOUND THEN RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='PT409'; END IF;
 INSERT INTO app_private.operations_work_audit(company,actor_id,passport_id,field,previous_value,new_value)
 VALUES(p_company,subject,p_id,'passport_scan',md5(coalesce(previous->>'passport_scan','')),md5(document_path));
 next_version:=md5(jsonb_build_array(previous->'name',previous->'passport_no',previous->'mobile',previous->'staff',document_path)::text);
 RETURN jsonb_build_object('company',p_company,'id',p_id,'status','saved','fileId',p_file,'document',document_path,'editVersion',next_version);
END
$function$$ddl$;
  REVOKE ALL ON FUNCTION public.app_operations_passport_attach(text,bigint,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
 IF NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.app_operations_passport_attach(text,bigint,uuid,text)') AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}' AND md5(pg_get_functiondef(p.oid))='ee79567c563f4adf43132373c15c39bb') THEN RAISE EXCEPTION 'OPERATIONS_SCAN_FUNCTION_CHANGED public.app_operations_passport_attach(text,bigint,uuid,text)'; END IF;
END $install$;

DO $install$ DECLARE fn regprocedure:=to_regprocedure('public.app_operations_register_with_scan(text,uuid,jsonb,uuid)'); BEGIN
 IF fn IS NULL THEN
  EXECUTE $ddl$CREATE OR REPLACE FUNCTION public.app_operations_register_with_scan(p_company text, p_request_id uuid, p_input jsonb, p_file uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor jsonb:=app_private.operations_actor(p_company); subject uuid:=auth.uid(); existing app_private.operations_passport_requests%ROWTYPE;
 mapping app_private.operations_registration_scans%ROWTYPE; registration jsonb; page jsonb; attachment jsonb; receipt jsonb; pid bigint;
BEGIN
 IF p_company IS DISTINCT FROM 'mahmuda' OR actor->>'company' IS DISTINCT FROM p_company OR subject IS NULL THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR p_file IS NULL OR p_input IS NULL OR jsonb_typeof(p_input)<>'object' THEN RAISE EXCEPTION 'INVALID_PASSPORT' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('operations-passport-request:'||subject::text||':'||p_request_id::text,0));
 SELECT * INTO existing FROM app_private.operations_passport_requests q WHERE q.actor=subject AND q.request_id=p_request_id;
 IF FOUND THEN
  SELECT * INTO mapping FROM app_private.operations_registration_scans q WHERE q.actor=subject AND q.request_id=p_request_id;
  IF NOT FOUND OR existing.company IS DISTINCT FROM p_company OR existing.input IS DISTINCT FROM p_input OR mapping.file_id IS DISTINCT FROM p_file
   THEN RAISE EXCEPTION 'REQUEST_CONFLICT' USING ERRCODE='PT409'; END IF;
  pid:=(existing.result->>'id')::bigint;
  IF app_private.passport_reader_can_read(p_company,pid) IS NOT TRUE OR NOT EXISTS (
   SELECT FROM public.passport_reader_files f WHERE f.id=p_file AND f.passport_id=pid AND f.actor_id=subject AND f.company=p_company AND f.kind='passport' AND f.path=f.company||'/'||f.actor_id::text||'/'||f.id::text AND f.byte_size BETWEEN 1 AND 5242880
   AND f.verified_at IS NOT NULL AND f.sha256~'^[a-f0-9]{64}$' AND f.mime_type IN('image/jpeg','image/png','image/webp','application/pdf')
  ) THEN RAISE EXCEPTION 'PASSPORT_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
  RETURN mapping.receipt;
 END IF;
 registration:=public.app_operations_register_passport(p_company,p_request_id,p_input);
 pid:=(registration->>'id')::bigint;
 IF registration->>'company' IS DISTINCT FROM p_company OR pid IS NULL OR pid<1 THEN RAISE EXCEPTION 'OPERATIONS_REGISTRATION_RECEIPT_MISMATCH' USING ERRCODE='55000'; END IF;
 page:=public.app_operations_passport_page(p_company,'record',0,'','All','',pid);
 attachment:=public.app_operations_passport_attach(p_company,pid,p_file,page#>>'{passport,editVersion}');
 receipt:=registration||attachment;
 INSERT INTO app_private.operations_registration_scans(actor,request_id,file_id,receipt) VALUES(subject,p_request_id,p_file,receipt);
 RETURN receipt;
END
$function$$ddl$;
  REVOKE ALL ON FUNCTION public.app_operations_register_with_scan(text,uuid,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
 IF NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.app_operations_register_with_scan(text,uuid,jsonb,uuid)') AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}' AND md5(pg_get_functiondef(p.oid))='163fba5261605e34b73add83a1055713') THEN RAISE EXCEPTION 'OPERATIONS_SCAN_FUNCTION_CHANGED public.app_operations_register_with_scan(text,uuid,jsonb,uuid)'; END IF;
END $install$;

DO $install$ DECLARE fn regprocedure:=to_regprocedure('public.app_operations_attachment_capabilities(text)'); BEGIN
 IF fn IS NULL THEN
  EXECUTE $ddl$CREATE OR REPLACE FUNCTION public.app_operations_attachment_capabilities(p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor jsonb; denial jsonb:=jsonb_build_object('company',p_company,'scan',false,'registration',false);
        settings_enforced boolean; registration_ready boolean; reader jsonb;options jsonb;
BEGIN
 IF p_company IS DISTINCT FROM 'mahmuda' OR NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 BEGIN
  actor:=app_private.operations_actor(p_company);
  reader:=public.app_passport_reader_actor(p_company);
 EXCEPTION WHEN undefined_function OR undefined_table OR invalid_schema_name THEN RETURN denial; END;
 IF actor->>'company' IS DISTINCT FROM p_company OR reader->>'company' IS DISTINCT FROM p_company OR reader->>'role' IS DISTINCT FROM 'Operations'
 THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT FROM unnest(ARRAY['public.app_passport_reader_actor(text)','public.app_passport_reader_reserve(text,text,text,integer,text,uuid,text)','public.app_passport_reader_file(text,uuid,boolean)','public.app_operations_passport_page(text,text,integer,text,text,text,bigint)','public.app_operations_passport_attach(text,bigint,uuid,text)']) f(sign)
           WHERE has_function_privilege('authenticated',to_regprocedure(f.sign),'EXECUTE') IS NOT TRUE
             OR has_function_privilege('anon',to_regprocedure(f.sign),'EXECUTE') IS NOT FALSE)
 OR NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.company_reader_verify_bytes(text,uuid,uuid,text,text,integer,text)') AND md5(pg_get_functiondef(p.oid))='b5e99b67952923897ddb311ab9a66bf3'
             AND p.proacl::text='{postgres=X/postgres,service_role=X/postgres}' AND p.proowner='postgres'::regrole)
 OR to_regclass('storage.buckets') IS NULL THEN RETURN denial; END IF;
 BEGIN
  IF NOT EXISTS(SELECT FROM storage.buckets WHERE id='passport-reader-private' AND public IS FALSE) THEN RETURN denial; END IF;
  PERFORM app_private.operations_require_write_contracts();
 EXCEPTION WHEN object_not_in_prerequisite_state OR undefined_function OR undefined_table OR undefined_column OR invalid_schema_name THEN RETURN denial; END;
 registration_ready:=NOT EXISTS(SELECT FROM unnest(ARRAY['public.app_operations_register_with_scan(text,uuid,jsonb,uuid)','public.app_operations_registration_options(text)']) f(sign)
   WHERE has_function_privilege('authenticated',to_regprocedure(f.sign),'EXECUTE') IS NOT TRUE OR has_function_privilege('anon',to_regprocedure(f.sign),'EXECUTE') IS NOT FALSE)
   AND md5(pg_get_functiondef(to_regprocedure('public.mahmuda_company_operations_save(uuid,uuid,text,jsonb)'))) IS NOT DISTINCT FROM '39309ce00dfaac86ba695c7a34b8615a'
   AND NOT EXISTS(SELECT FROM (VALUES ('mahmuda_private.finance_current_policy()','70876c6ff7ada3224dd8580d5349ef41'),('mahmuda_private.finance_is_master(uuid)','d84e027e9a7baba0ea1484520f01836a'),('mahmuda_private.finance_sync(bigint,uuid)','29924286dc1d3fa83185ca82e5f18042'),('mahmuda_private.operation_document(uuid,text,bigint,text)','a6b757caf8c79d1a2b26485727e1f06a'),('mahmuda_private.operations_save_before_finance(uuid,uuid,text,jsonb)','a23b7e007ccf5c45c9ec91b6d7339dfa'),('mahmuda_private.require_staff(uuid,boolean)','069f90c731d8f7510b1e45d8b31611e0')) dep(sig,checksum) WHERE md5(pg_get_functiondef(to_regprocedure(dep.sig))) IS DISTINCT FROM dep.checksum)
   AND to_regclass('mahmuda_private.operations_log') IS NOT NULL AND to_regclass('mahmuda_private.operations_files') IS NOT NULL
   AND to_regclass('mahmuda_private.operations_details') IS NOT NULL AND to_regclass('mahmuda_private.passport_number') IS NOT NULL;
 IF registration_ready THEN
  BEGIN
   SELECT enforcement_enabled INTO settings_enforced FROM central_services_private.company_config WHERE company=p_company;
   options:=public.app_operations_registration_options(p_company);
   registration_ready:=settings_enforced IS FALSE AND options->>'company'=p_company
      AND jsonb_array_length(options->'staffs')>0 AND jsonb_array_length(options->'categories')>0;
  EXCEPTION WHEN undefined_function OR undefined_table OR undefined_column OR invalid_schema_name THEN registration_ready:=false; END;
 END IF;
 RETURN jsonb_build_object('company',p_company,'scan',true,'registration',coalesce(registration_ready,false));
END
$function$$ddl$;
  REVOKE ALL ON FUNCTION public.app_operations_attachment_capabilities(text) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
 IF NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.app_operations_attachment_capabilities(text)') AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}' AND md5(pg_get_functiondef(p.oid))='62ef5dd8b02e3abd468e4ea563218280') THEN RAISE EXCEPTION 'OPERATIONS_SCAN_FUNCTION_CHANGED public.app_operations_attachment_capabilities(text)'; END IF;
END $install$;
COMMIT;

-- Seven deployed predecessor bodies. Catalogue only, captured on 19 November 2026.
CREATE OR REPLACE FUNCTION public.app_operations_passport_page(p_company text, p_view text, p_page integer DEFAULT 0, p_search text DEFAULT ''::text, p_status text DEFAULT 'All'::text, p_staff text DEFAULT ''::text, p_id bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor jsonb:=app_private.operations_actor(p_company); target text:=CASE WHEN p_company='alislah' THEN 'public' ELSE p_company END; fields text[]; projection text; predicate text; country_clause text:='true'; age_clause text:='true'; rows jsonb;total bigint;stats jsonb;options jsonb;page_size integer;record jsonb;version text;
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
  RETURN jsonb_build_object('company',p_company,'passport',record||jsonb_build_object('editVersion',version));
 END IF;
 options:=public.app_operations_registration_options(p_company);
 predicate:=format('%s AND %s AND ($1='''' OR p.name ILIKE ''%%''||$1||''%%'' OR p.passport_no ILIKE ''%%''||$1||''%%'' OR p.unique_id ILIKE ''%%''||$1||''%%'') AND ($2='''' OR p.staff=$2) AND ($3=''All'' OR ($3=''Active'' AND p.status IN (''Active'',''Pending'')) OR ($3=''Processing'' AND p.status IN (''Visa Requested'',''Processing'')) OR ($3=''Issued'' AND p.status IN (''Visa Issued'',''Issued'')) OR ($3=''Delivered'' AND p.status=''Delivered''))',country_clause,age_clause);
 EXECUTE format('select count(*) from %I.passport_list p where %s',target,predicate) INTO total USING coalesce(p_search,''),coalesce(p_staff,''),p_status;
 page_size:=CASE WHEN p_view='workflow' THEN 10000 ELSE 10 END;
 IF p_view='workflow' AND total>10000 THEN RAISE EXCEPTION 'WORKFLOW_LIST_TOO_LARGE' USING errcode='54000';END IF;
 EXECUTE format('select coalesce(jsonb_agg(j order by id desc),''[]''::jsonb) from (select p.id,jsonb_build_object(%s) j from %I.passport_list p where %s order by p.id desc limit $4 offset $5) x',projection,target,predicate) INTO rows USING coalesce(p_search,''),coalesce(p_staff,''),p_status,page_size,CASE WHEN p_view='workflow' THEN 0 ELSE p_page*10 END;
 EXECUTE format('select jsonb_build_object(''total'',count(*),''currentMonth'',count(*) filter(where left(p.date::text,7)=to_char(now() at time zone ''Asia/Dhaka'',''YYYY-MM'')),''previousMonth'',count(*) filter(where left(p.date::text,7)=to_char((now() at time zone ''Asia/Dhaka'')-interval ''1 month'',''YYYY-MM''))) from %I.passport_list p where %s and %s',target,country_clause,age_clause) INTO stats;
 RETURN jsonb_build_object('company',p_company,'page',p_page,'pageSize',page_size,'total',total,'rows',rows,'stats',stats,'staff',options->'staffs','categories',options->'categories');
END $function$;

CREATE OR REPLACE FUNCTION public.app_operations_register_passport(p_company text, p_request_id uuid, p_input jsonb)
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
 target:=case when p_company='alislah' then 'public' else p_company end;
 perform pg_advisory_xact_lock(hashtextextended('operations-passport-entry:'||p_company,0));
 select st.name into label from app_private.operations_entry_staffs(p_company) st where st.id=(p_input->>'staffId')::bigint;
 if label is null then raise exception 'SELECT_COMPANY_STAFF' using errcode='22023';end if;
 execute format('select count(*) from %I.passport_list where upper(btrim(passport_no))=$1',target) into pid using p_input->>'passport_no';
 if pid>0 then raise exception 'PASSPORT_ALREADY_EXISTS' using errcode='PT409';end if;
 payload:=(p_input-'staffId'-'medical_fee')||jsonb_build_object('staff',label,'medical_fee',medical::text,'scan',null);
 if p_company in ('srp','mahmuda','ayman') then
  execute format('select public.%I($1,$2,$3,$4)',p_company||'_company_operations_save') into result using auth.uid(),p_request_id,'passport-create',payload;
 else
  execute format('select replace(w.rate,'','','''')::numeric from %I.work_categories w where trade=$1 and coalesce(type,''Normal'')=$2 and coalesce(to_jsonb(w)->>''destination'',to_jsonb(w)->>''country'',''Saudi Arabia'')=''Saudi Arabia'' and replace(w.rate,'','','''')~''^[0-9]+(\.[0-9]{1,2})?$'' order by id limit 1',target) into rate using p_input->>'category',p_input->>'rateType';
  if rate is null or rate<=0 then raise exception 'CATEGORY_RATE_UNAVAILABLE' using errcode='22023';end if;
  execute format('select (greatest(coalesce(max(case when unique_id~''^[0-9]{1,12}$'' then unique_id::bigint end),1230),1230)+1)::text from %I.passport_list',target) into number;
  if p_company='alislah' then
   insert into public.passport_list(name,passport_no,mobile,whatsapp_no,staff,category,amount,due,paid,medical_fee,date,status,unique_id,country)
   values(upper(btrim(p_input->>'name')),p_input->>'passport_no',p_input->>'mobile',p_input->>'mobile',label,p_input->>'category',rate,rate,0,medical,stamp,'Active',number,'Saudi Arabia') returning id into pid;
  else
   insert into thawabet.passport_list(name,passport_no,mobile,whatsapp_no,staff,category,amount,due,paid,medical_fee,date,status,unique_id)
   values(upper(btrim(p_input->>'name')),p_input->>'passport_no',p_input->>'mobile',p_input->>'mobile',label,p_input->>'category',rate,rate,0,medical::text,stamp::text,'Active',number) returning id into pid;
  end if;
  commission:=case when p_company='alislah' and rate=390000 then 20000 when lower(p_input->>'category') like '%free visa%' or p_input->>'category' like '%ফ্রি ভিসা%' then 10000 else 30000 end;
  if p_company='alislah' then insert into public.staff_commissions(passport_id,staff_name,amount,status,country) values(pid,label,commission,'LOCKED','Saudi Arabia');
  else insert into thawabet.staff_commissions(passport_id,staff_name,amount,status,admin) values(pid,label,commission,'LOCKED',label);end if;
  result:=jsonb_build_object('company',p_company,'id',pid,'unique_id',number,'status','saved');
 end if;
 insert into app_private.operations_passport_requests(actor,request_id,company,input,result) values(auth.uid(),p_request_id,p_company,p_input,result);
 insert into app_private.operations_work_audit(company,actor_id,passport_id,field,previous_value,new_value) values(p_company,auth.uid(),(result->>'id')::bigint,'passport_created',null,p_input->>'passport_no');
 return result;
end $function$;

CREATE OR REPLACE FUNCTION app_private.operations_actor(p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a jsonb; role_name text; sid bigint; aliases text[];
BEGIN
 IF auth.uid() IS NULL OR NOT app_private.session_is_active() OR NOT app_private.employee_account_ready(auth.uid()) THEN
  RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_company='alislah' THEN
  a:=app_private.workspace_actor();
  IF a IS NULL OR a->>'role' IS DISTINCT FROM 'Operations' THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
  sid:=(a->>'id')::bigint;aliases:=app_private.operations_staff_aliases(p_company,sid);
 ELSIF p_company IN ('thawabet','srp','mahmuda','ayman') THEN
  EXECUTE format('SELECT %I.staff_role($1)',p_company||'_private') INTO role_name USING auth.uid();
  IF role_name IS DISTINCT FROM 'operations' THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
  EXECUTE format('SELECT s.id FROM %I.memberships m JOIN %I.staff_list s ON s.id=m.staff_id WHERE m.auth_user_id=$1 AND s.role=$2',p_company||'_private',p_company) INTO sid USING auth.uid(),'Operations';
  IF sid IS NULL THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
  aliases:=app_private.operations_staff_aliases(p_company,sid);
 ELSE RAISE EXCEPTION 'INVALID_COMPANY' USING ERRCODE='22023';
 END IF;
 IF coalesce(cardinality(aliases),0)=0 THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('id',sid,'company',p_company,'aliases',to_jsonb(aliases));
END $function$;

CREATE OR REPLACE FUNCTION app_private.passport_reader_can_read(p_company text, p_id bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a jsonb:=public.app_passport_reader_actor(p_company);ok boolean;label text;
begin
 if a->>'role'='Operations' then
  -- The existing Operations record API intentionally permits the existing company passport workspace.
  perform public.app_operations_passport_page(p_company,'record',0,'','All','',p_id);return true;
 end if;
 if p_company='alislah' then
  select p.staff into label from public.passport_list p where p.id=p_id;
  if not found then return false;end if;
  return a->>'role' in('Admin','HR') or lower(btrim(label))=any(app_private.workspace_aliases());
 end if;
 execute format('select %I.can_staff_record($1,''passport'',$2)',p_company||'_private') into ok using auth.uid(),p_id::text;
 return coalesce(ok,false);
end $function$;

CREATE OR REPLACE FUNCTION app_private.passport_reader_can_register(p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a jsonb:=public.app_passport_reader_actor(p_company);
begin
 if a->>'role'='Staff' and p_company='alislah' then
  if not exists(select 1 from app_private.operations_entry_staffs('alislah') s where s.id::text=a->>'id' and s.name=a->>'name') then raise exception 'STAFF_OWN_ASSIGNMENT_REQUIRED' using errcode='42501';end if;
  return a;
 end if;
 if a->>'role' not in('Admin','HR','Operations') or (p_company='thawabet' and a->>'role'<>'Operations') then raise exception 'PASSPORT_READER_ACCESS_DENIED' using errcode='42501';end if;
 return a;
end $function$;

CREATE OR REPLACE FUNCTION public.app_passport_reader_file(p_company text, p_ref uuid, p_registered boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a jsonb:=public.app_passport_reader_actor(p_company);f public.passport_reader_files%rowtype;
begin
 select * into f from public.passport_reader_files where id=p_ref and company=p_company;
 if not found then raise exception 'PASSPORT_FILE_REQUIRED' using errcode='42501';end if;
 if p_registered then
  if f.passport_id is null or not app_private.passport_reader_can_read(p_company,f.passport_id) then raise exception 'PASSPORT_FILE_REQUIRED' using errcode='42501';end if;
 else
  perform app_private.passport_reader_can_register(p_company);
  if f.actor_id<>auth.uid() or f.passport_id is not null then raise exception 'PASSPORT_FILE_REQUIRED' using errcode='42501';end if;
  if f.expires_at<now() then raise exception 'PASSPORT_FILE_EXPIRED' using errcode='22023';end if;
 end if;
 return to_jsonb(f);
end $function$;

CREATE OR REPLACE FUNCTION public.app_operations_registration_options(p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor jsonb:=app_private.operations_actor(p_company);target text;categories jsonb;label text;policy_rate text;
begin
 target:=case when p_company='alislah' then 'public' else p_company end;
 execute format('select name from %I.staff_list where id=$1',target) into label using (actor->>'id')::bigint;
 execute format('select coalesce(jsonb_agg(jsonb_build_object(''trade'',w.trade,''type'',coalesce(w.type,''Normal''),''rate'',w.rate) order by w.trade,w.type),''[]''::jsonb) from %I.work_categories w where coalesce(to_jsonb(w)->>''destination'',to_jsonb(w)->>''country'',''Saudi Arabia'')=''Saudi Arabia'' and replace(w.rate,'','','''')~''^[0-9]+(\.[0-9]{1,2})?$'' and replace(w.rate,'','','''')::numeric>0',target) into categories;
 if p_company in ('mahmuda','ayman') then
  execute format('select (f.terms->>''baseAmount'') from %I.finance_policy_versions f where f.id=(select id from %I.finance_current_policy()) and exists(select 1 from %I.finance_settings where singleton and enabled)',p_company||'_private',p_company||'_private',p_company||'_private') into policy_rate;
  if policy_rate is not null then select coalesce(jsonb_agg(j||jsonb_build_object('rate',policy_rate)),'[]'::jsonb) into categories from jsonb_array_elements(categories) j;end if;
 end if;
 return jsonb_build_object('company',p_company,'staff',label,'staffs',coalesce((select jsonb_agg(to_jsonb(st)) from app_private.operations_entry_staffs(p_company) st),'[]'::jsonb),'categories',categories);
end $function$;

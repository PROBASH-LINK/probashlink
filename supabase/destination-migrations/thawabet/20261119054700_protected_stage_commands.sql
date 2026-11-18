BEGIN;
SET LOCAL lock_timeout='3s';
DO $guard$ BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz')
 OR to_regprocedure('finance_workspace_private.require_master_workspace(text,jsonb)') IS NULL THEN RAISE EXCEPTION 'PASSPORT_PROJECT_NOT_READY';END IF;
END $guard$;

DO $install$
DECLARE routine regprocedure:=to_regprocedure('public.company_master_passport_status(text,jsonb,uuid,bigint,text,text,text)');
 definition text:=$code$
DECLARE caller uuid:=finance_workspace_private.require_master_workspace(p_company,p_authority);
 prior jsonb; current_value text; payload jsonb; result jsonb;
BEGIN
 IF p_field IS DISTINCT FROM 'police_status' THEN RAISE EXCEPTION 'CENTRAL_WORKFLOW_COMMAND_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL OR p_id<1 OR p_request IS NULL OR p_field IS NULL OR p_value IS NULL OR NOT (
     p_field='police_status' AND p_value IN ('YES','NO') OR
     p_field='fit_card_status' AND p_value IN ('UPDATED','NOT UPDATE')
 ) THEN RAISE EXCEPTION 'INVALID_STAGE' USING ERRCODE='22023'; END IF;
 payload:=jsonb_build_object('action','passport.status','company',p_company,'id',p_id,'field',p_field,'expected',p_expected,'value',p_value);
 PERFORM pg_advisory_xact_lock(hashtextextended(caller::text||p_request::text,0));
 SELECT to_jsonb(r) INTO prior FROM finance_workspace_private.requests r WHERE r.actor=caller AND r.request_id=p_request;
 IF FOUND THEN
  IF prior->'input' IS DISTINCT FROM payload THEN RAISE EXCEPTION 'REQUEST_CONFLICT' USING ERRCODE='40001';END IF;
  RETURN prior->'result';
 END IF;
 SELECT CASE WHEN p_field='police_status' THEN p.police_status ELSE p.fit_card_status END INTO current_value
  FROM thawabet.passport_list p WHERE p.id=p_id AND p.age IS DISTINCT FROM 9999 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PASSPORT_NOT_FOUND' USING ERRCODE='P0002';END IF;
 IF current_value IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='40001';END IF;
 UPDATE thawabet.passport_list SET police_status=p_value WHERE id=p_id RETURNING police_status INTO current_value;
 IF current_value IS DISTINCT FROM p_value THEN RAISE EXCEPTION 'SAVE_NOT_CONFIRMED'; END IF;
 result:=jsonb_build_object('company',p_company,'project','yuiwevtkskpnadgxshoz','id',p_id,'field',p_field,'value',p_value,'saved',true);
 INSERT INTO finance_workspace_private.requests(actor,company,request_id,input,result) VALUES(caller,p_company,p_request,payload,result);
 RETURN result;
END$code$;
BEGIN
 IF routine IS NULL THEN RAISE EXCEPTION 'PREDECESSOR_NOT_INSTALLED'; END IF;
 IF EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND md5(p.prosrc)='847d00535c921e8212cad632abb62c40' AND p.proowner='postgres'::regrole) THEN
  EXECUTE $header$CREATE OR REPLACE FUNCTION public.company_master_passport_status(p_company text,p_authority jsonb,p_request uuid,p_id bigint,p_field text,p_expected text,p_value text) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $header$||quote_literal(definition);
  REVOKE ALL ON FUNCTION public.company_master_passport_status(text,jsonb,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.company_master_passport_status(text,jsonb,uuid,bigint,text,text,text) TO service_role;
  routine:=to_regprocedure('public.company_master_passport_status(text,jsonb,uuid,bigint,text,text,text)');
 END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND p.prosrc=definition AND p.proowner='postgres'::regrole AND p.prosecdef AND p.prorettype='jsonb'::regtype AND p.provolatile='v'
 AND p.proconfig=ARRAY['search_path=""'] AND has_function_privilege('service_role',routine,'EXECUTE')=true
 AND NOT EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner AND (a.grantee<>'service_role'::regrole OR a.is_grantable))) THEN
  RAISE EXCEPTION 'MASTER_WORKSPACE_FUNCTION_DRIFT public.company_master_passport_status';
 END IF;
END
$install$;
DO $install$
DECLARE routine regprocedure:=to_regprocedure('public.company_master_finance_save(jsonb,text,uuid,text,text,jsonb,bigint,jsonb)');
 definition text:=$code$
#variable_conflict use_variable
DECLARE actor uuid:=finance_workspace_private.require_master_workspace(p_company,p_authority);priv text:=p_company||'_private';old finance_workspace_private.requests;payload jsonb:=jsonb_build_object('company',p_company,'resource',p_resource,'action',p_action,'input',p_input,'id',p_id,'expected',p_expected);result jsonb;previous jsonb;row jsonb;amount numeric;work numeric;kafala numeric;stamp date;opening numeric;paid numeric;used numeric;saved numeric;rid bigint;name text;count integer;
BEGIN
 IF p_resource='passport_list' AND p_input ?| ARRAY['ksa_status','in_room_date','in_work_date'] THEN
  RAISE EXCEPTION 'CENTRAL_WORKFLOW_COMMAND_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_company='alislah' OR p_request_id IS NULL OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR octet_length(p_input::text)>16000 THEN RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('company-finance:'||p_company,0));
 SELECT * INTO old FROM finance_workspace_private.requests WHERE requests.actor=actor AND request_id=p_request_id;
 IF FOUND THEN IF old.input IS DISTINCT FROM payload THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT' USING ERRCODE='22023';END IF;RETURN old.result || jsonb_build_object('project','yuiwevtkskpnadgxshoz');END IF;
 IF p_resource IN ('debt_account','debt_repayments') THEN
  INSERT INTO finance_workspace_private.debt_principals(subject,master_org) VALUES(actor,(p_authority->>'organization')::uuid) ON CONFLICT(subject) DO NOTHING;
 END IF;
 IF p_resource='ksa_parties' AND p_action='insert' THEN
  name:=upper(btrim(p_input->>'party'));amount:=coalesce((p_input->>'advance')::numeric,0);
  IF coalesce(length(name),0) NOT BETWEEN 1 AND 80 OR amount::text IN('NaN','Infinity','-Infinity') OR amount<0 OR amount>1000000000 OR amount<>round(amount,2) THEN RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE='22023';END IF;
  INSERT INTO finance_workspace_private.ksa_parties(company,party,advance) VALUES(p_company,name,amount);
 ELSIF p_resource='due_payment_ledger' AND p_action IN('insert','update') THEN
  name:=p_input->>'party';stamp:=(p_input->>'date')::date;amount:=(p_input->>'amount')::numeric;
  IF stamp IS NULL OR stamp>(now() at time zone 'Asia/Dhaka')::date OR amount IS NULL OR amount::text IN('NaN','Infinity','-Infinity') OR abs(amount)>1000000000 OR amount<>round(amount,2) OR coalesce(length(btrim(p_input->>'subject')),0) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE='22023';END IF;
  EXECUTE format('select count(*) from %I.due_payment_ledger where party=$1',priv) INTO count USING name;
  IF count=0 AND NOT EXISTS(SELECT 1 FROM finance_workspace_private.ksa_parties WHERE company=p_company AND party=name) THEN RAISE EXCEPTION 'SUPPLIER_REQUIRED' USING ERRCODE='22023';END IF;
  IF p_action='update' THEN
   EXECUTE format('select to_jsonb(r) from %I.due_payment_ledger r where id=$1 for update',priv) INTO previous USING p_id;
   IF previous IS NULL OR previous IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='40001';END IF;
   EXECUTE format('update %I.due_payment_ledger set date=$1,subject=$2,send_by=$3,received_by=$4,amount=$5,note=$6,party=$7 where id=$8',priv) USING stamp,left(p_input->>'subject',300),left(p_input->>'send_by',160),left(p_input->>'received_by',160),amount,left(p_input->>'note',2000),name,p_id;
  ELSE
   EXECUTE format('insert into %I.due_payment_ledger(date,subject,send_by,received_by,amount,note,party) values($1,$2,$3,$4,$5,$6,$7) returning id',priv) INTO rid USING stamp,left(p_input->>'subject',300),left(p_input->>'send_by',160),left(p_input->>'received_by',160),amount,left(p_input->>'note',2000),name;
  END IF;
 ELSIF p_resource='ksa_assignee_rates' AND p_action IN('insert','upsert') THEN
  name:=upper(btrim(p_input->>'assignee_name'));work:=(p_input->>'work_amount')::numeric;kafala:=(p_input->>'kafala_amount')::numeric;
  IF coalesce(length(name),0) NOT BETWEEN 1 AND 80 OR work IS NULL OR kafala IS NULL OR work::text IN('NaN','Infinity','-Infinity') OR kafala::text IN('NaN','Infinity','-Infinity') OR least(work,kafala)<0 OR greatest(work,kafala)>1000000000 OR work<>round(work,2) OR kafala<>round(kafala,2) THEN RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE='22023';END IF;
  EXECUTE format('select count(*) from %I.ksa_assignee_rates where assignee_name=$1',priv) INTO count USING name;
  IF count>1 OR count=1 AND p_action='insert' THEN RAISE EXCEPTION 'DUPLICATE_RATE' USING ERRCODE='22023';END IF;
  IF count=1 THEN
   EXECUTE format('select to_jsonb(r) from %I.ksa_assignee_rates r where assignee_name=$1 for update',priv) INTO previous USING name;
   IF previous IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='40001';END IF;
   EXECUTE format('update %I.ksa_assignee_rates set work_amount=$1,kafala_amount=$2,updated_at=now() where assignee_name=$3',priv) USING work,kafala,name;
  ELSE EXECUTE format('insert into %I.ksa_assignee_rates(assignee_name,work_amount,kafala_amount,country) values($1,$2,$3,''Saudi Arabia'') returning id',priv) INTO rid USING name,work,kafala;END IF;
 ELSIF p_resource='ksa_assignee_payments' AND p_action='insert' THEN
  name:=p_input->>'assignee_name';amount:=(p_input->>'amount')::numeric;stamp:=(p_input->>'date')::date;
  IF amount IS NULL OR amount::text IN('NaN','Infinity','-Infinity') OR amount<=0 OR amount>1000000000 OR amount<>round(amount,2) OR stamp IS NULL OR stamp>(now() at time zone 'Asia/Dhaka')::date OR coalesce(length(p_input->>'payment_method'),0) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE='22023';END IF;
  EXECUTE format('select count(*) from %I.ksa_assignee_rates where assignee_name=$1',priv) INTO count USING name;IF count<>1 THEN RAISE EXCEPTION 'RATE_REQUIRED' USING ERRCODE='22023';END IF;
  EXECUTE format('insert into %I.ksa_assignee_payments(assignee_name,amount,payment_method,date,note,country) values($1,$2,$3,$4,$5,''Saudi Arabia'') returning id',priv) INTO rid USING name,amount,left(p_input->>'payment_method',80),stamp,left(p_input->>'note',2000);
 ELSIF p_resource='passport_list' AND p_action='update' THEN
  IF p_id IS NULL OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_input) k WHERE k NOT IN('ksa_status','ksa_status_note','in_room_date','in_work_date')) THEN RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE='22023';END IF;
  EXECUTE format('select to_jsonb(p) from %I.passport_list p where id=$1 for update',p_company) INTO row USING p_id;
  IF row IS NULL OR coalesce(nullif(row->>'country',''),row->>'target_country') IS DISTINCT FROM 'Saudi Arabia' THEN RAISE EXCEPTION 'PASSPORT_NOT_FOUND' USING ERRCODE='22023';END IF;
  -- Compare the persisted KSA fields after taking the row lock. The idempotency
  -- check above still returns the original success when the same save is retried.
  IF jsonb_typeof(p_expected) IS DISTINCT FROM 'object' OR EXISTS (
   SELECT 1 FROM unnest(ARRAY['id','passport_no','status','ksa_status','ksa_status_note','in_room_date','in_work_date']) AS field(key)
   WHERE NOT (p_expected ? field.key) OR (p_expected -> field.key) IS DISTINCT FROM (row -> field.key)
  ) THEN RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='40001'; END IF;
  IF p_input?'ksa_status' AND p_input->>'ksa_status' NOT IN('In Room','In Work','Kafela Done','Run Away','Returned','In Bangladesh','Pending','Delivered') THEN RAISE EXCEPTION 'INVALID_STATUS' USING ERRCODE='22023';END IF;
  IF p_input?'ksa_status_note' THEN EXECUTE format('select count(*) from %I.ksa_assignee_rates where assignee_name=$1',priv) INTO count USING p_input->>'ksa_status_note';IF count<>1 THEN RAISE EXCEPTION 'RATE_REQUIRED' USING ERRCODE='22023';END IF;END IF;
  EXECUTE format('update %I.passport_list set ksa_status=case when $1?''ksa_status'' then $1->>''ksa_status'' else ksa_status end,ksa_status_note=case when $1?''ksa_status_note'' then $1->>''ksa_status_note'' else ksa_status_note end,in_room_date=case when $1?''in_room_date'' then ($1->>''in_room_date'')::timestamptz else in_room_date end,in_work_date=case when $1?''in_work_date'' then ($1->>''in_work_date'')::timestamptz else in_work_date end where id=$2',p_company) USING p_input,p_id;
 ELSIF p_resource='debt_account' AND p_action='insert' THEN
  amount:=(p_input->>'opening')::numeric;stamp:=(p_input->>'opened_on')::date;
  IF amount IS NULL OR amount::text IN('NaN','Infinity','-Infinity') OR amount<0 OR amount>1000000000 OR amount<>round(amount,2) OR stamp IS NULL OR stamp>(now() at time zone 'Asia/Dhaka')::date THEN RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE='22023';END IF;
  EXECUTE format('insert into %I.debt_account(id,opening,opened_on,verified_by) values(true,$1,$2,$3)',priv) USING amount,stamp,actor;
 ELSIF p_resource='debt_repayments' AND p_action='insert' THEN
  amount:=(p_input->>'amount')::numeric;stamp:=(p_input->>'paidOn')::date;
  EXECUTE format('select opening from %I.debt_account where id for update',priv) INTO opening;
  IF opening IS NULL THEN RAISE EXCEPTION 'OPENING_BALANCE_REQUIRED' USING ERRCODE='22023';END IF;
  EXECUTE format('select coalesce(sum(amount),0),coalesce(sum(amount) filter(where source=''savings''),0) from %I.debt_repayments',priv) INTO paid,used;
  EXECUTE format('select coalesce(sum(amount),0) from %I.deposit_money',priv) INTO saved;
  IF amount IS NULL OR amount::text IN('NaN','Infinity','-Infinity') OR amount<=0 OR amount<>round(amount,2) OR amount>opening-paid THEN RAISE EXCEPTION 'EXCEEDS_DEBT' USING ERRCODE='22023';END IF;
  IF stamp IS NULL OR stamp>(now() at time zone 'Asia/Dhaka')::date OR coalesce(p_input->>'source','') NOT IN('savings','other') THEN RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE='22023';END IF;
  IF p_input->>'source'='savings' AND amount>saved-used THEN RAISE EXCEPTION 'INSUFFICIENT_SAVINGS' USING ERRCODE='22023';END IF;
  EXECUTE format('insert into %I.debt_repayments(id,amount,paid_on,source,note,actor_id) values($1,$2,$3,$4,$5,$6)',priv) USING p_request_id,amount,stamp,p_input->>'source',left(p_input->>'note',500),actor;
 ELSIF p_resource='deposit_money' AND p_action='insert' THEN
  amount:=(p_input->>'amount')::numeric;
  IF amount IS NULL OR amount::text IN('NaN','Infinity','-Infinity') OR amount<=0 OR amount>1000000000 OR amount<>round(amount,2) THEN RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE='22023';END IF;
  EXECUTE format('select to_jsonb(p) from %I.passport_list p where id=$1 for update',p_company) INTO row USING p_id;
  IF row IS NULL OR NOT coalesce((row->>'is_pp_received')::boolean,false) OR row->>'status' IS NULL OR row->>'status'='Delivered' OR coalesce(nullif(row->>'country',''),row->>'target_country','') NOT IN('Saudi Arabia','Malaysia') OR nullif(btrim(row->>'iqama_no'),'') IS NOT NULL OR nullif(btrim(row->>'passport_no'),'') IS NULL THEN RAISE EXCEPTION 'PASSPORT_NOT_READY' USING ERRCODE='22023';END IF;
  EXECUTE format('select count(*) from %I.deposit_money where passport_id=$1 or upper(btrim(passport_no))=upper(btrim($2))',priv) INTO count USING p_id,row->>'passport_no';IF count>0 THEN RAISE EXCEPTION 'ALREADY_DEPOSITED' USING ERRCODE='22023';END IF;
  EXECUTE format('insert into %I.deposit_money(passport_id,name,passport_no,staff,processing_office,amount,country,date) values($1,$2,$3,$4,$5,$6,$7,(now() at time zone ''Asia/Dhaka'')::date) returning id',priv) INTO rid USING p_id,row->>'name',row->>'passport_no',row->>'staff',row->>'processing_office',amount,coalesce(nullif(row->>'country',''),row->>'target_country');
 ELSE RAISE EXCEPTION 'INVALID_OPERATION' USING ERRCODE='22023';END IF;
 result:=jsonb_build_object('company',p_company,'project','yuiwevtkskpnadgxshoz','id',coalesce(rid,p_id),'status','saved');
 INSERT INTO finance_workspace_private.requests(actor,company,request_id,input,result) VALUES(actor,p_company,p_request_id,payload,result);
 RETURN result;
END$code$;
BEGIN
 IF routine IS NULL THEN RAISE EXCEPTION 'PREDECESSOR_NOT_INSTALLED'; END IF;
 IF EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND md5(p.prosrc)='50808c5088e21be7789f5080646eb561' AND p.proowner='postgres'::regrole) THEN
  EXECUTE $header$CREATE OR REPLACE FUNCTION public.company_master_finance_save(p_authority jsonb,p_company text,p_request_id uuid,p_resource text,p_action text,p_input jsonb,p_id bigint,p_expected jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $header$||quote_literal(definition);
  REVOKE ALL ON FUNCTION public.company_master_finance_save(jsonb,text,uuid,text,text,jsonb,bigint,jsonb) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.company_master_finance_save(jsonb,text,uuid,text,text,jsonb,bigint,jsonb) TO service_role;
  routine:=to_regprocedure('public.company_master_finance_save(jsonb,text,uuid,text,text,jsonb,bigint,jsonb)');
 END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND p.prosrc=definition AND p.proowner='postgres'::regrole AND p.prosecdef AND p.prorettype='jsonb'::regtype AND p.provolatile='v'
 AND p.proconfig=ARRAY['search_path=""'] AND has_function_privilege('service_role',routine,'EXECUTE')=true
 AND NOT EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner AND (a.grantee<>'service_role'::regrole OR a.is_grantable))) THEN
  RAISE EXCEPTION 'MASTER_WORKSPACE_FUNCTION_DRIFT public.company_master_finance_save';
 END IF;
END
$install$;
NOTIFY pgrst,'reload schema';
COMMIT;

BEGIN;
SET LOCAL lock_timeout='3s';
DO $guard$ BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz')
 OR NOT EXISTS(SELECT FROM company_binding_private.primary_master_action WHERE company='thawabet' AND project_ref='yuiwevtkskpnadgxshoz' AND principal_sha256='4664bce951d043da0c2e6cc6639f60898ce65bf311bba63b5339a47f9c0b0129')
 OR to_regclass('finance_workspace_private.requests') IS NULL OR to_regclass('finance_workspace_private.ksa_parties') IS NULL
 THEN RAISE EXCEPTION 'MASTER_WORKSPACE_PROJECT_NOT_READY'; END IF;
END $guard$;

DO $install$
DECLARE routine regprocedure:=to_regprocedure('finance_workspace_private.require_master_workspace(text,jsonb)');
 definition text:=$code$
DECLARE actor uuid:=(p_authority->>'subject')::uuid; org uuid:=(p_authority->>'organization')::uuid; issued timestamptz:=(p_authority->>'issued_at')::timestamptz;
BEGIN
 IF p_company IS DISTINCT FROM 'thawabet' OR p_authority->>'company' IS DISTINCT FROM p_company OR actor IS NULL OR org IS NULL
 OR p_authority->>'staff' IS DISTINCT FROM '7' OR issued IS NULL OR NOT isfinite(issued) OR issued<clock_timestamp()-interval '30 seconds' OR issued>clock_timestamp()+interval '2 seconds'
 OR encode(sha256(convert_to('thawabet|'||actor::text||'|'||org::text||'|7','UTF8')),'hex') IS DISTINCT FROM '4664bce951d043da0c2e6cc6639f60898ce65bf311bba63b5339a47f9c0b0129'
 OR NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency=p_company AND project_ref='yuiwevtkskpnadgxshoz') THEN RAISE insufficient_privilege; END IF;
 RETURN actor;
END$code$;
BEGIN
 IF routine IS NULL THEN
  EXECUTE $header$CREATE FUNCTION finance_workspace_private.require_master_workspace(p_company text,p_authority jsonb) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $header$||quote_literal(definition);
  REVOKE ALL ON FUNCTION finance_workspace_private.require_master_workspace(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
  
  routine:=to_regprocedure('finance_workspace_private.require_master_workspace(text,jsonb)');
 END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND p.prosrc=definition AND p.proowner='postgres'::regrole AND p.prosecdef AND p.prorettype='uuid'::regtype AND p.provolatile='s'
 AND p.proconfig=ARRAY['search_path=""'] AND has_function_privilege('service_role',routine,'EXECUTE')=false
 AND NOT EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner AND (a.grantee<>'service_role'::regrole OR a.is_grantable))) THEN
  RAISE EXCEPTION 'MASTER_WORKSPACE_FUNCTION_DRIFT finance_workspace_private.require_master_workspace';
 END IF;
END
$install$;

DO $actors$ BEGIN
 IF to_regclass('finance_workspace_private.debt_principals') IS NULL THEN
  CREATE TABLE finance_workspace_private.debt_principals (
   subject uuid PRIMARY KEY, native_subject uuid REFERENCES thawabet_private.memberships(auth_user_id) ON DELETE CASCADE, master_org uuid,
   CHECK((native_subject IS NOT NULL AND native_subject=subject AND master_org IS NULL) OR
    (native_subject IS NULL AND master_org IS NOT NULL AND encode(sha256(convert_to('thawabet|'||subject::text||'|'||master_org::text||'|7','UTF8')),'hex')='4664bce951d043da0c2e6cc6639f60898ce65bf311bba63b5339a47f9c0b0129')));
  ALTER TABLE finance_workspace_private.debt_principals ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON finance_workspace_private.debt_principals FROM PUBLIC,anon,authenticated,service_role;
 END IF;
 IF NOT EXISTS(SELECT FROM pg_class WHERE oid='finance_workspace_private.debt_principals'::regclass AND relrowsecurity AND relowner='postgres'::regrole)
 OR NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='finance_workspace_private.debt_principals'::regclass AND contype='c' AND convalidated AND position('4664bce951d043da0c2e6cc6639f60898ce65bf311bba63b5339a47f9c0b0129' in pg_get_constraintdef(oid))>0)
 OR EXISTS(SELECT FROM pg_class t,LATERAL aclexplode(coalesce(t.relacl,acldefault('r',t.relowner))) a WHERE t.oid='finance_workspace_private.debt_principals'::regclass AND a.grantee<>t.relowner)
 THEN RAISE EXCEPTION 'DEBT_PRINCIPAL_SCHEMA_DRIFT'; END IF;
END $actors$;

DO $install$
DECLARE routine regprocedure:=to_regprocedure('finance_workspace_private.bind_debt_author()');
 definition text:=$code$
DECLARE actor uuid;
BEGIN
 IF TG_TABLE_SCHEMA<>'thawabet_private' OR TG_TABLE_NAME NOT IN ('debt_account','debt_repayments') THEN RAISE insufficient_privilege; END IF;
 IF TG_TABLE_NAME='debt_account' THEN actor:=NEW.verified_by; ELSE actor:=NEW.actor_id; END IF;
 IF NOT EXISTS(SELECT FROM finance_workspace_private.debt_principals p WHERE p.subject=actor) THEN
  INSERT INTO finance_workspace_private.debt_principals(subject,native_subject) VALUES(actor,actor) ON CONFLICT(subject) DO NOTHING;
 END IF;
 RETURN NEW;
END$code$;
BEGIN
 IF routine IS NULL THEN
  EXECUTE $header$CREATE FUNCTION finance_workspace_private.bind_debt_author() RETURNS trigger LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $header$||quote_literal(definition);
  REVOKE ALL ON FUNCTION finance_workspace_private.bind_debt_author() FROM PUBLIC,anon,authenticated,service_role;
  
  routine:=to_regprocedure('finance_workspace_private.bind_debt_author()');
 END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND p.prosrc=definition AND p.proowner='postgres'::regrole AND p.prosecdef AND p.prorettype='trigger'::regtype AND p.provolatile='v'
 AND p.proconfig=ARRAY['search_path=""'] AND has_function_privilege('service_role',routine,'EXECUTE')=false
 AND NOT EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner AND (a.grantee<>'service_role'::regrole OR a.is_grantable))) THEN
  RAISE EXCEPTION 'MASTER_WORKSPACE_FUNCTION_DRIFT finance_workspace_private.bind_debt_author';
 END IF;
END
$install$;

LOCK TABLE thawabet_private.debt_account IN SHARE ROW EXCLUSIVE MODE;
DO $link$ BEGIN
 IF EXISTS(SELECT FROM pg_constraint WHERE conrelid='thawabet_private.debt_account'::regclass AND conname='debt_account_verified_by_fkey' AND convalidated AND pg_get_constraintdef(oid)='FOREIGN KEY (verified_by) REFERENCES thawabet_private.memberships(auth_user_id)') THEN
  INSERT INTO finance_workspace_private.debt_principals(subject,native_subject) SELECT DISTINCT verified_by,verified_by FROM thawabet_private.debt_account ON CONFLICT(subject) DO NOTHING;
  ALTER TABLE thawabet_private.debt_account ADD CONSTRAINT debt_account_verified_by_business_actor FOREIGN KEY (verified_by) REFERENCES finance_workspace_private.debt_principals(subject);
  ALTER TABLE thawabet_private.debt_account DROP CONSTRAINT debt_account_verified_by_fkey;
  CREATE TRIGGER bind_debt_author BEFORE INSERT OR UPDATE OF verified_by ON thawabet_private.debt_account FOR EACH ROW EXECUTE FUNCTION finance_workspace_private.bind_debt_author();
 END IF;
 IF NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='thawabet_private.debt_account'::regclass AND conname='debt_account_verified_by_business_actor' AND convalidated AND pg_get_constraintdef(oid)='FOREIGN KEY (verified_by) REFERENCES finance_workspace_private.debt_principals(subject)')
 OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='thawabet_private.debt_account'::regclass AND tgname='bind_debt_author' AND tgfoid='finance_workspace_private.bind_debt_author()'::regprocedure AND tgenabled='O') THEN RAISE EXCEPTION 'DEBT_ACTOR_LINK_DRIFT'; END IF;
END $link$;

LOCK TABLE thawabet_private.debt_repayments IN SHARE ROW EXCLUSIVE MODE;
DO $link$ BEGIN
 IF EXISTS(SELECT FROM pg_constraint WHERE conrelid='thawabet_private.debt_repayments'::regclass AND conname='debt_repayments_actor_id_fkey' AND convalidated AND pg_get_constraintdef(oid)='FOREIGN KEY (actor_id) REFERENCES thawabet_private.memberships(auth_user_id)') THEN
  INSERT INTO finance_workspace_private.debt_principals(subject,native_subject) SELECT DISTINCT actor_id,actor_id FROM thawabet_private.debt_repayments ON CONFLICT(subject) DO NOTHING;
  ALTER TABLE thawabet_private.debt_repayments ADD CONSTRAINT debt_repayments_actor_id_business_actor FOREIGN KEY (actor_id) REFERENCES finance_workspace_private.debt_principals(subject);
  ALTER TABLE thawabet_private.debt_repayments DROP CONSTRAINT debt_repayments_actor_id_fkey;
  CREATE TRIGGER bind_debt_author BEFORE INSERT OR UPDATE OF actor_id ON thawabet_private.debt_repayments FOR EACH ROW EXECUTE FUNCTION finance_workspace_private.bind_debt_author();
 END IF;
 IF NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='thawabet_private.debt_repayments'::regclass AND conname='debt_repayments_actor_id_business_actor' AND convalidated AND pg_get_constraintdef(oid)='FOREIGN KEY (actor_id) REFERENCES finance_workspace_private.debt_principals(subject)')
 OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='thawabet_private.debt_repayments'::regclass AND tgname='bind_debt_author' AND tgfoid='finance_workspace_private.bind_debt_author()'::regprocedure AND tgenabled='O') THEN RAISE EXCEPTION 'DEBT_ACTOR_LINK_DRIFT'; END IF;
END $link$;

DO $install$
DECLARE routine regprocedure:=to_regprocedure('public.company_master_fit_card(jsonb,text,text)');
 definition text:=$code$
DECLARE matches jsonb;
BEGIN
 PERFORM finance_workspace_private.require_master_workspace(p_company,p_authority);
 IF p_number IS NULL OR p_number !~ '^[A-Z0-9]{5,20}$' THEN RAISE invalid_parameter_value; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id),'[]'::jsonb) INTO matches FROM (
  SELECT p.id,p.name,p.passport_no,p.age::text,p.category,p.target_country,p.medical_status,
   (p.medical_date AT TIME ZONE 'Asia/Dhaka')::date::text AS medical_date,p.fit_card_status
  FROM thawabet.passport_list p WHERE upper(btrim(p.passport_no))=p_number ORDER BY p.id LIMIT 2
 ) r;
 RETURN jsonb_build_object('company',p_company,'project','yuiwevtkskpnadgxshoz','rows',matches);
END$code$;
BEGIN
 IF routine IS NULL THEN
  EXECUTE $header$CREATE FUNCTION public.company_master_fit_card(p_authority jsonb,p_company text,p_number text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $header$||quote_literal(definition);
  REVOKE ALL ON FUNCTION public.company_master_fit_card(jsonb,text,text) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.company_master_fit_card(jsonb,text,text) TO service_role;
  routine:=to_regprocedure('public.company_master_fit_card(jsonb,text,text)');
 END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND p.prosrc=definition AND p.proowner='postgres'::regrole AND p.prosecdef AND p.prorettype='jsonb'::regtype AND p.provolatile='s'
 AND p.proconfig=ARRAY['search_path=""'] AND has_function_privilege('service_role',routine,'EXECUTE')=true
 AND NOT EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner AND (a.grantee<>'service_role'::regrole OR a.is_grantable))) THEN
  RAISE EXCEPTION 'MASTER_WORKSPACE_FUNCTION_DRIFT public.company_master_fit_card';
 END IF;
END
$install$;

DO $install$
DECLARE routine regprocedure:=to_regprocedure('public.company_master_finance_read(jsonb,text,text,text)');
 definition text:=$code$
DECLARE actor uuid:=finance_workspace_private.require_master_workspace(p_company,p_authority);priv text:=p_company||'_private';target text:=CASE WHEN p_company='alislah' THEN 'public' ELSE p_company END;rows jsonb;commissions jsonb;transactions jsonb;returns jsonb;tables jsonb:='{}';resource text;cnt bigint;account jsonb;paid numeric;used numeric;saved numeric;payments jsonb;deposits jsonb;passports jsonb;settings jsonb;
BEGIN
 IF p_country IS NULL OR length(p_country)>60 THEN RAISE EXCEPTION 'INVALID_COUNTRY' USING ERRCODE='22023';END IF;
 IF p_view='finance' THEN
  IF EXISTS(SELECT FROM thawabet.staff_transactions t WHERE nullif(btrim(to_jsonb(t)->>'country'),'') IS NULL) THEN
   RAISE EXCEPTION 'FINANCE_COUNTRY_UNRESOLVED' USING ERRCODE='22023'; END IF;
  EXECUTE format($q$select count(*) from %I.passport_list p where coalesce(nullif(to_jsonb(p)->>'country',''),to_jsonb(p)->>'target_country')=$1$q$,target) INTO cnt USING p_country;
  IF cnt>100000 THEN RAISE EXCEPTION 'REPORT_TOO_LARGE' USING ERRCODE='22023';END IF;
  EXECUTE format($q$select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'passport_no',p.passport_no,'staff',p.staff,'amount',p.amount,'paid',p.paid,'due',p.due,'status',p.status) order by p.id desc),'[]') from %I.passport_list p where coalesce(nullif(to_jsonb(p)->>'country',''),to_jsonb(p)->>'target_country')=$1$q$,target) INTO rows USING p_country;
  EXECUTE format($q$select coalesce(jsonb_agg(to_jsonb(c)),'[]') from %I.staff_commissions c join %I.passport_list p on p.id=c.passport_id where coalesce(nullif(to_jsonb(p)->>'country',''),to_jsonb(p)->>'target_country')=$1$q$,target,target) INTO commissions USING p_country;
  EXECUTE format($q$select coalesce(jsonb_agg(to_jsonb(t)),'[]') from %I.staff_transactions t where to_jsonb(t)->>'country'=$1$q$,target) INTO transactions USING p_country;
  -- Returns remain in the existing company ledger; never infer a refund from a negative balance.
  RETURN jsonb_build_object('company',p_company,'project','yuiwevtkskpnadgxshoz','country',p_country,'passports',rows,'commissions',commissions,'transactions',transactions);
 END IF;
 IF p_company='alislah' THEN RAISE EXCEPTION 'USE_EXISTING_ALISLAH_LEDGER' USING ERRCODE='22023';END IF;
 IF p_view='ksa' THEN
  FOREACH resource IN ARRAY ARRAY['due_payment_ledger','ksa_assignee_rates','ksa_assignee_payments'] LOOP
   EXECUTE format('select count(*) from %I.%I',priv,resource) INTO cnt;IF cnt>100000 THEN RAISE EXCEPTION 'REPORT_TOO_LARGE' USING ERRCODE='22023';END IF;
   IF resource IN('due_payment_ledger','ksa_assignee_payments') THEN EXECUTE format('select count(*) from %I.%I where amount is null or amount::text in (''NaN'',''Infinity'',''-Infinity'')',priv,resource) INTO cnt;IF cnt>0 THEN RAISE EXCEPTION 'BALANCE_REQUIRES_REVIEW' USING ERRCODE='22023';END IF;END IF;
   EXECUTE format('select coalesce(jsonb_agg(to_jsonb(r) order by id),''[]'') from %I.%I r',priv,resource) INTO rows;tables:=tables||jsonb_build_object(resource,rows);
  END LOOP;
  EXECUTE format($q$select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'passport_no',p.passport_no,'category',p.category,'staff',p.staff,'date',p.date,'status',p.status,'ksa_status',p.ksa_status,'ksa_status_note',p.ksa_status_note,'flight_date',p.flight_date,'iqama_no',p.iqama_no,'processing_office',p.processing_office,'in_room_date',p.in_room_date,'in_work_date',p.in_work_date) order by p.id),'[]') from %I.passport_list p where coalesce(nullif(to_jsonb(p)->>'country',''),to_jsonb(p)->>'target_country')='Saudi Arabia'$q$,target) INTO rows;
  IF jsonb_array_length(rows)>100000 THEN RAISE EXCEPTION 'REPORT_TOO_LARGE' USING ERRCODE='22023';END IF;
  tables:=tables||jsonb_build_object('passport_list',rows);
  SELECT coalesce(jsonb_agg(jsonb_build_object('party',party,'advance',advance) order by party),'[]') INTO settings FROM finance_workspace_private.ksa_parties WHERE company=p_company;
  RETURN jsonb_build_object('company',p_company,'project','yuiwevtkskpnadgxshoz','tables',tables,'settings',settings);
 ELSIF p_view='savings' THEN
  EXECUTE format('select to_jsonb(a) from %I.debt_account a where id',priv) INTO account;
  FOREACH resource IN ARRAY ARRAY['deposit_money','debt_repayments'] LOOP
   EXECUTE format('select count(*) from %I.%I where amount is null or amount::text in (''NaN'',''Infinity'',''-Infinity'') or amount<0',priv,resource) INTO cnt;IF cnt>0 THEN RAISE EXCEPTION 'BALANCE_REQUIRES_REVIEW' USING ERRCODE='22023';END IF;
   EXECUTE format('select count(*) from %I.%I',priv,resource) INTO cnt;IF cnt>100000 THEN RAISE EXCEPTION 'REPORT_TOO_LARGE' USING ERRCODE='22023';END IF;
  END LOOP;
  EXECUTE format('select coalesce(sum(amount),0),coalesce(sum(amount) filter(where source=''savings''),0) from %I.debt_repayments',priv) INTO paid,used;
  EXECUTE format('select coalesce(sum(amount),0),coalesce(jsonb_agg(to_jsonb(d) order by id desc),''[]'') from %I.deposit_money d',priv) INTO saved,deposits;
  EXECUTE format('select coalesce(jsonb_agg(to_jsonb(r) order by paid_on desc,created_at desc),''[]'') from %I.debt_repayments r',priv) INTO payments;
  EXECUTE format($q$select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'passport_no',p.passport_no,'staff',p.staff,'processing_office',p.processing_office,'country',coalesce(nullif(to_jsonb(p)->>'country',''),to_jsonb(p)->>'target_country')) order by p.id),'[]') from %I.passport_list p where p.is_pp_received and p.status is not null and p.status<>'Delivered' and coalesce(nullif(to_jsonb(p)->>'country',''),to_jsonb(p)->>'target_country') in('Saudi Arabia','Malaysia') and nullif(btrim(p.iqama_no),'') is null and not exists(select 1 from %I.deposit_money d where d.passport_id=p.id or upper(btrim(d.passport_no))=upper(btrim(p.passport_no)))$q$,target,priv) INTO passports;
  IF account IS NOT NULL AND ((account->>'opening')::numeric<paid OR saved<used OR (account->>'opening')::numeric::text IN('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'BALANCE_REQUIRES_REVIEW' USING ERRCODE='22023';END IF;
  RETURN jsonb_build_object('company',p_company,'project','yuiwevtkskpnadgxshoz','configured',account is not null,'summary',CASE WHEN account IS NULL THEN NULL ELSE jsonb_build_object('opening',(account->>'opening')::numeric,'openedOn',account->>'opened_on','paid',paid,'remaining',(account->>'opening')::numeric-paid,'saved',saved,'available',saved-used) END,'payments',payments,'deposits',deposits,'passports',passports);
 END IF;
 RAISE EXCEPTION 'INVALID_VIEW' USING ERRCODE='22023';
END $code$;
BEGIN
 IF routine IS NULL THEN
  EXECUTE $header$CREATE FUNCTION public.company_master_finance_read(p_authority jsonb,p_company text,p_view text,p_country text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $header$||quote_literal(definition);
  REVOKE ALL ON FUNCTION public.company_master_finance_read(jsonb,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.company_master_finance_read(jsonb,text,text,text) TO service_role;
  routine:=to_regprocedure('public.company_master_finance_read(jsonb,text,text,text)');
 END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND p.prosrc=definition AND p.proowner='postgres'::regrole AND p.prosecdef AND p.prorettype='jsonb'::regtype AND p.provolatile='s'
 AND p.proconfig=ARRAY['search_path=""'] AND has_function_privilege('service_role',routine,'EXECUTE')=true
 AND NOT EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner AND (a.grantee<>'service_role'::regrole OR a.is_grantable))) THEN
  RAISE EXCEPTION 'MASTER_WORKSPACE_FUNCTION_DRIFT public.company_master_finance_read';
 END IF;
END
$install$;

DO $install$
DECLARE routine regprocedure:=to_regprocedure('public.company_master_finance_save(jsonb,text,uuid,text,text,jsonb,bigint,jsonb)');
 definition text:=$code$
#variable_conflict use_variable
DECLARE actor uuid:=finance_workspace_private.require_master_workspace(p_company,p_authority);priv text:=p_company||'_private';old finance_workspace_private.requests;payload jsonb:=jsonb_build_object('company',p_company,'resource',p_resource,'action',p_action,'input',p_input,'id',p_id,'expected',p_expected);result jsonb;previous jsonb;row jsonb;amount numeric;work numeric;kafala numeric;stamp date;opening numeric;paid numeric;used numeric;saved numeric;rid bigint;name text;count integer;
BEGIN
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
  IF row IS NULL OR NOT coalesce((row->>'is_pp_received')::boolean,false) OR row->>'status' IS NULL OR row->>'status'='Delivered' OR coalesce(nullif(row->>'country',''),row->>'target_country') NOT IN('Saudi Arabia','Malaysia') OR nullif(btrim(row->>'iqama_no'),'') IS NOT NULL OR nullif(btrim(row->>'passport_no'),'') IS NULL THEN RAISE EXCEPTION 'PASSPORT_NOT_READY' USING ERRCODE='22023';END IF;
  EXECUTE format('select count(*) from %I.deposit_money where passport_id=$1 or upper(btrim(passport_no))=upper(btrim($2))',priv) INTO count USING p_id,row->>'passport_no';IF count>0 THEN RAISE EXCEPTION 'ALREADY_DEPOSITED' USING ERRCODE='22023';END IF;
  EXECUTE format('insert into %I.deposit_money(passport_id,name,passport_no,staff,processing_office,amount,country,date) values($1,$2,$3,$4,$5,$6,$7,(now() at time zone ''Asia/Dhaka'')::date) returning id',priv) INTO rid USING p_id,row->>'name',row->>'passport_no',row->>'staff',row->>'processing_office',amount,coalesce(nullif(row->>'country',''),row->>'target_country');
 ELSE RAISE EXCEPTION 'INVALID_OPERATION' USING ERRCODE='22023';END IF;
 result:=jsonb_build_object('company',p_company,'project','yuiwevtkskpnadgxshoz','id',coalesce(rid,p_id),'status','saved');
 INSERT INTO finance_workspace_private.requests(actor,company,request_id,input,result) VALUES(actor,p_company,p_request_id,payload,result);
 RETURN result;
END$code$;
BEGIN
 IF routine IS NULL THEN
  EXECUTE $header$CREATE FUNCTION public.company_master_finance_save(p_authority jsonb,p_company text,p_request_id uuid,p_resource text,p_action text,p_input jsonb,p_id bigint,p_expected jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $header$||quote_literal(definition);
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

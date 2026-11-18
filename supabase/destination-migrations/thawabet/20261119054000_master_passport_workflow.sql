BEGIN;
SET LOCAL lock_timeout='3s';
DO $guard$ BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz')
 OR to_regprocedure('finance_workspace_private.require_master_workspace(text,jsonb)') IS NULL THEN RAISE EXCEPTION 'PASSPORT_PROJECT_NOT_READY';END IF;
END $guard$;

DO $install$
DECLARE routine regprocedure:=to_regprocedure('public.company_master_passport_page(text,jsonb,integer,text,text,text)');
 definition text:=$code$
declare result jsonb; pattern text; month_start date=(date_trunc('month',now() at time zone 'Asia/Dhaka'))::date;
begin
 perform finance_workspace_private.require_master_workspace(p_company,p_authority);
 if p_page is null or p_page<0 or p_page>100000 or p_search is null or length(p_search)>80 or p_staff is null or length(p_staff)>200 or p_status is null or p_status not in ('All','Active','Processing','Issued','Delivered') then raise exception 'INVALID_FILTER' using errcode='22023';end if;
 pattern='%'||replace(replace(replace(p_search,'\','\\'),'%','\%'),'_','\_')||'%';
 with eligible as (select p.* from thawabet.passport_list p where (p.age is null or p.age<>9999)),
 filtered as (select * from eligible p where
 (p_search='' or p.name ilike pattern or p.passport_no ilike pattern or p.unique_id::text ilike pattern)
 and (p_staff='' or p.staff=p_staff or p.staff in (select s.username from thawabet.staff_list s where s.name=p_staff))
 and (p_status='All' or p_status='Active' and p.status in ('Active','Pending') or p_status='Processing' and p.status in ('Visa Requested','Processing') or p_status='Issued' and p.status in ('Visa Issued','Issued') or p_status='Delivered' and p.status='Delivered')),
 page_rows as (select id,unique_id,name,passport_no,mobile,category,staff,due,status,amount,paid,date,age,referred_by,is_free_medical,takamol_status from filtered order by id desc limit 10 offset p_page*10)
 select jsonb_build_object('company',p_company,'project','yuiwevtkskpnadgxshoz','page',p_page,'pageSize',10,'total',(select count(*) from filtered),
 'rows',coalesce((select jsonb_agg(r order by id desc) from page_rows r),'[]'::jsonb),
 'stats',(select jsonb_build_object('total',count(*),'currentMonth',count(*) filter(where left(date::text,10)>=month_start::text and left(date::text,10)<(month_start+interval '1 month')::date::text),'previousMonth',count(*) filter(where left(date::text,10)>=(month_start-interval '1 month')::date::text and left(date::text,10)<month_start::text)) from eligible),
 'staff',coalesce((select jsonb_agg(jsonb_build_object('name',name,'username',username) order by name,id) from thawabet.staff_list),'[]'::jsonb)) into result;
 return result;
end $code$;
BEGIN
 IF routine IS NULL THEN
  EXECUTE $header$CREATE FUNCTION public.company_master_passport_page(p_company text,p_authority jsonb,p_page integer,p_search text,p_status text,p_staff text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $header$||quote_literal(definition);
  REVOKE ALL ON FUNCTION public.company_master_passport_page(text,jsonb,integer,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.company_master_passport_page(text,jsonb,integer,text,text,text) TO service_role;
  routine:=to_regprocedure('public.company_master_passport_page(text,jsonb,integer,text,text,text)');
 END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND p.prosrc=definition AND p.proowner='postgres'::regrole AND p.prosecdef AND p.prorettype='jsonb'::regtype AND p.provolatile='s'
 AND p.proconfig=ARRAY['search_path=""'] AND has_function_privilege('service_role',routine,'EXECUTE')=true
 AND NOT EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner AND (a.grantee<>'service_role'::regrole OR a.is_grantable))) THEN
  RAISE EXCEPTION 'MASTER_WORKSPACE_FUNCTION_DRIFT public.company_master_passport_page';
 END IF;
END
$install$;

DO $install$
DECLARE routine regprocedure:=to_regprocedure('public.company_master_workflow_page(text,jsonb,integer,text,text)');
 definition text:=$code$
declare result jsonb;pattern text;
begin
 perform finance_workspace_private.require_master_workspace(p_company,p_authority);
 if p_page is null or p_page<0 or p_page>100000 or p_search is null or length(p_search)>80 or p_filter is null or p_filter not in ('ALL_PASSPORT','ALL_VISAS','DUE','EXPIRE','COMPLETE') then raise exception 'INVALID_FILTER' using errcode='22023';end if;
 pattern='%'||replace(replace(replace(p_search,'\','\\'),'%','\%'),'_','\_')||'%';
 with filtered as(select p.* from thawabet.passport_list p where (p.age is null or p.age<>9999)
 and (p_search='' or p.name ilike pattern or p.passport_no ilike pattern)
 and (p_filter='ALL_PASSPORT' or p_filter='COMPLETE' and p.status='Delivered'
 or p.visa_status='DONE' and p.status is distinct from 'Delivered' and
 (p_filter='ALL_VISAS' or p_filter='DUE' and p.paid is not null and p.paid>=0 and p.paid<50000
 or p_filter='EXPIRE' and p.visa_issued_date is not null and p.visa_issued_date::timestamptz <= now()-interval '75 days'))),
 page_rows as(select id,name,passport_no,staff,category,amount,paid,due,status,visa_issued_date,medical_status,takamol_ticket_status,takamol_status,tasheer_status,police_status,fit_card_status,visa_status,bmet_training_status,bmet_status,ticket_status,ksa_status_note,iqama_no,ksa_status,in_room_date,in_work_date from filtered order by id desc limit 21 offset p_page*21)
 select jsonb_build_object('company',p_company,'project','yuiwevtkskpnadgxshoz','page',p_page,'pageSize',21,'total',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(r order by id desc) from page_rows r),'[]'::jsonb)) into result;
 return result;
end $code$;
BEGIN
 IF routine IS NULL THEN
  EXECUTE $header$CREATE FUNCTION public.company_master_workflow_page(p_company text,p_authority jsonb,p_page integer,p_search text,p_filter text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $header$||quote_literal(definition);
  REVOKE ALL ON FUNCTION public.company_master_workflow_page(text,jsonb,integer,text,text) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.company_master_workflow_page(text,jsonb,integer,text,text) TO service_role;
  routine:=to_regprocedure('public.company_master_workflow_page(text,jsonb,integer,text,text)');
 END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND p.prosrc=definition AND p.proowner='postgres'::regrole AND p.prosecdef AND p.prorettype='jsonb'::regtype AND p.provolatile='s'
 AND p.proconfig=ARRAY['search_path=""'] AND has_function_privilege('service_role',routine,'EXECUTE')=true
 AND NOT EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner AND (a.grantee<>'service_role'::regrole OR a.is_grantable))) THEN
  RAISE EXCEPTION 'MASTER_WORKSPACE_FUNCTION_DRIFT public.company_master_workflow_page';
 END IF;
END
$install$;

DO $install$
DECLARE routine regprocedure:=to_regprocedure('public.company_master_passport_status(text,jsonb,uuid,bigint,text,text,text)');
 definition text:=$code$
DECLARE caller uuid:=finance_workspace_private.require_master_workspace(p_company,p_authority);
 prior jsonb; current_value text; payload jsonb; result jsonb;
BEGIN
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
 IF p_field='police_status' THEN UPDATE thawabet.passport_list SET police_status=p_value WHERE id=p_id RETURNING police_status INTO current_value;
 ELSE UPDATE thawabet.passport_list SET fit_card_status=p_value WHERE id=p_id RETURNING fit_card_status INTO current_value; END IF;
 IF current_value IS DISTINCT FROM p_value THEN RAISE EXCEPTION 'SAVE_NOT_CONFIRMED'; END IF;
 result:=jsonb_build_object('company',p_company,'project','yuiwevtkskpnadgxshoz','id',p_id,'field',p_field,'value',p_value,'saved',true);
 INSERT INTO finance_workspace_private.requests(actor,company,request_id,input,result) VALUES(caller,p_company,p_request,payload,result);
 RETURN result;
END$code$;
BEGIN
 IF routine IS NULL THEN
  EXECUTE $header$CREATE FUNCTION public.company_master_passport_status(p_company text,p_authority jsonb,p_request uuid,p_id bigint,p_field text,p_expected text,p_value text) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $header$||quote_literal(definition);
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

NOTIFY pgrst,'reload schema';
COMMIT;

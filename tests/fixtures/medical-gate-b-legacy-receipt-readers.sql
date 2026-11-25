-- Definition-only native baseline. SHA-256 guard in gate-b-finance-writer.sql.
CREATE OR REPLACE FUNCTION public.app_alislah_daily_operations(p_organization_id uuid, p_from date, p_to date, p_country text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_start timestamptz;v_end timestamptz;v_asof timestamptz:=statement_timestamp();v_result jsonb;
begin
 if auth.uid() is null or not coalesce(medical_payments_private.is_master(),false) or not exists(
  select 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id and o.active
  where m.user_id=auth.uid() and m.organization_id=p_organization_id and m.active and m.verified_at is not null
   and m.legacy_table='staff_list' and m.legacy_id='7' and m.portal='management' and 'portal.management'=any(m.permissions)
 ) then raise exception 'MASTER_ACCESS_DENIED' using errcode='42501';end if;
 if p_from is null or p_to is null or p_from<date '2000-01-01' or p_to>date '2100-12-31' or p_to<p_from or p_to-p_from>366
  or (p_country is not null and p_country not in ('Saudi Arabia','Malaysia','Europe Country','Italy','Romania','Kuwait','Poland','Qatar','Maldives','Dubai (UAE)','Singapore','MAURITIUS','Oman','South Korea','UAE','Laos','Brunei','CROATIA','Bahrain'))
 then raise exception 'INVALID_REPORT_FILTER' using errcode='22023';end if;
 v_start:=p_from::timestamp at time zone 'Asia/Dhaka';v_end:=(p_to+1)::timestamp at time zone 'Asia/Dhaka';
 -- Financial corruption is an unavailable report, never silently rounded or omitted.
 if exists(select 1 from public.money_receipts r where r.status='Approved' and r.date between p_from and p_to
   and (p_country is null or r.country=p_country) and (r.amount is null or r.amount<0 or r.amount::text in('NaN','Infinity','-Infinity') or r.amount*100<>trunc(r.amount*100)))
 then raise exception 'INVALID_REPORT_MONEY' using errcode='22000';end if;
 with
 scoped_passports as materialized(
  select id,date,country,age,medical_status from public.passport_list
  where p_country is null or country=p_country
 ),
 scoped_jobs as materialized(
  select j.* from takamol_private.jobs j join scoped_passports p on p.id=j.passport_id where j.company='alislah'
 ),
 scoped_workflow as materialized(
  select w.* from workflow_private.records w where w.company='alislah' and (p_country is null or w.country=p_country)
 ),
 visible_workflow as materialized(
  select w.* from scoped_workflow w where not(
   w.stage='medical' and (upper(w.status)='FIT' or exists(select 1 from public.passport_list p where p.id=w.passport_id and upper(btrim(p.medical_status))='FIT'))
   and exists(select 1 from takamol_private.jobs j where j.company=w.company and j.passport_id=w.passport_id)
  ) and not(w.stage='takamol' and exists(select 1 from takamol_private.jobs j where j.company=w.company and j.passport_id=w.passport_id and j.stage='mofa_finger_pending'))
 ),
 receipt_totals as(
  select count(*) n,coalesce(sum(amount*100),0) amount from public.money_receipts
  where status='Approved' and date between p_from and p_to and (p_country is null or country=p_country)
 ),
 medical_totals as(
  select count(*) filter(where m.state='completed' and m.completed_at>=v_start and m.completed_at<least(v_end,v_asof)) n,
   coalesce(sum(m.amount_minor) filter(where m.state='completed' and m.completed_at>=v_start and m.completed_at<least(v_end,v_asof)),0) amount,
   count(*) filter(where m.state='pending') pending
  from medical_payments_private.payments m join scoped_passports p on p.id=m.passport_id where m.company='alislah'
 ),
 takamol_totals as(
  select count(*) filter(where t.approved_at>=v_start and t.approved_at<least(v_end,v_asof)) n,
   coalesce(sum(t.amount_minor) filter(where t.approved_at>=v_start and t.approved_at<least(v_end,v_asof)),0) amount,
   count(*) filter(where t.approved_at is null and t.proof_id is not null and j.stage='verification_pending') pending
  from takamol_private.payments t join scoped_jobs j on j.id=t.job_id
 ),
 period_messages as materialized(
  select m.sender_type,m.status,case when c.phone_number like 'fb:%' then 'messenger' when c.phone_number like 'web:%' then 'website'
   when c.phone_number ~ '^[+]?[0-9]{5,20}$' then 'whatsapp' else 'other' end channel
  from public.whatsapp_messages m join public.whatsapp_conversations c on c.id=m.conversation_id
  left join public.leads l on l.id=c.lead_id
  where m.created_at>=v_start and m.created_at<least(v_end,v_asof)
   and (p_country is null or (
    (l.country=p_country and (l.target_country is null or l.target_country='' or l.target_country=p_country))
    or ((l.country is null or l.country='') and l.target_country=p_country)))
 ),
 metrics(section,key,value,unit,basis) as(
  select 'generic_receipts','approved_count',n::numeric,'count','recorded_date' from receipt_totals
  union all select 'generic_receipts','approved_amount_minor',amount,'BDT_MINOR','recorded_date' from receipt_totals
  union all select 'medical_payments','approved_count',n,'count','period' from medical_totals
  union all select 'medical_payments','approved_amount_minor',amount,'BDT_MINOR','period' from medical_totals
  union all select 'medical_payments','pending_count',pending,'count','snapshot' from medical_totals
  union all select 'takamol_payments','approved_count',n,'count','period' from takamol_totals
  union all select 'takamol_payments','approved_amount_minor',amount,'BDT_MINOR','period' from takamol_totals
  union all select 'takamol_payments','pending_count',pending,'count','snapshot' from takamol_totals
  union all select 'passports','registered_count',count(*),'count','recorded_date' from scoped_passports where (age is null or age<>'9999') and date between p_from and p_to
  union all select 'passports','undated_count',count(*),'count','snapshot' from scoped_passports where (age is null or age<>'9999') and date is null
  union all select 'workflow','records_added',count(*),'count','period' from scoped_workflow where created_at>=v_start and created_at<least(v_end,v_asof)
  union all select 'workflow','recorded_changes',count(*),'count','period' from workflow_private.audit a join scoped_workflow w on w.id=a.record_id where a.created_at>=v_start and a.created_at<least(v_end,v_asof)
  union all select 'workflow','takamol_started',count(*),'count','period' from scoped_jobs where created_at>=v_start and created_at<least(v_end,v_asof)
  union all select 'workflow','accounts_submitted',count(*),'count','period' from takamol_private.audit a join scoped_jobs j on j.id=a.job_id where a.action='account_submitted' and a.created_at>=v_start and a.created_at<least(v_end,v_asof)
  union all select 'workflow','schedules_uploaded',count(*),'count','period' from takamol_private.events e join scoped_jobs j on j.id=e.job_id where e.kind='schedule_uploaded' and e.created_at>=v_start and e.created_at<least(v_end,v_asof)
  union all select 'workflow','certificates_uploaded',count(*),'count','period' from takamol_private.events e join scoped_jobs j on j.id=e.job_id where e.kind='certificate_uploaded' and e.created_at>=v_start and e.created_at<least(v_end,v_asof)
  union all select 'workflow','results_passed',count(*),'count','period' from takamol_private.attempts a join scoped_jobs j on j.id=a.job_id where a.result='pass' and a.result_at>=v_start and a.result_at<least(v_end,v_asof)
  union all select 'workflow','results_failed',count(*),'count','period' from takamol_private.attempts a join scoped_jobs j on j.id=a.job_id where a.result='fail' and a.result_at>=v_start and a.result_at<least(v_end,v_asof)
  union all select 'workflow',s.stage||'_current',count(w.id),'count','snapshot' from (values('medical'),('takamol'),('mofa'),('okala'),('visa'),('manpower'))s(stage) left join visible_workflow w on w.stage=s.stage group by s.stage
  union all select 'messaging','incoming',count(*),'count','period' from period_messages where sender_type='customer'
  union all select 'messaging','staff_sent',count(*),'count','period' from period_messages where sender_type='staff' and status in('sent','delivered','read')
  union all select 'messaging','staff_failed',count(*),'count','period' from period_messages where sender_type='staff' and status in('failed','cancelled')
  union all select 'messaging','staff_pending',count(*),'count','period' from period_messages where sender_type='staff' and (status is null or status not in('sent','delivered','read','failed','cancelled'))
  union all select 'messaging','ai_sent',count(*),'count','period' from period_messages where sender_type='ai' and status in('sent','delivered','read')
  union all select 'messaging','system_sent',count(*),'count','period' from period_messages where sender_type in('agent','system') and status in('sent','delivered','read')
  union all select 'messaging',ch.channel||'_incoming',count(m.channel),'count','period' from (values('whatsapp'),('messenger'),('website'),('other'))ch(channel) left join period_messages m on m.channel=ch.channel and m.sender_type='customer' group by ch.channel
 ),
 sections as(
  select section,jsonb_build_object('key',section,'available',true,'metrics',jsonb_agg(jsonb_build_object('key',key,'value',value,'unit',unit,'basis',basis) order by key),
   'notes',case section
    when 'generic_receipts' then '["financial_sections_may_overlap_do_not_add","receipt_business_date_not_approval_time"]'::jsonb
    when 'medical_payments' then '["financial_sections_may_overlap_do_not_add","medical_completed_timestamp","current_passport_country"]'::jsonb
    when 'takamol_payments' then '["financial_sections_may_overlap_do_not_add","takamol_approved_timestamp","current_passport_country"]'::jsonb
    when 'passports' then '["registration_business_date_not_creation_time","test_passports_excluded","undated_passports_not_in_period"]'::jsonb
    when 'workflow' then '["workflow_audit_changes_not_completed_cases","workflow_snapshots_are_current_not_historical","known_takamol_events_only"]'::jsonb
    when 'messaging' then '["messages_are_records_not_people","sent_is_provider_accepted_not_delivered","staff_excludes_ai_and_system","unknown_channels_separate"]'::jsonb ||
     case when p_country is null then '[]'::jsonb else '["country_uses_current_linked_lead_unlinked_excluded"]'::jsonb end end) body
  from metrics group by section
 )
 select jsonb_build_object('complete',true,'company','alislah','window',jsonb_build_object('from',p_from,'to',p_to,'start',v_start,'end',v_end,'asOf',v_asof),
  'timeZone','Asia/Dhaka','country',p_country,'sections',jsonb_agg(body order by case section when 'generic_receipts' then 1 when 'medical_payments' then 2 when 'takamol_payments' then 3 when 'passports' then 4 when 'workflow' then 5 else 6 end)) into v_result from sections;
 if exists(select 1 from jsonb_array_elements(v_result->'sections') s cross join lateral jsonb_array_elements(s->'metrics') m
  where (m->>'value')::numeric<0 or (m->>'value')::numeric>9007199254740991 or (m->>'value')::numeric<>trunc((m->>'value')::numeric))
 then raise exception 'INVALID_REPORT_MONEY' using errcode='22000';end if;
 return v_result;
end $function$;
CREATE OR REPLACE FUNCTION public.master_company_finance_receipts(p_company text, p_country text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  countries constant text[] := ARRAY['Saudi Arabia','Malaysia','Europe Country','Italy','Romania','Kuwait',
    'Poland','Qatar','Maldives','Dubai (UAE)','Singapore','MAURITIUS','Oman','South Korea','UAE','Laos','Brunei','CROATIA','Bahrain'];
  src text;
  unit_routine regprocedure;
  unit_digest text;
  receipt_table regclass;
  parent_table regclass;
  receipt_country text := 'NULL::text';
  legacy_country text := 'NULL::text';
  ownership_filter text := '';
  legacy_org uuid;
  result jsonb;
BEGIN
  IF p_company IS NULL OR p_company NOT IN ('alislah','thawabet','srp','mahmuda','ayman')
     OR p_country IS NULL OR NOT (p_country = ANY(countries)) THEN
    RAISE EXCEPTION 'INVALID_FINANCE_SCOPE' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS (
    SELECT FROM pg_catalog.pg_proc p WHERE p.oid = pg_catalog.to_regprocedure('finance_workspace_private.actor(text)')
      AND p.proowner = 'postgres'::regrole AND p.prosecdef AND p.provolatile = 's'
      AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.pg_get_functiondef(p.oid),'UTF8')),'hex') =
          '92129f04e50ec3e43f9ccb19916c2b64d1b4bf1a6b558b65519263f17a897be8'
  ) THEN RAISE EXCEPTION 'FINANCE_AUTHORITY_UNAVAILABLE' USING ERRCODE='55000'; END IF;
  IF auth.uid() IS NULL OR app_private.session_is_active() IS NOT TRUE
     OR ai_private.is_owner() IS NOT TRUE OR finance_workspace_private.actor(p_company) IS DISTINCT FROM auth.uid() THEN
    RAISE insufficient_privilege;
  END IF;
  -- These reviewed accounting functions explicitly denominate this same receipt amount column.
  SELECT m.schema_name,pg_catalog.to_regprocedure(m.routine),m.digest
    INTO STRICT src,unit_routine,unit_digest
    FROM (VALUES
      ('alislah','public','public.app_alislah_daily_operations(uuid,date,date,text)','913551094972ba654d9f6427d3ebdca172811db4135a3d61dc2890a14a6c35f5'),
      ('thawabet','thawabet','public.company_workspace_report(uuid)','1ba9fbe61ec1073a19f30da1a0ff825f4e38a20aa7cd056aabd5a00d09b56495'),
      ('srp','srp','public.srp_company_workspace_report(uuid)','792ba24d0b88e5476d08597181def41be468577be54deabfc3ddf14790397872'),
      ('mahmuda','mahmuda','public.mahmuda_company_workspace_report(uuid)','fcd77d6005a9b3c040e508bd23a7de1bbadb4204a459cc47853f51a53130b706'),
      ('ayman','ayman','public.ayman_company_workspace_report(uuid)','63374f956de48d9ce9c37efefba75db38fabae55e234bfa11da9765c1b2d11f9')
    ) m(company,schema_name,routine,digest) WHERE m.company=p_company;
  receipt_table := pg_catalog.to_regclass(pg_catalog.format('%I.money_receipts',src));
  parent_table := pg_catalog.to_regclass(pg_catalog.format('%I.passport_list',src));
  IF NOT EXISTS (
    SELECT FROM pg_catalog.pg_proc p WHERE p.oid=unit_routine AND p.proowner='postgres'::regrole
      AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.pg_get_functiondef(p.oid),'UTF8')),'hex')=unit_digest
  ) OR 2 <> (SELECT count(*) FROM pg_catalog.pg_class c WHERE c.oid IN (receipt_table,parent_table)
        AND c.relowner='postgres'::regrole AND c.relkind='r' AND c.relrowsecurity)
    OR EXISTS (SELECT FROM pg_catalog.pg_attribute a WHERE a.attrelid=receipt_table AND a.attnum>0
        AND NOT a.attisdropped AND a.attname IN ('currency','currency_code','receipt_currency','currency_id'))
    OR 2 <> (SELECT count(*) FROM pg_catalog.pg_constraint c JOIN pg_catalog.pg_attribute a ON
        a.attrelid=c.conrelid AND a.attname='id' AND c.conkey=ARRAY[a.attnum]
        WHERE c.contype='p' AND c.conrelid IN (receipt_table,parent_table) AND c.convalidated)
    OR NOT EXISTS (SELECT FROM pg_catalog.pg_constraint c
        JOIN pg_catalog.pg_attribute r ON r.attrelid=c.conrelid AND r.attname='passport_id' AND c.conkey=ARRAY[r.attnum]
        JOIN pg_catalog.pg_attribute p ON p.attrelid=c.confrelid AND p.attname='id' AND c.confkey=ARRAY[p.attnum]
        WHERE c.contype='f' AND c.conrelid=receipt_table AND c.confrelid=parent_table AND c.convalidated)
  THEN RAISE EXCEPTION 'RECEIPT_SOURCE_UNVERIFIED' USING ERRCODE='55000'; END IF;
  IF p_company='alislah' THEN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_constraint k
        JOIN pg_catalog.pg_attribute t ON t.attrelid=k.conrelid AND t.attname='table_name'
        JOIN pg_catalog.pg_attribute i ON i.attrelid=k.conrelid AND i.attname='record_id'
        WHERE k.conrelid='public.app_record_ownership'::regclass AND k.contype='p'
          AND k.conkey=ARRAY[t.attnum,i.attnum] AND k.convalidated) THEN
      RAISE EXCEPTION 'RECEIPT_OWNERSHIP_UNVERIFIED' USING ERRCODE='55000';
    END IF;
    SELECT organization_id INTO STRICT legacy_org FROM app_private.legacy_workspace_scope WHERE singleton;
    -- An owned receipt needs its verified same-organization parent. An owned parent alone cannot authorize a receipt.
    IF EXISTS (
      SELECT FROM public.money_receipts r WHERE EXISTS (SELECT FROM public.app_record_ownership o
        WHERE (o.table_name,o.record_id,o.organization_id)=('money_receipts',r.id::text,legacy_org) AND o.verified_at IS NOT NULL)
      AND NOT EXISTS (SELECT FROM public.app_record_ownership o
        WHERE (o.table_name,o.record_id,o.organization_id)=('passport_list',r.passport_id::text,legacy_org) AND o.verified_at IS NOT NULL)
    ) OR EXISTS (
      SELECT FROM public.money_receipts r WHERE EXISTS (SELECT FROM public.app_record_ownership o
        WHERE (o.table_name,o.record_id,o.organization_id)=('passport_list',r.passport_id::text,legacy_org) AND o.verified_at IS NOT NULL)
      AND NOT EXISTS (SELECT FROM public.app_record_ownership o
        WHERE (o.table_name,o.record_id,o.organization_id)=('money_receipts',r.id::text,legacy_org) AND o.verified_at IS NOT NULL)
    ) OR EXISTS (
      SELECT FROM public.money_receipts r WHERE NOT EXISTS (SELECT FROM public.app_record_ownership o
        WHERE (o.table_name,o.record_id)=('money_receipts',r.id::text) AND o.verified_at IS NOT NULL)
      AND NOT EXISTS (SELECT FROM public.app_record_ownership o
        WHERE (o.table_name,o.record_id)=('passport_list',r.passport_id::text) AND o.verified_at IS NOT NULL)
    ) THEN RAISE EXCEPTION 'RECEIPT_SCOPE_UNVERIFIED' USING ERRCODE='55000'; END IF;
    ownership_filter := $own$ WHERE EXISTS (SELECT FROM public.app_record_ownership o
      WHERE (o.table_name,o.record_id,o.organization_id)=('money_receipts',r.id::text,$3) AND o.verified_at IS NOT NULL) $own$;
    receipt_country := 'nullif(r.country,'''')';
    legacy_country := 'nullif(p.country,'''')';
  END IF;

  EXECUTE pg_catalog.format($aggregate$
    WITH source AS (
      SELECT r.status,r.amount, nullif(p.target_country,'') AS target_country,
        %1$s AS primary_country,%2$s AS receipt_country
      FROM %3$I.money_receipts r LEFT JOIN %3$I.passport_list p ON p.id=r.passport_id %4$s
    ), classified AS (
      SELECT s.*,coalesce(primary_country,target_country) AS parent_country,
        array_remove(ARRAY[primary_country,target_country,receipt_country],NULL) AS claims
      FROM source s WHERE s.status IS NULL OR s.status NOT IN
        ('Pending','Rejected','Cancelled','Canceled','Reversed','Void','Voided')
    ), scoped AS (
      SELECT c.*,coalesce(parent_country=ANY($2) AND parent_country=ALL(claims),false) AS certain
      FROM classified c
    ), totals AS (
      SELECT count(*) FILTER (WHERE certain AND parent_country=$1 AND status='Approved') AS approved,
        count(*) FILTER (WHERE certain AND parent_country=$1 AND status IS DISTINCT FROM 'Approved') AS unknown_status,
        count(*) FILTER (WHERE NOT certain AND ($1=ANY(claims) OR NOT (claims && $2))) AS unknown_country,
        count(*) FILTER (WHERE certain AND parent_country=$1 AND status='Approved' AND well_formed) AS valued,
        sum(amount) FILTER (WHERE certain AND parent_country=$1 AND status='Approved' AND well_formed) AS total
      FROM scoped CROSS JOIN LATERAL (SELECT amount IS NOT NULL AND amount>0
        AND amount::text NOT IN ('NaN','Infinity','-Infinity') AND amount=round(amount,2) AS well_formed) v
    )
    SELECT jsonb_build_object('company',$4,'country',$1,'approvedCount',approved,
      'unknownCurrencyCount',0,'unknownAmountCount',approved-valued,'unresolvedCountryCount',unknown_country,
      'unresolvedStatusCount',unknown_status,'buckets',CASE
        WHEN approved=0 AND unknown_status=0 AND unknown_country=0 THEN
          jsonb_build_array(jsonb_build_object('currency','BDT','count',0,'amount','0.00'))
        WHEN valued=0 THEN '[]'::jsonb ELSE jsonb_build_array(jsonb_build_object('currency','BDT','count',valued,'amount',trim_scale(total)::text)) END) FROM totals
  $aggregate$,legacy_country,receipt_country,src,ownership_filter)
  INTO STRICT result USING p_country,countries,legacy_org,p_company;
  RETURN result;
END $function$;

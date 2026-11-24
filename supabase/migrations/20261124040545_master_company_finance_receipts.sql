-- Central only. Adds an authenticated aggregate; existing Finance and posting functions stay in place.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL search_path = pg_catalog;
DO $preflight$
BEGIN
  IF current_user <> 'postgres' OR EXISTS (
    SELECT FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname = 'master_company_finance_receipts'
  ) OR NOT EXISTS (
    SELECT FROM pg_proc p WHERE p.oid = to_regprocedure('public.master_company_finance_read(text,text,text)')
      AND p.proowner = 'postgres'::regrole AND p.prosecdef AND p.provolatile = 's'
      AND encode(sha256(convert_to(pg_get_functiondef(p.oid), 'UTF8')), 'hex') =
          '276901880ca2166cf917567e62ad797d80cbe7e326a7293115b0ff8db5d71e09'
  ) THEN RAISE EXCEPTION 'CENTRAL_FINANCE_PRECONDITION_FAILED'; END IF;
END $preflight$;

CREATE FUNCTION public.master_company_finance_receipts(p_company text, p_country text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $function$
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

REVOKE ALL ON FUNCTION public.master_company_finance_receipts(text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.master_company_finance_receipts(text,text) TO authenticated;
DO $acl$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid='public.master_company_finance_receipts(text,text)'::regprocedure
      AND p.proacl IS NOT NULL AND has_function_privilege('authenticated',p.oid,'EXECUTE')
      AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
      AND NOT has_function_privilege('service_role',p.oid,'EXECUTE')
      AND NOT EXISTS (SELECT FROM aclexplode(p.proacl) a WHERE a.grantee NOT IN (p.proowner,'authenticated'::regrole)
        OR a.grantor<>p.proowner OR a.is_grantable OR a.privilege_type<>'EXECUTE'))
  THEN RAISE EXCEPTION 'UNEXPECTED_FINANCE_AGGREGATE_PRIVILEGE'; END IF;
END $acl$;
COMMIT;

-- Reviewed local candidate for Central. Apply only with separate production database approval.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $fix$
DECLARE
  authority regprocedure := to_regprocedure('public.company_master_workspace_caller(text)');
  routine regprocedure := to_regprocedure('public.master_company_finance_read(text,text,text)');
  definition text;
  original_acl aclitem[];
  before_hash constant text := 'b890a86aa5b379a295ddc81ddb6dd1fa';
  after_hash constant text := 'bdeb1fade177939a372adaba9150173c';
BEGIN
  IF authority IS NULL OR NOT EXISTS (
    SELECT FROM pg_proc WHERE oid=authority AND proowner='postgres'::regrole
      AND md5(prosrc)='0b7c8ac514b0d756e7973b9d4fc55ad2'
  ) THEN RAISE EXCEPTION 'CENTRAL_PROJECT_NOT_VERIFIED'; END IF;
  IF routine IS NULL THEN RAISE EXCEPTION 'FINANCE_RPC_MISSING'; END IF;
  SELECT pg_get_functiondef(oid),proacl INTO STRICT definition,original_acl
    FROM pg_proc WHERE oid=routine AND proowner='postgres'::regrole AND prosecdef AND provolatile='s';
  IF md5(definition)=after_hash THEN RETURN; END IF;
  IF md5(definition)<>before_hash THEN RAISE EXCEPTION 'FINANCE_READ_REVISION_MISMATCH'; END IF;
  definition := replace(definition,$anchor$ IF p_view='finance' THEN
$anchor$,$anchor$ IF p_view='finance' THEN
  -- BEGIN AL ISLAH FINANCE TYPED FILTERS
  IF p_company='alislah' THEN
   SELECT count(*) INTO cnt FROM public.passport_list p
    WHERE coalesce(nullif(p.country,''),p.target_country)=p_country;
   IF cnt>100000 THEN RAISE EXCEPTION 'REPORT_TOO_LARGE' USING ERRCODE='22023';END IF;
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'passport_no',p.passport_no,
     'staff',p.staff,'amount',p.amount,'paid',p.paid,'due',p.due,'status',p.status) ORDER BY p.id DESC),'[]')
    INTO rows FROM public.passport_list p
    WHERE coalesce(nullif(p.country,''),p.target_country)=p_country;
   SELECT coalesce(jsonb_agg(to_jsonb(c)),'[]') INTO commissions
    FROM public.staff_commissions c JOIN public.passport_list p ON p.id=c.passport_id
    WHERE coalesce(nullif(p.country,''),p.target_country)=p_country;
   SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') INTO transactions
    FROM public.staff_transactions t WHERE t.country=p_country;
   RETURN jsonb_build_object('company',p_company,'country',p_country,'passports',rows,
     'commissions',commissions,'transactions',transactions);
  END IF;
  -- END AL ISLAH FINANCE TYPED FILTERS
$anchor$);
  IF md5(definition)<>after_hash THEN RAISE EXCEPTION 'FINANCE_READ_PATCH_MISMATCH'; END IF;
  EXECUTE definition;
  IF NOT EXISTS (
    SELECT FROM pg_proc WHERE oid=routine AND md5(pg_get_functiondef(oid))=after_hash
      AND proacl IS NOT DISTINCT FROM original_acl AND proowner='postgres'::regrole
      AND prosecdef AND provolatile='s'
  ) THEN RAISE EXCEPTION 'FINANCE_READ_FUNCTION_OR_GRANTS_CHANGED'; END IF;
END $fix$;
COMMIT;

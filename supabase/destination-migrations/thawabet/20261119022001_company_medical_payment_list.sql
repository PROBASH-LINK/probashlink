-- thawabet: company-scoped Master medical list. Requires the legacy role restriction and verified renderer.
BEGIN;
DO $install$
DECLARE existing regprocedure:=to_regprocedure('public.app_medical_payment_company_list(text,text,jsonb)');
BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz') THEN RAISE EXCEPTION 'WRONG_MEDICAL_PROJECT'; END IF;
 IF md5(pg_get_functiondef(to_regprocedure('public.app_medical_payment_list(text,jsonb)'))) IS DISTINCT FROM '06f6836a96b234dd018cfe08e567b093'
 OR md5(pg_get_functiondef(to_regprocedure('medical_payments_private.is_master()'))) IS DISTINCT FROM '70eb7e35db21ba68e1f0e15967511fc8'
 OR md5(pg_get_functiondef(to_regprocedure('medical_payments_private.render(medical_payments_private.payments)'))) IS DISTINCT FROM 'ba8373a03d64b6d3500ca6e1d5486a78'
 THEN RAISE EXCEPTION 'MEDICAL_LIST_AUTHORIZATION_OR_RENDERER_NOT_READY'; END IF;
 IF existing IS NULL THEN
  EXECUTE $ddl$CREATE OR REPLACE FUNCTION public.app_medical_payment_company_list(p_company text, p_state text, p_cursor jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb; b jsonb;
BEGIN
 IF p_company IS DISTINCT FROM 'thawabet' OR medical_payments_private.is_master() IS NOT TRUE THEN RAISE EXCEPTION 'MASTER_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 b:=public.company_business_binding(p_company);
 IF b->>'company' IS DISTINCT FROM p_company OR b->>'project_ref' IS DISTINCT FROM 'yuiwevtkskpnadgxshoz'
    OR b->>'subject' IS DISTINCT FROM auth.uid()::text OR b->>'identity_scope' IS DISTINCT FROM 'management'
    OR b->>'company_role' IS DISTINCT FROM 'owner' THEN RAISE EXCEPTION 'MASTER_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 IF p_state IS NOT NULL AND p_state NOT IN ('awaiting_proof','pending','completed') THEN RAISE EXCEPTION 'INVALID_PAYMENT_STATE' USING ERRCODE='22023'; END IF;
 IF p_cursor IS NOT NULL AND (jsonb_typeof(p_cursor)<>'object' OR NOT(p_cursor ?& ARRAY['createdAt','id','company']) OR (SELECT count(*) FROM jsonb_object_keys(p_cursor))<>3
   OR p_cursor->>'company' NOT IN ('alislah','thawabet','srp','mahmuda','ayman') OR p_cursor->>'id' IS NULL OR p_cursor->>'createdAt' IS NULL OR p_cursor->>'company' IS NULL) THEN RAISE EXCEPTION 'INVALID_PAYMENT_INPUT' USING ERRCODE='22023'; END IF;
 SELECT coalesce(jsonb_agg(medical_payments_private.render(p) ORDER BY p.created_at DESC,p.id DESC),'[]'::jsonb) INTO result FROM
 (SELECT * FROM medical_payments_private.payments WHERE company=p_company AND (p_state IS NULL OR state=p_state)
 AND (p_cursor IS NULL OR (created_at,id,company COLLATE "C")<((p_cursor->>'createdAt')::timestamptz,(p_cursor->>'id')::uuid,(p_cursor->>'company') COLLATE "C"))
 ORDER BY created_at DESC,id DESC LIMIT 201) p;
 RETURN jsonb_build_object('company',p_company,'payments',result);
END
$function$$ddl$;
  REVOKE ALL ON FUNCTION public.app_medical_payment_company_list(text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.app_medical_payment_company_list(text,text,jsonb) TO authenticated;
  existing:=to_regprocedure('public.app_medical_payment_company_list(text,text,jsonb)');
 END IF;
 IF md5(pg_get_functiondef(existing))<>'c2116ed30d5a2726a29083b6cc673d8a' OR (SELECT proowner FROM pg_proc WHERE oid=existing)<>'postgres'::regrole
 OR (SELECT proacl::text FROM pg_proc WHERE oid=existing) IS DISTINCT FROM '{postgres=X/postgres,authenticated=X/postgres}' THEN RAISE EXCEPTION 'MEDICAL_LIST_FUNCTION_CHANGED'; END IF;
END $install$;
COMMIT;

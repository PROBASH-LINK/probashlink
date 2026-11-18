BEGIN;
SET LOCAL lock_timeout='3s';
DO $install$
DECLARE routine regprocedure:=to_regprocedure('public.company_master_workspace_caller(text)'); definition text:=$authority$
DECLARE subject uuid; org uuid; agency_role text;
BEGIN
  IF p_company IS NULL OR p_company NOT IN ('thawabet','srp','mahmuda','ayman')
     OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'
     OR app_private.session_is_active() IS NOT TRUE
     OR public.app_employee_onboarding_status() IS DISTINCT FROM 'ready' THEN RAISE insufficient_privilege; END IF;
  subject := finance_workspace_private.actor(p_company);
  IF subject IS NULL OR subject IS DISTINCT FROM auth.uid() OR NOT EXISTS (
    SELECT FROM auth.users u WHERE u.id=subject AND u.deleted_at IS NULL AND u.confirmed_at IS NOT NULL
      AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
  ) THEN RAISE insufficient_privilege; END IF;
  EXECUTE format('select %I.staff_role($1)',p_company||'_private') INTO agency_role USING subject;
  IF agency_role IS DISTINCT FROM 'owner' THEN RAISE insufficient_privilege; END IF;
  SELECT m.organization_id INTO STRICT org FROM public.app_memberships m JOIN public.staff_list s ON s.id::text=m.legacy_id::text
    WHERE m.user_id=subject AND m.active AND m.verified_at IS NOT NULL AND m.portal='management'
      AND m.legacy_table='staff_list' AND s.id=7 AND s.role='Admin' AND app_private.master_identity(subject,m.organization_id);
  RETURN jsonb_build_object('subject',subject,'organization',org,'staff',7,'company',p_company,'issued_at',statement_timestamp());
EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE insufficient_privilege;
END
$authority$;
BEGIN
 IF routine IS NULL THEN
  EXECUTE $header$CREATE FUNCTION public.company_master_workspace_caller(p_company text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $header$||quote_literal(definition);
  REVOKE ALL ON FUNCTION public.company_master_workspace_caller(text) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.company_master_workspace_caller(text) TO authenticated;
  routine:=to_regprocedure('public.company_master_workspace_caller(text)');
 END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND p.prosrc=definition AND p.proowner='postgres'::regrole
  AND p.prosecdef AND p.proconfig=ARRAY['search_path=""'] AND p.provolatile='s' AND p.prorettype='jsonb'::regtype
  AND has_function_privilege('authenticated',routine,'execute') AND NOT EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
   WHERE a.grantee<>p.proowner AND (a.grantee<>'authenticated'::regrole OR a.is_grantable))) THEN RAISE EXCEPTION 'MASTER_CALLER_DRIFT'; END IF;
END $install$;
NOTIFY pgrst,'reload schema';
COMMIT;

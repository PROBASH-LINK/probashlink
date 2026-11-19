-- Central Auth. Resolve only the current caller through the original finance role functions.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('ayman_private.finance_is_master(uuid)') IS NULL OR to_regprocedure('mahmuda_private.finance_is_master(uuid)') IS NULL
 OR to_regprocedure('app_private.session_is_active()') IS NULL OR to_regprocedure('app_private.master_identity(uuid,uuid)') IS NULL
 THEN RAISE EXCEPTION 'CENTRAL_FINANCE_AUTHORIZATION_REQUIRED'; END IF;
END $$;
CREATE FUNCTION public.company_finance_caller(p_company text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $authority$
DECLARE actor uuid:=auth.uid(); agency_role text; staff bigint; org uuid; is_master boolean;
BEGIN
 IF p_company IS NULL OR p_company NOT IN ('mahmuda','ayman') OR actor IS NULL
 OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'
 OR app_private.session_is_active() IS NOT TRUE OR public.app_employee_onboarding_status() IS DISTINCT FROM 'ready'
 OR NOT EXISTS (SELECT FROM auth.users u WHERE u.id=actor AND u.deleted_at IS NULL AND u.confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<=now()))
 THEN RAISE EXCEPTION 'COMPANY_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 IF p_company='ayman' THEN
  SELECT ayman_private.staff_role(actor),ayman_private.finance_is_master(actor) INTO agency_role,is_master;
 ELSE
  SELECT mahmuda_private.staff_role(actor),mahmuda_private.finance_is_master(actor) INTO agency_role,is_master;
 END IF;
 IF is_master AND agency_role='owner' THEN
  SELECT m.legacy_id::bigint,m.organization_id INTO STRICT staff,org FROM public.app_memberships m
  WHERE m.user_id=actor AND m.active AND m.verified_at IS NOT NULL AND m.portal='management' AND m.legacy_table='staff_list'
    AND m.legacy_id::text='7' AND app_private.master_identity(actor,m.organization_id);
 ELSE
  EXECUTE format('SELECT m.staff_id FROM %I.memberships m JOIN %I.staff_list s ON s.id=m.staff_id
   WHERE m.auth_user_id=$1 AND m.access_role=$2 AND m.active AND m.verified_at IS NOT NULL AND m.verified_by IS NOT NULL
   AND (SELECT count(*) FROM %I.memberships x WHERE x.staff_id=m.staff_id)=1',p_company||'_private',p_company,p_company||'_private')
  INTO STRICT staff USING actor,agency_role;
 END IF;
 IF staff IS NULL OR agency_role IS NULL THEN RAISE EXCEPTION 'COMPANY_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('company',p_company,'subject',actor,'central_staff',staff,'role',agency_role,'master_org',org,'issued_at',statement_timestamp());
EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE EXCEPTION 'COMPANY_ACCESS_DENIED' USING ERRCODE='42501';
END $authority$;
REVOKE ALL ON FUNCTION public.company_finance_caller(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.company_finance_caller(text) TO authenticated;
COMMIT;

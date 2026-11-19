-- Archived Central definitions; synthetic regression fixture only. November 18 catalog fingerprints are asserted by the migration.
CREATE OR REPLACE FUNCTION app_private.company_my_account(p_company text,p_phone text DEFAULT NULL,p_update boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
DECLARE actor jsonb; result jsonb; contact_phone text; can_edit boolean;
BEGIN
 IF public.app_employee_onboarding_status()<>'ready' THEN RAISE EXCEPTION 'ACCOUNT_SETUP_REQUIRED' USING ERRCODE='42501'; END IF;
 CASE p_company
  WHEN 'thawabet' THEN actor:=public.app_my_thawabet_access();
  WHEN 'srp' THEN actor:=public.app_my_srp_access();
  WHEN 'mahmuda' THEN actor:=public.app_my_mahmuda_access();
  WHEN 'ayman' THEN actor:=public.app_my_ayman_access();
  ELSE RAISE EXCEPTION 'COMPANY_ACCESS_DENIED' USING ERRCODE='42501';
 END CASE;
 IF actor->>'company' IS DISTINCT FROM p_company THEN RAISE EXCEPTION 'COMPANY_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 can_edit:=coalesce(actor->>'id','')~'^[0-9]+$' AND actor->>'role'<>'owner';
 IF p_update THEN
  IF NOT can_edit THEN RAISE EXCEPTION 'OWNER_PROTECTED' USING ERRCODE='42501'; END IF;
  IF p_phone IS NULL OR length(btrim(p_phone))>30 OR p_phone~'[[:cntrl:]]' THEN RAISE EXCEPTION 'INVALID_PHONE' USING ERRCODE='22023'; END IF;
  EXECUTE format('UPDATE %I.staff_list SET phone=$1 WHERE id::text=$2 RETURNING phone',p_company) INTO contact_phone USING btrim(p_phone),actor->>'id';
  IF contact_phone IS NULL THEN RAISE EXCEPTION 'PROFILE_UPDATE_FAILED'; END IF;
 ELSE
  EXECUTE format('SELECT phone FROM %I.staff_list WHERE id::text=$1',p_company) INTO contact_phone USING actor->>'id';
 END IF;
 SELECT actor||jsonb_build_object('email',u.email,'phone',coalesce(contact_phone,''),'can_edit_phone',can_edit,'identity_verified',u.email_confirmed_at IS NOT NULL OR u.phone_confirmed_at IS NOT NULL,'setup_complete',true,'last_sign_in_at',u.last_sign_in_at) INTO result FROM auth.users u WHERE u.id=auth.uid();
 RETURN result;
END $function$;
REVOKE ALL ON FUNCTION app_private.company_my_account(text,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_private.company_my_account(text,text,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.app_company_my_account(p_company text,p_phone text DEFAULT NULL,p_update boolean DEFAULT false)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $function$
 SELECT app_private.company_my_account(p_company,p_phone,p_update);
$function$;
REVOKE ALL ON FUNCTION public.app_company_my_account(text,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_company_my_account(text,text,boolean) TO authenticated;

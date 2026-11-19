-- Preserve the existing Central account permissions and write fence; add compare-and-set
-- semantics for the normal agency account form. No caller provides a target staff ID.
BEGIN;
CREATE FUNCTION public.probashlink_staff_account(p_company text,p_update boolean,p_phone text,p_previous text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  account jsonb;
  can_edit boolean := false;
  stored_phone text;
BEGIN
  IF auth.uid() IS NULL OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'
     OR app_private.session_is_active() IS NOT TRUE OR p_company IS NULL
     OR p_company NOT IN ('thawabet','srp','mahmuda','ayman') OR p_update IS NULL THEN
    RAISE EXCEPTION 'COMPANY_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  account := public.app_company_my_account(p_company,NULL,false);
  IF account->>'company' IS DISTINCT FROM p_company THEN
    RAISE EXCEPTION 'COMPANY_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  IF p_update THEN
    IF account->'can_edit_phone' IS DISTINCT FROM 'true'::jsonb OR account->>'role'='owner'
       OR coalesce(account->>'id','') !~ '^[1-9][0-9]*$' THEN
      RAISE EXCEPTION 'OWNER_PROTECTED' USING ERRCODE='42501';
    END IF;
    IF p_phone IS NULL OR p_previous IS NULL OR length(btrim(p_phone))>30 OR p_phone ~ '[[:cntrl:]]' THEN
      RAISE EXCEPTION 'INVALID_PHONE' USING ERRCODE='22023';
    END IF;
    IF to_regprocedure('app_private.allow_legacy_company_account_write(text)') IS NULL THEN
      RAISE EXCEPTION 'ACCOUNT_WRITE_AUTHORITY_UNAVAILABLE' USING ERRCODE='55000';
    END IF;
    PERFORM app_private.allow_legacy_company_account_write(p_company);
    EXECUTE format('SELECT coalesce(phone,'''') FROM %I.staff_list WHERE id::text=$1 FOR UPDATE',p_company)
      INTO STRICT stored_phone USING account->>'id';
    IF stored_phone IS DISTINCT FROM btrim(p_phone) THEN
      IF stored_phone IS DISTINCT FROM p_previous THEN RAISE EXCEPTION 'ACCOUNT_CHANGED' USING ERRCODE='PT409'; END IF;
      account := public.app_company_my_account(p_company,p_phone,true);
    ELSE
      account := public.app_company_my_account(p_company,NULL,false);
    END IF;
  END IF;
  -- The read capability must agree with the write fence, including after a
  -- single agency moves its account authority. An earlier schema can still read.
  IF account->'can_edit_phone' = 'true'::jsonb
     AND to_regprocedure('app_private.allow_legacy_company_account_write(text)') IS NOT NULL
     AND to_regclass('app_private.company_account_write_fence') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM app_private.company_account_write_fence
      WHERE company = p_company AND fenced_at IS NULL
    ) INTO can_edit;
  END IF;
  RETURN jsonb_build_object('company',account->'company','phone',account->'phone','can_edit_phone',can_edit);
END $$;
REVOKE ALL ON FUNCTION public.probashlink_staff_account(text,boolean,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.probashlink_staff_account(text,boolean,text,text) TO authenticated;
COMMIT;

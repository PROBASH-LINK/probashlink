-- One-time operator transaction. Fill the three UUIDs from verified Central records.
-- Run on PROBASH LINK Central only after approval of the exact account grant.
-- This Founder grant has no expiry. Central still checks active membership and
-- grant revocation on every Master authorization. Ordinary delegation is unchanged.
BEGIN ISOLATION LEVEL SERIALIZABLE;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '15s';
SET LOCAL search_path = pg_catalog;

DO $grant$
DECLARE
  original_user constant uuid := '@ORIGINAL_UUID@';
  founder_user constant uuid := '@FOUNDER_UUID@';
  organization constant uuid := '@ORGANIZATION_UUID@';
  staff_username constant text := 'info.alislahint';
  staff_name constant text := 'Al Islah International (Founder)';
  change_time constant timestamptz := statement_timestamp();
  new_staff bigint;
BEGIN
  IF current_user <> 'postgres' OR session_user <> 'postgres'
    OR nullif(current_setting('request.jwt.claims',true),'') IS NOT NULL THEN
    RAISE EXCEPTION 'CENTRAL_ADMINISTRATOR_REQUIRED';
  END IF;

  IF founder_user = original_user OR (
    SELECT count(*) FROM auth.users u
    WHERE (u.id,lower(u.email)) IN ((original_user,'alwafint@gmail.com'),(founder_user,'info.alislahint@gmail.com'))
      AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND u.is_anonymous IS FALSE
      AND (u.banned_until IS NULL OR u.banned_until <= change_time)
      AND EXISTS (SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google')
  ) <> 2 THEN RAISE EXCEPTION 'VERIFIED_AUTH_IDENTITIES_REQUIRED'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.app_organizations WHERE id=organization AND active AND name='AL ISLAH INT')
    OR (SELECT count(*) FROM public.app_memberships m
      WHERE m.organization_id=organization AND m.active AND m.legacy_table='staff_list' AND m.legacy_id='7') <> 1
    OR NOT EXISTS (SELECT 1 FROM public.app_memberships m
      WHERE m.user_id=original_user AND m.organization_id=organization AND m.active
        AND m.legacy_table='staff_list' AND m.legacy_id='7' AND m.portal='management'
        AND m.verified_at IS NOT NULL AND 'portal.management'=ANY(m.permissions))
    OR app_private.master_identity(original_user,organization) IS NOT TRUE THEN
    RAISE EXCEPTION 'ORIGINAL_MASTER_BINDING_CHANGED';
  END IF;

  IF EXISTS (SELECT 1 FROM public.app_memberships WHERE user_id=founder_user)
    OR EXISTS (SELECT 1 FROM app_private.master_grants WHERE user_id=founder_user)
    OR EXISTS (SELECT 1 FROM app_private.employee_contacts WHERE lower(email)='info.alislahint@gmail.com')
    OR EXISTS (SELECT 1 FROM app_private.employee_setups WHERE lower(email)='info.alislahint@gmail.com' OR auth_user_id=founder_user)
    OR EXISTS (SELECT 1 FROM public.staff_list WHERE lower(btrim(username))=staff_username OR lower(btrim(name))=lower(staff_name))
    OR EXISTS (SELECT 1 FROM app_private.workspace_staff_aliases WHERE alias IN (staff_username,lower(staff_name))) THEN
    RAISE EXCEPTION 'FOUNDER_ALREADY_LINKED_OR_COLLISION';
  END IF;

  -- The required legacy field gets a discarded random value. Supabase Auth is unchanged.
  INSERT INTO public.staff_list (name,username,role,password,on_ad)
  VALUES (staff_name,staff_username,'Admin','!oauth-only:'||gen_random_uuid()::text||gen_random_uuid()::text,false)
  RETURNING id INTO new_staff;
  IF new_staff IS NULL OR new_staff <= 0 OR new_staff = 7 THEN
    RAISE EXCEPTION 'SEPARATE_STAFF_ID_REQUIRED';
  END IF;

  INSERT INTO public.app_memberships (user_id,organization_id,portal,legacy_table,legacy_id,active,permissions,verified_at,verified_by)
  VALUES (founder_user,organization,'management','staff_list',new_staff::text,true,ARRAY['portal.management'],change_time,original_user);

  INSERT INTO app_private.master_grants (user_id,organization_id,staff_id,capability,active,granted_by,granted_at,expires_at,reason)
  VALUES (founder_user,organization,new_staff,'full_master',true,original_user,change_time,NULL,
    'Owner-approved non-expiring, revocable Grand Master access for the verified Central Founder.');

  IF app_private.master_identity(founder_user,organization) IS NOT TRUE
    OR app_private.master_identity(original_user,organization) IS NOT TRUE
    OR NOT EXISTS (SELECT 1 FROM app_private.master_grants
      WHERE user_id=founder_user AND organization_id=organization AND staff_id=new_staff
        AND active AND capability='full_master' AND expires_at IS NULL AND revoked_at IS NULL)
    OR NOT EXISTS (SELECT 1 FROM app_private.master_grant_audit
      WHERE user_id=founder_user AND organization_id=organization AND staff_id=new_staff AND operation='INSERT'
        AND next_grant->'expires_at'='null'::jsonb) THEN
    RAISE EXCEPTION 'MASTER_IDENTITY_OR_AUDIT_NOT_VERIFIED';
  END IF;
END
$grant$;
COMMIT;

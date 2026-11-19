-- Only the existing AL ISLAH Master manual-assignment RPC. Preserve request shape and ACL.
BEGIN;
DO $change$
DECLARE
  target constant regprocedure := 'public.app_owner_assign_live_lead(uuid,jsonb)'::regprocedure;
  before_hash constant text := '6587ad6c8cee22c00cdd75664ea19280';
  after_hash constant text := '8f9825eee9893ef95866b9aec6a69feb';
  prior_gate constant text := $gate$ select * into strict s from public.staff_list where lower(trim(username))=lower(trim(p_input->>'staff_username')) and on_ad=true;$gate$;
  verified_gate constant text := $gate$ perform app_private.staff_edit_lock();
 select target.* into strict s
 from public.staff_list target
 join public.app_memberships m on m.legacy_table='staff_list' and m.legacy_id=target.id::text
 join public.app_organizations org on org.id=m.organization_id and org.active
 join auth.users u on u.id=m.user_id
 where lower(btrim(target.username))=lower(btrim(p_input->>'staff_username')) and target.on_ad
   and m.organization_id=p_organization_id and m.active and m.verified_at is not null
   and m.portal='management' and 'portal.management'=any(m.permissions)
   and u.deleted_at is null and u.is_anonymous is false and app_private.employee_account_ready(u.id)
   and app_private.staff_assignment_eligible('alislah',target.id)
   and not exists(select from public.staff_list duplicate where duplicate.id<>target.id
     and lower(btrim(duplicate.username))=lower(btrim(target.username)))
   and (select count(*) from public.app_memberships reverse_map where reverse_map.organization_id=m.organization_id
     and reverse_map.legacy_table=m.legacy_table and reverse_map.legacy_id=m.legacy_id and reverse_map.active)=1
 for share of target,m,u;$gate$;
  original_result constant text := 'if lower(l.assigned_to)<>lower(s.username) then';
  verified_result constant text := 'if lower(l.assigned_to) is distinct from lower(s.username) then';
  ddl text;
  observed text;
BEGIN
  SELECT pg_get_functiondef(oid), md5(prosrc) INTO STRICT ddl, observed FROM pg_proc WHERE oid=target;
  IF observed=before_hash THEN RETURN; END IF;
  IF observed<>after_hash THEN RAISE EXCEPTION 'Review changed AL ISLAH manual assignment routine'; END IF;
  EXECUTE replace(replace(ddl,verified_gate,prior_gate),verified_result,original_result);
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=target)<>before_hash THEN
    RAISE EXCEPTION 'Unexpected AL ISLAH manual assignment definition';
  END IF;
END
$change$;
COMMIT;

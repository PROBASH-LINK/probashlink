-- Operator-only release annex. Substitute UUID placeholders from the verified Central Auth records
-- and append this block immediately before COMMIT in 20261128190000_revocable_founder_access.sql.
do $bind_approved$
declare
  founder_organization constant uuid := '@ORG_UUID@';
  first_user constant uuid := '@INFO_FOUNDER_UUID@';
  original_user constant uuid := '@ORIGINAL_FOUNDER_UUID@';
  verified integer;
begin
  if first_user=original_user then raise exception 'DISTINCT_FOUNDER_IDENTITIES_REQUIRED'; end if;
  select count(*) into verified from (
    values (first_user,'info.alislahint@gmail.com','95'),(original_user,'alwafint@gmail.com','7')
  ) as expected(id,email,staff)
  join auth.users u on u.id=expected.id and lower(u.email)=expected.email
  join public.app_memberships m on m.user_id=u.id and m.organization_id=founder_organization
  join public.staff_list s on s.id::text=m.legacy_id::text and s.role='Admin'
  where m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id::text=expected.staff
    and m.portal='management' and 'portal.management'=any(m.permissions)
    and app_private.master_identity(u.id,founder_organization) is true
    and exists (select from auth.identities i where i.user_id=u.id and i.provider='google')
    and exists (select from public.app_organizations o where o.id=founder_organization and o.active);
  if verified<>2 or not exists(select from app_private.master_grants g where
    (g.user_id,g.organization_id,g.staff_id)=(first_user,founder_organization,95)
    and g.capability='full_master' and g.active and g.revoked_at is null and g.expires_at is null)
  then raise exception 'FOUNDER_BINDINGS_CHANGED'; end if;
  if exists (select from app_private.dashboard_founder_grants where
      user_id not in(first_user,original_user) or organization_id<>founder_organization) then
    raise exception 'EXISTING_FOUNDER_BINDING_CONFLICT';
  end if;
  perform app_private.set_dashboard_founder_grant(founder_organization,original_user,'alwafint@gmail.com',true,'Owner-approved independent and revocable original Founder access');
  perform app_private.set_dashboard_founder_grant(founder_organization,first_user,'info.alislahint@gmail.com',true,'Owner-approved independent and revocable verified Founder access');
  if (select count(*) from app_private.dashboard_founder_grants where organization_id=founder_organization
    and user_id in(first_user,original_user))<>2 then raise exception 'DUAL_FOUNDER_BINDING_INCOMPLETE'; end if;
end $bind_approved$;

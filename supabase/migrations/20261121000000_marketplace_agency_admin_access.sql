-- Use the verified AL ISLAH management directory for agency-wide read access.
begin;
alter function lead_routing.agency_inbox_supervisor(text) rename to registered_agency_inbox_supervisor;

create function lead_routing.agency_inbox_supervisor(p_agency text) returns boolean
language sql stable security invoker set search_path='' as $$
  select lead_routing.registered_agency_inbox_supervisor(p_agency) or (
    p_agency='alislah' and auth.uid() is not null and coalesce(auth.jwt()->>'aal','') in ('aal1','aal2')
    and app_private.session_is_active() is true and exists (
      select from public.app_memberships m
      join public.app_organizations o on o.id=m.organization_id and o.active
      join lead_routing.master_read_control org on org.organization_id=o.id
      join public.staff_list s on s.id::text=m.legacy_id::text and s.role='Admin'
      where m.user_id=auth.uid() and m.legacy_table='staff_list' and m.portal='management' and m.active
        and m.verified_at is not null and 'portal.management'=any(m.permissions)
        and not exists(select from app_private.employee_deletions d where d.company='alislah' and d.staff_id=s.id)
        and not exists(select from app_private.employee_transfers t where t.company='alislah' and t.staff_id=s.id)
        and not exists(select from public.app_memberships other where other.organization_id=m.organization_id
            and other.active and other.legacy_table=m.legacy_table and other.legacy_id=m.legacy_id and other.user_id<>m.user_id)
    )
  )
$$;
revoke all on function lead_routing.agency_inbox_supervisor(text) from public,anon,authenticated,service_role;

create function public.app_marketplace_can_supervise(p_agency text) returns boolean
language sql stable security definer set search_path='' as $$
  select lead_routing.agency_inbox_supervisor(p_agency)
$$;
revoke all on function public.app_marketplace_can_supervise(text) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_can_supervise(text) to authenticated;

-- Rebind the SQL-language Realtime predicate to the expanded capability after the rename.
create or replace function public.app_can_watch_communication(p_agency text,p_staff text) returns boolean
language sql stable security definer set search_path='' as $$
  select lead_routing.agency_inbox_supervisor(p_agency) or exists(
    select from public.app_marketplace_staff_scope(p_agency,null,null) s where s.staff=p_staff)
$$;
commit;

begin;
-- No actor parameter. Supabase establishes the subject and session from the caller's verified JWT.
create function public.routing_my_scope(p_agency text,p_id bigint default null,p_before bigint default null)
returns table(id text,agency text,staff text,version text)
language sql stable security definer set search_path=pg_catalog as $$
 select c.id::text,c.agency,c.staff,c.version::text
 from lead_routing.conversation c join lead_routing.staff s on (s.agency,s.id)=(c.agency,c.staff)
 join lead_routing.agency a on a.id=c.agency
 where auth.uid() is not null and app_private.session_is_active() is true
 and coalesce(auth.jwt()->>'aal','') in ('aal1','aal2') and s.auth_user_id=auth.uid()
 and c.agency=p_agency and c.closed_at is null and (p_id is null or c.id=p_id)
 and (p_before is null or c.id<p_before) and a.approved and a.connection_verified_until>now()
 and s.staff_role='Staff' and s.active and s.lead_permission and not s.suspended and s.membership_verified_until>now()
 and case when p_agency='alislah' then exists(
   select 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id and o.active
   join public.staff_list sl on sl.id::text=m.legacy_id::text and sl.role='Staff'
   where m.user_id=auth.uid() and m.active and m.verified_at is not null and m.portal='management'
     and m.legacy_table='staff_list' and sl.id::text=s.id and 'portal.management'=any(m.permissions)
     and not exists(select 1 from app_private.employee_deletions d where d.company='alislah' and d.staff_id=sl.id)
     and not exists(select 1 from app_private.employee_transfers t where t.company='alislah' and t.staff_id=sl.id)
 ) else exists(
   select 1 from (select case p_agency
     when 'srp' then public.app_my_srp_access()::jsonb
     when 'thawabet' then public.app_my_thawabet_access()::jsonb
     when 'mahmuda' then public.app_my_mahmuda_access()::jsonb
     when 'ayman' then public.app_my_ayman_access()::jsonb
   end as grant_row) current_access where current_access.grant_row @> jsonb_build_object('company',p_agency,'role','staff')
   and current_access.grant_row->>'id'=s.id
 ) end
 order by c.id desc limit 50
$$;
revoke all on function public.routing_my_scope(text,bigint,bigint) from public,anon,service_role;
grant execute on function public.routing_my_scope(text,bigint,bigint) to authenticated;
-- Dispatch uses the same current role/session predicate as viewing and queuing a reply.
create or replace function public.app_routing_reply_identity(p_id bigint) returns jsonb
language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('subject',auth.uid(),'agency',r.agency,'version',r.version::bigint)
 from lead_routing.conversation c cross join lateral public.routing_my_scope(c.agency,c.id,null) r
 where c.id=p_id
$$;
revoke all on function public.app_routing_reply_identity(bigint) from public,anon,service_role;
grant execute on function public.app_routing_reply_identity(bigint) to authenticated;
commit;

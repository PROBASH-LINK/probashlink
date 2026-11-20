-- Central only. Depends on marketplace_page and marketplace_write_control
-- from 20261120010000 and 20261119233000; later RPCs must exist before enrollment.
begin;

alter table lead_routing.marketplace_page add column shared_bridge_verified_at timestamptz;

create function public.app_marketplace_page_enrollment_ready(p_require_challenge boolean default true)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from lead_routing.marketplace_page p
    join lead_routing.marketplace_write_control w using (singleton)
    where p.singleton and w.enabled and p.page_id='1444015505466912'
      and (p_require_challenge is false or
        (p.verified_at is not null and p.webhook_verified_at is not null and p.shared_bridge_verified_at is null))
  ) and not exists (
    select from (values
      ('service_role','public.app_marketplace_enroll_page(text)'),
      ('service_role','public.app_marketplace_accept_signed_event(text,text,jsonb)'),
      ('service_role','public.app_marketplace_retry_signed_events()'),
      ('service_role','public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text)'),
      ('service_role','public.app_marketplace_agent_authorize_dispatch(uuid,uuid,text,text)'),
      ('service_role','public.app_phase4_finish_staff_reply(text,uuid,text,timestamptz)'),
      ('service_role','public.app_marketplace_unsent_problem(uuid,text)'),
      ('authenticated','public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)')
    ) as required(caller,signature)
    where pg_catalog.has_function_privilege(required.caller,
      pg_catalog.to_regprocedure(required.signature), 'EXECUTE') is not true
  )
$$;

-- Only the operator enrollment endpoint calls this after a Meta subscription
-- readback and successful signed no-op through the actual shared callback.
create function public.app_marketplace_page_bridge_verified(p_page text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  update lead_routing.marketplace_page set verified_at=now(),webhook_verified_at=now(),shared_bridge_verified_at=now()
    where singleton and page_id=p_page and p_page='1444015505466912'
      and public.app_marketplace_page_enrollment_ready(false);
  return found;
end $$;

create or replace function public.app_marketplace_page_verify(p_page text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  update lead_routing.marketplace_page set verified_at=now(),webhook_verified_at=now(),shared_bridge_verified_at=null
    where singleton and page_id=p_page and p_page='1444015505466912';
  return found;
end $$;

revoke all on function public.app_marketplace_page_enrollment_ready(boolean), public.app_marketplace_page_bridge_verified(text)
  from public,anon,authenticated;
grant execute on function public.app_marketplace_page_enrollment_ready(boolean), public.app_marketplace_page_bridge_verified(text)
  to service_role;
commit;

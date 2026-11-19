-- Central service transport. No anonymous, authenticated-user or browser permissions.
begin;
create function public.routing_worker_claim()
returns table(account_id text,event_id text,conversation_id text,agency_id text,staff_id text,
  owner_version text,occurred_at timestamptz,content jsonb,lease_token uuid)
language sql security definer set search_path=pg_catalog as $$
 select j.account_id,j.event_id,j.conversation_id::text,j.agency_id,j.staff_id,j.owner_version::text,
   j.occurred_at,j.content,j.lease_token from lead_routing.claim_message() j
$$;
create function public.routing_worker_finish(p_account text,p_event text,p_lease uuid,p_error text)
returns boolean language sql security definer set search_path=pg_catalog as $$
 select lead_routing.finish_message(p_account,p_event,p_lease,p_error)
$$;
revoke all on function public.routing_worker_claim() from public,anon,authenticated;
revoke all on function public.routing_worker_finish(text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.routing_worker_claim() to service_role;
grant execute on function public.routing_worker_finish(text,text,uuid,text) to service_role;
commit;

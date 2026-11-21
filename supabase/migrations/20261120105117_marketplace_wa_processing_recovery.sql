-- Additive. Running the release again preserves attempts, leases and review history.
begin;
set local lock_timeout = '3s';
set local search_path = pg_catalog, lead_routing;

alter table lead_routing.marketplace_triage
  add column if not exists processing_attempts integer not null default 0,
  add column if not exists processing_exhausted boolean not null default false,
  add column if not exists review_at timestamptz;

create or replace function lead_routing.marketplace_agent_retry_budget() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- The shared queue also serves the website and other Pages.
  if not exists (select from lead_routing.marketplace_inquiry i
                 join lead_routing.conversation c on c.id=i.conversation
                 where c.account='1316430438228100' and i.conversation=new.conversation and i.channel='whatsapp') then
    return new;
  end if;
  if old.processing_attempts >= 5 then
    new.state := 'review';
    new.processing_exhausted := true;
    new.review_at := clock_timestamp();
    new.lease_until := null;
  else
    new.processing_attempts := old.processing_attempts + 1;
    new.lease_until := clock_timestamp() + case new.processing_attempts
      when 1 then interval '2 minutes' when 2 then interval '5 minutes'
      when 3 then interval '15 minutes' else interval '1 hour' end;
  end if;
  return new;
end $$;
create or replace trigger marketplace_agent_retry_budget before update of lease on lead_routing.marketplace_triage
 for each row when (old.state in ('queued','working') and new.state='working' and new.lease is distinct from old.lease)
 execute function lead_routing.marketplace_agent_retry_budget();

-- Operator-only requeue. No Graph requests, sender reservations or privilege grants.
-- An expected review timestamp also prevents a stale or duplicate operator request
-- from re-opening a later, separately exhausted cycle.
create or replace function lead_routing.retry_wa_ai_processing(p_job uuid, p_review_at timestamptz)
returns boolean language plpgsql set search_path = pg_catalog, lead_routing as $$
begin
  update marketplace_triage j
  set state='queued', lease=null, lease_until=null, processing_attempts=0, processing_exhausted=false
  from marketplace_inquiry i join conversation c on c.id=i.conversation
  where j.id=p_job and j.review_at=p_review_at and j.processing_exhausted and j.state='review'
    and j.provider_id is null and i.conversation=j.conversation and i.channel='whatsapp'
    and c.account='1316430438228100' and c.closed_at is null
    and exists(select from marketplace_transport_target(j.conversation) t where t.channel='whatsapp')
    and exists(select from marketplace_agent_control where singleton and enabled)
    and not exists(select from marketplace_transport_attempt t where t.id=j.id)
    and not exists(select from official_whatsapp_takeover h where h.conversation=c.id)
    and not exists(select from marketplace_staff_reply r where r.conversation=c.id)
    and not exists(select from marketplace_triage n where n.conversation=c.id and n.created_at>j.created_at);
  return found;
end $$;
revoke all on function lead_routing.marketplace_agent_retry_budget(),
  lead_routing.retry_wa_ai_processing(uuid,timestamptz) from public,anon,authenticated,service_role;
commit;

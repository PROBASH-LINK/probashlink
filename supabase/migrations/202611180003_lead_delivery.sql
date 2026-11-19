-- Central only. Private schemas are never exposed to browser roles or Realtime.
begin;
alter table lead_routing.staff
  add column staff_role text,
  add column active boolean not null default false,
  add column lead_permission boolean not null default false,
  add column suspended boolean not null default true,
  add column on_leave boolean not null default true;

-- Keep an existing assignment bound to the original authenticated subject.
create function lead_routing.keep_assigned_identity() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
  if old.auth_user_id is distinct from new.auth_user_id and exists(
    select 1 from lead_routing.conversation c where (c.agency,c.staff)=(old.agency,old.id)
  ) then raise exception 'Assigned staff identity is immutable'; end if;
  return new;
end $$;
create trigger guard_assigned_identity before update of auth_user_id on lead_routing.staff
for each row execute function lead_routing.keep_assigned_identity();

create view lead_routing.eligible_staff as
select * from lead_routing.staff
where staff_role='Staff' and active and lead_permission and not suspended and not on_leave
  and available and effective_ads and membership_verified_until>now() and duty_until>now();

create or replace function lead_routing.assign_pending(p_id bigint,p_account text) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare c conversation%rowtype; last_position integer; picked record;
begin
  perform 1 from lead_routing.cursor where account=p_account for update;
  select * into strict c from conversation where id=p_id and account=p_account and closed_at is null for update;
  if c.staff is not null then return; end if;
  select a.position into last_position from lead_routing.cursor r join agency a on a.id=r.last_agency where r.account=p_account;
  select a.id agency,p.id staff into picked from agency a join eligible_staff p on p.agency=a.id
    left join staff previous on previous.agency=a.id and previous.id=a.last_staff
    where a.approved and a.receiving and a.connection_verified_until>now()
    order by (a.position<=coalesce(last_position,-1)),a.position,
      (p.position<=coalesce(previous.position,-1)),p.position limit 1 for update of a,p;
  if found then
    update conversation set agency=picked.agency,staff=picked.staff where id=c.id;
    update agency set last_staff=picked.staff where id=picked.agency;
    update lead_routing.cursor set last_agency=picked.agency where account=p_account;
  else
    insert into audit(conversation,version,decision,actor) values(c.id,0,'unassigned:no_eligible_agency_staff',current_user);
  end if;
end $$;

create table lead_routing.message (
  account text not null, provider_event text not null, occurred_at timestamptz not null,
  content jsonb not null check(jsonb_typeof(content)='object'),
  status text not null default 'pending' check(status in ('pending','leased','applied','failed')),
  attempts smallint not null default 0 check(attempts between 0 and 5),
  next_attempt timestamptz not null default now(), lease uuid, expires timestamptz,
  last_error text check(last_error in ('destination_unavailable','lease_expired','destination_rejected')),
  check ((status='leased')=(lease is not null) and (lease is null)=(expires is null)),
  primary key(account,provider_event),
  foreign key(account,provider_event) references lead_routing.event
);
create index due_lead_messages on lead_routing.message(next_attempt,occurred_at)
  where status in ('pending','leased');

-- Called after the established signed webhook parser. Success includes a durable normalized message.
create function lead_routing.persist_message(p_account text,p_event text,p_peer text,p_at timestamptz,p_content jsonb)
returns bigint language plpgsql set search_path=pg_catalog,lead_routing as $$
declare cid bigint; saved message%rowtype;
begin
  if p_at is null or p_content is null or jsonb_typeof(p_content)<>'object' or
     p_content->>'text' is null or length(p_content->>'text') not between 1 and 4000 or
     octet_length(p_content::text)>16384 then raise exception 'Invalid normalized message'; end if;
  cid:=lead_routing.ingest(p_account,p_event,p_peer);
  insert into message(account,provider_event,occurred_at,content)
    values(p_account,p_event,p_at,p_content) on conflict do nothing;
  if not found then
    select * into strict saved from message where account=p_account and provider_event=p_event;
    if saved.occurred_at is distinct from p_at or saved.content is distinct from p_content then
      raise exception 'Conflicting provider event';
    end if;
  end if;
  return cid;
end $$;

create function lead_routing.claim_message()
returns table(account_id text,event_id text,conversation_id bigint,agency_id text,staff_id text,
  owner_version bigint,occurred_at timestamptz,content jsonb,lease_token uuid)
language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  update message m set status='failed',last_error='lease_expired',lease=null,expires=null
    where status='leased' and expires<=now() and attempts=5;
  return query
    with picked as (
      select m.account,m.provider_event,c.id,c.agency,c.staff,c.version
      from message m join event e using(account,provider_event) join conversation c on c.id=e.conversation
      join agency a on a.id=c.agency and a.approved and a.connection_verified_until>now()
      where c.staff is not null and c.closed_at is null and m.attempts<5 and
        ((m.status='pending' and m.next_attempt<=now()) or (m.status='leased' and m.expires<=now()))
      order by m.next_attempt,m.occurred_at,m.provider_event limit 1 for update of m skip locked
    )
    update message m set status='leased',attempts=m.attempts+1,lease=gen_random_uuid(),expires=now()+interval '45 seconds'
    from picked p where m.account=p.account and m.provider_event=p.provider_event
    returning m.account,m.provider_event,p.id,p.agency,p.staff,p.version,m.occurred_at,m.content,m.lease;
end $$;

-- No reset of ownership on failure. Confirm only a matching, unexpired delivery lease.
create function lead_routing.finish_message(p_account text,p_event text,p_lease uuid,p_error text)
returns boolean language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  if p_error is not null and p_error not in ('destination_unavailable','destination_rejected') then
    raise exception 'Invalid failure category'; end if;
  update message set status=case when p_error is null then 'applied' when attempts=5 then 'failed' else 'pending' end,
    last_error=p_error,next_attempt=now()+make_interval(secs=>power(2,attempts)::integer),
    lease=null,expires=null
    where account=p_account and provider_event=p_event and status='leased' and lease=p_lease and expires>now();
  if not found then return false; end if;
  if p_error is null then
    update outbox o set applied_at=coalesce(o.applied_at,now()) from event e,conversation c
      where e.account=p_account and e.provider_event=p_event and c.id=e.conversation
      and o.conversation=c.id and o.agency=c.agency and o.version=c.version;
  end if;
  return true;
end $$;

-- Operator retries require prior case review, leave an audit event and reuse the same idempotency key.
create function lead_routing.retry_failed_message(p_account text,p_event text) returns boolean
language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  update message set status='pending',attempts=0,next_attempt=now()
    where account=p_account and provider_event=p_event and status='failed';
  if not found then return false; end if;
  insert into audit(conversation,version,agency,staff,decision,actor)
    select c.id,c.version,c.agency,c.staff,'retry_delivery',current_user from event e
      join conversation c on c.id=e.conversation where e.account=p_account and e.provider_event=p_event;
  return true;
end $$;

create view lead_routing.delivery_status as
select c.id,c.agency,c.staff,c.version,count(m.provider_event) as received,
  count(*) filter(where m.status='applied') as applied,
  count(*) filter(where m.status in ('pending','leased')) as pending,
  count(*) filter(where m.status='failed') as failed,
  case when c.staff is null then 'unassigned'
    when bool_or(m.status='failed') then 'delivery_failed'
    when bool_or(m.status in ('pending','leased')) then 'delivery_pending'
    else 'assigned' end as state
from lead_routing.conversation c left join lead_routing.event e on e.conversation=c.id
left join lead_routing.message m on (m.account,m.provider_event)=(e.account,e.provider_event)
group by c.id;

-- Identity is supplied by a trusted central broker after authentication, never by the browser.
create function lead_routing.owner_scope(p_conversation bigint,p_actor uuid)
returns table(agency_id text,staff_id text,owner_version bigint)
language sql stable set search_path=pg_catalog,lead_routing as $$
 select c.agency,c.staff,c.version from conversation c join staff s on (s.agency,s.id)=(c.agency,c.staff)
 join agency a on a.id=c.agency where c.id=p_conversation and c.closed_at is null
 and a.approved and a.connection_verified_until>now() and s.auth_user_id=p_actor
 and s.staff_role='Staff' and s.active and s.lead_permission and not s.suspended and s.membership_verified_until>now()
$$;
alter table lead_routing.message enable row level security;
revoke all on all functions in schema lead_routing from public;
commit;

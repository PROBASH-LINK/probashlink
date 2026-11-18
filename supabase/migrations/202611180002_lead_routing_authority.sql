-- Review candidate only. Private tables start empty. No webhook trigger or role grants.
begin;
create schema lead_routing;
revoke all on schema lead_routing from public;
create table lead_routing.agency (
  id text primary key, position integer not null unique,
  approved boolean not null default false, receiving boolean not null default false,
  connection_verified_until timestamptz, last_staff text
);
create table lead_routing.staff (
  agency text not null references lead_routing.agency, id text not null,
  position integer not null, auth_user_id uuid not null,
  membership_verified_until timestamptz, effective_ads boolean not null default false,
  available boolean not null default false, duty_until timestamptz,
  primary key(agency,id), unique(agency,position), unique(agency,auth_user_id)
);
create table lead_routing.cursor (
  account text primary key, last_agency text references lead_routing.agency
);
create table lead_routing.conversation (
  id bigint generated always as identity primary key,
  account text not null check(account='1316430438228100'), peer_key text not null,
  closed_at timestamptz, agency text, staff text, version bigint not null default 0,
  check ((agency is null) = (staff is null)),
  foreign key(agency,staff) references lead_routing.staff(agency,id)
);
create unique index one_open_conversation on lead_routing.conversation(account,peer_key) where closed_at is null;
create table lead_routing.event (
  account text not null, provider_event text not null, conversation bigint not null references lead_routing.conversation,
  primary key(account,provider_event)
);
create table lead_routing.audit (
  id bigint generated always as identity primary key, conversation bigint not null references lead_routing.conversation,
  version bigint not null, agency text, staff text, decision text not null, actor text not null,
  created_at timestamptz not null default now()
);
create table lead_routing.outbox (
  conversation bigint not null references lead_routing.conversation, version bigint not null,
  agency text not null references lead_routing.agency, staff text, applied_at timestamptz,
  primary key(conversation,version,agency)
);
create function lead_routing.journal_owner() returns trigger language plpgsql as $$
begin
  if row(new.agency,new.staff) is not distinct from row(old.agency,old.staff) then return new; end if;
  if old.staff is not null then raise exception 'Assigned ownership is permanent'; end if;
  new.version := old.version+1;
  insert into lead_routing.audit(conversation,version,agency,staff,decision,actor)
    values(new.id,new.version,new.agency,new.staff,'assign',current_user);
  insert into lead_routing.outbox values(new.id,new.version,new.agency,new.staff,null);
  return new;
end $$;
create trigger journal_owner before update of agency,staff on lead_routing.conversation
for each row execute function lead_routing.journal_owner();

-- Only the trusted central broker can execute these routines. New grants need review.
create function lead_routing.assign_pending(p_id bigint,p_account text) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare c conversation%rowtype; last_position integer; picked record;
begin
  perform 1 from lead_routing.cursor where account=p_account for update;
  select * into strict c from conversation where id=p_id and account=p_account and closed_at is null for update;
  if c.staff is not null then return; end if;
  select a.position into last_position from lead_routing.cursor r join agency a on a.id=r.last_agency where r.account=p_account;
    select a.id agency,p.id staff into picked from agency a join staff p on p.agency=a.id
      left join staff previous on previous.agency=a.id and previous.id=a.last_staff
      where a.approved and a.receiving and a.connection_verified_until>now()
        and p.membership_verified_until>now() and p.effective_ads and p.available and p.duty_until>now()
      order by (a.position<=coalesce(last_position,-1)),a.position,
        (p.position<=coalesce(previous.position,-1)),p.position limit 1 for update of a,p;
    if found then
      update conversation set agency=picked.agency,staff=picked.staff where id=c.id;
      update agency set last_staff=picked.staff where id=picked.agency;
      update lead_routing.cursor set last_agency=picked.agency where account=p_account;
    else
      insert into audit(conversation,version,decision,actor) values(c.id,0,'unassigned',current_user);
    end if;
end $$;

create function lead_routing.ingest(p_account text,p_event text,p_peer text) returns bigint
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare c conversation%rowtype;
begin
  if p_account is distinct from '1316430438228100' or nullif(p_event,'') is null
    or nullif(p_peer,'') is null then raise exception 'Invalid intake'; end if;
  insert into lead_routing.cursor(account) values(p_account) on conflict do nothing;
  perform 1 from lead_routing.cursor where account=p_account for update;
  select conv.* into c from event e join conversation conv on conv.id=e.conversation
    where e.account=p_account and e.provider_event=p_event;
  if found then
    if c.peer_key<>p_peer then raise exception 'Conflicting provider event'; end if;
    return c.id;
  end if;
  select * into c from conversation where account=p_account and peer_key=p_peer and closed_at is null for update;
  if not found then
    insert into conversation(account,peer_key) values(p_account,p_peer) returning * into c;
    perform lead_routing.assign_pending(c.id,p_account);
  end if;
  insert into event values(p_account,p_event,c.id);
  return c.id;
end $$;
revoke all on all functions in schema lead_routing from public;
alter table lead_routing.conversation enable row level security;
alter table lead_routing.event enable row level security;
alter table lead_routing.audit enable row level security;
alter table lead_routing.outbox enable row level security;
commit;

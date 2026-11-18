-- Candidate. Install after 002 and 003. Single-account, service-only entry.
begin;
create table lead_routing.ingress_control (
  account text primary key check (account='1316430438228100'),
  new_peer_lane text not null check (new_peer_lane in ('legacy','central'))
);
insert into lead_routing.ingress_control values ('1316430438228100','legacy');

-- The existing provider/CRM identity crosswalk must be reconciled before enabling
-- central for unseen peers. Keep the destination address exclusively at source.
create table lead_routing.peer_lane (
  account text not null references lead_routing.ingress_control,
  peer_key text not null, recipient text not null check (recipient ~ '^[0-9]{5,30}$'),
  lane text not null check(lane in ('legacy','central')),
  primary key(account,peer_key), unique(account,recipient)
);
create table lead_routing.ingress_identity (
  account text not null, provider_event text not null, peer_key text not null,
  primary key(account,provider_event),
  foreign key(account,peer_key) references lead_routing.peer_lane
);
alter table lead_routing.peer_lane enable row level security;
alter table lead_routing.ingress_identity enable row level security;
alter table lead_routing.ingress_control enable row level security;

create function public.app_route_bound_whatsapp(p_account text,p_event text,p_recipient text,
  p_at timestamptz,p_content jsonb) returns text
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare selected text; k text; event_peer text;
begin
  if p_account is distinct from '1316430438228100' or p_recipient is null or
     p_recipient !~ '^[0-9]{5,30}$' or coalesce(length(p_event),0) not between 1 and 500 then
    raise exception 'Invalid bound WhatsApp event';
  end if;
  k:=encode(sha256(convert_to(p_recipient,'UTF8')),'hex');
  -- Cutover and drain-back wait for in-flight decisions. A peer stays on its
  -- first lane across both transitions, including when an earlier ACK is lost.
  select new_peer_lane into strict selected from ingress_control where account=p_account for share;
  insert into peer_lane values(p_account,k,p_recipient,selected) on conflict(account,peer_key) do nothing;
  select lane into strict selected from peer_lane where account=p_account and peer_key=k;
  insert into ingress_identity values(p_account,p_event,k) on conflict do nothing;
  select peer_key into strict event_peer from ingress_identity where account=p_account and provider_event=p_event;
  if k<>event_peer then raise exception 'Conflicting WhatsApp event identity'; end if;
  if selected='central' then
    perform lead_routing.persist_message(p_account,p_event,k,p_at,p_content);
  end if;
  return selected;
end $$;
-- Supabase can install broader default privileges under public; revoke them explicitly.
revoke all on function public.app_route_bound_whatsapp(text,text,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.app_route_bound_whatsapp(text,text,text,timestamptz,jsonb) to service_role;
commit;

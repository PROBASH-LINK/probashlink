-- A customer with a private website receipt may request a transfer. Only a
-- verified Master can approve it. The original staff, version and history stay
-- on the source. The successor receives a fresh inquiry with its own receipt.
begin;
set local search_path=pg_catalog,lead_routing;
create table lead_routing.marketplace_transfer (
  id bigint generated always as identity primary key,
  request_id uuid not null unique,
  source bigint not null references marketplace_inquiry(conversation),
  source_receipt uuid not null,
  peer_key text not null,
  from_agency text not null references agency(id),
  to_agency text not null references agency(id) check (to_agency<>from_agency),
  requested_at timestamptz not null default now(),
  state text not null default 'pending' check(state in ('pending','approved','declined')),
  successor bigint unique references marketplace_inquiry(conversation),
  reviewed_by uuid,
  reviewed_at timestamptz,
  foreign key(peer_key,source_receipt) references marketplace_web_event(peer_key,request_id),
  check ((state='pending')=(reviewed_by is null) and (state='pending')=(reviewed_at is null)),
  check ((state='approved')=(successor is not null))
);
create unique index marketplace_pending_transfer on marketplace_transfer(source) where state='pending';
create index marketplace_transfer_queue on marketplace_transfer(id desc) where state='pending';
alter table marketplace_transfer enable row level security;
revoke all on marketplace_transfer from public,anon,authenticated,service_role;

create function public.app_marketplace_web_transfer(p_session text,p_receipt uuid,p_request uuid,p_agency text,p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare
  account_id constant text:='1316430438228100';
  peer text; prior marketplace_transfer%rowtype; source_row conversation%rowtype; next_state text;
begin
  if p_session is null or p_session !~ '^[a-f0-9]{64}$' or p_receipt is null or p_request is null
    or p_request=p_receipt or p_agency is null or length(p_agency) not between 1 and 80 or p_confirmed is not true then
    raise exception 'Invalid transfer consent' using errcode='22023';
  end if;
  perform lead_routing.require_marketplace_writes();
  peer:='web:'||p_session;
  perform from lead_routing.cursor where account=account_id for update;
  select * into prior from marketplace_transfer where request_id=p_request;
  if found then
    if (prior.peer_key,prior.source_receipt,prior.to_agency) is distinct from (peer,p_receipt,p_agency) then
      raise exception 'Transfer request conflict' using errcode='23505'; end if;
    if prior.state='approved' then
      select case when c.kind='clarification' then 'review' when c.staff is not null then 'assigned'
        when c.pending_reason='preferred_agency_unavailable_consent_required' then 'consent_required' else 'pending' end
        into next_state from conversation c where c.id=prior.successor;
    end if;
    return jsonb_strip_nulls(jsonb_build_object('request',p_request,'state',prior.state,'inquiryState',next_state));
  end if;
  select c.* into source_row from marketplace_web_event w join conversation c on c.id=w.conversation
    join marketplace_inquiry i on i.conversation=c.id
    where (w.peer_key,w.request_id)=(peer,p_receipt) and (c.account,c.peer_key)=(account_id,peer)
      and i.channel='website' and c.kind='inquiry' and c.closed_at is null and c.staff is not null for update of c;
  if not found or p_agency=source_row.agency or not exists(select from marketplace_profile where agency=p_agency and published)
     or exists(select from marketplace_web_event where peer_key=peer and request_id=p_request) then
    raise exception 'Invalid transfer request' using errcode='22023'; end if;
  insert into marketplace_transfer(request_id,source,source_receipt,peer_key,from_agency,to_agency)
    values(p_request,source_row.id,p_receipt,peer,source_row.agency,p_agency);
  insert into audit(conversation,version,agency,staff,decision,actor)
    values(source_row.id,source_row.version,source_row.agency,source_row.staff,'agency_transfer_requested','website_customer');
  return jsonb_build_object('request',p_request,'state','pending');
end $$;

-- Reserve the accepted request's future receipt so the ordinary intake cannot
-- consume it while the customer is waiting for review.
create function lead_routing.reserve_transfer_receipt() returns trigger
language plpgsql set search_path='' as $$
begin
  if exists(select from lead_routing.marketplace_transfer t where (t.peer_key,t.request_id)=(new.peer_key,new.request_id)
    and (t.state<>'approved' or t.successor is distinct from new.conversation)) then
    raise exception 'Reserved transfer receipt' using errcode='23505'; end if;
  return new;
end $$;
revoke all on function lead_routing.reserve_transfer_receipt() from public,anon,authenticated,service_role;
create trigger reserve_transfer_receipt before insert on marketplace_web_event
  for each row execute function lead_routing.reserve_transfer_receipt();

create function public.app_master_marketplace_transfers(p_org uuid,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,lead_routing as $$
declare result jsonb;
begin
  perform lead_routing.require_marketplace_master(p_org);
  with recent as materialized (select * from marketplace_transfer where state='pending' and (p_before is null or id<p_before)
    order by id desc limit 26), page as (select * from recent order by id desc limit 25)
  select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object('id',id::text,'source',source::text,
    'fromAgency',from_agency,'toAgency',to_agency,'requestedAt',requested_at) order by id desc),'[]'::jsonb),
    'next',case when (select count(*) from recent)>25 then min(id)::text end) into result from page;
  return result;
end $$;

create function public.app_master_review_marketplace_transfer(p_org uuid,p_id bigint,p_approve boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare
  account_id constant text:='1316430438228100'; t marketplace_transfer%rowtype; c conversation%rowtype;
  i marketplace_inquiry%rowtype; next_id bigint; ev text; result_state text;
begin
  perform lead_routing.require_marketplace_master(p_org);
  perform lead_routing.require_marketplace_writes();
  if p_id is null or p_id<=0 or p_approve is null then raise exception 'Invalid review' using errcode='22023'; end if;
  perform from lead_routing.cursor where account=account_id for update;
  select * into strict t from marketplace_transfer where id=p_id for update;
  result_state:=case when p_approve then 'approved' else 'declined' end;
  if t.state<>'pending' then
    if t.state<>result_state then raise exception 'Transfer already decided' using errcode='55000'; end if;
    return jsonb_build_object('state',t.state,'successor',t.successor::text);
  end if;
  select * into strict c from conversation where id=t.source and account=account_id and peer_key=t.peer_key for update;
  if p_approve then
    select * into strict i from marketplace_inquiry where conversation=c.id and channel='website';
    if c.kind<>'inquiry' or c.closed_at is not null or c.staff is null or c.agency<>t.from_agency
      or not exists(select from public_offers o where o.agency=t.to_agency and o.country=i.country and o.work=i.work
        and (i.service is null or o.id=i.service))
      or not exists(select from agency where id=t.to_agency and approved)
      then raise exception 'Transfer no longer eligible' using errcode='55000'; end if;
    ev:='web:'||t.peer_key||':transfer:'||t.request_id::text;
    next_id:=lead_routing.marketplace_open_request('website',t.peer_key,ev,i.country,i.work,i.service,t.to_agency,true);
    update conversation set closed_at=now() where id=c.id;
  end if;
  update marketplace_transfer set state=result_state,successor=next_id,reviewed_by=auth.uid(),reviewed_at=now() where id=p_id;
  if p_approve then
    insert into marketplace_web_event(peer_key,request_id,conversation,request_digest)
      values(t.peer_key,t.request_id,next_id,sha256(convert_to(ev,'UTF8')));
  end if;
  insert into audit(conversation,version,agency,staff,decision,actor)
    values(c.id,c.version,c.agency,c.staff,'agency_transfer_'||result_state,auth.uid()::text);
  return jsonb_build_object('state',result_state,'successor',next_id::text);
end $$;

revoke all on function public.app_marketplace_web_transfer(text,uuid,uuid,text,boolean),
  public.app_master_marketplace_transfers(uuid,bigint),public.app_master_review_marketplace_transfer(uuid,bigint,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_web_transfer(text,uuid,uuid,text,boolean) to service_role;
grant execute on function public.app_master_marketplace_transfers(uuid,bigint),
  public.app_master_review_marketplace_transfer(uuid,bigint,boolean) to authenticated;
commit;

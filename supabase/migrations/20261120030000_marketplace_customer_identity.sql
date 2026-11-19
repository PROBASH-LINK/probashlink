-- A website session, a verified WhatsApp peer and a Page-scoped Messenger sender
-- have distinct channel identities. A typed phone or a display name never joins them.
begin;
create table lead_routing.marketplace_customer_identity (
  account text not null,
  peer_key text not null,
  customer_id uuid not null default gen_random_uuid() unique,
  primary key (account,peer_key)
);
alter table lead_routing.marketplace_customer_identity enable row level security;
revoke all on lead_routing.marketplace_customer_identity from public,anon,authenticated,service_role;

create function lead_routing.record_marketplace_customer() returns trigger
language plpgsql set search_path='' as $$
begin
  insert into lead_routing.marketplace_customer_identity(account,peer_key)
    select c.account,c.peer_key from lead_routing.conversation c where c.id=new.conversation
    on conflict(account,peer_key) do nothing;
  return new;
end $$;
revoke all on function lead_routing.record_marketplace_customer() from public,anon,authenticated,service_role;
create trigger record_marketplace_customer after insert on lead_routing.marketplace_inquiry
  for each row execute function lead_routing.record_marketplace_customer();

insert into lead_routing.marketplace_customer_identity(account,peer_key)
  select distinct c.account,c.peer_key from lead_routing.marketplace_inquiry i
    join lead_routing.conversation c on c.id=i.conversation
  on conflict(account,peer_key) do nothing;
create index marketplace_customer_history on lead_routing.conversation(account,peer_key,agency,staff,id desc)
  where closed_at is null;

-- A customer can have records belonging to several staff. Authenticate on the
-- requested inquiry, then return only data visible to that same assignee.
create function public.app_marketplace_customer_profile(p_agency text,p_id bigint,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  result jsonb;
begin
  with anchor as materialized (
    select c.account,c.peer_key,c.agency,c.staff,customer.customer_id,i.channel
    from public.app_marketplace_staff_scope(p_agency,p_id,null) own
    join lead_routing.conversation c on c.id=p_id and own.id=c.id::text
      and (c.agency,c.staff)=(own.agency,own.staff)
    join lead_routing.marketplace_inquiry i on i.conversation=c.id
    join lead_routing.marketplace_customer_identity customer using(account,peer_key)
  ), recent as materialized (
    select c.id,i.channel,i.country,i.work,i.service,i.created_at
    from anchor a join lead_routing.conversation c
      on (c.account,c.peer_key,c.agency,c.staff)=(a.account,a.peer_key,a.agency,a.staff)
    join lead_routing.marketplace_inquiry i on i.conversation=c.id
    where c.closed_at is null and (p_before is null or c.id<p_before)
    order by c.id desc limit 26
  ), page as (select * from recent order by id desc limit 25)
  select jsonb_build_object('customer',encode(sha256(convert_to(jsonb_build_array(a.agency,a.customer_id)::text,'UTF8')),'hex'),
    'channel',a.channel,
    'inquiries',coalesce((select jsonb_agg(jsonb_build_object('id',p.id::text,'channel',p.channel,'country',p.country,
      'work',p.work,'service',p.service,'createdAt',p.created_at) order by p.id desc) from page p),'[]'::jsonb),
    'next',case when (select count(*) from recent)>25 then (select min(p.id)::text from page p) end)
    into result from anchor a;
  if result is null then
    if exists(select from public.app_marketplace_staff_scope(p_agency,p_id,null) own where own.id=p_id::text)
      and not exists(select from lead_routing.marketplace_inquiry i where i.conversation=p_id) then
      return jsonb_build_object('customer',null,'channel','whatsapp','inquiries','[]'::jsonb,'next',null);
    end if;
    raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501';
  end if;
  return result;
end $$;
revoke all on function public.app_marketplace_customer_profile(text,bigint,bigint) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_customer_profile(text,bigint,bigint) to authenticated;
commit;

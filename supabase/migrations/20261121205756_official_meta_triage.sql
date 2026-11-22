begin;

create table lead_routing.official_meta_triage_audit (
  event_id bigint primary key references lead_routing.official_meta_event,
  thread uuid references lead_routing.official_meta_thread,
  operator_id uuid not null,
  evidence text not null check (length(btrim(evidence)) between 5 and 500),
  decided_at timestamptz not null default clock_timestamp()
);
alter table lead_routing.official_meta_triage_audit enable row level security;
revoke all on lead_routing.official_meta_triage_audit from public,anon,authenticated,service_role;

-- Only a trusted operator may inspect unbound messages. Opaque peer IDs remain
-- separate by provider account. Receipts and echoes are handled independently.
create function public.official_meta_triage(p_after bigint default 0) returns table (
  id text, channel text, account text, peer text, preview text, received_at timestamptz
)
language sql stable security definer set search_path='' as $$
  select e.id::text,e.channel,e.account,e.peer,
    left(coalesce(e.payload#>>'{text,body}',e.payload#>>'{message,text}'),400),e.received_at
  from lead_routing.official_meta_event e
  where e.thread is null and e.kind='message' and e.id>p_after
    and not exists(select from lead_routing.official_meta_triage_audit a where a.event_id=e.id)
  order by e.id limit 50
$$;

create function public.official_meta_resolve_triage(
  p_event bigint,p_account text,p_peer text,p_inquiry bigint,p_agency text,p_staff text,
  p_version bigint,p_operator uuid,p_evidence text
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  packet lead_routing.official_meta_event%rowtype;
  target uuid;
begin
  select * into packet from lead_routing.official_meta_event
    where id=p_event and kind='message' and account=p_account and peer=p_peer;
  if not found then raise exception 'EVENT_SCOPE_MISMATCH' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(packet.account||':'||packet.peer,73));
  select * into strict packet from lead_routing.official_meta_event where id=p_event for update;
  if packet.thread is not null or exists(select from lead_routing.official_meta_triage_audit where event_id=p_event) then
    raise exception 'EVENT_ALREADY_RESOLVED' using errcode='55000';
  end if;
  if p_inquiry is not null then
    perform 1 from lead_routing.conversation c where c.id=p_inquiry and c.kind='inquiry'
      and c.closed_at is null and (c.agency,c.staff,c.version)=(p_agency,p_staff,p_version) for share;
    if not found then raise exception 'INQUIRY_ASSIGNMENT_CHANGED' using errcode='42501'; end if;
    insert into lead_routing.official_meta_thread(channel,account,peer,inquiry)
      values(packet.channel,packet.account,packet.peer,p_inquiry)
      on conflict(channel,account,peer,inquiry) do nothing;
    select id into strict target from lead_routing.official_meta_thread
      where (channel,account,peer,inquiry)=(packet.channel,packet.account,packet.peer,p_inquiry);
    update lead_routing.official_meta_event set thread=target where id=p_event;
    insert into public.official_meta_revision(inquiry,agency) values(p_inquiry,p_agency)
      on conflict(inquiry) do update set agency=excluded.agency,revision=gen_random_uuid();
  end if;
  insert into lead_routing.official_meta_triage_audit(event_id,thread,operator_id,evidence)
    values(p_event,target,p_operator,btrim(p_evidence));
  return target;
end $$;

-- A stale claim never becomes eligible for a fresh send. A signed WhatsApp
-- receipt carrying our opaque job key can reconcile a provider-accepted send.
create function public.official_meta_recover_replies() returns integer
language plpgsql security definer set search_path='' as $$
declare
  recovered integer;
begin
  with candidates as (
    select r.request_id,receipt.provider_id
    from lead_routing.official_meta_reply r
    join lead_routing.official_meta_thread t on t.id=r.thread
    left join lateral (
      select e.payload->>'id' as provider_id from lead_routing.official_meta_event e
      where (e.channel,e.account,e.peer)=(t.channel,t.account,t.peer)
        and e.channel='whatsapp' and e.kind='receipt' and e.payload->>'biz_opaque_callback_data'=r.request_id::text
        and length(e.payload->>'id') between 1 and 500 and e.payload->>'id' ~ '^[A-Za-z0-9_.+=:/-]+$'
        and e.received_at>=r.created_at
      order by e.id desc limit 1
    ) receipt on true
    where r.status='uncertain' and receipt.provider_id is not null
      or r.status='sending' and r.next_attempt<clock_timestamp()-interval '5 minutes'
    order by r.next_attempt limit 50 for update of r skip locked
  )
  update lead_routing.official_meta_reply r
    set status=case when c.provider_id is null then 'uncertain' else 'accepted' end,
      provider_id=c.provider_id,accepted_at=case when c.provider_id is not null then clock_timestamp() end
  from candidates c where c.request_id=r.request_id;
  get diagnostics recovered=row_count;
  return recovered;
end $$;

revoke all on function public.official_meta_triage(bigint),
  public.official_meta_resolve_triage(bigint,text,text,bigint,text,text,bigint,uuid,text),
  public.official_meta_recover_replies() from public,anon,authenticated,service_role;
grant execute on function public.official_meta_triage(bigint),
  public.official_meta_resolve_triage(bigint,text,text,bigint,text,text,bigint,uuid,text),
  public.official_meta_recover_replies() to service_role;


-- Provider-uploaded media and fixed Utility templates are provisioned by an
-- operator per agency. Staff choose an allowlisted item, never a URL or ID.
create table lead_routing.official_meta_catalog (
  id uuid primary key default gen_random_uuid(),
  agency text not null references lead_routing.agency(id),
  channel text not null check (channel in ('whatsapp','messenger')),
  label text not null check (length(btrim(label)) between 1 and 120),
  kind text not null check (kind in ('image','video','audio','document','template')),
  provider_key text not null,
  locale text,
  enabled boolean not null default false,
  check ((kind='template' and channel='whatsapp' and provider_key ~ '^[a-z0-9_]{1,120}$'
    and locale is not null and locale ~ '^[a-z]{2,3}(_[A-Z]{2})?$')
    or (kind<>'template' and provider_key ~ '^[0-9]{5,40}$' and locale is null))
);
alter table lead_routing.official_meta_catalog enable row level security;
revoke all on lead_routing.official_meta_catalog from public,anon,authenticated,service_role;
alter table lead_routing.official_meta_reply add column catalog_id uuid references lead_routing.official_meta_catalog;

create function public.official_meta_staff_catalog(p_agency text,p_thread uuid)
returns table (id uuid,label text,kind text) language sql stable security definer set search_path='' as $$
  select a.id,a.label,a.kind from lead_routing.official_meta_catalog a
  join lead_routing.official_meta_thread t on t.id=p_thread and t.channel=a.channel
  where a.agency=p_agency and a.enabled
    and lead_routing.official_meta_reply_window(t.id)
    and exists(select from public.app_marketplace_staff_scope(p_agency,t.inquiry,null) s where s.id=t.inquiry::text)
  order by a.label,a.id limit 50
$$;

create function public.official_meta_queue_catalog(p_agency text,p_thread uuid,p_key uuid,p_item uuid)
returns void language plpgsql security definer set search_path='' as $$
declare item record; owner_version bigint;
begin
  select * into item from public.official_meta_staff_catalog(p_agency,p_thread) a where a.id=p_item;
  if not found then raise exception 'CATALOG_ITEM_UNAVAILABLE' using errcode='42501'; end if;
  select c.version into owner_version from lead_routing.conversation c
    join lead_routing.official_meta_thread t on t.inquiry=c.id
    where t.id=p_thread and c.agency=p_agency and c.kind='inquiry' and c.closed_at is null for share of c;
  if not found or not exists(select from lead_routing.official_meta_thread t
    cross join lateral public.app_marketplace_staff_scope(p_agency,t.inquiry,null) s
    where t.id=p_thread and s.id=t.inquiry::text) then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
  insert into lead_routing.official_meta_reply(request_id,thread,subject,ownership_version,body,catalog_id)
    values(p_key,p_thread,auth.uid(),owner_version,item.label,p_item)
    on conflict(request_id) do nothing;
  if not exists(select from lead_routing.official_meta_reply where request_id=p_key and thread=p_thread
    and subject=auth.uid() and catalog_id=p_item) then raise exception 'REQUEST_CONFLICT' using errcode='22023'; end if;
end $$;
revoke all on function public.official_meta_staff_catalog(text,uuid),
  public.official_meta_queue_catalog(text,uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.official_meta_staff_catalog(text,uuid) to authenticated;
-- Staff queue execution is enabled separately after receive-only verification.

create function public.official_meta_catalog_for_claim(p_key uuid,p_attempt int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  item lead_routing.official_meta_catalog%rowtype;
  job lead_routing.official_meta_reply%rowtype;
begin
  select * into job from lead_routing.official_meta_reply r
    where r.request_id=p_key and r.attempts=p_attempt and r.status='sending';
  if not found then return jsonb_build_object('allowed',false); end if;
  if job.catalog_id is null then return jsonb_build_object('allowed',true); end if;
  select a.* into item from lead_routing.official_meta_catalog a
    join lead_routing.official_meta_thread t on t.id=job.thread and t.channel=a.channel
    join lead_routing.conversation c on c.id=t.inquiry and c.agency=a.agency
    where a.id=job.catalog_id and a.enabled and c.version=job.ownership_version
      and c.closed_at is null and lead_routing.official_meta_reply_window(t.id);
  if not found then return jsonb_build_object('allowed',false); end if;
  return jsonb_build_object('allowed',true,'kind',item.kind,'key',item.provider_key,'locale',item.locale);
end $$;
revoke all on function public.official_meta_catalog_for_claim(uuid,int) from public,anon,authenticated,service_role;
grant execute on function public.official_meta_catalog_for_claim(uuid,int) to service_role;

commit;

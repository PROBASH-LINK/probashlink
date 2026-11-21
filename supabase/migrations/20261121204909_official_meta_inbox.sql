begin;

-- Bindings are provisioned through a reviewed, privileged operation after identity
-- verification. The webhook never creates or assigns a lead.
create table lead_routing.official_meta_thread (
  id uuid primary key default gen_random_uuid(),
  channel text not null,
  account text not null,
  peer text not null check (peer ~ '^[0-9]{5,30}$'),
  inquiry bigint not null references lead_routing.conversation(id),
  unique(channel, account, peer, inquiry),
  check ((channel, account) in (('whatsapp','1495328603655136'), ('messenger','1444015505466912')))
);

create table lead_routing.official_meta_event (
  id bigint generated always as identity primary key,
  channel text not null,
  account text not null,
  peer text not null check (peer ~ '^[0-9]{5,30}$'),
  event_key text not null check (length(event_key) between 1 and 520),
  kind text not null check (kind in ('message','echo','receipt')),
  thread uuid references lead_routing.official_meta_thread(id),
  payload jsonb not null,
  received_at timestamptz not null default clock_timestamp(),
  unique(channel, account, kind, event_key),
  check ((channel, account) in (('whatsapp','1495328603655136'), ('messenger','1444015505466912')))
);
create index official_meta_event_history on lead_routing.official_meta_event(thread,id desc);
create index official_meta_event_triage on lead_routing.official_meta_event(id) where thread is null;

alter table lead_routing.official_meta_thread enable row level security;
alter table lead_routing.official_meta_event enable row level security;
revoke all on lead_routing.official_meta_thread, lead_routing.official_meta_event
  from public, anon, authenticated, service_role;

create table public.official_meta_revision (
  inquiry bigint primary key references lead_routing.conversation(id),
  agency text not null,
  revision uuid not null default gen_random_uuid()
);
alter table public.official_meta_revision enable row level security;
revoke all on public.official_meta_revision from public, anon, authenticated, service_role;
grant select on public.official_meta_revision to authenticated;
create policy official_meta_revision_staff on public.official_meta_revision for select to authenticated
  using (exists (select from public.app_marketplace_staff_scope(agency,inquiry,null) s where s.id=inquiry::text));

do $$
begin
  if exists (select from pg_publication where pubname='supabase_realtime') then
    alter publication supabase_realtime add table public.official_meta_revision;
  end if;
end $$;

create function public.official_meta_accept(events jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  event record;
  target lead_routing.official_meta_thread%rowtype;
  candidate_count bigint;
  target_id uuid;
  reference_key text;
begin
  if jsonb_typeof(events) is distinct from 'array' or jsonb_array_length(events)>10000 then
    raise exception 'INVALID_BATCH' using errcode='22023';
  end if;
  for event in select * from jsonb_to_recordset(events)
    as incoming(channel text,account text,peer text,key text,kind text,payload jsonb)
  loop
    perform pg_advisory_xact_lock(hashtextextended(event.account || ':' || event.peer, 73));
    reference_key := case when event.channel='whatsapp' then event.payload#>>'{context,id}'
      else event.payload#>>'{message,reply_to,mid}' end;
    -- Receipt events are kept as immutable audit evidence. Correlation to an
    -- outbound message must use a provider ID/watermark, never the active inquiry.
    select count(*), min(t.id::text)::uuid into candidate_count,target_id
    from lead_routing.official_meta_thread t
    join lead_routing.conversation c on c.id=t.inquiry
    where (t.channel,t.account,t.peer)=(event.channel,event.account,event.peer)
      and c.closed_at is null and c.kind='inquiry' and c.agency is not null and c.staff is not null
      and event.kind='message'
      and (reference_key is null or exists(
        select from lead_routing.official_meta_event prior where prior.thread=t.id and prior.event_key=reference_key
        union all
        select from lead_routing.official_meta_reply r where r.thread=t.id and r.provider_id=reference_key
      ));
    select * into target from lead_routing.official_meta_thread where id=target_id and candidate_count=1;
    insert into lead_routing.official_meta_event(channel,account,peer,event_key,kind,thread,payload)
      values (event.channel,event.account,event.peer,event.key,event.kind,target.id,event.payload)
      on conflict (channel,account,kind,event_key) do nothing;
    if not found then continue; end if;
    if event.kind='receipt' then
      insert into public.official_meta_revision(inquiry,agency)
      select distinct c.id,c.agency from lead_routing.official_meta_thread t
      join lead_routing.conversation c on c.id=t.inquiry
      where (t.channel,t.account,t.peer)=(event.channel,event.account,event.peer) and c.agency is not null
      on conflict (inquiry) do update set revision=gen_random_uuid(),agency=excluded.agency;
    elsif target.id is not null then
      insert into public.official_meta_revision(inquiry,agency)
        select c.id,c.agency from lead_routing.conversation c where c.id=target.inquiry
        on conflict (inquiry) do update set revision=gen_random_uuid(),agency=excluded.agency;
    end if;
  end loop;
end $$;
revoke all on function public.official_meta_accept(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.official_meta_accept(jsonb) to service_role;

create table lead_routing.official_meta_reply (
  request_id uuid primary key,
  thread uuid not null references lead_routing.official_meta_thread,
  subject uuid not null,
  ownership_version bigint not null,
  body text not null check (length(btrim(body)) between 1 and 1900),
  status text not null default 'queued' check (status in ('queued','sending','accepted','failed','uncertain')),
  provider_id text,
  accepted_at timestamptz,
  attempts integer not null default 0,
  next_attempt timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default clock_timestamp()
);
alter table lead_routing.official_meta_reply enable row level security;
revoke all on lead_routing.official_meta_reply from public, anon, authenticated, service_role;

create table lead_routing.official_meta_reply_audit (
  id bigint generated always as identity primary key,
  request_id uuid not null references lead_routing.official_meta_reply,
  status text not null,
  attempt integer not null,
  provider_id text,
  recorded_at timestamptz not null default clock_timestamp()
);
alter table lead_routing.official_meta_reply_audit enable row level security;
revoke all on lead_routing.official_meta_reply_audit from public, anon, authenticated, service_role;

create function lead_routing.official_meta_notify_reply() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into lead_routing.official_meta_reply_audit(request_id,status,attempt,provider_id)
    values(new.request_id,new.status,new.attempts,new.provider_id);
  insert into public.official_meta_revision(inquiry,agency)
  select c.id,c.agency from lead_routing.official_meta_thread t
  join lead_routing.conversation c on c.id=t.inquiry where t.id=new.thread and c.agency is not null
  on conflict (inquiry) do update set revision=gen_random_uuid(),agency=excluded.agency;
  return new;
end $$;
revoke all on function lead_routing.official_meta_notify_reply() from public, anon, authenticated, service_role;
create trigger official_meta_reply_revision after insert or update on lead_routing.official_meta_reply
for each row execute function lead_routing.official_meta_notify_reply();

create function lead_routing.official_meta_reply_window(p_thread uuid) returns boolean
language sql volatile set search_path='' as $$
  select not exists (
    select from lead_routing.official_meta_thread t
    join lead_routing.official_meta_event e on (e.channel,e.account,e.peer)=(t.channel,t.account,t.peer)
    where t.id=p_thread and e.kind='message'
      and lower(btrim(coalesce(e.payload#>>'{text,body}',e.payload#>>'{message,text}'))) in
        ('stop','unsubscribe','do not contact me','বন্ধ','বন্ধ করুন','মেসেজ দেবেন না')
  ) and exists(select from lead_routing.official_meta_event e where e.thread=p_thread and e.kind='message'
    and e.received_at>clock_timestamp()-interval '24 hours'
    and (case when e.channel='whatsapp' then
      to_timestamp((case when e.payload->>'timestamp' ~ '^[0-9]{1,12}$' then e.payload->>'timestamp' end)::double precision)
    else to_timestamp((case when e.payload->>'timestamp' ~ '^[0-9]{1,15}$' then e.payload->>'timestamp' end)::double precision/1000) end)
      between clock_timestamp()-interval '24 hours' and clock_timestamp()+interval '5 minutes');
$$;
revoke all on function lead_routing.official_meta_reply_window(uuid) from public, anon, authenticated, service_role;

create function public.official_meta_queue_reply(p_agency text,p_thread uuid,p_key uuid,p_body text) returns void
language plpgsql security definer set search_path='' as $$
declare
  owner_row lead_routing.conversation%rowtype;
begin
  select c.* into owner_row from lead_routing.conversation c
    join lead_routing.official_meta_thread t on t.inquiry=c.id
    where t.id=p_thread and c.agency=p_agency and c.kind='inquiry' and c.closed_at is null for share of c;
  if not found or not exists(select from public.app_marketplace_staff_scope(p_agency,owner_row.id,null) s
    where s.id=owner_row.id::text) then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
  if not lead_routing.official_meta_reply_window(p_thread)
  then raise exception 'REPLY_WINDOW_CLOSED' using errcode='22023'; end if;
  insert into lead_routing.official_meta_reply(request_id,thread,subject,ownership_version,body)
    values(p_key,p_thread,auth.uid(),owner_row.version,btrim(p_body))
    on conflict(request_id) do nothing;
  if not exists(select from lead_routing.official_meta_reply r where r.request_id=p_key and r.thread=p_thread
    and r.subject=auth.uid() and r.body=btrim(p_body))
  then raise exception 'REQUEST_CONFLICT' using errcode='22023'; end if;
end $$;
revoke all on function public.official_meta_queue_reply(text,uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.official_meta_queue_reply(text,uuid,uuid,text) to authenticated;

-- One worker claims one message per invocation. A lost provider response is
-- ambiguous and is never retried automatically.
create function public.official_meta_claim_reply() returns jsonb
language plpgsql security definer set search_path='' as $$
declare job lead_routing.official_meta_reply%rowtype; target lead_routing.official_meta_thread%rowtype;
begin
  select * into job from lead_routing.official_meta_reply
    where status='queued' and next_attempt<=clock_timestamp()
    order by next_attempt,created_at for update skip locked limit 1;
  if not found then return null; end if;
  select * into strict target from lead_routing.official_meta_thread where id=job.thread;
  if not exists(select from lead_routing.owner_scope(target.inquiry,job.subject) o
    where o.owner_version=job.ownership_version
      and lead_routing.marketplace_member_role(o.agency_id,o.staff_id,job.subject)='staff')
    or not lead_routing.official_meta_reply_window(job.thread) then
    update lead_routing.official_meta_reply set status='failed' where request_id=job.request_id;
    return null;
  end if;
  update lead_routing.official_meta_reply set status='sending',attempts=attempts+1,next_attempt=clock_timestamp()
    where request_id=job.request_id;
  return jsonb_build_object('key',job.request_id,'channel',target.channel,'account',target.account,
    'peer',target.peer,'body',job.body,'attempt',job.attempts+1);
end $$;

create function public.official_meta_finish_reply(p_key uuid,p_attempt int,p_status text,p_provider_id text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_status not in ('queued','accepted','failed','uncertain') or
     (p_status='accepted' and coalesce(length(p_provider_id),0) not between 1 and 500) then
    raise exception 'INVALID_SEND_RESULT';
  end if;
  update lead_routing.official_meta_reply
  set status=case when p_status='queued' and attempts>=4 then 'failed' else p_status end,
    provider_id=p_provider_id, accepted_at=case when p_status='accepted' then clock_timestamp() end, next_attempt=clock_timestamp()+make_interval(mins=>5*attempts)
  where request_id=p_key and status='sending' and attempts=p_attempt;
end $$;
revoke all on function public.official_meta_claim_reply(),public.official_meta_finish_reply(uuid,int,text,text)
  from public, anon, authenticated, service_role;
grant execute on function public.official_meta_claim_reply(),public.official_meta_finish_reply(uuid,int,text,text) to service_role;

create unique index official_meta_reply_provider on lead_routing.official_meta_reply(thread,provider_id) where provider_id is not null;

create function public.official_meta_staff_messages(p_agency text)
returns table (thread text, inquiry text, channel text, topic text, body text, attachment_type text, received_at timestamptz, id text, direction text, delivery_status text)
language sql stable security definer set search_path='' as $$
  select t.id::text,t.inquiry::text,t.channel,c.topic,
    case when t.channel='whatsapp' then e.payload#>>'{text,body}' else e.payload#>>'{message,text}' end,
    case when t.channel='whatsapp' and e.payload->>'type' in ('image','video','audio','document','sticker')
      then e.payload->>'type'
      when t.channel='messenger' and e.payload#>>'{message,attachments,0,type}' in ('image','video','audio','file')
      then e.payload#>>'{message,attachments,0,type}' end,
    e.received_at,e.id::text,'inbound'::text,null::text
  from lead_routing.official_meta_thread t
  join lead_routing.conversation c on c.id=t.inquiry and c.agency=p_agency
  join lead_routing.official_meta_event e on e.thread=t.id and e.kind='message'
  where exists(select from public.app_marketplace_staff_scope(p_agency,t.inquiry,null) s where s.id=t.inquiry::text)
  union all
  select t.id::text,t.inquiry::text,t.channel,c.topic,r.body,null::text,r.created_at,r.request_id::text,'outbound',coalesce(receipt.status,
    case when r.status='sending' and r.next_attempt<clock_timestamp()-interval '5 minutes' then 'uncertain' else r.status end)
  from lead_routing.official_meta_reply r
  join lead_routing.official_meta_thread t on t.id=r.thread
  join lead_routing.conversation c on c.id=t.inquiry and c.agency=p_agency
  left join lateral (
    select case when t.channel='whatsapp' then e.payload->>'status'
      when e.payload ? 'read' then 'read' else 'delivered' end as status
    from lead_routing.official_meta_event e
    where r.provider_id is not null and e.kind='receipt' and (e.channel,e.account,e.peer)=(t.channel,t.account,t.peer)
      and (case when t.channel='whatsapp' then e.payload->>'id'=r.provider_id
        else (e.payload#>'{delivery,mids}') ? r.provider_id
          or case when e.payload#>>'{read,watermark}' ~ '^[0-9]{1,15}$'
            then (e.payload#>>'{read,watermark}')::numeric>=extract(epoch from r.accepted_at)*1000
            else false end end)
    order by case coalesce(e.payload->>'status',case when e.payload ? 'read' then 'read' else 'delivered' end)
      when 'read' then 4 when 'delivered' then 3 when 'failed' then 2 else 1 end desc,e.id desc limit 1
  ) receipt on true
  where exists(select from public.app_marketplace_staff_scope(p_agency,t.inquiry,null) s where s.id=t.inquiry::text)
  order by 7 desc,8 desc limit 200
$$;
revoke all on function public.official_meta_staff_messages(text) from public, anon, authenticated, service_role;
grant execute on function public.official_meta_staff_messages(text) to authenticated;

create function public.official_meta_staff_attachment(p_agency text,p_id bigint) returns jsonb
language sql stable security definer set search_path='' as $$
  select case
    when t.channel='whatsapp' and e.payload->>'type' in ('image','video','audio','document','sticker')
      then jsonb_build_object('channel',t.channel,'key',e.payload#>>array[e.payload->>'type','id'])
    when t.channel='messenger' and e.payload#>>'{message,attachments,0,type}' in ('image','video','audio','file')
      then jsonb_build_object('channel',t.channel,'key',e.payload#>>'{message,attachments,0,payload,url}')
    end
  from lead_routing.official_meta_event e
  join lead_routing.official_meta_thread t on t.id=e.thread
  where e.id=p_id and e.kind='message' and exists(
    select from public.app_marketplace_staff_scope(p_agency,t.inquiry,null) s where s.id=t.inquiry::text
  )
$$;
revoke all on function public.official_meta_staff_attachment(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.official_meta_staff_attachment(text,bigint) to authenticated;

commit;

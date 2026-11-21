-- Central only. Acknowledgements do not create tenant chats, leads, provider receipts or send jobs.
begin;

create table lead_routing.mahmuda_chat_seen (
  reader uuid not null,
  conversation bigint not null references lead_routing.conversation(id),
  owner_version bigint not null,
  provider_event text not null,
  primary key (reader,conversation,owner_version,provider_event)
);
alter table lead_routing.mahmuda_chat_seen enable row level security;
revoke all on lead_routing.mahmuda_chat_seen from public, anon, authenticated, service_role;

-- Match the actor and current owner/version checks of the assigned Inbox. Verify the
-- opening WhatsApp event against Central's signed account/peer binding before listing a chat.
create function lead_routing.mahmuda_chats_owned(p_scope text,p_mine boolean,p_id bigint)
returns table(id bigint,owner_version bigint,staff text,staff_name text)
language plpgsql stable set search_path='' as $$
declare personal text;
begin
  if auth.uid() is null or app_private.session_is_active() is not true
     or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2') then
    raise exception 'ACTIVE_SESSION_REQUIRED' using errcode='42501';
  end if;
  if p_scope is null or p_scope not in ('staff','agency') or p_mine is null then
    raise exception 'INVALID_SCOPE' using errcode='22023';
  end if;
  if p_scope='agency' and lead_routing.agency_inbox_supervisor('mahmuda') is not true then
    raise exception 'AGENCY_ADMIN_REQUIRED' using errcode='42501';
  end if;
  if p_scope='staff' or p_mine then
    personal:=lead_routing.reply_inbox_staff('mahmuda');
    if p_scope='staff' and personal is null then
      raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501';
    end if;
  end if;
  return query
    select c.id,c.version,c.staff,f.staff_name from lead_routing.conversation c
    join lead_routing.marketplace_inquiry i on i.conversation=c.id and i.channel='whatsapp'
    join lead_routing.ingress_identity ingress on (ingress.account,ingress.provider_event,ingress.peer_key)=(c.account,c.origin_event,c.peer_key)
    join lead_routing.recorded_report_facts f on (f.id,f.agency,f.staff)=(c.id,c.agency,c.staff)
    where c.agency='mahmuda' and c.account='1316430438228100' and c.kind='inquiry' and c.staff is not null
      and (p_id is null or c.id=p_id)
      and ((p_scope='agency' and not p_mine) or (personal=c.staff and c.closed_at is null and exists(
        select from public.app_marketplace_staff_scope('mahmuda',c.id,null) g
        where (g.id,g.agency,g.staff,g.version)=(c.id::text,c.agency,c.staff,c.version::text))));
end $$;
revoke all on function lead_routing.mahmuda_chats_owned(text,boolean,bigint) from public, anon, authenticated, service_role;

create function public.app_mahmuda_assigned_chats(p_scope text,p_search text,p_unread boolean,p_mine boolean,
  p_before_time timestamptz,p_before_id bigint,p_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if p_search is null or length(p_search)>160 or p_unread is null or
     (p_before_time is null)<>(p_before_id is null) or p_before_id<=0 or p_id<=0 or (p_id is not null and p_before_id is not null) then
    raise exception 'INVALID_CHAT_FILTER' using errcode='22023';
  end if;
  with owned as materialized (
    select * from lead_routing.mahmuda_chats_owned(p_scope,p_mine,p_id)
  ), history as materialized (
    select o.id,h.provider_event,h.occurred_at,
      regexp_replace(h.body,'(?:https?://[^[:space:]]*[?&]text=)?PL-CONNECT(?:[[:space:]]|%20|[+])+[a-f0-9]{64}',
        '[যোগাযোগের যাচাইকরণ কোড গোপন রাখা হয়েছে]','gi') as body,
      incoming.provider_event is not null and seen.reader is null as unread
    from owned o join lead_routing.communication_history h on h.conversation=o.id and (h.agency is null or h.agency='mahmuda')
    left join lead_routing.event incoming on incoming.account='1316430438228100' and
      (incoming.conversation,incoming.provider_event)=(o.id,h.provider_event) and h.kind not in ('status','reaction')
    left join lead_routing.mahmuda_chat_seen seen on
      (seen.reader,seen.conversation,seen.owner_version,seen.provider_event)=(auth.uid(),o.id,o.owner_version,h.provider_event)
  ), latest as (
    select distinct on (h.id) h.id,h.occurred_at,h.body from history h
    order by h.id,h.occurred_at desc,h.provider_event desc
  ), stats as (
    select h.id,count(*) filter(where h.unread) as unread,bool_or(strpos(lower(h.body),lower(p_search))>0) as matched
    from history h group by h.id
  ), chats as materialized (
    select o.*,l.occurred_at,l.body,s.unread,s.matched from owned o
    join latest l on l.id=o.id join stats s on s.id=o.id
  ), matches as materialized (
    select * from chats c where (not p_unread or c.unread>0) and
      (p_search='' or c.matched or strpos(lower(concat_ws(' ','Inquiry #'||c.id,c.staff_name)),lower(p_search))>0)
  ), windowed as materialized (
    select * from matches where p_before_id is null or (occurred_at,id)<(p_before_time,p_before_id)
    order by occurred_at desc,id desc limit 51
  ), shown as (select * from windowed order by occurred_at desc,id desc limit 50)
  select jsonb_build_object('actor',auth.uid(),'total',(select count(*) from matches),
    'unreadTotal',(select coalesce(sum(unread),0) from chats),'unreadChats',(select count(*) from chats where unread>0),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('id',id::text,'version',owner_version::text,'staff',staff,
      'staffName',staff_name,'lastAt',occurred_at,'preview',left(body,240),'unread',unread) order by occurred_at desc,id desc) from shown),'[]'::jsonb),
    'next',case when (select count(*) from windowed)>50 then (select jsonb_build_object('beforeTime',occurred_at,'beforeId',id::text)
      from shown order by occurred_at,id limit 1) end) into result;
  return result;
end $$;

-- A seen marker is personal and versioned. A late-arriving/replayed event cannot move
-- another reader's marker, or turn a previously unseen late arrival into a read message.
create function public.app_mahmuda_mark_chat_seen(p_scope text,p_id bigint,p_version bigint,p_time timestamptz,p_event text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if p_id is null or p_id<=0 or p_version is null or p_version<0 or p_time is null or
     p_event is null or length(p_event) not between 1 and 500 then
    raise exception 'INVALID_READ_MARK' using errcode='22023';
  end if;
  -- Serialize read acknowledgements with close/ownership changes, then recheck
  -- the current personal grant and the precise message visible in the opened history.
  perform 1 from lead_routing.conversation c where c.id=p_id and c.version=p_version and c.agency='mahmuda'
    and (p_scope='agency' or c.closed_at is null)
    and exists(select from lead_routing.mahmuda_chats_owned(p_scope,false,p_id)) for share of c;
  if not found or not exists(select from lead_routing.mahmuda_chats_owned(p_scope,false,p_id) o
    join lead_routing.communication_history h on h.conversation=o.id and (h.agency is null or h.agency='mahmuda')
    where o.owner_version=p_version and (h.occurred_at,h.provider_event)=(p_time,p_event)) then
    raise exception 'CHAT_NOT_AVAILABLE' using errcode='42501';
  end if;
  insert into lead_routing.mahmuda_chat_seen(reader,conversation,owner_version,provider_event)
    select auth.uid(),o.id,o.owner_version,m.provider_event from lead_routing.mahmuda_chats_owned(p_scope,false,p_id) o
    join lead_routing.event e on e.conversation=o.id and e.account='1316430438228100'
    join lead_routing.message m using(account,provider_event)
    where o.owner_version=p_version and (m.occurred_at,m.provider_event)<=(p_time,p_event)
      and m.content->>'type' not in ('status','reaction')
    on conflict do nothing;
  return true;
end $$;

revoke all on function public.app_mahmuda_assigned_chats(text,text,boolean,boolean,timestamptz,bigint,bigint),
  public.app_mahmuda_mark_chat_seen(text,bigint,bigint,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.app_mahmuda_assigned_chats(text,text,boolean,boolean,timestamptz,bigint,bigint),
  public.app_mahmuda_mark_chat_seen(text,bigint,bigint,timestamptz,text) to authenticated;
commit;

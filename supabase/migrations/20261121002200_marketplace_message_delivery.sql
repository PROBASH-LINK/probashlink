-- New receipt evidence never authorizes a send or changes an inquiry's owner.
begin;
set local search_path=pg_catalog,lead_routing;
alter table marketplace_transport_attempt add column known_by timestamptz;
create index marketplace_transport_peer on marketplace_transport_attempt(channel,peer_hash,started_at);

-- Keep only statuses that could precede the response for an already reserved send.
-- An empty provider ID denotes an official Page watermark, never a particular message.
create table lead_routing.marketplace_pending_receipt (
 channel text not null,peer_hash bytea not null,provider text not null,status text not null,
 occurred_at timestamptz not null, first_at timestamptz not null, retain_until timestamptz not null,
 primary key(channel,peer_hash,provider,status)
);
create index marketplace_pending_expiry on marketplace_pending_receipt(retain_until);
alter table marketplace_pending_receipt enable row level security;
revoke all on marketplace_pending_receipt from public,anon,authenticated,service_role;

create function lead_routing.marketplace_status_rank(p_status text) returns integer
language sql immutable set search_path='' as $$
 select case p_status when 'sent' then 1 when 'failed' then 2 when 'delivered' then 3 when 'read' then 4 else 0 end
$$;

create function lead_routing.marketplace_remember_receipt(p_channel text,p_peer bytea,p_provider text,p_status text,p_at timestamptz)
returns void language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
 delete from marketplace_pending_receipt where (channel,peer_hash,provider,status) in
   (select channel,peer_hash,provider,status from marketplace_pending_receipt where retain_until<=now() order by retain_until limit 128 for update skip locked);
 insert into marketplace_pending_receipt values(p_channel,p_peer,coalesce(p_provider,''),p_status,p_at,p_at,now()+interval '48 hours')
 on conflict(channel,peer_hash,provider,status) do update set
   occurred_at=greatest(marketplace_pending_receipt.occurred_at,excluded.occurred_at),
   first_at=least(marketplace_pending_receipt.first_at,excluded.first_at),
   retain_until=greatest(marketplace_pending_receipt.retain_until,excluded.retain_until);
end $$;

-- One transaction lock per signed peer orders the Graph response and webhook callbacks.
create function lead_routing.marketplace_receipt_lock(p_channel text,p_peer bytea) returns void
language sql volatile set search_path='' as $$
 select pg_advisory_xact_lock(hashtextextended('marketplace-delivery:'||p_channel||':'||encode(p_peer,'hex'),0))
$$;

create or replace function lead_routing.marketplace_transport_finish(p_key uuid,p_provider text) returns text
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare a marketplace_transport_attempt%rowtype; evidence record; earliest timestamptz;
begin
 select * into a from marketplace_transport_attempt where id=p_key;
 if not found then return null; end if;
 perform marketplace_receipt_lock(a.channel,a.peer_hash);
 select * into strict a from marketplace_transport_attempt where id=p_key for update;
 if p_provider is not null and (length(p_provider) not between 1 and 500 or (a.provider_id is not null and a.provider_id<>p_provider)) then
   raise exception 'Conflicting provider identity' using errcode='23505'; end if;
 a.provider_id:=coalesce(a.provider_id,p_provider);
 if a.provider_id is null then return null; end if;
 select min(first_at) into earliest from marketplace_pending_receipt where (channel,peer_hash,provider)=(a.channel,a.peer_hash,a.provider_id) and retain_until>now();
 a.known_by:=least(a.known_by,a.receipt_at,earliest,clock_timestamp());
 select p.status,p.occurred_at into evidence from marketplace_pending_receipt p
 where (p.channel,p.peer_hash)=(a.channel,a.peer_hash) and p.retain_until>now()
   and (p.provider=a.provider_id or (p.provider='' and a.channel='messenger' and a.known_by<=p.occurred_at))
 order by marketplace_status_rank(p.status) desc,p.occurred_at desc limit 1;
 if found and marketplace_status_rank(evidence.status)>=marketplace_status_rank(a.delivery) then
   a.receipt_at:=case when a.delivery=evidence.status then greatest(a.receipt_at,evidence.occurred_at) else evidence.occurred_at end;
   a.delivery:=evidence.status;
 end if;
 update marketplace_transport_attempt set provider_id=a.provider_id,known_by=a.known_by,delivery=a.delivery,receipt_at=a.receipt_at where id=p_key;
 delete from marketplace_pending_receipt where (channel,peer_hash,provider)=(a.channel,a.peer_hash,a.provider_id);
 return a.provider_id;
end $$;

create or replace function public.app_marketplace_transport_receipt(p_channel text,p_account text,p_peer text,p_key uuid,p_provider text,p_status text,p_at timestamptz)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare peer bytea; matched boolean:=false; a marketplace_transport_attempt%rowtype;
begin
 if p_at is null or p_at not between '2000-01-01'::timestamptz and clock_timestamp()+interval '5 minutes'
   or p_peer is null or p_peer !~ '^[0-9]{5,30}$' or (p_provider is not null and length(p_provider) not between 1 and 500)
   or p_channel is null or p_channel not in('whatsapp','messenger') or marketplace_status_rank(p_status)=0
   or (p_channel='whatsapp' and (p_account is distinct from '1316430438228100' or p_provider is null))
   or (p_channel='messenger' and (p_account is distinct from '1444015505466912' or p_status='failed'
       or (p_status='sent' and (p_provider is null or p_key is null)))) then return false; end if;
 peer:=sha256(convert_to(p_peer,'UTF8'));
 perform marketplace_receipt_lock(p_channel,peer);
 -- A watermark may affect messages proved accepted before its own time only.
 for a in select t.* from marketplace_transport_attempt t where (t.channel,t.peer_hash)=(p_channel,peer)
   and (p_key is null or p_key=t.id) and (
     t.provider_id=p_provider or (p_key=t.id and p_provider is not null and t.provider_id is null)
     or (p_channel='messenger' and p_provider is null and t.provider_id is not null and least(t.known_by,t.receipt_at)<=p_at))
   order by t.id for update loop
   matched:=true;
   update marketplace_transport_attempt set provider_id=coalesce(provider_id,p_provider),
     known_by=least(known_by,p_at),delivery=case when marketplace_status_rank(p_status)>=marketplace_status_rank(delivery) then p_status else delivery end,
     receipt_at=case when marketplace_status_rank(p_status)>marketplace_status_rank(delivery) then p_at
                     when p_status=delivery then greatest(receipt_at,p_at) else receipt_at end where id=a.id;
   if p_provider is not null then perform marketplace_transport_finish(a.id,p_provider); end if;
 end loop;
 -- Keep a signed but uncorrelated MID for exact matching at finish, or a watermark
 -- for a future echo evidence timestamp. A held status cannot claim legacy traffic.
 if p_key is null and (p_provider is null or not matched) and exists(select from marketplace_transport_attempt t
   where (t.channel,t.peer_hash)=(p_channel,peer) and t.started_at>=now()-interval '48 hours'
   and (t.provider_id is null or (p_provider is null and coalesce(t.known_by,'infinity')>p_at))) then
   perform marketplace_remember_receipt(p_channel,peer,p_provider,p_status,p_at);
 end if;
 return matched;
end $$;

-- Native WhatsApp staff sends use the established independent ledger. Preserve
-- its no-retry reservation and accept a late signed callback even after review.
create or replace function public.app_routing_reply_receipt(p_account text,p_recipient text,p_provider text,p_key uuid,p_status text,p_at timestamptz)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare item send_attempt%rowtype; peer bytea;
begin
 if p_account is distinct from '1316430438228100' or p_recipient is null or p_recipient !~ '^[0-9]{5,30}$'
   or coalesce(length(p_provider),0) not between 1 and 500 or marketplace_status_rank(p_status)=0
   or p_at is null or p_at not between '2000-01-01'::timestamptz and clock_timestamp()+interval '5 minutes' then return false; end if;
 peer:=sha256(convert_to(p_recipient,'UTF8'));
 perform marketplace_receipt_lock('whatsapp',peer);
 select r.* into item from send_attempt r join conversation c on c.id=r.conversation join peer_lane l using(account,peer_key)
 where c.account=p_account and l.recipient=p_recipient and l.lane='central' and (p_key is null or p_key=r.request_id)
   and (r.provider_id=p_provider or (r.request_id=p_key and r.provider_id is null)) for update of r;
 if not found then
   if p_key is null and exists(select from send_attempt r join conversation c on c.id=r.conversation join peer_lane l using(account,peer_key)
       where c.account=p_account and l.recipient=p_recipient and l.lane='central' and r.provider_id is null and r.started>=now()-interval '48 hours') then
     perform marketplace_remember_receipt('whatsapp',peer,p_provider,p_status,p_at);
   end if;
   return false;
 end if;
 update send_attempt set provider_id=p_provider,state='accepted',
   delivery=case when marketplace_status_rank(p_status)>=marketplace_status_rank(delivery) then p_status else delivery end,
   receipt_at=case when marketplace_status_rank(p_status)>marketplace_status_rank(delivery) then p_at
                   when p_status=delivery then greatest(receipt_at,p_at) else receipt_at end where request_id=item.request_id;
 if exists(select from marketplace_pending_receipt p where (p.channel,p.peer_hash,p.provider)=('whatsapp',peer,p_provider)) then
   perform public.app_routing_finish_reply(item.request_id,p_provider);
 end if;
 return true;
end $$;

create or replace function public.app_routing_finish_reply(p_key uuid,p_provider text) returns boolean
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare item send_attempt%rowtype; peer bytea; evidence record;
begin
 if p_provider is not null and length(p_provider) not between 1 and 500 then raise exception 'Invalid provider id'; end if;
 select sha256(convert_to(l.recipient,'UTF8')) into peer from send_attempt r
 join conversation c on c.id=r.conversation join peer_lane l using(account,peer_key) where r.request_id=p_key;
 if not found then return false; end if;
 perform marketplace_receipt_lock('whatsapp',peer);
 select * into strict item from send_attempt where request_id=p_key for update;
 if item.provider_id is not null and p_provider is not null and p_provider<>item.provider_id then raise exception 'Conflicting provider identity'; end if;
 p_provider:=coalesce(item.provider_id,p_provider);
 if item.state<>'sending' and p_provider is null then return false; end if;
 select p.status,p.occurred_at into evidence from marketplace_pending_receipt p
 where (p.channel,p.peer_hash,p.provider)=('whatsapp',peer,p_provider) and p.retain_until>now()
 order by marketplace_status_rank(p.status) desc,p.occurred_at desc limit 1;
 if found and marketplace_status_rank(evidence.status)>=marketplace_status_rank(item.delivery) then
   item.receipt_at:=case when item.delivery=evidence.status then greatest(item.receipt_at,evidence.occurred_at) else evidence.occurred_at end;
   item.delivery:=evidence.status;
 end if;
 update send_attempt set provider_id=p_provider,state=case when p_provider is null then 'review' else 'accepted' end,
    delivery=item.delivery,receipt_at=item.receipt_at where request_id=p_key;
 delete from marketplace_pending_receipt where (channel,peer_hash,provider)=('whatsapp',peer,p_provider);
 return true;
end $$;

revoke all on function lead_routing.marketplace_receipt_lock(text,bytea),lead_routing.marketplace_status_rank(text),
 lead_routing.marketplace_remember_receipt(text,bytea,text,text,timestamptz) from public,anon,authenticated,service_role;

-- A callback for a historical Page peer must not create a second active conversation.
-- Preserve the new signed event privately, and allow other items in the batch to proceed.
create table lead_routing.marketplace_historical_page_event (
 event_key bytea primary key,peer_key bytea not null,occurred_at timestamptz not null,content jsonb not null,
 original_channel text,original_thread text,original_staff text,
 status text not null default 'pending_owner_review' check(status in ('pending_owner_review','recorded_original_thread')),
 resolved_at timestamptz,check((resolved_at is not null)=(status='recorded_original_thread'))
);
create index marketplace_historical_page_queue on lead_routing.marketplace_historical_page_event(occurred_at desc,event_key desc);
alter table marketplace_historical_page_event enable row level security;
revoke all on marketplace_historical_page_event from public,anon,authenticated,service_role;

-- Snapshot only an unambiguous original CRM owner. No fallback through display
-- names, normalized phone numbers or a different agency's employee directory.
create function lead_routing.marketplace_page_original_owner(p_page text,p_peer text)
returns table(lane text,thread text,staff text) language plpgsql stable set search_path=pg_catalog as $$
begin
 return query
 with history as (
   select distinct j.channel,j.conversation_id from ai_private.delivery_jobs j
   where j.account_id=p_page and j.peer=p_peer and j.channel in ('facebook_1','facebook_2')
 ), target as (select h.* from history h where (select count(*) from history)=1)
 select t.channel::text,c.id::text,min(s.id::text)
 from target t join public.whatsapp_conversations c on c.id=t.conversation_id
 join public.staff_list s on s.username=c.assigned_staff
 where nullif(btrim(c.assigned_staff),'') is not null and (c.last_customer_account_id is null or c.last_customer_account_id=p_page)
 group by t.channel,c.id having count(*)=1;
exception when undefined_column or undefined_table then
 -- A legacy schema without this ownership evidence can still retain the signed event.
 return;
end $$;

-- Close review only with identity, actual inbound CRM row and current owner
-- evidence for the saved thread. This function has no send or legacy write path.
create function lead_routing.marketplace_reconcile_page(p_event bytea) returns text
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare held marketplace_historical_page_event%rowtype;
begin
 select * into strict held from marketplace_historical_page_event where event_key=p_event for update;
 if held.status='recorded_original_thread' or held.original_thread is null then return held.status; end if;
 if (
   select count(distinct m.id)=1 from ai_private.delivery_jobs j join public.whatsapp_messages m on m.id=j.incoming_id and m.conversation_id=j.conversation_id
   join lateral marketplace_page_original_owner(j.account_id,j.peer) owner on
     (owner.lane,owner.thread,owner.staff)=(held.original_channel,held.original_thread,held.original_staff)
   where j.account_id='1444015505466912' and j.channel=held.original_channel and j.conversation_id::text=held.original_thread
     and sha256(convert_to(jsonb_build_array(j.account_id,j.peer)::text,'UTF8'))=held.peer_key
     and sha256(convert_to(jsonb_build_array(j.account_id,j.event_id)::text,'UTF8'))=held.event_key
     and m.sender_type='customer' and (m.meta_message_id is null or m.meta_message_id=j.event_id)
 ) then
   update marketplace_historical_page_event set status='recorded_original_thread',resolved_at=clock_timestamp() where event_key=p_event;
   return 'recorded_original_thread';
 end if;
 return held.status;
exception when undefined_column or undefined_table then
 return 'pending_owner_review';
end $$;
revoke all on function lead_routing.marketplace_page_original_owner(text,text),lead_routing.marketplace_reconcile_page(bytea)
 from public,anon,authenticated,service_role;

create function public.app_marketplace_receive_page(p_page text,p_peer text,p_event text,p_at timestamptz,p_content jsonb)
returns text language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare event_key_id bytea; peer_key_id bytea; prior marketplace_historical_page_event%rowtype; lane text; owner record;
begin
 if p_page is distinct from '1444015505466912' or p_peer is null or p_peer !~ '^[0-9]{5,30}$' or coalesce(length(p_event),0) not between 1 and 500 then
   raise exception 'Invalid Page event' using errcode='22023'; end if;
 event_key_id:=sha256(convert_to(jsonb_build_array(p_page,p_event)::text,'UTF8'));
 peer_key_id:=sha256(convert_to(jsonb_build_array(p_page,p_peer)::text,'UTF8'));
 perform pg_advisory_xact_lock(hashtextextended(encode(event_key_id,'hex'),2));
 select * into prior from marketplace_historical_page_event where event_key=event_key_id;
 if found then
   if (prior.peer_key,prior.occurred_at,prior.content) is distinct from (peer_key_id,p_at,p_content) then
     raise exception 'Conflicting signed Page event' using errcode='23505'; end if;
   perform marketplace_reconcile_page(event_key_id);
   return 'central';
 end if;
 lane:=public.app_marketplace_messenger(p_page,p_peer,p_event,p_at,p_content);
 if lane='legacy' then
   select * into owner from marketplace_page_original_owner(p_page,p_peer);
   insert into marketplace_historical_page_event(event_key,peer_key,occurred_at,content,original_channel,original_thread,original_staff)
     values(event_key_id,peer_key_id,p_at,p_content,owner.lane,owner.thread,owner.staff);
   perform marketplace_reconcile_page(event_key_id);
   return 'central';
 end if;
 return lane;
end $$;
revoke all on function public.app_marketplace_receive_page(text,text,text,timestamptz,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_receive_page(text,text,text,timestamptz,jsonb) to service_role;

create function public.app_master_marketplace_page_reviews(p_org uuid,p_before_time timestamptz default null,p_before_event text default null)
returns table(event_key text,occurred_at timestamptz,status text) language plpgsql stable security definer set search_path='' as $$
begin
 perform lead_routing.require_marketplace_master(p_org);
 if (p_before_time is null)<>(p_before_event is null) or p_before_event !~ '^page:[a-f0-9]{64}$' then
   raise exception 'Invalid cursor' using errcode='22023'; end if;
 return query select 'page:'||encode(h.event_key,'hex'),h.occurred_at,h.status from lead_routing.marketplace_historical_page_event h
 where p_before_time is null or (h.occurred_at,h.event_key)<(p_before_time,decode(substr(p_before_event,6),'hex'))
 order by h.occurred_at desc,h.event_key desc limit 50;
end $$;
create function public.app_master_marketplace_reconcile_page(p_org uuid,p_event_key text)
returns text language plpgsql security definer set search_path='' as $$
begin
 perform lead_routing.require_marketplace_master(p_org);
 if p_event_key is null or p_event_key !~ '^page:[a-f0-9]{64}$' then raise exception 'Invalid event key' using errcode='22023'; end if;
 return lead_routing.marketplace_reconcile_page(decode(substr(p_event_key,6),'hex'));
end $$;
revoke all on function public.app_master_marketplace_page_reviews(uuid,timestamptz,text),public.app_master_marketplace_reconcile_page(uuid,text)
 from public,anon,authenticated,service_role;
grant execute on function public.app_master_marketplace_page_reviews(uuid,timestamptz,text),public.app_master_marketplace_reconcile_page(uuid,text)
 to authenticated;

-- Keep contact tokens and raw provider payloads out of the message views.
create view lead_routing.marketplace_message_rows with(security_invoker=true) as
 select e.conversation,m.provider_event,m.occurred_at,m.content->>'text' body,m.content->>'type' kind,
   'inbound'::text direction,null::text delivery_status,null::timestamptz delivery_at,'customer'::text source,
   case when m.provider_event like 'web:%' then 'website' when m.provider_event like 'fb:%' then 'messenger' else 'whatsapp' end channel,
   null::text agency
 from lead_routing.event e join lead_routing.message m using(account,provider_event)
 union all
 select r.conversation,'reply:'||r.request_id,r.created_at,r.body,
   case when i.channel='website' or wa.state='accepted' or fb.state='accepted' or t.provider_id is not null then 'staff_reply' else 'staff_draft' end,
   'outbound',case when i.channel='website' then 'published'
      when i.channel='messenger' then coalesce(t.delivery,case when t.provider_id is not null then 'accepted' end,fb.state,'queued')
      else coalesce(wa.delivery,wa.state,'queued') end,
   case when i.channel='messenger' then t.receipt_at else wa.receipt_at end,'staff',coalesce(i.channel,'whatsapp'),r.agency
 from lead_routing.marketplace_staff_reply r left join lead_routing.marketplace_inquiry i using(conversation)
 left join lead_routing.send_attempt wa on (wa.request_id,wa.conversation)=(r.request_id,r.conversation)
 left join lead_routing.marketplace_page_send fb on i.channel='messenger' and fb.request_id=r.request_id
 left join lead_routing.marketplace_transport_attempt t on t.id=fb.request_id and t.channel='messenger'
 union all
 select r.conversation,'linked:'||r.request_id,r.created_at,r.body,
   case when r.state='accepted' or t.provider_id is not null then 'linked_whatsapp_reply' else 'linked_whatsapp_draft' end,
   'outbound',coalesce(t.delivery,case when t.provider_id is not null then 'accepted' end,nullif(r.state,'draft'),'queued'),t.receipt_at,
   'staff','whatsapp',r.agency
 from lead_routing.marketplace_contact_staff_reply r left join lead_routing.marketplace_transport_attempt t on t.id=r.request_id and r.state<>'draft' and t.channel='whatsapp'
 union all
 select j.conversation,'assistant:'||j.id,j.created_at,j.reply,'assistant','outbound',
   coalesce(t.delivery,case when t.provider_id is not null then 'accepted' end,j.state),t.receipt_at,
   'ai',coalesce(t.channel,i.channel),null::text
 from lead_routing.marketplace_triage j join lead_routing.marketplace_inquiry i on i.conversation=j.conversation
 left join lead_routing.marketplace_transport_attempt t on t.id=j.id and t.channel=i.channel
 where j.state in ('published','sending','review','accepted');
revoke all on marketplace_message_rows from public,anon,authenticated,service_role;

create function public.app_marketplace_staff_messages_v2(p_agency text,p_id bigint,p_before_time timestamptz default null,p_before_event text default null)
returns table(provider_event text,occurred_at timestamptz,body text,kind text,direction text,delivery_status text,delivery_at timestamptz,source text,channel text)
language sql stable security definer set search_path='' as $$
 select h.provider_event,h.occurred_at,h.body,h.kind,h.direction,h.delivery_status,h.delivery_at,h.source,h.channel
 from public.app_marketplace_staff_scope(p_agency,p_id,null) owned
 join lead_routing.marketplace_message_rows h on h.conversation=owned.id::bigint and h.conversation=p_id
 where (h.agency is null or h.agency=p_agency) and (p_before_time is null)=(p_before_event is null)
   and (p_before_time is null or (h.occurred_at,h.provider_event)<(p_before_time,p_before_event))
 order by h.occurred_at desc,h.provider_event desc limit 50
$$;
create function public.app_marketplace_agency_messages_v2(p_agency text,p_id bigint,p_before_time timestamptz default null,p_before_event text default null)
returns table(provider_event text,occurred_at timestamptz,body text,kind text,direction text,delivery_status text,delivery_at timestamptz,source text,channel text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not lead_routing.agency_inbox_supervisor(p_agency) or not exists(select from lead_routing.conversation c
   join lead_routing.marketplace_inquiry i on i.conversation=c.id where c.id=p_id and c.agency=p_agency) then
   raise exception 'Agency supervisor required' using errcode='42501'; end if;
 if (p_before_time is null)<>(p_before_event is null) then raise exception 'Invalid cursor' using errcode='22023'; end if;
 return query select h.provider_event,h.occurred_at,h.body,h.kind,h.direction,h.delivery_status,h.delivery_at,h.source,h.channel
 from lead_routing.marketplace_message_rows h where h.conversation=p_id and (h.agency is null or h.agency=p_agency)
 and (p_before_time is null or (h.occurred_at,h.provider_event)<(p_before_time,p_before_event))
 order by h.occurred_at desc,h.provider_event desc limit 50;
end $$;
create function public.app_master_marketplace_message_status(p_org uuid,p_id bigint,p_before_time timestamptz default null,p_before_event text default null)
returns table(provider_event text,occurred_at timestamptz,kind text,direction text,delivery_status text,delivery_at timestamptz,source text,channel text)
language plpgsql stable security definer set search_path='' as $$
begin
 perform lead_routing.require_marketplace_master(p_org);
 if (p_before_time is null)<>(p_before_event is null) then raise exception 'Invalid cursor' using errcode='22023'; end if;
 return query select t.event_key,t.occurred_at,t.kind,t.direction,t.delivery_status,t.delivery_at,t.source,t.channel from (
   select 'msg:'||encode(sha256(convert_to(h.provider_event,'UTF8')),'hex') event_key,h.occurred_at,h.kind,h.direction,h.delivery_status,h.delivery_at,h.source,h.channel
   from lead_routing.marketplace_message_rows h join lead_routing.marketplace_inquiry i on i.conversation=h.conversation where h.conversation=p_id
 ) t where p_before_time is null or (t.occurred_at,t.event_key)<(p_before_time,p_before_event)
 order by t.occurred_at desc,t.event_key desc limit 50;
end $$;
revoke all on function public.app_marketplace_staff_messages_v2(text,bigint,timestamptz,text),
public.app_marketplace_agency_messages_v2(text,bigint,timestamptz,text),public.app_master_marketplace_message_status(uuid,bigint,timestamptz,text)
from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_staff_messages_v2(text,bigint,timestamptz,text),
public.app_marketplace_agency_messages_v2(text,bigint,timestamptz,text),public.app_master_marketplace_message_status(uuid,bigint,timestamptz,text) to authenticated;

-- Notify the existing private inbox revision feed using its current verified owner.
create function lead_routing.notify_marketplace_delivery() returns trigger language plpgsql security definer set search_path='' as $$
declare target bigint;
begin
 select x.conversation into target from (
    select j.conversation from lead_routing.marketplace_triage j where j.id=new.id
    union all select l.conversation from lead_routing.marketplace_contact_staff_reply l where l.request_id=new.id and l.state<>'draft' and new.channel='whatsapp'
    union all select r.conversation from lead_routing.marketplace_page_send f join lead_routing.marketplace_staff_reply r using(request_id)
       where f.request_id=new.id and new.channel='messenger'
 ) x group by x.conversation;
 insert into public.communication_inbox_revision(agency,staff) select c.agency,c.staff from lead_routing.conversation c
 where c.id=target and c.agency is not null and c.staff is not null
 on conflict(agency,staff) do update set revision=communication_inbox_revision.revision+1;
 return new;
end $$;
revoke all on function lead_routing.notify_marketplace_delivery() from public,anon,authenticated,service_role;
create trigger marketplace_receipt_revision after update on marketplace_transport_attempt for each row
 when((old.provider_id,old.delivery,old.receipt_at) is distinct from (new.provider_id,new.delivery,new.receipt_at))
 execute function lead_routing.notify_marketplace_delivery();
create trigger marketplace_native_receipt_revision after update on send_attempt for each row
 when((old.state,old.delivery,old.receipt_at) is distinct from (new.state,new.delivery,new.receipt_at))
 execute function lead_routing.notify_communication_inbox();

-- A refreshed browser may generate a fresh request UUID for the same reply.
-- Hold a second copy while the earlier Page / linked WhatsApp outcome is unknown.
-- Native WhatsApp already enforces one uncertain reservation per conversation.
create function lead_routing.marketplace_guard_duplicate_reply() returns trigger language plpgsql set search_path=pg_catalog,lead_routing as $$
declare target bigint; message_body text; blocked boolean;
begin
 if new.channel='messenger' then
   select r.conversation,r.body into target,message_body from marketplace_page_send f
     join marketplace_staff_reply r using(request_id) where f.request_id=new.id;
 else
   select r.conversation,r.body into target,message_body from marketplace_contact_staff_reply r
     where r.request_id=new.id and r.state='sending';
 end if;
 if target is null then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('marketplace-reply:'||new.channel||':'||target::text,0));
 if new.channel='messenger' then
   select exists(select from marketplace_staff_reply r join marketplace_page_send f using(request_id)
       left join marketplace_transport_attempt a on a.id=f.request_id
       where r.conversation=target and r.body=message_body and r.request_id<>new.id and f.state in('sending','review')
         and f.provider_id is null and a.provider_id is null) into blocked;
 else
   select exists(select from marketplace_contact_staff_reply r left join marketplace_transport_attempt a on a.id=r.request_id
       where r.conversation=target and r.body=message_body and r.request_id<>new.id and r.state in('sending','review')
         and r.provider_id is null and a.provider_id is null) into blocked;
 end if;
 if blocked then raise exception 'An identical reply has an unconfirmed outcome' using errcode='55000'; end if;
 return new;
end $$;
revoke all on function lead_routing.marketplace_guard_duplicate_reply() from public,anon,authenticated,service_role;
create trigger marketplace_guard_duplicate_reply before insert on marketplace_transport_attempt
for each row execute function lead_routing.marketplace_guard_duplicate_reply();
commit;

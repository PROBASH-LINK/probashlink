-- Central only. Existing contact links were created by a customer-confirmed
-- Website/Messenger challenge redeemed by a signed inbound on central WhatsApp.
begin;
set local search_path=pg_catalog,lead_routing;

-- Retain the original peer and Inquiry. A challenge for one receipt grants
-- cross-channel association only to that Inquiry. It does not authorize a
-- different receipt from the same browser or change any ownership rows.
create view lead_routing.phase5_inquiry_identity with (security_invoker=true) as
select c.id as conversation,c.account,c.peer_key,coalesce(verified.customer_id,original.customer_id) as customer_id,i.channel
from marketplace_inquiry i join conversation c on c.id=i.conversation
join marketplace_customer_identity original on (original.account,original.peer_key)=(c.account,c.peer_key)
left join marketplace_contact_link link on (link.account,link.conversation)=(c.account,c.id)
  and i.channel in ('website','messenger')
left join peer_lane wa on (wa.account,wa.peer_key,wa.lane)=(link.account,link.wa_peer,'central')
left join marketplace_customer_identity verified on (verified.account,verified.peer_key)=(wa.account,wa.peer_key);
revoke all on phase5_inquiry_identity from public,anon,authenticated,service_role;

create or replace function public.app_marketplace_work_profile(p_agency text,p_scope text,p_id bigint,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,lead_routing as $$
declare result jsonb;
begin
  if marketplace_work_visible(p_agency,p_scope,p_id) is not true then
    raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501';
  end if;
  with anchor as materialized (
    select * from phase5_inquiry_identity where conversation=p_id
  ), matching as materialized (
    select c.id,i.channel,i.country,i.work,i.service,i.created_at,coalesce(s.title_bn,i.work,c.topic) as topic_bn
    from anchor a join phase5_inquiry_identity candidate on candidate.account=a.account
      and (candidate.peer_key=a.peer_key or candidate.customer_id=a.customer_id)
    join conversation c on c.id=candidate.conversation and c.agency=p_agency
    join marketplace_inquiry i on i.conversation=c.id
    left join marketplace_service s on s.id=i.service
    where (p_before is null or c.id<p_before) and marketplace_work_visible(p_agency,p_scope,c.id)
    order by c.id desc limit 26
  ), page as (select * from matching order by id desc limit 25)
  select jsonb_build_object(
    'customer',encode(sha256(convert_to(jsonb_build_array(p_agency,a.customer_id)::text,'UTF8')),'hex'),
    'channel',a.channel,
    'inquiries',coalesce((select jsonb_agg(jsonb_build_object('id',p.id::text,'channel',p.channel,'country',p.country,
      'work',p.work,'topic_bn',p.topic_bn,'service',p.service,'createdAt',p.created_at) order by p.id desc) from page p),'[]'::jsonb),
    'next',case when (select count(*) from matching)>25 then (select min(id)::text from page) end)
  into result from anchor a;
  if result is null then
    if exists(select from marketplace_inquiry where conversation=p_id) then
      raise exception 'CUSTOMER_IDENTITY_UNAVAILABLE' using errcode='55000';
    end if;
    return jsonb_build_object('customer',null,'channel','whatsapp','inquiries','[]'::jsonb,'next',null);
  end if;
  return result;
end $$;

-- A confirmed link has an independent WhatsApp contact preference. Its
-- original challenge, recent inbound, central binding and ambiguity checks
-- still apply. Stopping the originating Website or Messenger channel must not
-- silently opt the customer out of an already-requested WhatsApp conversation.
create or replace function lead_routing.marketplace_verified_contact(p_conversation bigint) returns text
language sql stable set search_path=pg_catalog,lead_routing as $$
  select wa.recipient from marketplace_contact_link l join conversation c on c.id=l.conversation and c.closed_at is null
    join peer_lane wa on (wa.account,wa.peer_key,wa.lane)=(l.account,l.wa_peer,'central')
    where l.conversation=p_conversation and l.last_inbound between statement_timestamp()-interval '24 hours' and statement_timestamp()
      and exists(select from marketplace_write_control where singleton and enabled)
      and exists(select from ai_private.channels b where b.channel='whatsapp' and b.account_id=l.account and b.enabled
        and b.verified_at is not null and b.webhook_verified_at is not null)
      and not exists(select from marketplace_consent x where x.account=l.account and x.peer_key=l.wa_peer and x.opted_out)
      and not exists(select from conversation h where h.account=l.account and h.peer_key=l.wa_peer and h.closed_at is null
        and h.kind='clarification' and h.pending_reason<>'customer_contact_preference')
$$;

create or replace function lead_routing.marketplace_peer_threads(p_account text,p_peer text,p_channel text)
returns table(id bigint,country text,work text,service text,preferred_agency text,kind text)
language sql stable set search_path=pg_catalog,lead_routing as $$
  select c.id,i.country,i.work,i.service,c.preferred_agency,c.kind
  from conversation c join marketplace_inquiry i on i.conversation=c.id
  where c.account=p_account and c.closed_at is null
    and (c.kind='inquiry' or c.kind='clarification' and c.pending_reason='inquiry_context_required')
    and ((i.channel=p_channel and c.peer_key=p_peer)
      or (p_channel='whatsapp' and exists(select from marketplace_contact_link l
        where (l.account,l.wa_peer,l.conversation)=(p_account,p_peer,c.id))))
    and not exists(select from marketplace_consent x where x.account=p_account and x.opted_out
      and x.peer_key=p_peer)
$$;

-- Ingress uses the peer's channel identity (Page-scoped, session or signed
-- WhatsApp peer). A different linked channel has a different preference lock.
create function lead_routing.phase5_contact_lock_key(p_account text,p_peer text)
returns bigint language sql immutable strict set search_path=pg_catalog as $$
  select hashtextextended('marketplace-contact:'||p_account||':'||p_peer,0)
$$;

create function lead_routing.phase5_lock_consent_write() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  perform pg_advisory_xact_lock(phase5_contact_lock_key(new.account,new.peer_key));
  return new;
end $$;
create trigger phase5_lock_consent_write before insert or update on marketplace_consent
for each row execute function phase5_lock_consent_write();

create function lead_routing.phase5_cancel_channel_automation(p_account text,p_peer text)
returns void language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  -- Automatic replies always target the original channel. Once a worker has
  -- permission to call Meta the result can be uncertain; keep that reservation.
  update marketplace_triage t set state='suppressed',lease_until=null
  from conversation c where (c.account,c.peer_key)=(p_account,p_peer) and t.conversation=c.id
    and (t.state in ('queued','working') or (t.state='sending' and t.dispatch_prepared_at is not null
      and t.dispatch_authorized_at is null and not exists(select from marketplace_transport_attempt a
        where a.id=t.id and (a.provider_id is not null or a.delivery is not null))));
  update marketplace_contact_token t set retired=true from conversation c
    where t.conversation=c.id and (c.account,c.peer_key)=(p_account,p_peer) and not t.retired;
end $$;

create function lead_routing.phase5_channel_stopped() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  perform phase5_cancel_channel_automation(new.account,new.peer_key);
  return new;
end $$;
create trigger phase5_channel_stopped after insert or update on marketplace_consent
for each row when (new.opted_out) execute function phase5_channel_stopped();

-- Apply already-recorded STOP requests to outstanding pre-Phase-5 jobs too.
do $$
declare pref record;
begin
  for pref in select account,peer_key from marketplace_consent where opted_out loop
    perform phase5_cancel_channel_automation(pref.account,pref.peer_key);
  end loop;
end $$;

create function lead_routing.phase5_guard_auto_reply() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare thread conversation%rowtype;
begin
  select * into strict thread from conversation where id=new.conversation;
  -- On UPDATE the job row is already locked. If an opt-out transaction
  -- owns the peer lock it will cancel this very job after it gets the row.
  -- Release it via a retryable transaction failure instead of inverting locks.
  if tg_op='UPDATE' then
    if not pg_try_advisory_xact_lock_shared(phase5_contact_lock_key(thread.account,thread.peer_key)) then
      raise exception 'CONTACT_PREFERENCE_UPDATING' using errcode='40001';
    end if;
  else
    perform pg_advisory_xact_lock_shared(phase5_contact_lock_key(thread.account,thread.peer_key));
  end if;
  if exists(select from marketplace_consent x where (x.account,x.peer_key)=(thread.account,thread.peer_key) and x.opted_out) then
    new.state:='suppressed';
    new.lease_until:=null;
  end if;
  return new;
end $$;
create trigger phase5_guard_auto_reply before insert on marketplace_triage
for each row when (new.state in ('queued','working','published'))
execute function phase5_guard_auto_reply();
create trigger phase5_guard_auto_publication before update of state on marketplace_triage
for each row when (old.state is distinct from new.state and new.state='published')
execute function phase5_guard_auto_reply();

create or replace function public.app_marketplace_agent_authorize_dispatch(p_id uuid,p_lease uuid,p_channel text,p_recipient text)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare job marketplace_triage%rowtype; c conversation%rowtype; attempt marketplace_transport_attempt%rowtype;
  source_at timestamptz; commanded boolean;
begin
 -- Existing intake acquires this cursor before locking conversations or jobs.
 -- Take the same order, including when a preference is written concurrently
 -- on a different Inquiry for the same verified peer.
 perform from lead_routing.cursor where account='1316430438228100' for update;
 select owner.* into c from conversation owner join marketplace_triage t on t.conversation=owner.id
   where t.id=p_id and t.lease=p_lease;
 if not found then return false; end if;
 perform pg_advisory_xact_lock_shared(phase5_contact_lock_key(c.account,c.peer_key));
 select * into c from conversation where id=(select conversation from marketplace_triage where id=p_id and lease=p_lease) for update;
 if not found then return false; end if;
 select * into job from marketplace_triage where id=p_id and lease=p_lease and state='sending'
   and dispatch_prepared_at is not null and dispatch_authorized_at is null for update;
 if not found then return false; end if;
 select * into attempt from marketplace_transport_attempt where id=p_id;
 if not found or attempt.provider_id is not null or attempt.delivery is not null then
   update marketplace_triage set state='review' where id=p_id; return false;
 end if;
 select m.occurred_at into source_at from event e join message m using(account,provider_event)
   where e.conversation=c.id and e.provider_event=job.provider_event;
 commanded:=marketplace_contact_command(c.id,job.provider_event);
 if c.closed_at is not null or source_at is null or job.dispatch_prepared_at<clock_timestamp()-interval '2 minutes'
   or attempt.channel is distinct from p_channel or attempt.peer_hash is distinct from sha256(convert_to(p_recipient,'UTF8'))
   or not exists(select from marketplace_agent_control where singleton and enabled)
   or not exists(select from marketplace_transport_target(c.id) d where (d.channel,d.recipient)=(p_channel,p_recipient))
   or exists(select from marketplace_triage t where t.conversation=c.id and t.created_at>job.created_at)
   or exists(select from event e join message m using(account,provider_event)
      where e.conversation=c.id and e.provider_event<>job.provider_event and m.occurred_at>source_at
        and m.content->>'type' not in ('reaction','status'))
   or (not commanded and (exists(select from marketplace_handover h where h.conversation=c.id
        and (h.state='staff_active' or h.source_event is distinct from job.provider_event))
      or exists(select from marketplace_staff_reply where conversation=c.id)
      or exists(select from marketplace_contact_staff_reply where conversation=c.id))) then
   update marketplace_triage set state='suppressed',lease_until=null where id=p_id;
   return false;
 end if;
 update marketplace_triage set dispatch_authorized_at=clock_timestamp() where id=p_id;
 return true;
end $$;

create function lead_routing.phase5_set_contact_preference(p_account text,p_peer text,p_event text,p_at timestamptz,p_stop boolean)
returns void language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  insert into marketplace_consent(account,peer_key,opted_out,occurred_at,event_id)
  values(p_account,p_peer,p_stop,p_at,p_event)
  on conflict(account,peer_key) do update
    set opted_out=excluded.opted_out,occurred_at=excluded.occurred_at,event_id=excluded.event_id
    where marketplace_consent.occurred_at<excluded.occurred_at or
      (marketplace_consent.occurred_at=excluded.occurred_at and excluded.opted_out and not marketplace_consent.opted_out);
end
$$;

-- A Website staff reply is published as soon as its row is created. Serialize
-- that entry with a preference change for the same session. Existing replies
-- remain readable and their idempotency keys retain their original result.
create function lead_routing.phase5_guard_website_reply() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare thread conversation%rowtype;
begin
  select c.* into thread from conversation c join marketplace_inquiry i on i.conversation=c.id
    where c.id=new.conversation and i.channel='website';
  if not found then return new; end if;
  if exists(select from marketplace_staff_reply r where (r.request_id,r.conversation,r.agency,r.staff,r.version,r.subject,r.body)
    =(new.request_id,new.conversation,new.agency,new.staff,new.version,new.subject,new.body)) then return new; end if;
  perform pg_advisory_xact_lock_shared(phase5_contact_lock_key(thread.account,thread.peer_key));
  if exists(select from marketplace_consent where (account,peer_key)=(thread.account,thread.peer_key) and opted_out) then
    raise exception 'WEBSITE_CONTACT_STOPPED' using errcode='55000';
  end if;
  return new;
end $$;
create trigger phase5_guard_website_reply before insert on marketplace_staff_reply
for each row execute function phase5_guard_website_reply();

create function lead_routing.phase5_contact_command(p_text text) returns boolean
language sql immutable strict set search_path=pg_catalog as $$
  select case when words in ('stop','unsubscribe','বন্ধ','বন্ধ করুন','stop messaging me','please stop messaging me',
    'do not contact me','stop sending messages','please stop sending messages','যোগাযোগ বন্ধ করুন',
    'আমাকে আর মেসেজ পাঠাবেন না','আর মেসেজ পাঠাবেন না','আর বার্তা পাঠাবেন না','মেসেজ বন্ধ করুন') then true
    when words in ('start','subscribe','আবার চালু','আবার চালু করুন') then false end
  from (select btrim(regexp_replace(lower(p_text),'[[:space:]।.!?]+',' ','g')) as words) normalized
$$;

-- Recognize explicit preference messages only. A quoted field, a number in
-- the body, or the source identity of a WhatsApp-linked thread is not proof
-- of which peer sent the message.
create function lead_routing.phase5_message_contact_preference() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare stop_requested boolean:=phase5_contact_command(new.content->>'text'); source_peer text;
begin
  if stop_requested is null then return new; end if;
  if new.provider_event like 'web:%' then
    select w.peer_key into source_peer from marketplace_web_event w
    join event e on e.account=new.account and e.provider_event=new.provider_event and e.conversation=w.conversation
    join conversation c on c.id=e.conversation and (c.account,c.peer_key)=(e.account,w.peer_key)
    where new.provider_event=w.peer_key||':'||w.request_id::text and new.content->>'channel'='website';
  elsif new.provider_event like 'fb:%' then
    select fb.peer_key into source_peer from event e join conversation c on (c.id,c.account)=(e.conversation,e.account)
    join marketplace_page_peer fb on fb.peer_key=c.peer_key
    where (e.account,e.provider_event)=(new.account,new.provider_event) and fb.page_id='1444015505466912';
  else
    select bound.peer_key into source_peer from ingress_identity bound join peer_lane wa using(account,peer_key)
    where (bound.account,bound.provider_event)=(new.account,new.provider_event) and wa.lane='central'
      and exists(select from event e join marketplace_inquiry i on i.conversation=e.conversation
        where (e.account,e.provider_event)=(bound.account,bound.provider_event));
  end if;
  if source_peer is not null then
    perform phase5_set_contact_preference(new.account,source_peer,new.provider_event,new.occurred_at,stop_requested);
  end if;
  return new;
end $$;
create trigger phase5_message_contact_preference before insert on message
for each row when (new.account='1316430438228100' and new.content->>'type'='text')
execute function phase5_message_contact_preference();

create function public.app_marketplace_web_preference(p_session text,p_receipt uuid,p_request uuid,p_stop boolean)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare peer text:='web:'||p_session; acct constant text:='1316430438228100'; target bigint; digest bytea;
  replay marketplace_web_event%rowtype;
begin
  if p_session is null or p_session !~ '^[a-f0-9]{64}$' or p_receipt is null or p_request is null
    or p_request=p_receipt or p_stop is null then
    raise exception 'Invalid contact preference' using errcode='22023';
  end if;
  perform require_marketplace_writes();
  perform from lead_routing.cursor where account=acct for update;
  perform pg_advisory_xact_lock(phase5_contact_lock_key(acct,peer));
  select i.conversation into target from marketplace_web_event w join marketplace_inquiry i using(conversation)
    join conversation c on c.id=w.conversation and (c.account,c.peer_key)=(acct,peer)
    where (w.peer_key,w.request_id)=(peer,p_receipt) and i.channel='website';
  if not found then raise exception 'Invalid receipt' using errcode='22023'; end if;
  digest:=sha256(convert_to(jsonb_build_array('website-contact-preference',p_receipt,p_stop)::text,'UTF8'));
  select * into replay from marketplace_web_event where (peer_key,request_id)=(peer,p_request);
  if found then
    if (replay.conversation,replay.request_digest) is distinct from (target,digest) then
      raise exception 'Request conflict' using errcode='23505';
    end if;
  else
    if (select count(*) from marketplace_web_event where peer_key=peer and created_at>now()-interval '1 hour')>=50 then
      raise exception 'Rate limited' using errcode='PT429';
    end if;
    insert into marketplace_web_event(peer_key,request_id,conversation,request_digest) values(peer,p_request,target,digest);
    perform phase5_set_contact_preference(acct,peer,peer||':'||p_request::text,clock_timestamp(),p_stop);
  end if;
  return exists(select from marketplace_consent where (account,peer_key)=(acct,peer) and opted_out);
end $$;

revoke all on function phase5_contact_lock_key(text,text),phase5_lock_consent_write(),
  phase5_cancel_channel_automation(text,text),phase5_channel_stopped(),phase5_guard_auto_reply(),phase5_guard_website_reply(),
  phase5_set_contact_preference(text,text,text,timestamptz,boolean),phase5_contact_command(text),phase5_message_contact_preference(),
  public.app_marketplace_web_preference(text,uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_web_preference(text,uuid,uuid,boolean) to service_role;

-- Only the one-use packet sent to the requesting customer needs the challenge.
-- Apply the same masking to both generations of Staff/Agency history readers,
-- including previously saved copies and codes pasted back by a customer.
create function lead_routing.phase5_history_body(p_body text) returns text
language sql immutable strict set search_path=pg_catalog as $$
  select regexp_replace(p_body,'(?:https?://[^[:space:]]*[?&]text=)?PL-CONNECT(?:[[:space:]]|%20|[+])+[a-f0-9]{64}',
    '[যোগাযোগের যাচাইকরণ কোড গোপন রাখা হয়েছে]','gi')
$$;
revoke all on function phase5_history_body(text) from public,anon,authenticated,service_role;

create or replace view lead_routing.communication_history with (security_invoker=true) as
  select e.conversation,m.provider_event,m.occurred_at,lead_routing.phase5_history_body(m.content->>'text') as body,m.content->>'type' as kind,null::text agency
  from lead_routing.event e join lead_routing.message m using(account,provider_event)
  union all select r.conversation,r.provider_event,r.occurred_at,lead_routing.phase5_history_body(r.body),r.kind,r.agency from lead_routing.communication_replies r
  union all select t.conversation,'assistant:'||t.id,t.created_at,lead_routing.phase5_history_body(t.reply),'assistant',null from lead_routing.marketplace_triage t
    where t.state in ('published','accepted');

create or replace view lead_routing.marketplace_message_rows with(security_invoker=true) as
 select e.conversation,m.provider_event,m.occurred_at,lead_routing.phase5_history_body(m.content->>'text') body,m.content->>'type' kind,
   'inbound'::text direction,null::text delivery_status,null::timestamptz delivery_at,'customer'::text source,
   case when m.provider_event like 'web:%' then 'website' when m.provider_event like 'fb:%' then 'messenger' else 'whatsapp' end channel,
   null::text agency
 from lead_routing.event e join lead_routing.message m using(account,provider_event)
 union all
 select r.conversation,'reply:'||r.request_id,r.created_at,lead_routing.phase5_history_body(r.body),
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
 select r.conversation,'linked:'||r.request_id,r.created_at,lead_routing.phase5_history_body(r.body),
   case when r.state='accepted' or t.provider_id is not null then 'linked_whatsapp_reply' else 'linked_whatsapp_draft' end,
   'outbound',coalesce(t.delivery,case when t.provider_id is not null then 'accepted' end,nullif(r.state,'draft'),'queued'),t.receipt_at,
   'staff','whatsapp',r.agency
 from lead_routing.marketplace_contact_staff_reply r left join lead_routing.marketplace_transport_attempt t on t.id=r.request_id and r.state<>'draft' and t.channel='whatsapp'
 union all
 select j.conversation,'assistant:'||j.id,j.created_at,lead_routing.phase5_history_body(j.reply),'assistant','outbound',
   coalesce(t.delivery,case when t.provider_id is not null then 'accepted' end,j.state),t.receipt_at,
   'ai',coalesce(t.channel,i.channel),null::text
 from lead_routing.marketplace_triage j join lead_routing.marketplace_inquiry i on i.conversation=j.conversation
 left join lead_routing.marketplace_transport_attempt t on t.id=j.id and t.channel=i.channel
 where j.state in ('published','sending','review','accepted');

create or replace function public.app_marketplace_web_thread(p_session text,p_receipt uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,lead_routing as $$
  select jsonb_build_object('state',web_inquiry_state(c),
    'requestedAgency',i.requested_agency,
    'waitReason',case when c.staff is null then case marketplace_wait_detail(c.id)
      when 'topic_not_covered' then 'topic_not_covered'
      when 'agency_not_receiving' then 'agency_unavailable'
      when 'agency_connection_expired' then 'agency_unavailable'
      when 'allocation_paused' then 'agency_unavailable'
      when 'staff_off_duty' then 'staff_off_duty'
      when 'staff_on_leave' then 'staff_off_duty'
      when 'staff_capacity_full' then 'staff_capacity_full'
      else case when c.kind='inquiry' then 'waiting_for_staff' end end end,
    'contactStopped',exists(select from marketplace_consent pref where (pref.account,pref.peer_key)=(c.account,c.peer_key) and pref.opted_out),
    'closed',c.closed_at is not null,'assignedAgency',c.agency,
    'interest',jsonb_build_object('country',i.country,'work',i.work,'service',i.service,
      'agency',case when c.kind='clarification' then i.requested_agency else c.preferred_agency end),
    'replies',coalesce((select jsonb_agg(to_jsonb(h)-'ordinality' order by h.created_at,h.ordinality)
        from (select body,created_at,source,row_number() over() as ordinality
              from public.app_marketplace_web_history(p_session,p_receipt)) h),'[]'::jsonb))
  from marketplace_web_event w join marketplace_inquiry i using(conversation) join conversation c on c.id=i.conversation
  where i.channel='website' and w.peer_key='web:'||p_session and w.request_id=p_receipt and c.peer_key=w.peer_key
$$;
commit;

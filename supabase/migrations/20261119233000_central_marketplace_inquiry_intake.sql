-- Opt-in Central inquiry intake. No identities, routing switches, services or sender grants are activated here.
begin;
set local search_path = pg_catalog, lead_routing;

create table lead_routing.marketplace_inquiry (
  conversation bigint primary key references lead_routing.conversation,
  channel text not null check (channel in ('website','whatsapp')),
  country text, work text, service text, requested_agency text references agency(id),
  created_at timestamptz not null default now(),
  separate_request boolean not null default false
);
create table lead_routing.marketplace_web_event (
  peer_key text not null, request_id uuid not null, conversation bigint not null references conversation,
  request_digest bytea not null, created_at timestamptz not null default now(),
  primary key(peer_key,request_id)
);
create index marketplace_web_rate on marketplace_web_event(peer_key,created_at);
create table lead_routing.marketplace_consent (
  account text not null references ingress_control, peer_key text not null, opted_out boolean not null,
  occurred_at timestamptz not null, event_id text not null, primary key(account,peer_key)
);
create table lead_routing.marketplace_identity_hold (
  business text not null, account text not null references ingress_control,
  provider_event text not null, kind text not null check(kind in ('message','receipt')),
  envelope jsonb not null, created_at timestamptz not null default now(),
  primary key(business,account,provider_event,kind)
);
create table lead_routing.marketplace_staff_reply (
  request_id uuid primary key, conversation bigint not null references conversation,
  agency text not null, staff text not null, subject uuid not null, version bigint not null,
  body text not null check(length(btrim(body)) between 1 and 1900), created_at timestamptz not null default now(),
  foreign key(agency,staff) references lead_routing.staff(agency,id)
);
create index marketplace_staff_reply_thread on marketplace_staff_reply(conversation,created_at);
create table lead_routing.marketplace_write_control (
  singleton boolean primary key check(singleton), enabled boolean not null default false
);
insert into marketplace_write_control(singleton) values(true);
alter table marketplace_write_control enable row level security;
revoke all on marketplace_write_control from public,anon,authenticated,service_role;
create function lead_routing.require_marketplace_writes() returns void language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  if (select enabled from marketplace_write_control where singleton for share) is not true then
    raise exception 'Central intake writes paused' using errcode='55000'; end if;
end $$;
revoke all on function lead_routing.require_marketplace_writes() from public,anon,authenticated,service_role;
alter table marketplace_inquiry enable row level security;
alter table marketplace_web_event enable row level security;
alter table marketplace_consent enable row level security;
alter table marketplace_identity_hold enable row level security;
alter table marketplace_staff_reply enable row level security;
revoke all on marketplace_inquiry,marketplace_web_event,marketplace_consent,marketplace_identity_hold,marketplace_staff_reply
  from public,anon,authenticated,service_role;

-- Existing campaign and legacy assignments keep their original implementation.
alter function lead_routing.assign_pending(bigint,text) rename to assign_campaign_pending;
create function lead_routing.assign_pending(p_id bigint,p_account text) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare context marketplace_inquiry%rowtype; inquiry conversation%rowtype; previous integer; picked record; reason text;
begin
  select * into context from marketplace_inquiry where conversation=p_id;
  if not found then perform lead_routing.assign_campaign_pending(p_id,p_account); return; end if;
  perform 1 from lead_routing.cursor where account=p_account for update;
  if not found then raise exception 'Routing cursor unavailable'; end if;
  select * into strict inquiry from conversation where id=p_id and account=p_account and closed_at is null for update;
  if inquiry.staff is not null or inquiry.kind<>'inquiry' then return; end if;
  if exists (select from ingress_control where account=p_account and not allocation_paused) then
    select a.position into previous from lead_routing.cursor cur join agency a on a.id=cur.last_agency where cur.account=p_account;
    select a.id as agency,s.id as staff into picked from agency a
      join staff s on s.agency=a.id left join staff prior on (prior.agency,prior.id)=(a.id,a.last_staff)
      where a.approved and a.receiving and a.connection_verified_until>now()
        and (inquiry.preferred_agency is null or a.id=inquiry.preferred_agency)
        and exists (select from public_offers offer where offer.agency=a.id and offer.country=context.country and offer.work=context.work
          and (context.service is null or offer.id=context.service))
        and s.staff_role='Staff' and s.active and not s.suspended and not s.on_leave and s.available and s.effective_ads and s.lead_permission
        and s.membership_verified_until>now() and s.duty_until>now()
        and (s.allocation_policy_until is null or s.allocation_policy_until>now())
        and (s.working_window is null or s.working_window @> now())
        and (s.max_open_inquiries is null or s.max_open_inquiries>(select count(*) from conversation c
          where c.closed_at is null and (c.agency,c.staff)=(a.id,s.id)))
        and case when a.id in ('alislah','thawabet','srp','mahmuda','ayman')
          then lead_routing.current_staff_can_receive(a.id,s.id,s.auth_user_id)
            and exists(select from ai_private.customer_chat_eligible(a.id) eligible where eligible->>'id'=s.id)
          else lead_routing.marketplace_member_role(a.id,s.id,s.auth_user_id)='staff' end
      order by coalesce(a.position<=previous,false),a.position,coalesce(s.position<=prior.position,false),s.position
      limit 1 for update of a,s;
    if found then
      update conversation set agency=picked.agency,staff=picked.staff,pending_reason=null where id=p_id;
      update agency set last_staff=picked.staff where id=picked.agency;
      if inquiry.preferred_agency is null then update lead_routing.cursor set last_agency=picked.agency where account=p_account; end if;
      return;
    end if;
    reason:=case when inquiry.preferred_agency is null then 'no_eligible_campaign_staff' else 'preferred_agency_unavailable_consent_required' end;
  else reason:='allocation_paused'; end if;
  update conversation set pending_reason=reason where id=p_id and pending_reason is distinct from reason;
  if found then insert into audit(conversation,version,decision,actor) values(p_id,inquiry.version,reason,current_user); end if;
end $$;

-- Complete only an unowned, incomplete customer inquiry. Existing identity,
-- receipts, messages and explicitly provided preferences stay on the same row.
create function lead_routing.marketplace_complete_context(p_id bigint,p_country text,p_work text,p_service text,p_agency text)
returns void language plpgsql set search_path=pg_catalog,lead_routing as $$
declare c conversation%rowtype; i marketplace_inquiry%rowtype; topic_key text; inquiry_hash text;
begin
  select * into strict c from conversation where id=p_id for update;
  select * into strict i from marketplace_inquiry where conversation=p_id;
  if c.closed_at is not null or c.staff is not null or c.kind<>'clarification' or c.pending_reason<>'inquiry_context_required'
    or (i.country is not null and i.country is distinct from p_country)
    or (i.work is not null and i.work is distinct from p_work)
    or (i.requested_agency is not null and i.requested_agency is distinct from p_agency)
    or not exists(select from published_services where country=p_country and work=p_work and (p_service is null or id=p_service))
    or (p_agency is not null and not exists(select from marketplace_profile where agency=p_agency and published))
    then raise exception 'Inquiry context mismatch' using errcode='22023'; end if;
  topic_key:=jsonb_build_array(p_country,p_work,p_service)::text;
  inquiry_hash:=encode(sha256(convert_to((jsonb_build_array('marketplace',topic_key,p_agency) ||
    case when i.separate_request then jsonb_build_array(c.origin_event) else '[]'::jsonb end)::text,'UTF8')),'hex');
  update marketplace_inquiry set country=p_country, work=p_work, service=p_service, requested_agency=p_agency where conversation=p_id;
  update conversation set kind='inquiry',pending_reason=null,campaign='marketplace',topic=topic_key,
    inquiry_key=inquiry_hash,preferred_agency=p_agency where id=p_id;
  update message m set status='applied',next_attempt='infinity' from event e where e.conversation=p_id
    and (m.account,m.provider_event)=(e.account,e.provider_event) and m.status='pending' and m.next_attempt='infinity';
  insert into audit(conversation,version,decision,actor) values(p_id,c.version,'customer_supplied_inquiry_context',i.channel||'_customer');
  perform lead_routing.assign_pending(p_id,c.account);
end $$;

-- An explicit request identifies a topic. Filters/pages never call this routine.
create function lead_routing.marketplace_open_request(p_channel text,p_peer text,p_event text,p_country text,p_work text,p_service text,p_agency text,p_new_inquiry boolean)
returns bigint language plpgsql set search_path=pg_catalog,lead_routing as $$
declare acct constant text:='1316430438228100'; topic_key text; inquiry_hash text; selected bigint; conflicting boolean;
begin
  if p_channel not in ('whatsapp','website','messenger') or p_new_inquiry is null
    or (p_service is not null and not exists(select from published_services s
      where (s.id,s.country,s.work)=(p_service,p_country,p_work)))
    or (p_agency is not null and not exists(select from marketplace_profile where agency=p_agency and published))
    then raise exception 'Unknown marketplace selection' using errcode='22023'; end if;
  insert into lead_routing.cursor(account) values(acct) on conflict do nothing;
  perform from lead_routing.cursor where account=acct for update;
  if p_country is null or p_work is null or not exists(select from published_services s
    where s.country=p_country and s.work=p_work) then
    select c.id into selected from conversation c join marketplace_inquiry i on i.conversation=c.id
      where not p_new_inquiry and c.account=acct and c.peer_key=p_peer and c.kind='clarification' and c.closed_at is null
        and i.channel=p_channel and (i.country,i.work,i.requested_agency) is not distinct from (p_country,p_work,p_agency)
        and c.pending_reason='inquiry_context_required' order by c.id limit 1;
    if found then return selected; end if;
    insert into conversation(account,peer_key,kind,pending_reason,origin_event)
      values(acct,p_peer,'clarification','inquiry_context_required',p_event) returning id into selected;
    insert into marketplace_inquiry(conversation,channel,country,work,requested_agency,separate_request) values(selected,p_channel,p_country,p_work,p_agency,p_new_inquiry);
    insert into audit(conversation,version,decision,actor) values(selected,0,'inquiry_context_required',current_user);
    return selected;
  end if;
  topic_key:=jsonb_build_array(p_country,p_work,p_service)::text;
  inquiry_hash:=encode(sha256(convert_to((jsonb_build_array('marketplace',topic_key,p_agency) ||
    case when p_new_inquiry then jsonb_build_array(p_event) else '[]'::jsonb end)::text,'UTF8')),'hex');
  select c.id into selected from conversation c join marketplace_inquiry i on i.conversation=c.id
    where c.account=acct and c.peer_key=p_peer and c.closed_at is null and c.kind='inquiry' and i.channel=p_channel
      and c.preferred_agency is not distinct from p_agency and (c.inquiry_key=inquiry_hash or exists (
        select from inquiry_alias a where (a.account,a.peer_key,a.inquiry_key,a.conversation)=(acct,p_peer,inquiry_hash,c.id)));
  if found then return selected; end if;
  select exists(select from conversation c where c.account=acct and c.peer_key=p_peer and c.kind='inquiry'
    and c.topic=topic_key and c.closed_at is null) into conflicting;
  if conflicting and not p_new_inquiry then
    select c.id into selected from conversation c join marketplace_inquiry i on i.conversation=c.id
      where c.account=acct and c.peer_key=p_peer and c.kind='clarification' and c.closed_at is null
        and i.channel=p_channel and (i.country,i.work,i.service,i.requested_agency) is not distinct from (p_country,p_work,p_service,p_agency)
        and c.pending_reason='confirm_new_inquiry_or_change_of_preference' limit 1;
    if found then return selected; end if;
    insert into conversation(account,peer_key,kind,pending_reason,origin_event)
      values(acct,p_peer,'clarification','confirm_new_inquiry_or_change_of_preference',p_event) returning id into selected;
    insert into marketplace_inquiry(conversation,channel,country,work,service,requested_agency) values(selected,p_channel,p_country,p_work,p_service,p_agency);
    insert into audit(conversation,version,decision,actor) values(selected,0,'confirm_new_inquiry_or_change_of_preference',current_user);
    return selected;
  end if;
  if not p_new_inquiry and p_channel in ('whatsapp','messenger') then
    -- A signed exact selection may complete a single outstanding initial question.
    -- Leave multiple, contradictory or historical conversations for review.
    select case when count(*)=1 then min(c.id) end into selected
      from conversation c where c.account=acct and c.peer_key=p_peer and c.closed_at is null
        and c.pending_reason is distinct from 'customer_contact_preference';
    if exists(select from marketplace_inquiry i join conversation c on c.id=i.conversation
      where c.id=selected and c.kind='clarification' and c.pending_reason='inquiry_context_required' and i.channel=p_channel
        and (i.country is null or i.country=p_country) and (i.work is null or i.work=p_work)
        and (i.requested_agency is null or i.requested_agency=p_agency)) then
      perform lead_routing.marketplace_complete_context(selected,p_country,p_work,p_service,p_agency);
      return selected;
    end if;
  end if;
  insert into conversation(account,peer_key,kind,campaign,topic,inquiry_key,preferred_agency,origin_event)
    values(acct,p_peer,'inquiry','marketplace',topic_key,inquiry_hash,p_agency,p_event) returning id into selected;
  insert into marketplace_inquiry(conversation,channel,country,work,service,requested_agency,separate_request)
    values(selected,p_channel,p_country,p_work,p_service,p_agency,p_new_inquiry);
  perform lead_routing.assign_pending(selected,acct);
  return selected;
end $$;

create function lead_routing.marketplace_open(p_channel text,p_peer text,p_event text,p_country text,p_work text,p_service text,p_agency text)
returns bigint language sql set search_path='' as $$
  select lead_routing.marketplace_open_request(p_channel,p_peer,p_event,p_country,p_work,p_service,p_agency,false)
$$;

create function lead_routing.marketplace_save(p_id bigint,p_event text,p_at timestamptz,p_content jsonb) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare acct constant text:='1316430438228100';
begin
  insert into event(account,provider_event,conversation) values(acct,p_event,p_id);
  -- Review evidence must stay pending. Central-only events never mature for the split projection worker.
  insert into message(account,provider_event,occurred_at,content,status,next_attempt)
    select acct,p_event,p_at,p_content,case when c.kind='clarification' then 'pending' else 'applied' end,'infinity'
    from conversation c where c.id=p_id;
end $$;

create function public.app_marketplace_web_inquiry(p_session text,p_request uuid,p_country text,p_work text,p_service text,
  p_agency text,p_text text,p_parent uuid default null,p_change_preference boolean default false,p_new_inquiry boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare acct constant text:='1316430438228100'; peer text; ev text; digest bytea; previous marketplace_web_event%rowtype;
  target bigint; c conversation%rowtype; ctx marketplace_inquiry%rowtype; result text; topic_key text; new_hash text;
begin
  if p_session is null or p_session !~ '^[a-f0-9]{64}$' or p_request is null or coalesce(length(btrim(p_text)),0) not between 1 and 2000
    or coalesce(length(p_country),0)>100 or coalesce(length(p_work),0)>100 or coalesce(length(p_service),0)>100 or coalesce(length(p_agency),0)>100
    or p_new_inquiry is null or p_change_preference is null or (p_change_preference and p_parent is null)
    or (p_new_inquiry and p_parent is not null) then raise exception 'Invalid inquiry' using errcode='22023'; end if;
  -- A website session cannot claim a WhatsApp identity by typing its number.
  peer:='web:'||p_session;
  ev:='web:'||p_session||':'||p_request::text;
  digest:=sha256(convert_to((jsonb_build_array(p_country,p_work,p_service,p_agency,p_text,p_parent,p_change_preference) ||
    case when p_new_inquiry then '[true]'::jsonb else '[]'::jsonb end)::text,'UTF8'));
  perform lead_routing.require_marketplace_writes();
  insert into lead_routing.cursor(account) values(acct) on conflict do nothing;
  perform from lead_routing.cursor where account=acct for update;
  select * into previous from marketplace_web_event where peer_key=peer and request_id=p_request;
  if found then
    if previous.request_digest<>digest then raise exception 'Request conflict' using errcode='23505'; end if;
    target:=previous.conversation;
  else
    if (select count(*) from marketplace_web_event where peer_key=peer and created_at>now()-interval '1 hour')>=50
      then raise exception 'Rate limited' using errcode='PT429'; end if;
    if p_parent is null then
      target:=lead_routing.marketplace_open_request('website',peer,ev,p_country,p_work,p_service,p_agency,p_new_inquiry);
    else
      select c0.* into c from marketplace_web_event req join conversation c0 on c0.id=req.conversation
        where req.peer_key=peer and req.request_id=p_parent and c0.peer_key=peer and c0.kind in ('inquiry','clarification') and c0.closed_at is null for update of c0;
      if not found then raise exception 'Invalid conversation' using errcode='22023'; end if;
      target:=c.id;
      select * into strict ctx from marketplace_inquiry where conversation=target and channel='website';
      if c.kind='clarification' and c.pending_reason='inquiry_context_required' and not p_change_preference
        and exists(select from published_services s where s.country=p_country and s.work=p_work and (p_service is null or p_service=s.id)) then
        perform lead_routing.marketplace_complete_context(target,p_country,p_work,p_service,p_agency);
      elsif (p_country,p_work,p_service) is distinct from (ctx.country,ctx.work,ctx.service) then
        raise exception 'Inquiry context mismatch' using errcode='22023';
      elsif p_change_preference then
        if c.staff is not null or c.pending_reason<>'preferred_agency_unavailable_consent_required' or c.preferred_agency is null
          or c.preferred_agency is not distinct from p_agency or (p_agency is not null and not exists(select from marketplace_profile where agency=p_agency and published))
          then raise exception 'Preference already resolved' using errcode='55000'; end if;
        topic_key:=c.topic;
        new_hash:=encode(sha256(convert_to((jsonb_build_array('marketplace',topic_key,p_agency) ||
          case when ctx.separate_request then jsonb_build_array(c.origin_event) else '[]'::jsonb end)::text,'UTF8')),'hex');
        insert into inquiry_alias(account,peer_key,inquiry_key,conversation) values(acct,peer,c.inquiry_key,target) on conflict do nothing;
        insert into audit(conversation,version,agency,decision,actor) values(target,c.version,c.preferred_agency,'customer_consented_preference_change','website_customer');
        update conversation set preferred_agency=p_agency,inquiry_key=new_hash where id=target;
        perform lead_routing.assign_pending(target,acct);
      elsif c.kind='inquiry' and p_agency is distinct from c.preferred_agency then raise exception 'Preference confirmation required' using errcode='55000'; end if;
    end if;
    insert into marketplace_web_event values(peer,p_request,target,digest,now());
    perform lead_routing.marketplace_save(target,ev,now(),jsonb_build_object('text',p_text,'type','text','channel','website'));
  end if;
  select case when kind='clarification' then 'review' when staff is not null then 'assigned'
              when pending_reason='preferred_agency_unavailable_consent_required' then 'consent_required' else 'pending' end
    into result from conversation where id=target;
  return jsonb_build_object('receipt',p_request,'state',result);
end $$;
create function public.app_marketplace_web_replies(p_session text,p_receipt uuid)
returns table(body text,created_at timestamptz) language sql stable security definer set search_path=pg_catalog,lead_routing as $$
  select r.body,r.created_at from marketplace_web_event w join marketplace_inquiry c on c.conversation=w.conversation and c.channel='website'
    join marketplace_staff_reply r on r.conversation=c.conversation where w.peer_key='web:'||p_session and w.request_id=p_receipt
    order by r.created_at desc,r.request_id limit 50
$$;

-- Only the verified webhook calls this private service API. A BSUID or uncertain phone/contact pairing
-- is retained for human resolution without entering a customer, tenant, automation or sending lane.
create function public.app_marketplace_identity_hold(p_business text,p_account text,p_event text,p_kind text,p_payload jsonb)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
  perform lead_routing.require_marketplace_writes();
  if p_business is distinct from '1388377416316756' or p_account is distinct from '1316430438228100'
    or coalesce(length(p_event),0) not between 1 and 600 or p_kind not in ('message','receipt')
    or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>256000
    then raise exception 'Invalid bound identity envelope' using errcode='22023'; end if;
  insert into marketplace_identity_hold(business,account,provider_event,kind,envelope) values(p_business,p_account,p_event,p_kind,p_payload)
    on conflict do nothing;
  if not found and not exists(select from marketplace_identity_hold where (business,account,provider_event,kind)=(p_business,p_account,p_event,p_kind) and envelope=p_payload)
    then raise exception 'Conflicting provider event' using errcode='23505'; end if;
  return true;
end $$;

-- The optional verified contact-link migration implements this hook. Identical
-- consent and customer-window checks run after the provider identity is pinned.
create function lead_routing.marketplace_save_linked_whatsapp(p_account text,p_peer text,p_event text,p_at timestamptz,p_content jsonb)
returns boolean language sql set search_path='' as $$select false$$;
revoke all on function lead_routing.marketplace_save_linked_whatsapp(text,text,text,timestamptz,jsonb) from public,anon,authenticated,service_role;

create function public.app_marketplace_whatsapp(p_account text,p_event text,p_recipient text,p_at timestamptz,p_content jsonb)
returns text language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare peer text; lane_choice text; original_peer text; old_message message%rowtype; target bigint; slot text[];
  inbound text:=p_content->>'text'; action_text text; missing_context boolean; candidate_count integer; msg_kind text:=p_content->>'type';
begin
  perform lead_routing.require_marketplace_writes();
  if p_account is distinct from '1316430438228100' or p_recipient is null or p_recipient !~ '^[0-9]{5,30}$'
    or coalesce(length(p_event),0) not between 1 and 500 or left(p_event,4)='web:' or p_at is null
    or coalesce(length(inbound),0) not between 1 and 4000 or jsonb_typeof(p_content) is distinct from 'object'
    or octet_length(p_content::text)>16384 or p_at>clock_timestamp()+interval '5 minutes'
    then raise exception 'Invalid bound message' using errcode='22023'; end if;
  peer:=encode(sha256(convert_to(p_recipient,'UTF8')),'hex');
  select new_peer_lane into strict lane_choice from ingress_control where account=p_account for share;
  insert into peer_lane values(p_account,peer,p_recipient,lane_choice) on conflict do nothing;
  select lane into strict lane_choice from peer_lane where account=p_account and peer_key=peer and recipient=p_recipient for share;
  insert into ingress_identity values(p_account,p_event,peer) on conflict do nothing;
  select peer_key into strict original_peer from ingress_identity where account=p_account and provider_event=p_event;
  if original_peer<>peer then raise exception 'Conflicting provider identity' using errcode='23505'; end if;
  if lane_choice='legacy' then return 'legacy'; end if;

  insert into lead_routing.cursor(account) values(p_account) on conflict do nothing;
  perform from lead_routing.cursor where account=p_account for update;
  select * into old_message from message where account=p_account and provider_event=p_event;
  if found then
    if old_message.occurred_at<>p_at or old_message.content is distinct from p_content then raise exception 'Conflicting provider event' using errcode='23505'; end if;
    return 'central';
  end if;
  action_text:=lower(btrim(inbound));
  if lead_routing.marketplace_save_linked_whatsapp(p_account,peer,p_event,p_at,p_content) then return 'central'; end if;
  if msg_kind='text' and action_text in ('stop','unsubscribe','বন্ধ','start','subscribe','আবার চালু') then
    insert into marketplace_consent values(p_account,peer,action_text in ('stop','unsubscribe','বন্ধ'),p_at,p_event)
      on conflict(account,peer_key) do update set opted_out=excluded.opted_out,occurred_at=excluded.occurred_at,event_id=excluded.event_id
        where (marketplace_consent.occurred_at < excluded.occurred_at or
          (marketplace_consent.occurred_at=excluded.occurred_at and excluded.opted_out));
    insert into conversation(account,peer_key,kind,pending_reason,origin_event)
      values(p_account,peer,'clarification','customer_contact_preference',p_event) returning id into target;
    insert into audit(conversation,version,decision,actor) values(target,0,'customer_contact_preference','whatsapp_customer');
  else
    -- The marker is an explicit customer-submitted catalogue selection, never evidence of identity or a prior assignment.
    -- Unknown, repeated or conflicting context (including a quote, attribution or media) is held by the reviewed existing path.
    if msg_kind='text' and not (p_content ? 'routing') and regexp_count(inbound,'PL-INQUIRY ')=1 then
      slot:=regexp_match(inbound,'(?:^|\n)PL-INQUIRY ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9_-]{1,80}) ([a-z0-9_-]{1,80})$');
    end if;
    if slot is not null then
      begin
        target:=lead_routing.marketplace_open('whatsapp',peer,p_event,slot[1],slot[2],nullif(slot[3],'-'),nullif(slot[4],'-'));
      exception when invalid_parameter_value then
        target:=null;
      end;
    elsif msg_kind='text' and not (p_content ? 'routing') and inbound !~* '(PL-INQUIRY|PROBASH LINK|Inquiry #|Preferred agency:|পছন্দের এজেন্সি:)'
      and not exists(select from intake_choice where enabled and ad_id='' and md5(customer_text)=md5(inbound) and customer_text=inbound) then
      select count(*),min(c.id) into candidate_count,target from conversation c where c.account=p_account and c.peer_key=peer
        and c.kind in ('inquiry','legacy') and c.closed_at is null;
      select exists(select from conversation c where c.account=p_account and c.peer_key=peer and c.closed_at is null
        and c.kind='clarification' and c.pending_reason<>'customer_contact_preference') into missing_context;
      if candidate_count=0 and (not missing_context or not exists(select from conversation c
        where c.account=p_account and c.peer_key=peer and c.closed_at is null and c.kind='clarification'
        and c.pending_reason not in ('inquiry_context_required','customer_contact_preference'))) then
        target:=lead_routing.marketplace_open('whatsapp',peer,p_event,null,null,null,null);
      elsif candidate_count<>1 or missing_context or not exists(select from marketplace_inquiry where conversation=target and channel='whatsapp')
        then target:=null; end if;
    end if;
  end if;
  if target is null then
    target:=lead_routing.persist_message(p_account,p_event,peer,p_at,p_content);
    update message m set next_attempt='infinity',status=case when c.kind='clarification' then 'pending' else 'applied' end
      from conversation c where c.id=target and m.account=p_account and m.provider_event=p_event;
  else perform lead_routing.marketplace_save(target,p_event,p_at,p_content); end if;
  return 'central';
end $$;

-- Authenticated central reads use active, verified ownership. Never accept a subject from the request.
create function public.app_marketplace_staff_scope(p_agency text,p_id bigint default null,p_before bigint default null)
returns table(id text,agency text,staff text,version text) language plpgsql stable security definer set search_path=pg_catalog,lead_routing as $$
begin
  if auth.uid() is null or app_private.session_is_active() is not true or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2') then return; end if;
  if p_agency in ('alislah','srp','thawabet','mahmuda','ayman') then
    return query select b.id,b.agency,b.staff,b.version from public.routing_my_scope(p_agency,p_id,p_before) b;
  else
    return query select c.id::text,c.agency,c.staff,c.version::text from conversation c join staff s on (s.agency,s.id)=(c.agency,c.staff)
      join agency a on a.id=c.agency and a.approved and a.connection_verified_until>now()
      where c.agency=p_agency and c.closed_at is null and (p_id is null or c.id=p_id) and (p_before is null or c.id<p_before)
        and s.auth_user_id=auth.uid() and s.staff_role='Staff' and s.active and not s.suspended and s.lead_permission and s.membership_verified_until>now()
        and lead_routing.marketplace_member_role(c.agency,c.staff,auth.uid())='staff'
      order by c.id desc limit 50;
  end if;
end $$;
create function public.app_marketplace_staff_messages(p_agency text,p_id bigint,p_before_time timestamptz default null,p_before_event text default null)
returns table(provider_event text,occurred_at timestamptz,body text,kind text)
language sql stable security definer set search_path=pg_catalog,lead_routing as $$
  with owned as (select id::bigint from public.app_marketplace_staff_scope(p_agency,p_id,null) where id::bigint=p_id),
  history as (
    select m.provider_event,m.occurred_at,m.content->>'text' body,m.content->>'type' kind
    from owned o join event e on e.conversation=o.id join message m using(account,provider_event)
    union all
    select 'reply:'||r.request_id::text,r.created_at,r.body,'staff_reply' from owned o join marketplace_staff_reply r on r.conversation=o.id
  ) select h.* from history h where p_before_time is null or (h.occurred_at,h.provider_event)<(p_before_time,p_before_event)
    order by h.occurred_at desc,h.provider_event desc limit 50
$$;
create function public.app_marketplace_staff_reply(p_agency text,p_id bigint,p_key uuid,p_body text)
returns text language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare own record; prior marketplace_staff_reply%rowtype; channel text;
begin
  perform lead_routing.require_marketplace_writes();
  if p_key is null or coalesce(length(btrim(p_body)),0) not between 1 and 1900 then raise exception 'Invalid reply' using errcode='22023'; end if;
  select s.* into own from public.app_marketplace_staff_scope(p_agency,p_id,null) s
    join conversation c on c.id=p_id and c.id::text=s.id and (c.agency,c.staff)=(s.agency,s.staff) and c.closed_at is null
    for share of c;
  if not found then raise exception 'Assigned staff required' using errcode='42501'; end if;
  insert into marketplace_staff_reply(request_id,conversation,agency,staff,subject,version,body)
    values(p_key,p_id,p_agency,own.staff,auth.uid(),own.version::bigint,p_body) on conflict do nothing;
  if not found then
    select * into strict prior from marketplace_staff_reply where request_id=p_key;
    if (prior.conversation,prior.agency,prior.staff,prior.subject,prior.version,prior.body)
      is distinct from (p_id,p_agency,own.staff,auth.uid(),own.version::bigint,p_body)
      then raise exception 'Request conflict' using errcode='23505'; end if;
  end if;
  select i.channel into channel from marketplace_inquiry i where i.conversation=p_id;
  return case when channel in ('website','messenger') then channel else 'queued' end;
end $$;
create function public.app_marketplace_reply_identity(p_id bigint) returns jsonb language sql stable security definer set search_path=pg_catalog,lead_routing as $$
  select jsonb_build_object('subject',auth.uid(),'agency',r.agency,'version',r.version::bigint,'staff',r.staff)
    from conversation c cross join lateral public.app_marketplace_staff_scope(c.agency,c.id,null) r where c.id=p_id
$$;
create function public.app_marketplace_ai_context(p_agency text,p_id bigint) returns jsonb
language sql stable security definer set search_path=pg_catalog,lead_routing as $$
  select jsonb_build_object('agency',scope.agency,'version',scope.version,'country',i.country,'work',i.work,
    'service',i.service,'channel',i.channel,'state',case when i.conversation is null or c.kind<>'inquiry' or c.pending_reason is not null
      or exists(select from conversation h where (h.account,h.peer_key)=(c.account,c.peer_key) and h.closed_at is null and
        h.kind='clarification' and h.pending_reason<>'customer_contact_preference')
      or exists(select from marketplace_consent p where (p.account,p.peer_key)=(c.account,c.peer_key) and p.opted_out)
      then 'handoff' else 'assist' end)
    from public.app_marketplace_staff_scope(p_agency,p_id,null) scope join conversation c on c.id=scope.id::bigint
    left join marketplace_inquiry i on i.conversation=c.id where c.id=p_id
$$;
create function public.app_marketplace_verified_reply(p_agency text,p_id bigint,p_version bigint,p_subject uuid,p_key uuid)
returns text language sql stable security definer set search_path=pg_catalog,lead_routing as $$
 select r.body from marketplace_staff_reply r join conversation c on c.id=r.conversation join peer_lane l using(account,peer_key)
   where (r.agency,r.conversation,r.version,r.subject,r.request_id)=(p_agency,p_id,p_version,p_subject,p_key)
   and (c.agency,c.staff,c.version)=(r.agency,r.staff,r.version) and c.closed_at is null and l.lane='central'
   and exists(select from marketplace_write_control where singleton and enabled)
   and exists(select from lead_routing.owner_scope(p_id,p_subject) s where (s.agency_id,s.owner_version)=(p_agency,p_version))
   and (p_agency in ('alislah','srp','ayman','thawabet','mahmuda') or lead_routing.marketplace_member_role(c.agency,c.staff,p_subject)='staff')
   and not exists(select from marketplace_consent pref where (pref.account,pref.peer_key)=(c.account,c.peer_key) and pref.opted_out)
   and not exists(select from conversation hold where (hold.account,hold.peer_key)=(c.account,c.peer_key) and hold.closed_at is null
     and hold.kind='clarification' and hold.pending_reason<>'customer_contact_preference')
   and exists(select from event e join message m using(account,provider_event) where e.conversation=c.id
     and m.occurred_at between now()-interval '24 hours' and now() and e.provider_event not like 'web:%'
     and coalesce(m.content->>'type','')<>'reaction')
$$;
-- Metadata for identity holds has no agency grant. Only a separately authorized operator can inspect it.
revoke all on function lead_routing.assign_pending(bigint,text), lead_routing.marketplace_open(text,text,text,text,text,text,text),
  lead_routing.marketplace_open_request(text,text,text,text,text,text,text,boolean),
  lead_routing.marketplace_complete_context(bigint,text,text,text,text),
  lead_routing.marketplace_save(bigint,text,timestamptz,jsonb) from public,anon,authenticated,service_role;
revoke all on function public.app_marketplace_identity_hold(text,text,text,text,jsonb),
  public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb), public.app_marketplace_web_inquiry(text,uuid,text,text,text,text,text,uuid,boolean,boolean),
  public.app_marketplace_web_replies(text,uuid),public.app_marketplace_verified_reply(text,bigint,bigint,uuid,uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_identity_hold(text,text,text,text,jsonb),
  public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb), public.app_marketplace_web_inquiry(text,uuid,text,text,text,text,text,uuid,boolean,boolean),
  public.app_marketplace_web_replies(text,uuid),public.app_marketplace_verified_reply(text,bigint,bigint,uuid,uuid) to service_role;
revoke all on function public.app_marketplace_ai_context(text,bigint),public.app_marketplace_staff_scope(text,bigint,bigint),public.app_marketplace_staff_messages(text,bigint,timestamptz,text),
  public.app_marketplace_staff_reply(text,bigint,uuid,text),public.app_marketplace_reply_identity(bigint) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_ai_context(text,bigint),public.app_marketplace_staff_scope(text,bigint,bigint),public.app_marketplace_staff_messages(text,bigint,timestamptz,text),
  public.app_marketplace_staff_reply(text,bigint,uuid,text),public.app_marketplace_reply_identity(bigint) to authenticated;
commit;

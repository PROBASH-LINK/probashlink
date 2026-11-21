begin;

-- A bookmark names a customer's own website thread even when subsequent replies
-- have their own idempotency receipts. Only the hashed, HTTP-only session can list them.
create index marketplace_web_conversation_receipt
  on lead_routing.marketplace_web_event (peer_key,conversation,created_at,request_id);

create function lead_routing.web_inquiry_receipt(p_peer text,p_conversation bigint)
returns uuid language sql stable set search_path='' as $$
  select w.request_id from lead_routing.marketplace_web_event w
  where w.peer_key=p_peer and w.conversation=p_conversation
  order by w.created_at,w.request_id limit 1
$$;

create function lead_routing.web_inquiry_state(c lead_routing.conversation)
returns text language sql immutable set search_path='' as $$
  select case when c.staff is not null then 'assigned'
    when c.pending_reason='preferred_agency_unavailable_consent_required' then 'consent_required'
    when c.kind='clarification' then 'review' else 'pending' end
$$;

create function public.app_marketplace_web_open_threads(p_session text,p_before uuid default null)
returns jsonb language sql stable security definer set search_path=pg_catalog,lead_routing as $$
  with open_threads as materialized (
    select c.id,i.country,i.work,i.service,
      coalesce(c.preferred_agency,case when c.kind='clarification' then i.requested_agency end) agency,
      s.title_bn,s.title_en,web_inquiry_state(c) state,web_inquiry_receipt(c.peer_key,c.id) receipt
    from conversation c join marketplace_inquiry i on i.conversation=c.id
    left join marketplace_service s on s.id=i.service
    where c.peer_key='web:'||p_session and i.channel='website' and c.closed_at is null
      and p_session ~ '^[a-f0-9]{64}$'
      and (p_before is null or c.id<(select w.conversation from marketplace_web_event w
        where (w.peer_key,w.request_id)=('web:'||p_session,p_before)))
    order by c.id desc limit 51
  ), page as (select * from open_threads where receipt is not null order by id desc limit 50)
  select jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object('receipt',receipt,
    'state',state,'agency',agency,'titleBn',title_bn,'titleEn',title_en,
    'interest',jsonb_build_object('country',country,'work',work,'service',service,'agency',agency))
    order by id desc) from page),'[]'::jsonb),
    'next',case when (select count(*) from open_threads)>50 then (select receipt from page order by id limit 1) end)
$$;

-- The existing intake holds the allocation cursor while resolving a fresh
-- submission. Match the supplied context; never use the newest lead as a guess.
create function lead_routing.web_inquiry_target(p_peer text,p_event text,p_country text,p_work text,
  p_service text,p_agency text,p_new boolean)
returns bigint language plpgsql set search_path=pg_catalog,lead_routing as $$
declare target bigint; matching bigint;
begin
  if not p_new then
    select count(*),min(c.id) into matching,target
    from conversation c join marketplace_inquiry i on i.conversation=c.id
    where c.peer_key=p_peer and i.channel='website' and c.closed_at is null
      and (p_country is null or p_country=i.country) and (p_work is null or p_work=i.work)
      and (p_service is null or p_service=i.service)
      and (p_agency is null or p_agency in (i.requested_agency,c.preferred_agency,c.agency));
    if matching=1 then return target; end if;
    if matching>1 or exists (
      select from conversation c join marketplace_inquiry i on i.conversation=c.id
      where c.peer_key=p_peer and i.channel='website' and c.closed_at is null
        and p_agency is not null and (p_country is null or p_country=i.country)
        and (p_work is null or p_work=i.work) and (p_service is null or p_service=i.service)
    ) then raise exception 'CHOOSE_INQUIRY' using errcode='PT409'; end if;
    if p_country is not null and p_work is not null and exists(
      select from published_services where country=p_country and work=p_work and (p_service is null or id=p_service)
    ) then
      select count(*),min(c.id) into matching,target
      from conversation c join marketplace_inquiry i on i.conversation=c.id
      where c.peer_key=p_peer and i.channel='website' and c.closed_at is null
        and c.kind='clarification' and c.pending_reason='inquiry_context_required'
        and (i.country is null or i.country=p_country) and (i.work is null or i.work=p_work)
        and (i.requested_agency is null or p_agency is null or i.requested_agency=p_agency);
      if matching>1 then raise exception 'CHOOSE_INQUIRY' using errcode='PT409'; end if;
      if matching=1 then
        perform marketplace_complete_context(target,p_country,p_work,p_service,
          coalesce(p_agency,(select requested_agency from marketplace_inquiry where conversation=target)));
        return target;
      end if;
    end if;
  end if;
  return marketplace_open_request('website',p_peer,p_event,p_country,p_work,p_service,p_agency,p_new);
end $$;

-- A structured selection or a selected receipt is authoritative. Interpret plain
-- text as a change of subject only when the customer actually asks about work.
create function lead_routing.web_named_interest(p_text text,p_has_parent boolean)
returns table(country_key text,work_key text,agency_key text) language sql stable set search_path=pg_catalog,lead_routing as $$
  select max(term) filter(where dimension='country'),max(term) filter(where dimension='work'),
    max(term) filter(where dimension='agency')
  from marketplace_named_topics(p_text)
  having count(*) filter(where dimension='country')<=1 and count(*) filter(where dimension='work')<=1
    and count(*) filter(where dimension='agency')<=1 and count(*) filter(where dimension in ('country','work'))>0
    and p_text !~* '(\m(not|except|instead|versus|either|compare|comparison)\M|চাই না|বাদে|নয়|নয়|তুলনা)'
    and (count(*) filter(where dimension='agency')>0 or p_text !~* '(agency|international|এজেন্সি|এজেন্সী)')
    and (not p_has_parent or p_text ~* '(\m(new inquiry|new request|separate|interested in|looking for|want to know|would like to know|i want|apply for)\M|জানতে চাই|আগ্রহী|আবেদন করতে চাই|কাজ চাই|নতুন অনুসন্ধান)')
$$;

create or replace function public.app_marketplace_web_inquiry(p_session text,p_request uuid,p_country text,p_work text,p_service text,
  p_agency text,p_text text,p_parent uuid default null,p_change_preference boolean default false,p_new_inquiry boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare acct constant text:='1316430438228100'; peer text; ev text; digest bytea; previous marketplace_web_event%rowtype;
  target bigint; c conversation%rowtype; ctx marketplace_inquiry%rowtype; result text; named record;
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
      if p_country is null and p_work is null and p_service is null then
        select * into named from web_named_interest(p_text,false);
        if found then
          p_country:=named.country_key; p_work:=named.work_key; p_agency:=coalesce(p_agency,named.agency_key);
          select case when count(*)=1 then min(id) end into p_service from published_services
            where country=p_country and work=p_work;
        end if;
      end if;
      target:=lead_routing.web_inquiry_target(peer,ev,p_country,p_work,p_service,p_agency,p_new_inquiry);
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
        perform lead_routing.marketplace_consent_to_fallback(target,'website_customer',peer,ev,now(),c.preferred_agency,p_agency);
      elsif c.kind='inquiry' and p_agency is distinct from c.preferred_agency then raise exception 'Preference confirmation required' using errcode='55000'; end if;
    end if;
    insert into marketplace_web_event values(peer,p_request,target,digest,now());
    perform lead_routing.marketplace_save(target,ev,now(),jsonb_build_object('text',p_text,'type','text','channel','website'));
  end if;
  select case when kind='clarification' then 'review' when staff is not null then 'assigned'
              when pending_reason='preferred_agency_unavailable_consent_required' then 'consent_required' else 'pending' end
    into result from conversation where id=target;
  return jsonb_build_object('receipt',p_request,'state',result,
    'threadReceipt',lead_routing.web_inquiry_receipt(peer,target));
end $$;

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
    'closed',c.closed_at is not null,'assignedAgency',c.agency,
    'interest',jsonb_build_object('country',i.country,'work',i.work,'service',i.service,
      'agency',case when c.kind='clarification' then i.requested_agency else c.preferred_agency end),
    'replies',coalesce((select jsonb_agg(to_jsonb(h)-'ordinality' order by h.created_at,h.ordinality)
        from (select body,created_at,source,row_number() over() as ordinality
              from public.app_marketplace_web_history(p_session,p_receipt)) h),'[]'::jsonb))
  from marketplace_web_event w join marketplace_inquiry i using(conversation) join conversation c on c.id=i.conversation
  where i.channel='website' and w.peer_key='web:'||p_session and w.request_id=p_receipt and c.peer_key=w.peer_key
$$;


create or replace function public.app_marketplace_web_followup(p_session text,p_parent uuid,p_request uuid,p_text text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare
  acct constant text := '1316430438228100';
  peer text := 'web:'||p_session;
  digest bytea := sha256(convert_to(jsonb_build_array('web-followup',p_parent,p_text)::text,'UTF8'));
  prior marketplace_web_event%rowtype;
  owner_thread conversation%rowtype;
  original marketplace_inquiry%rowtype;
  target bigint;
  named record;
  selected_service text;
begin
  if p_session is null or p_session !~ '^[a-f0-9]{64}$' or p_parent is null or p_request is null or
    coalesce(length(btrim(p_text)),0) not between 1 and 2000 then raise exception 'Invalid reply' using errcode='22023'; end if;
  perform require_marketplace_writes();
  perform from lead_routing.cursor where account=acct for update;
  select c.* into owner_thread from marketplace_web_event w join marketplace_inquiry i using(conversation)
    join conversation c on c.id=i.conversation where (w.peer_key,w.request_id)=(peer,p_parent)
    and i.channel='website' and c.account=acct and c.peer_key=peer for update of c;
  if not found then raise exception 'Unknown inquiry' using errcode='22023'; end if;
  target:=owner_thread.id;
  select * into prior from marketplace_web_event where peer_key=peer and request_id=p_request;
  if found then
    -- The digest binds the original receipt even when this message explicitly
    -- opened a different topic. Replay must never repeat the selection.
    target:=prior.conversation;
    if prior.request_digest<>digest then
      raise exception 'Request conflict' using errcode='23505'; end if;
  else
    if owner_thread.closed_at is not null then raise exception 'Inquiry closed' using errcode='55000'; end if;
    if (select count(*) from marketplace_web_event where peer_key=peer and created_at>now()-interval '1 hour')>=50 then
      raise exception 'Rate limited' using errcode='PT429'; end if;
    select * into strict original from marketplace_inquiry where conversation=owner_thread.id;
    select * into named from web_named_interest(p_text,true);
    if found and ((named.country_key is not null and named.country_key is distinct from original.country)
      or (named.work_key is not null and named.work_key is distinct from original.work)) then
      select case when count(*)=1 then min(id) end into selected_service from published_services
        where country=named.country_key and work=named.work_key;
      target:=web_inquiry_target(peer,peer||':'||p_request::text,named.country_key,named.work_key,
        selected_service,named.agency_key,false);
    end if;
    insert into marketplace_web_event(peer_key,request_id,conversation,request_digest) values(peer,p_request,target,digest);
    perform marketplace_save(target,peer||':'||p_request::text,now(),jsonb_build_object('text',p_text,'type','text','channel','website'));
  end if;
  return jsonb_build_object('receipt',p_request,'threadReceipt',web_inquiry_receipt(peer,target),
    'state',(select web_inquiry_state(c) from conversation c where c.id=target));
end $$;

revoke all on function lead_routing.web_inquiry_receipt(text,bigint),
  lead_routing.web_inquiry_state(lead_routing.conversation),
  lead_routing.web_named_interest(text,boolean),
  lead_routing.web_inquiry_target(text,text,text,text,text,text,boolean),
  public.app_marketplace_web_open_threads(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_web_open_threads(text,uuid) to service_role;
commit;

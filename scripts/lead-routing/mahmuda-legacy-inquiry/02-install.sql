-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100. Reviewed against exact hosted definitions.
begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(hashtextextended('lead_routing/mahmuda_legacy_release',0));
do $check$
declare a record;
begin
  for a in select * from (values
    ('public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','332a0b646457fdce970b52871137abc4'),
    ('lead_routing.marketplace_transport_target(bigint)','ec9ecfdab03e65741fcb6504f9ed3197'),
    ('public.app_routing_begin_reply(bigint,uuid,bigint,uuid,text,text)','343ba79f935309da7407747b6686197b'),
    ('public.app_marketplace_verified_reply(text,bigint,bigint,uuid,uuid)','87fd38c44e77f5e91fa6d1ae8f857df8'),
    ('public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)','09ffedee532f05ea60dd3792282815f3'),
    ('public.app_routing_legacy_send_allowed(text)','2f6f6bf9007bf363b7e8cc6070ef2990'),
    ('public.app_official_whatsapp_take_over(text,bigint)','b856737f59a5a701618e620b5cd21155'),
    ('lead_routing.wa_cloud_project_receipt()','29d42f24ff9069287dcc4d2d9a83de84'),
    ('public.app_wa_cloud_receipt(text,text,text,uuid,text,timestamptz,integer)','abcf95ea0da9f75a369ee91797bd89fb'),
    ('lead_routing.wa_cloud_delivery_rows(bigint,text,timestamptz)','0fdcaf674629f4878b02f0e5cf6d9919'),
    ('lead_routing.marketplace_open_request(text,text,text,text,text,text,text,boolean)','b17f39bbfd34f093a83aac15704f0ec3'),
    ('lead_routing.assign_pending(bigint,text)','c15b13600b63893e35ef4b6a65770cba'),
    ('lead_routing.marketplace_save(bigint,text,timestamptz,jsonb)','28a792d69f9cecc809fb58ff57c75053'),
    ('lead_routing.official_whatsapp_preference()','bb7cd95262515e119e48ed2488f944e6'),
    ('public.app_marketplace_prepare_inbox_reply(text,bigint,bigint,uuid,text,boolean)','a1f78cca49f99dfab9d0ae3855597de6'),
    ('public.app_marketplace_staff_scope(text,bigint,bigint)','d43512a06b49d41454b9ff2796b17d79'),
    ('public.app_marketplace_inbox_detail(text,text,bigint,timestamptz,text,bigint)','d5a292dd1ee95be07f7453ffadfc0f1f'),
    ('lead_routing.reply_inbox_routes(bigint)','33fb2c0f773082118b7b9d9beee5f23c'),
    ('public.app_routing_finish_reply(uuid,text)','c7d97e430c685310d5ce09bbf257110b')
  ) v(signature,digest) loop
    if md5(pg_get_functiondef(to_regprocedure(a.signature))) is distinct from a.digest then
      raise exception 'Unexpected function revision: %',a.signature;
    end if;
  end loop;
end $check$;
do $pre$
begin
  if to_regclass('lead_routing.mahmuda_legacy_inquiry') is not null then raise exception 'Package already present'; end if;
  if not exists(select from lead_routing.ingress_control where account='1316430438228100' and new_peer_lane='central')
    or not exists(select from ai_private.channels where channel='whatsapp' and account_id='1316430438228100' and enabled
      and verified_at is not null and webhook_verified_at is not null)
    then raise exception 'Central WhatsApp binding or ingress unavailable'; end if;
  if has_function_privilege('anon','public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','execute')
    or has_function_privilege('authenticated','public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','execute')
    or not has_function_privilege('service_role','public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','execute')
    then raise exception 'Unexpected public ingress permissions'; end if;
end $pre$;
-- A conversation is admitted here only while handling its signed, exact catalogue selection.
-- Existing CRM membership, ownership, credentials and chat transcripts stay in their original stores.
create table lead_routing.mahmuda_legacy_inquiry (
  conversation bigint primary key references lead_routing.conversation(id),
  stopped_through timestamptz
);
alter table lead_routing.mahmuda_legacy_inquiry enable row level security;
revoke all on lead_routing.mahmuda_legacy_inquiry from public, anon, authenticated, service_role;

-- Rollback can stop new enrollments and sends while keeping confirmations, inbound evidence and receipts.
create function lead_routing.mahmuda_legacy_enabled() returns boolean
language sql stable set search_path = pg_catalog as $$ select true $$;

create function lead_routing.mahmuda_legacy_origin(p_id bigint) returns boolean
language sql stable set search_path = pg_catalog, lead_routing as $$
  select exists (
    select from mahmuda_legacy_inquiry b join conversation c on c.id=b.conversation
    join marketplace_inquiry i on i.conversation=c.id
    where c.id=p_id and c.account='1316430438228100' and c.kind='inquiry'
      and i.requested_agency='mahmuda' and i.channel='whatsapp'
      and i.separate_request
  )
$$;

create function lead_routing.mahmuda_legacy_route(p_id bigint) returns boolean
language sql stable set search_path = pg_catalog, lead_routing as $$
  select mahmuda_legacy_enabled() and mahmuda_legacy_origin(p_id)
    and exists(select from conversation where id=p_id and agency='mahmuda' and preferred_agency='mahmuda' and closed_at is null)
$$;

create function lead_routing.mahmuda_legacy_preference(p_text text) returns boolean
language sql immutable strict set search_path = pg_catalog as $$
  select case
    when lower(btrim(regexp_replace(regexp_replace(p_text,'[[:space:]]+',' ','g'),'[[:space:].!?।]+$','','g'))) in
      ('stop','unsubscribe','বন্ধ','বন্ধ করুন','মেসেজ বন্ধ করুন','মেসেজ দেবেন না','মেসেজ দিবেন না',
       'আমাকে মেসেজ দেবেন না','আমাকে মেসেজ দিবেন না','please stop','stop messaging me','please stop messaging me',
       'stop sending me messages','please stop sending me messages','do not message me','do not contact me',
       'please do not contact me','please unsubscribe me') then true
    when lower(btrim(p_text)) in ('start','subscribe','আবার চালু') then false end
$$;

-- Only the account/peer-bound preference is read from legacy history. Nothing from the legacy
-- transcript is copied to the Inquiry or returned to a Staff client.
create function lead_routing.mahmuda_legacy_prior_stop(p_account text,p_peer text,p_recipient text)
returns timestamptz language sql stable set search_path = pg_catalog, lead_routing as $$
  with preferences as (
    select coalesce(j.event_time,m.created_at) as at,mahmuda_legacy_preference(m.content) as stopped
    from public.whatsapp_conversations c join public.whatsapp_messages m on m.conversation_id=c.id
    left join ai_private.delivery_jobs j on (j.channel,j.account_id,j.peer,j.conversation_id,j.incoming_id)=
      ('whatsapp',p_account,p_recipient,c.id,m.id)
    where m.sender_type='customer' and m.message_type='text' and m.meta_message_id like 'wamid.%'
      and (j.incoming_id is not null or (c.phone_number in (p_recipient,'+'||p_recipient)
        and (exists(select from ingress_identity k where (k.account,k.peer_key,k.provider_event)=(p_account,p_peer,m.meta_message_id))
             -- Earlier CRM STOP evidence on a matching Central chat is sufficient to withhold a send.
             -- A CRM START requires message-level account and peer proof before it can reopen contact.
             or (c.last_customer_account_id=p_account and mahmuda_legacy_preference(m.content) is true))))
    union all
    select w.opted_out_at,true from ai_private.lead_work w join public.leads l on l.id=w.lead_id
    where w.customer_opt_in is false and w.opted_out_at is not null and w.closed_at is null
      and ai_private.ops_phone(l.mobile)=p_recipient
  ), latest as (
    select * from preferences where stopped is not null and at is not null order by at desc,stopped desc limit 1
  )
  select at from latest where stopped
$$;

create function lead_routing.mahmuda_legacy_inbound(p_account text,p_event text,p_peer text,p_recipient text,
  p_at timestamptz,p_content jsonb,p_allow_new boolean)
returns boolean language plpgsql set search_path = pg_catalog, lead_routing as $$
declare
  body text := p_content->>'text';
  context jsonb := p_content->'routing';
  has_media boolean := coalesce(p_content->'media','{}'::jsonb)<>'{}'::jsonb;
  slot text[]; ref text[]; quoted text; target bigint; quote_targets bigint[]; opened boolean := false;
  admission boolean; old_peer text; old_message message%rowtype; stopped boolean; prior_stop timestamptz; cutoff timestamptz;
  directed boolean := body ~ '(?:^|\n)PL-INQUIRY [^\n]*[[:space:]]mahmuda[[:space:]]*(?:$|\n)';
  known_ref boolean; known_quote boolean; legacy_event record;
  boundary constant text := '1316430438228100';
begin
  -- Old events stay with the handler that first committed them, even after an opt-in or rollback.
  select peer_key into old_peer from ingress_identity where (account,provider_event)=(p_account,p_event);
  if found then
    if old_peer<>p_peer then raise exception 'Provider identity conflict' using errcode='23505'; end if;
    select m.* into old_message from message m join event e using(account,provider_event)
      join mahmuda_legacy_inquiry b on b.conversation=e.conversation where (e.account,e.provider_event)=(p_account,p_event);
    if not found then return false; end if;
    if (old_message.occurred_at,old_message.content) is distinct from (p_at,p_content) then
      raise exception 'Provider event conflict' using errcode='23505';
    end if;
    return true;
  end if;
  if p_account is distinct from boundary or p_event not like 'wamid.%' then return false; end if;
  select exists(select from conversation c join mahmuda_legacy_inquiry b on b.conversation=c.id
    where (c.account,c.peer_key)=(p_account,p_peer)) into admission;

  if p_content->>'type'='text' then stopped:=mahmuda_legacy_preference(body); end if;
  ref:=regexp_match(body,'^\s*Inquiry #([1-9][0-9]{0,17})(?:\s|$)','i');
  known_ref:=ref is not null and exists(select from mahmuda_legacy_inquiry where conversation=ref[1]::bigint);
  quoted:=context->>'replyTo';
  if quoted is not null and length(quoted) between 1 and 500 then
    select exists(select from (
      select e.conversation from event e where (e.account,e.provider_event)=(p_account,quoted)
      union all select a.conversation from send_attempt a where a.provider_id=quoted
    ) q join mahmuda_legacy_inquiry b using(conversation)) into known_quote;
  end if;
  -- The broker's ingress_identity ledger was installed after the original CRM. Preserve earlier
  -- provider ownership too. Last-customer account alone cannot authenticate a historical message.
  if (directed or known_ref or known_quote or (admission and stopped is not null))
    and exists(select from public.whatsapp_messages m where m.meta_message_id=p_event) then
    select count(distinct m.id) as message_count,
      bool_and(m.sender_type='customer' and c.phone_number in (p_recipient,'+'||p_recipient)
        and j.account_id=p_account and j.peer=p_recipient and j.incoming_id is not null) as same_peer
      into legacy_event
      from public.whatsapp_messages m join public.whatsapp_conversations c on c.id=m.conversation_id
      left join ai_private.delivery_jobs j on j.channel='whatsapp' and (j.conversation_id,j.incoming_id)=(c.id,m.id)
      where m.meta_message_id=p_event;
    if legacy_event.message_count=1 and legacy_event.same_peer is true then return false; end if;
    return public.app_marketplace_identity_hold('1388377416316756',p_account,p_event,'message',
        jsonb_build_object('reason','mahmuda_reference_review','peer_key',p_peer,'at',p_at,'content',p_content));
  end if;
  if stopped is false and (context is not null or has_media) then return false; end if;
  if stopped is not null and admission then
    if p_at>clock_timestamp()+interval '5 minutes' or p_at<timestamptz '2000-01-01'
      then raise exception 'Invalid preference time' using errcode='22023'; end if;
    -- STOP wins at equal provider time. An explicitly signed START only reopens fresh sends.
    insert into official_whatsapp_preference_event(account,provider_event,peer_key,opted_out,occurred_at)
      values(p_account,p_event,p_peer,stopped,p_at);
    insert into marketplace_consent(account,peer_key,opted_out,occurred_at,event_id)
      values(p_account,p_peer,stopped,p_at,p_event)
      on conflict(account,peer_key) do update set opted_out=excluded.opted_out,occurred_at=excluded.occurred_at,event_id=excluded.event_id
        where marketplace_consent.occurred_at<excluded.occurred_at or
          (marketplace_consent.occurred_at=excluded.occurred_at and excluded.opted_out);
    if stopped then
      -- A delayed STOP superseded by a newer explicit START still invalidates attempts that
      -- predate the STOP. A presently effective withdrawal also invalidates all already-queued work.
      cutoff:=case when found then clock_timestamp() else least(p_at,clock_timestamp()) end;
      update mahmuda_legacy_inquiry b set stopped_through=greatest(b.stopped_through,cutoff)
        from conversation c where c.id=b.conversation and (c.account,c.peer_key)=(p_account,p_peer);
    end if;
    return false; -- Original CRM must also process its signed customer preference.
  end if;

  if p_content->>'type'='text' and context is null and not has_media and regexp_count(body,'PL-INQUIRY ')=1 then
    slot:=regexp_match(body,'(?:^|\n)PL-INQUIRY ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9_-]{1,80}) mahmuda$');
  end if;
  if slot is not null then
    if ref is not null or not p_allow_new or not mahmuda_legacy_enabled() then
      return public.app_marketplace_identity_hold('1388377416316756',p_account,p_event,'message',
        jsonb_build_object('reason','mahmuda_reference_review','peer_key',p_peer,'at',p_at,'content',p_content));
    end if;
    if not exists(select from published_services s where (s.country,s.work)=(slot[1],slot[2])
        and (slot[3]='-' or s.id=slot[3]))
      or not exists(select from marketplace_profile where agency='mahmuda' and published) then
      return public.app_marketplace_identity_hold('1388377416316756',p_account,p_event,'message',
        jsonb_build_object('reason','mahmuda_reference_review','peer_key',p_peer,'at',p_at,'content',p_content));
    end if;
    opened:=true;
  elsif directed then
    -- Includes retired, malformed, repeated, forwarded and attributed MAHMUDA requests.
    return public.app_marketplace_identity_hold('1388377416316756',p_account,p_event,'message',
        jsonb_build_object('reason','mahmuda_reference_review','peer_key',p_peer,'at',p_at,'content',p_content));
  else
    -- Known markers or references are required even for a peer with a split history.
    -- Other agencies, unknown Inquiry numbers and the customer's ordinary CRM quotes stay on their existing path.
    if not known_ref and not coalesce(known_quote,false) then return false; end if;
    if not admission or (context is not null and
      (jsonb_typeof(context)<>'object' or (context - 'replyTo')<>'{}'::jsonb or not coalesce(known_quote,false))) then
      return public.app_marketplace_identity_hold('1388377416316756',p_account,p_event,'message',
        jsonb_build_object('reason','mahmuda_reference_review','peer_key',p_peer,'at',p_at,'content',p_content));
    end if;
    if quoted is not null then
      select array_agg(distinct t.id) into quote_targets from (
        select e.conversation as id from event e where (e.account,e.provider_event)=(p_account,quoted)
        union select a.conversation from send_attempt a where a.provider_id=quoted
      ) t join conversation c on c.id=t.id join mahmuda_legacy_inquiry b on b.conversation=c.id
        where (c.account,c.peer_key)=(p_account,p_peer);
      if coalesce(cardinality(quote_targets),0)<>1 then
        return public.app_marketplace_identity_hold('1388377416316756',p_account,p_event,'message',
        jsonb_build_object('reason','mahmuda_reference_review','peer_key',p_peer,'at',p_at,'content',p_content));
      end if;
      target:=quote_targets[1];
    end if;
    if ref is not null then
      if not known_ref or (target is not null and target<>ref[1]::bigint) then
        return public.app_marketplace_identity_hold('1388377416316756',p_account,p_event,'message',
        jsonb_build_object('reason','mahmuda_reference_review','peer_key',p_peer,'at',p_at,'content',p_content));
      end if;
      target:=ref[1]::bigint;
    end if;
    if not exists(select from conversation c where c.id=target and (c.account,c.peer_key)=(p_account,p_peer)
      and mahmuda_legacy_origin(c.id) and c.preferred_agency='mahmuda' and (c.agency is null or c.agency='mahmuda') and c.closed_at is null for share of c) then
      return public.app_marketplace_identity_hold('1388377416316756',p_account,p_event,'message',
        jsonb_build_object('reason','mahmuda_reference_review','peer_key',p_peer,'at',p_at,'content',p_content));
    end if;
  end if;

  if coalesce(length(body),0) not between 1 and 4000 or octet_length(p_content::text)>16384
     or p_at>clock_timestamp()+interval '5 minutes' or p_at<timestamptz '2000-01-01'
     then raise exception 'Invalid bound Inquiry' using errcode='22023'; end if;
  perform require_marketplace_writes();
  if not exists(select from ai_private.channels where channel='whatsapp' and account_id=p_account
    and enabled and verified_at is not null and webhook_verified_at is not null)
    then raise exception 'Central WhatsApp is unavailable'; end if;
  insert into ingress_identity values(p_account,p_event,p_peer);
  if opened then
    target:=marketplace_open_request('whatsapp',p_peer,p_event,slot[1],slot[2],nullif(slot[3],'-'),'mahmuda',true);
    if not exists(select from conversation where id=target and origin_event=p_event and kind='inquiry'
      and (account,peer_key,preferred_agency)=(p_account,p_peer,'mahmuda') and (agency is null or agency='mahmuda')) then
      raise exception 'New request ownership mismatch';
    end if;
    insert into mahmuda_legacy_inquiry(conversation) values(target);
    prior_stop:=mahmuda_legacy_prior_stop(p_account,p_peer,p_recipient);
    if prior_stop is not null then
      insert into marketplace_consent(account,peer_key,opted_out,occurred_at,event_id)
        values(p_account,p_peer,true,prior_stop,'legacy_preference/'||p_event)
      on conflict(account,peer_key) do update set opted_out=true,occurred_at=excluded.occurred_at,event_id=excluded.event_id
        where marketplace_consent.occurred_at<=excluded.occurred_at;
    end if;
  end if;
  perform marketplace_save(target,p_event,p_at,p_content);
  -- This is a handoff to the assigned Staff. Ingress and suppression commit together, before any worker sees the job.
  update marketplace_triage set state='suppressed',lease_until=null where conversation=target and provider_event=p_event
    and state in ('queued','working');
  return true;
end $$;
revoke all on function lead_routing.mahmuda_legacy_enabled(),lead_routing.mahmuda_legacy_origin(bigint),
  lead_routing.mahmuda_legacy_route(bigint),lead_routing.mahmuda_legacy_preference(text),
  lead_routing.mahmuda_legacy_prior_stop(text,text,text),
  lead_routing.mahmuda_legacy_inbound(text,text,text,text,timestamptz,jsonb,boolean) from public,anon,authenticated,service_role;

do $install$
declare source text;
begin
  source:=pg_get_functiondef('public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)'::regprocedure);
  source:=replace(source,$old$  insert into ingress_identity values(p_account,p_event,peer)$old$,$new$  if lead_routing.mahmuda_legacy_inbound(p_account,p_event,peer,p_recipient,p_at,p_content,requested='central') then return 'central'; end if;
  insert into ingress_identity values(p_account,p_event,peer)$new$);
  source:=replace(source,$old$if held->>'reason'='historical_identity_review' and held is distinct from jsonb_build_object('reason','historical_identity_review'$old$,$new$if held->>'reason' in ('historical_identity_review','mahmuda_reference_review') and held is distinct from jsonb_build_object('reason',held->>'reason'$new$);
  if md5(source)<>'90a3208d4457f5894f5ff930cb23f5be' then raise exception 'Unexpected replacement: app_marketplace_wa_dispatch'; end if;
  execute source;
  source:=pg_get_functiondef('lead_routing.marketplace_transport_target(bigint)'::regprocedure);
  source:=replace(source,$old$wa.lane='central'$old$,$new$(wa.lane='central' or (wa.lane='legacy' and lead_routing.mahmuda_legacy_route(c.id)))$new$);
  if md5(source)<>'17df985e37013a44859c4f6495c6fc83' then raise exception 'Unexpected replacement: marketplace_transport_target'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_routing_begin_reply(bigint,uuid,bigint,uuid,text,text)'::regprocedure);
  source:=replace(source,$old$l.lane='central'$old$,$new$(l.lane='central' or (l.lane='legacy' and lead_routing.mahmuda_legacy_route(c.id)))$new$);
  source:=replace(source,$old$if p_smoke_recipient is not null$old$,$new$if lead_routing.mahmuda_legacy_origin(p_id) and not exists(select from marketplace_transport_target(p_id) d
   where (d.channel,d.recipient)=('whatsapp',recipient_id)) then raise exception 'Reply not available'; end if;
 if p_smoke_recipient is not null$new$);
  if md5(source)<>'c130c8ca2a96155c5f4166e62625959b' then raise exception 'Unexpected replacement: app_routing_begin_reply'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_marketplace_verified_reply(text,bigint,bigint,uuid,uuid)'::regprocedure);
  source:=replace(source,$old$l.lane='central'$old$,$new$(l.lane='central' or (l.lane='legacy' and lead_routing.mahmuda_legacy_route(c.id)))$new$);
  source:=replace(source,$old$   and exists(select from marketplace_write_control$old$,$new$   and not exists(select from mahmuda_legacy_inquiry b where b.conversation=p_id and b.stopped_through>=r.created_at)
   and exists(select from marketplace_write_control$new$);
  if md5(source)<>'526f811621c1bb1f6f5711890c316df9' then raise exception 'Unexpected replacement: app_marketplace_verified_reply'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)'::regprocedure);
  source:=replace(source,$old$and case p_route$old$,$new$and not exists(select from mahmuda_legacy_inquiry b where b.conversation=r.conversation and b.stopped_through>=r.created_at)
      and case p_route$new$);
  if md5(source)<>'aaddeb96265ce537c4fe912ecec56688' then raise exception 'Unexpected replacement: app_marketplace_staff_can_dispatch'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_routing_legacy_send_allowed(text)'::regprocedure);
  source:=replace(source,$old$ and recipient=p_recipient and lane='central')$old$,$new$ and recipient=p_recipient and lane='central')
 and not exists(select from lead_routing.peer_lane l join lead_routing.conversation c using(account,peer_key)
   join lead_routing.mahmuda_legacy_inquiry b on b.conversation=c.id
   join lead_routing.marketplace_consent s using(account,peer_key)
   where l.account='1316430438228100' and l.recipient=p_recipient and l.lane='legacy' and s.opted_out)$new$);
  if md5(source)<>'b06de23c663fa87fed2a04fd173f3729' then raise exception 'Unexpected replacement: app_routing_legacy_send_allowed'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_official_whatsapp_take_over(text,bigint)'::regprocedure);
  source:=replace(source,$old$(l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central')$old$,$new$(l.account,l.peer_key)=(c.account,c.peer_key) and (l.lane='central' or (l.lane='legacy' and lead_routing.mahmuda_legacy_route(c.id)))$new$);
  if md5(source)<>'c436abf7dd7954e728dc25f18dbef941' then raise exception 'Unexpected replacement: app_official_whatsapp_take_over'; end if;
  execute source;
  source:=pg_get_functiondef('lead_routing.wa_cloud_project_receipt()'::regprocedure);
  source:=replace(source,$old$l.lane='central'$old$,$new$(l.lane='central' or (l.lane='legacy' and lead_routing.mahmuda_legacy_origin(c.id)))$new$);
  if md5(source)<>'1bad5dbd1e4729f64b45ca227be23705' then raise exception 'Unexpected replacement: wa_cloud_project_receipt'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_wa_cloud_receipt(text,text,text,uuid,text,timestamptz,integer)'::regprocedure);
  source:=replace(source,$old$l.lane='central'$old$,$new$(l.lane='central' or (l.lane='legacy' and lead_routing.mahmuda_legacy_origin(c.id)))$new$);
  if md5(source)<>'4bec48ed70b2d7dd80fab7f74278025d' then raise exception 'Unexpected replacement: app_wa_cloud_receipt'; end if;
  execute source;
  source:=pg_get_functiondef('lead_routing.wa_cloud_delivery_rows(bigint,text,timestamptz)'::regprocedure);
  source:=replace(source,$old$l.lane='central'$old$,$new$(l.lane='central' or (l.lane='legacy' and (p_agency is null or p_agency='mahmuda') and lead_routing.mahmuda_legacy_origin(c.id)))$new$);
  if md5(source)<>'1f65e9ea3bde67b131f38650f39cb322' then raise exception 'Unexpected replacement: wa_cloud_delivery_rows'; end if;
  execute source;
end $install$;
do $check$
declare a record;
begin
  for a in select * from (values
    ('public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','90a3208d4457f5894f5ff930cb23f5be'),
    ('lead_routing.marketplace_transport_target(bigint)','17df985e37013a44859c4f6495c6fc83'),
    ('public.app_routing_begin_reply(bigint,uuid,bigint,uuid,text,text)','c130c8ca2a96155c5f4166e62625959b'),
    ('public.app_marketplace_verified_reply(text,bigint,bigint,uuid,uuid)','526f811621c1bb1f6f5711890c316df9'),
    ('public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)','aaddeb96265ce537c4fe912ecec56688'),
    ('public.app_routing_legacy_send_allowed(text)','b06de23c663fa87fed2a04fd173f3729'),
    ('public.app_official_whatsapp_take_over(text,bigint)','c436abf7dd7954e728dc25f18dbef941'),
    ('lead_routing.wa_cloud_project_receipt()','1bad5dbd1e4729f64b45ca227be23705'),
    ('public.app_wa_cloud_receipt(text,text,text,uuid,text,timestamptz,integer)','4bec48ed70b2d7dd80fab7f74278025d'),
    ('lead_routing.wa_cloud_delivery_rows(bigint,text,timestamptz)','1f65e9ea3bde67b131f38650f39cb322')
  ) v(signature,digest) loop
    if md5(pg_get_functiondef(to_regprocedure(a.signature))) is distinct from a.digest then
      raise exception 'Unexpected function revision: %',a.signature;
    end if;
  end loop;
end $check$;
do $post$
declare x regprocedure; who text; h record;
begin
  if not exists(select from pg_class where oid='lead_routing.mahmuda_legacy_inquiry'::regclass and relrowsecurity) then raise exception 'Missing RLS'; end if;
  for h in select * from (values
    ('lead_routing.mahmuda_legacy_enabled()','36788f88936cdaeac7d5e519c67d3b33'),
    ('lead_routing.mahmuda_legacy_origin(bigint)','be2bb9da35892350d55251d9655ee347'),
    ('lead_routing.mahmuda_legacy_route(bigint)','5c68cd319a07a6e81b57279423a29230'),
    ('lead_routing.mahmuda_legacy_preference(text)','f417d25e1666a6d9537fdeadc35e2920'),
    ('lead_routing.mahmuda_legacy_prior_stop(text,text,text)','edcb625b3ceb84d56d59af700c5b021e'),
    ('lead_routing.mahmuda_legacy_inbound(text,text,text,text,timestamptz,jsonb,boolean)','014dbd2be066d1ac0ea61779ae444828')
  ) v(signature,digest) loop
    if not exists(select from pg_proc p where p.oid=to_regprocedure(h.signature) and not p.prosecdef and md5(p.prosrc)=h.digest) then
      raise exception 'Unexpected private function revision: %',h.signature;
    end if;
  end loop;
  if lead_routing.mahmuda_legacy_enabled() is not true then raise exception 'New Inquiry routing is suspended'; end if;
  foreach who in array array['anon','authenticated','service_role'] loop
    if has_table_privilege(who,'lead_routing.mahmuda_legacy_inquiry','SELECT,INSERT,UPDATE,DELETE')
      then raise exception 'Unexpected private routing table grant: %',who; end if;
    for x in select p.oid::regprocedure from pg_proc p where p.pronamespace='lead_routing'::regnamespace and p.proname like 'mahmuda_legacy_%' loop
      if has_function_privilege(who,x,'EXECUTE') then raise exception 'Unexpected private function grant: %, %',who,x; end if;
    end loop;
  end loop;
end $post$;
commit;

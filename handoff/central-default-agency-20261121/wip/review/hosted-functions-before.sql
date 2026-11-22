-- public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)
CREATE OR REPLACE FUNCTION public.app_marketplace_whatsapp(p_account text, p_event text, p_recipient text, p_at timestamp with time zone, p_content jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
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
end $function$


-- lead_routing.assign_pending(bigint,text)
CREATE OR REPLACE FUNCTION lead_routing.assign_pending(p_id bigint, p_account text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare context marketplace_inquiry%rowtype; inquiry conversation%rowtype; previous integer; picked record; reason text;
begin
  select * into context from marketplace_inquiry where conversation=p_id;
  if not found then perform lead_routing.assign_campaign_pending(p_id,p_account); return; end if;
  perform 1 from lead_routing.cursor where account=p_account for update;
  if not found then raise exception 'Routing cursor unavailable'; end if;
  select * into strict inquiry from conversation where id=p_id and account=p_account and closed_at is null for update;
  if inquiry.staff is not null or inquiry.kind<>'inquiry' then return; end if;
  perform lead_routing.refresh_marketplace_directory(false);
  if exists (select from ingress_control where account=p_account and not allocation_paused) then
    select a.position into previous from lead_routing.cursor cur join agency a on a.id=cur.last_agency where cur.account=p_account;
    select a.id as agency,s.id as staff into picked from agency a
      join staff s on s.agency=a.id left join staff prior on (prior.agency,prior.id)=(a.id,a.last_staff)
      where a.approved and a.receiving and a.connection_verified_until>now()
        and (inquiry.preferred_agency is null or a.id=inquiry.preferred_agency)
        and exists (select from public_offers offer where offer.agency=a.id and (context.service is null or offer.id=context.service)
          and ((offer.country=context.country and offer.work=context.work) or
           (inquiry.campaign='marketplace-human' and context.channel in ('website','whatsapp')
            and a.id in ('alislah','thawabet','srp','mahmuda','ayman')
            and exists(select from lead_routing.audit mark where mark.conversation=p_id and mark.decision='customer_requested_human_routing')
            and exists(select from lead_routing.marketplace_service topic where topic.id=offer.id and topic.opportunity_type='information')
            and (context.country is null or offer.country=context.country)
            and (context.work is null or offer.work=context.work))))
        and s.staff_role='Staff' and s.active and not s.suspended and not s.on_leave and s.available and s.effective_ads and s.lead_permission
        and s.membership_verified_until>now() and (s.duty_until>now() or
          (s.central_directory_member and s.availability_source='live_crm' and a.id in ('alislah','srp','thawabet','mahmuda','ayman')))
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
end $function$


-- lead_routing.marketplace_operating_threads(text,bigint)
CREATE OR REPLACE FUNCTION lead_routing.marketplace_operating_threads(p_agency text, p_id bigint)
 RETURNS TABLE(id bigint, agency text, staff text, version bigint, channel text, created_at timestamp with time zone, closed_at timestamp with time zone, kind text, pending_reason text, peer_key text, account text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
 select c.id,coalesce(c.agency,c.preferred_agency,i.requested_agency),c.staff,c.version,i.channel,
 i.created_at,c.closed_at,c.kind,c.pending_reason,c.peer_key,c.account
 from conversation c join marketplace_inquiry i on i.conversation=c.id
 where c.account='1316430438228100' and (p_id is null or p_id=c.id)
 and (p_agency is null or p_agency=coalesce(c.agency,c.preferred_agency,i.requested_agency))
 and (i.channel='website' or (i.channel='whatsapp' and exists(select from peer_lane l
   where (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central'))))
$function$


-- public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)
CREATE OR REPLACE FUNCTION public.app_marketplace_wa_dispatch(p_account text, p_event text, p_recipient text, p_at timestamp with time zone, p_content jsonb, p_proof text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare requested text; existing text; history text; peer text; choice text; saved boolean; held jsonb; original_peer text;
begin
 if p_account is distinct from '1316430438228100' or p_recipient is null or p_recipient !~ '^[0-9]{5,30}$' or coalesce(length(p_event),0) not between 1 and 500
   or p_at is null or jsonb_typeof(p_content) is distinct from 'object' or (p_proof is not null and p_proof !~ '^(|[a-f0-9]{64})$') then raise exception 'Invalid bound ingress' using errcode='22023';end if;
 select new_peer_lane into strict requested from ingress_control where account=p_account for share;
 peer:=encode(sha256(convert_to(p_recipient,'UTF8')),'hex');
 -- Concurrent deliveries for one peer must choose the same lane before either legacy or central processing begins.
 perform pg_advisory_xact_lock(hashtextextended(p_account||':'||peer,1));
 select envelope into held from marketplace_identity_hold where (business,account,provider_event,kind)=('1388377416316756',p_account,p_event,'message');
 if found then
  if held->>'reason' in ('historical_identity_review','mahmuda_reference_review') and held is distinct from jsonb_build_object('reason',held->>'reason','peer_key',peer,'at',p_at,'content',p_content) then
   raise exception 'Held provider identity changed' using errcode='23505'; end if;
  return 'central';
 end if;
 select lane into existing from peer_lane where (account,peer_key,recipient)=(p_account,peer,p_recipient);
 if existing is null and requested='central' then
   history:=marketplace_historical_wa(p_account,p_recipient);
   if history='review' then
    saved:=public.app_marketplace_identity_hold('1388377416316756',p_account,p_event,'message',jsonb_build_object('reason','historical_identity_review','peer_key',peer,'at',p_at,'content',p_content));
    if saved is not true then raise exception 'Review queue unavailable'; end if;return 'central';
   end if;
 end if;
 choice:=coalesce(existing,case when history='legacy' then 'legacy' else requested end);
 insert into peer_lane values(p_account,peer,p_recipient,choice) on conflict do nothing;
 select lane into strict choice from peer_lane where (account,peer_key,recipient)=(p_account,peer,p_recipient);
 -- A one-time proof never falls back into a legacy chat transcript.
 if p_proof is not null then perform public.app_marketplace_connect_whatsapp(p_account,p_event,p_recipient,p_at,p_proof);return 'central'; end if;
 if choice='legacy' then
  if exists(select from marketplace_contact_event where account=p_account and event_id=p_event) then raise exception 'Conflicting contact event' using errcode='23505';end if;
  if lead_routing.mahmuda_legacy_inbound(p_account,p_event,peer,p_recipient,p_at,p_content,requested='central') then return 'central'; end if;
  insert into ingress_identity values(p_account,p_event,peer) on conflict do nothing;
  select peer_key into strict original_peer from ingress_identity where account=p_account and provider_event=p_event;
  if original_peer<>peer then raise exception 'Conflicting provider identity' using errcode='23505';end if;
  return 'legacy';
 end if;
 return lead_routing.apply_or_hold_wa_message(p_account,p_event,p_recipient,p_at,p_content);
end $function$


-- lead_routing.apply_or_hold_wa_message(text,text,text,timestamptz,jsonb)
CREATE OR REPLACE FUNCTION lead_routing.apply_or_hold_wa_message(p_account text, p_event text, p_recipient text, p_at timestamp with time zone, p_content jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare
 words text:=btrim(regexp_replace(lower(p_content->>'text'),'[[:space:]।.!?]+',' ','g'));
 a jsonb; key_id bytea; signature bytea; stored bytea; code text;
begin
 if p_account is distinct from '1316430438228100' or p_event ~ '^(web|fb):'
    or p_content->>'type' in ('contact_request','reaction') or p_content->>'text' ~* 'PL-CONNECT'
    or words in ('stop','unsubscribe','বন্ধ','বন্ধ করুন','মেসেজ বন্ধ করুন','মেসেজ দেবেন না','মেসেজ দিবেন না',
      'আমাকে মেসেজ দেবেন না','আমাকে মেসেজ দিবেন না','please stop','stop messaging me','please stop messaging me',
      'stop sending me messages','please stop sending me messages','do not message me','do not contact me',
      'please do not contact me','please unsubscribe me','start','subscribe','আবার চালু','আবার চালু করুন',
      'stop sending messages','please stop sending messages','যোগাযোগ বন্ধ করুন','আমাকে আর মেসেজ পাঠাবেন না',
      'আর মেসেজ পাঠাবেন না','আর বার্তা পাঠাবেন না') then
   return public.app_marketplace_whatsapp(p_account,p_event,p_recipient,p_at,p_content);
 end if;
 a:=jsonb_build_object('p_account',p_account,'p_event',p_event,'p_recipient',p_recipient,
   'p_at',to_char(p_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'p_content',p_content);
 key_id:=sha256(convert_to(jsonb_build_array('whatsapp',p_account,'message',p_event)::text,'UTF8'));
 signature:=sha256(convert_to(a::text,'UTF8'));
 select fingerprint into stored from marketplace_signed_event where event_key=key_id;
 if not found then
   begin
     return public.app_marketplace_whatsapp(p_account,p_event,p_recipient,p_at,p_content);
   exception when serialization_failure or deadlock_detected or lock_not_available or raise_exception
     or insufficient_resources or object_not_in_prerequisite_state then
     get stacked diagnostics code=returned_sqlstate;
   end;
   -- A paused or unverified channel must still fail closed to the provider.
   perform require_marketplace_writes();
   if coalesce(length(p_content->>'text'),0) not between 1 and 4000 or octet_length(p_content::text)>16384
      or p_at<>date_trunc('milliseconds',p_at) or p_at>clock_timestamp()+interval '5 minutes'
      or not exists(select from ai_private.channels where channel='whatsapp' and account_id=p_account and enabled
        and verified_at is not null and webhook_verified_at is not null for share) then
     raise exception 'Central ingress unavailable' using errcode='55000';
   end if;
   insert into marketplace_signed_event(event_key,fingerprint,channel,kind,args,attempts,total_attempts,next_at,diagnostic)
   values(key_id,signature,'whatsapp','message',a,1,1,clock_timestamp()+interval '1 minute','DB_'||code)
   on conflict do nothing;
   select fingerprint into strict stored from marketplace_signed_event where event_key=key_id;
 end if;
 if stored<>signature then
   -- Retain the original, quarantine a conflicting identifier, and never route the replacement.
   update marketplace_signed_event set conflict_at=coalesce(conflict_at,clock_timestamp()),
     failed_at=case when result is null then coalesce(failed_at,clock_timestamp()) else failed_at end,next_at=null
     where event_key=key_id;
 end if;
 return 'central';
end $function$


-- lead_routing.process_due_wa_messages()
CREATE OR REPLACE FUNCTION lead_routing.process_due_wa_messages()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare item marketplace_signed_event%rowtype; a jsonb; outcome text; code text; handled integer:=0;
begin
 if not exists(select from marketplace_write_control where singleton and enabled for share)
    or not exists(select from ai_private.channels where channel='whatsapp' and account_id='1316430438228100'
      and enabled and verified_at is not null and webhook_verified_at is not null for share) then return 0; end if;
 for item in select * from marketplace_signed_event where channel='whatsapp' and kind='message'
     and next_at<=clock_timestamp() and conflict_at is null and args->>'p_account'='1316430438228100'
     order by next_at,event_key limit 32 for update skip locked loop
   a:=item.args; outcome:=null; code:=null;
   -- Avoid reversing the native dispatcher's peer-then-cursor order.
   if not pg_try_advisory_xact_lock(hashtextextended((a->>'p_account')||':'||
       encode(sha256(convert_to(a->>'p_recipient','UTF8')),'hex'),1)) then continue; end if;
   if not wa_message_replay_allowed(a) then
     update marketplace_signed_event set next_at=null,failed_at=clock_timestamp(),diagnostic='WA_CONTEXT_CHANGED'
       where event_key=item.event_key;
   else
     begin
       outcome:=public.app_marketplace_whatsapp(a->>'p_account',a->>'p_event',a->>'p_recipient',(a->>'p_at')::timestamptz,a->'p_content');
       if outcome is distinct from 'central' then raise exception 'Unresolved WhatsApp lane' using errcode='55000'; end if;
     exception when others then
       get stacked diagnostics code=returned_sqlstate; outcome:=null;
     end;
     if outcome='central' then
       update marketplace_signed_event set result='central',args=null,next_at=null,diagnostic=null,
         attempts=attempts+1,total_attempts=total_attempts+1 where event_key=item.event_key;
     else
       update marketplace_signed_event set attempts=attempts+1,total_attempts=total_attempts+1,diagnostic='DB_'||code,
         failed_at=case when attempts>=4 then clock_timestamp() end,
         next_at=case attempts when 0 then clock_timestamp()+interval '1 minute' when 1 then clock_timestamp()+interval '5 minutes'
           when 2 then clock_timestamp()+interval '15 minutes' when 3 then clock_timestamp()+interval '1 hour' end
       where event_key=item.event_key;
     end if;
   end if;
   handled:=handled+1;
 end loop;
 return handled;
end $function$


-- lead_routing.persist_message(text,text,text,timestamptz,jsonb)
CREATE OR REPLACE FUNCTION lead_routing.persist_message(p_account text, p_event text, p_peer text, p_at timestamp with time zone, p_content jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare
  existing message%rowtype; old_peer text; cid bigint; quoted bigint; choice intake_choice%rowtype;
  ctx jsonb:=p_content->'routing'; reference text:=ctx->>'replyTo'; source_id text:=coalesce(ctx->>'source','');
  typed_id text; ik text; reason text:='inquiry_context_required'; known boolean:=false;
begin
  if p_account is distinct from '1316430438228100' or coalesce(length(p_event),0) not between 1 and 500
    or nullif(p_peer,'') is null or p_at is null or jsonb_typeof(p_content) is distinct from 'object'
    or jsonb_typeof(p_content->'text') is distinct from 'string' or length(p_content->>'text') not between 1 and 4000
    or octet_length(p_content::text)>16384 then raise exception 'Invalid normalized message'; end if;
  insert into lead_routing.cursor(account) values(p_account) on conflict do nothing;
  perform 1 from lead_routing.cursor where account=p_account for update;
  select c.id,c.peer_key into cid,old_peer from event e join conversation c on c.id=e.conversation
    where e.account=p_account and e.provider_event=p_event;
  if found then
    select * into strict existing from message where account=p_account and provider_event=p_event;
    if old_peer<>p_peer or existing.occurred_at<>p_at or
      (existing.content is distinct from p_content and not
       (not existing.content ? 'routing' and existing.content=p_content-'routing' and
        exists(select from conversation c where c.id=cid and c.kind='legacy')))
      then raise exception 'Conflicting provider event'; end if;
    return cid;
  end if;
  if coalesce(ctx->>'uncertain','false')='false' then
    if p_content->>'type'='text' then
      select * into choice from intake_choice where enabled and ad_id=source_id
        and md5(customer_text)=md5(p_content->>'text') and customer_text=p_content->>'text';
      known:=found;
    end if;
    if known then
      -- A stable campaign/topic/preference identifies the same open inquiry on a retry or follow-up.
      -- An ad click is attribution, not customer consent to open or transfer a lead.
      ik:=encode(sha256(convert_to(jsonb_build_array(choice.campaign,choice.topic,choice.preferred_agency)::text,'UTF8')),'hex');
    end if;
    -- The sender can also explicitly start their text with the Inquiry reference shown in replies.
    -- Never use a free-form occurrence of a number or a typed reference from a different peer.
    if p_content->>'type'='text' then
      typed_id := substring(p_content->>'text' from '^Inquiry #([1-9][0-9]{0,17})(?:[[:space:]]|$)');
    end if;
    if known and choice.consent_only then
      reason:='customer_consent_review_required';
    elsif reference is not null then
      select case when count(*)=1 then min(c.id) end into quoted from conversation c where c.account=p_account and c.peer_key=p_peer
        and c.closed_at is null and c.kind<>'clarification'
        and (exists(select from event e where e.account=p_account and e.provider_event=reference and e.conversation=c.id)
          or exists(select from send_attempt r where r.conversation=c.id and r.provider_id=reference))
        and (not known or (c.preferred_agency is not distinct from choice.preferred_agency and (c.inquiry_key=ik or exists(
          select from inquiry_alias x where (x.account,x.peer_key,x.conversation,x.inquiry_key)=(p_account,p_peer,c.id,ik)))));
      if quoted is not null and (typed_id is null or quoted::text=typed_id) and (source_id='' or known) and (known or p_content->>'text' !~* '(PROBASH LINK|Preferred agency:|পছন্দের এজেন্সি:)') then cid:=quoted; else reason:='unconfirmed_reply_context'; end if;
    elsif typed_id is not null and source_id='' and not known then
      select c.id into cid from conversation c where c.id=typed_id::bigint and c.account=p_account
        and c.peer_key=p_peer and c.kind='inquiry' and c.closed_at is null;
      if cid is null then reason:='unconfirmed_inquiry_reference'; end if;
    elsif known then
      select c.id into cid from conversation c where c.account=p_account and c.peer_key=p_peer and c.kind='inquiry'
        and c.closed_at is null and c.preferred_agency is not distinct from choice.preferred_agency
        and (c.inquiry_key=ik or exists(select from inquiry_alias x
          where (x.account,x.peer_key,x.conversation,x.inquiry_key)=(p_account,p_peer,c.id,ik)));
      if cid is null and exists(select from conversation c where c.account=p_account and c.peer_key=p_peer
          and c.closed_at is null and c.kind='inquiry' and c.topic=choice.topic) then
        reason:='confirm_new_inquiry_or_change_of_preference';
      elsif cid is null then
        insert into conversation(account,peer_key,kind,inquiry_key,campaign,topic,preferred_agency,origin_event)
          values(p_account,p_peer,'inquiry',ik,choice.campaign,choice.topic,choice.preferred_agency,p_event) returning id into cid;
        perform lead_routing.assign_pending(cid,p_account);
      end if;
    elsif source_id<>'' then reason:='unconfirmed_campaign_or_preference';
    end if;
  end if;
  if cid is null then
    insert into conversation(account,peer_key,kind,pending_reason,origin_event)
      values(p_account,p_peer,'clarification',reason,p_event) returning id into cid;
    insert into audit(conversation,version,decision,actor) values(cid,0,reason,current_user);
  end if;
  insert into event(account,provider_event,conversation) values(p_account,p_event,cid);
  insert into message(account,provider_event,occurred_at,content) values(p_account,p_event,p_at,p_content);
  return cid;
end $function$


-- lead_routing.marketplace_open_request(text,text,text,text,text,text,text,boolean)
CREATE OR REPLACE FUNCTION lead_routing.marketplace_open_request(p_channel text, p_peer text, p_event text, p_country text, p_work text, p_service text, p_agency text, p_new_inquiry boolean)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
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
end $function$


-- lead_routing.marketplace_open(text,text,text,text,text,text,text)
CREATE OR REPLACE FUNCTION lead_routing.marketplace_open(p_channel text, p_peer text, p_event text, p_country text, p_work text, p_service text, p_agency text)
 RETURNS bigint
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select lead_routing.marketplace_open_request(p_channel,p_peer,p_event,p_country,p_work,p_service,p_agency,false)
$function$


-- lead_routing.marketplace_save(bigint,text,timestamptz,jsonb)
CREATE OR REPLACE FUNCTION lead_routing.marketplace_save(p_id bigint, p_event text, p_at timestamp with time zone, p_content jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare acct constant text:='1316430438228100';
begin
  insert into event(account,provider_event,conversation) values(acct,p_event,p_id);
  -- Review evidence must stay pending. Central-only events never mature for the split projection worker.
  insert into message(account,provider_event,occurred_at,content,status,next_attempt)
    select acct,p_event,p_at,p_content,case when c.kind='clarification' then 'pending' else 'applied' end,'infinity'
    from conversation c where c.id=p_id;
end $function$


-- lead_routing.marketplace_complete_context(bigint,text,text,text,text)
CREATE OR REPLACE FUNCTION lead_routing.marketplace_complete_context(p_id bigint, p_country text, p_work text, p_service text, p_agency text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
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
end $function$


-- lead_routing.marketplace_stage_triage()
CREATE OR REPLACE FUNCTION lead_routing.marketplace_stage_triage()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare thread record; kind text; scripted text; human boolean; contact boolean;
begin
 if not exists(select from marketplace_agent_control where singleton and enabled) then return new; end if;
 select c.*,i.channel into thread from event e join conversation c on c.id=e.conversation join marketplace_inquiry i on i.conversation=c.id
 where e.account=new.account and e.provider_event=new.provider_event;
 if not found or (thread.channel='website' and new.provider_event not like 'web:%') or (thread.channel='messenger' and new.provider_event not like 'fb:%') then return new; end if;
 contact:=thread.channel='messenger' and new.content->>'type'='text' and new.content->>'text'='CONNECT WHATSAPP' and not new.content ? 'contextual';
 if thread.closed_at is not null or new.occurred_at<clock_timestamp()-interval '24 hours'
  or exists(select from marketplace_consent where account=thread.account and peer_key=thread.peer_key and opted_out)
  or (not contact and (exists(select from marketplace_staff_reply where conversation=thread.id)
  or exists(select from marketplace_triage where conversation=thread.id and disposition='handover'))) then return new; end if;
 human:=new.content->>'type'<>'text' or (new.content->>'text') ~* '(\m(human|operator|representative|agent|complaint|staff)\M|মানুষের (সঙ্গে|সাথে)|কর্মকর্তা|স্টাফ|প্রতিনিধি|অভিযোগ|এজেন্টের)';
 if contact then kind:='acknowledged'; scripted:='আপনার নির্দিষ্ট ইনকোয়ারির জন্য WhatsApp সংযোগের অনুরোধ পেয়েছি।';
 elsif human then kind:='handover'; scripted:='আপনার অনুরোধটি মানব সহায়তার জন্য রাখা হয়েছে।';
 elsif thread.kind='clarification' then kind:='clarification'; scripted:='PROBASH LINK-এ স্বাগতম। আপনি কোন দেশে কী ধরনের কাজ খুঁজছেন? কোনো নির্দিষ্ট এজেন্সি পছন্দ থাকলে তার নামও জানান।';
 elsif exists(select from marketplace_triage where conversation=thread.id) then return new;
 else kind:='acknowledged'; scripted:=case when thread.staff is null then 'আপনার ইনকোয়ারি পেয়েছি। দায়িত্বপ্রাপ্ত স্টাফ নির্ধারণের অপেক্ষায় আছে।' else 'আপনার ইনকোয়ারি দায়িত্বপ্রাপ্ত এজেন্সি ও স্টাফের কাছে পৌঁছেছে। এই কথোপকথনেই প্রশ্ন করতে পারেন।' end; end if;
 insert into marketplace_triage(conversation,provider_event,disposition,reply,state) values(thread.id,new.provider_event,kind,scripted,
  case when thread.channel='website' and kind<>'clarification' then 'published' else 'queued' end);
 return new;
end $function$


-- lead_routing.marketplace_localize_initial_reply()
CREATE OR REPLACE FUNCTION lead_routing.marketplace_localize_initial_reply()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare source text; channel_id text; owner_staff text;
begin
 select m.content->>'text',i.channel,c.staff into source,channel_id,owner_staff
 from event e join message m using(account,provider_event) join marketplace_inquiry i using(conversation)
 join conversation c on c.id=i.conversation
 where c.id=new.conversation and e.provider_event=new.provider_event and c.account='1316430438228100';
 if channel_id not in ('website','whatsapp') or source is null then return new; end if;
 if source ~* '(\m(salary|wages?|fees?|costs?|prices?|visas?|guarantee[[:alpha:]]*|vacanc(y|ies)|hiring|licen[cs][[:alpha:]]*|approvals?|timelines?|processing time|how (long|soon|much))\M|বেতন|মজুরি|খরচ|টাকা|ভিসা|লাইসেন্স|শূন্যপদ|কত[[:space:]]*(দিন|মাস|সময়|সময়))' then
   new.disposition:='handover';
 end if;
 if new.disposition='handover' then
   new.reply:=case when source ~ '[ঀ-৿]' then 'আমি এই তথ্য নিশ্চিত করতে পারছি না। আপনার অনুরোধটি স্টাফের পর্যালোচনার জন্য রাখা হয়েছে।'
     else 'I cannot confirm those details. Your request has been recorded for staff review.' end;
 elsif source !~ '[ঀ-৿]' then
   new.reply:=case when new.disposition='clarification' then 'Which country and type of work interest you? You can also name a preferred agency.'
     when owner_staff is null then 'Your inquiry has been recorded and is waiting for an eligible staff member.'
     else 'Your inquiry has been assigned to staff. You can ask further questions here.' end;
 end if;
 return new;
end $function$


-- lead_routing.marketplace_route_new_handover()
CREATE OR REPLACE FUNCTION lead_routing.marketplace_route_new_handover()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare c conversation%rowtype; i marketplace_inquiry%rowtype; raw text; words text; names text[]; chosen text;
 countries text[]; kinds text[]; requested_country text; requested_work text; prior marketplace_triage%rowtype;
 prior_words text; prior_names text[]; source_at timestamptz;
begin
 if tg_op='UPDATE' and old.disposition='handover' then return null; end if;
 select * into i from marketplace_inquiry where conversation=new.conversation and channel in ('website','whatsapp');
 if not found then return null; end if;
 perform from lead_routing.cursor where account='1316430438228100' for update;
 select * into c from conversation where id=new.conversation and account='1316430438228100' and closed_at is null and staff is null for update;
 if not found or c.kind<>'clarification' or c.pending_reason is distinct from 'inquiry_context_required'
   or not exists(select from marketplace_write_control where singleton and enabled)
   or exists(select from marketplace_consent x where (x.account,x.peer_key)=(c.account,c.peer_key) and x.opted_out)
   or exists(select from marketplace_staff_reply where conversation=c.id)
   or exists(select from official_whatsapp_takeover where conversation=c.id)
   or exists(select from marketplace_triage t where t.conversation=c.id and t.id<>new.id and t.disposition='handover')
   or (i.channel='whatsapp' and not exists(select from peer_lane l where (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central'))) then return null; end if;
 select m.content->>'text',m.occurred_at into raw,source_at from event e join message m using(account,provider_event)
  where e.conversation=c.id and (e.account,e.provider_event)=(c.account,new.provider_event) and m.content->>'type'='text';
 if raw is null or btrim(raw) ~* '^(PL-|CONNECT WHATSAPP$|STOP$|START$)' then return null; end if;
 words:=marketplace_handoff_words(raw);
 names:=marketplace_handoff_agencies(raw);
 select * into prior from marketplace_triage t where t.conversation=c.id and t.id<>new.id and t.created_at<=new.created_at
   and (t.intake_country is not null or t.intake_work is not null or t.intake_agency is not null) order by t.created_at desc,t.id desc limit 1;
 -- Two messages can arrive before the worker ever leases the first one. Recover the customer's
 -- most recent agency reference from this same thread, including ambiguous or unlisted names.
 select m.content->>'text',a.ids into prior_words,prior_names from event e join message m using(account,provider_event)
 cross join lateral (select marketplace_handoff_agencies(m.content->>'text') ids) a
 where e.conversation=c.id and (e.account,m.content->>'type')=(c.account,'text') and e.provider_event<>new.provider_event
   and m.occurred_at<=source_at and (cardinality(a.ids)>0 or m.content->>'text' ~* '(\m(agency|international)\M|এজেন্সি|ইন্টারন্যাশনাল)')
 order by m.occurred_at desc,m.provider_event desc limit 1;
 if cardinality(prior_names)>1 or (prior_names[1] is not null and names[1] is not null and prior_names[1]<>names[1])
   or (prior_names[1] is not null and i.requested_agency is not null and prior_names[1]<>i.requested_agency)
   or (prior.intake_agency is not null and names[1] is not null and prior.intake_agency<>names[1])
   or (names is null and prior_words is not null and (
       (prior_names is null and prior_words !~* '(\m(any agency|no preference)\M|যেকোনো এজেন্সি|যেকোন এজেন্সি)')
       or prior_words ~* '(\m(not|except|instead|either|versus|switch|change)\M|don.t want|চাই না|বাদে|বদল|পরিবর্তন|অন্য এজেন্সি|নয়|নয়)'))
 then return null; end if;
 -- Preserve unclear, conflicting and withdrawn preferences for customer confirmation.
 if cardinality(names)>1 or (names[1] is not null and i.requested_agency is not null and names[1]<>i.requested_agency)
   or (names[1] is not null and new.intake_agency is not null and names[1]<>new.intake_agency)
   or raw ~* '(\m(not|except|instead|either|versus|switch|change)\M|don.t want|চাই না|বাদে|বদল|পরিবর্তন|অন্য এজেন্সি|নয়|নয়)'
   or (names is null and i.requested_agency is null and new.intake_agency is null and prior.intake_agency is null and prior_names is null
       and raw ~* '(\m(agency|international)\M|এজেন্সি|ইন্টারন্যাশনাল)'
       and raw !~* '(\m(any agency|no preference)\M|যেকোনো এজেন্সি|যেকোন এজেন্সি)') then return null; end if;
 chosen:=coalesce(i.requested_agency,new.intake_agency,prior.intake_agency,names[1],prior_names[1]);
 if chosen is not null and not exists(select from marketplace_profile p where p.agency=chosen and p.published) then return null; end if;
 select array_agg(distinct s.country) filter(where position(marketplace_handoff_words(s.country) in words)>0 or
         (s.country='malaysia' and raw ~ 'মাল[য়য়]+েশি') or (s.country='saudi-arabia' and raw ~* '(\m(saudi|ksa)\M|সৌদি)')
         or (s.country='qatar' and raw ~ 'কাতার') or (s.country='uae' and raw ~ 'আমিরাত|দুবাই')),
        array_agg(distinct s.work) filter(where position(marketplace_handoff_words(s.work) in words)>0 or
         position(marketplace_handoff_words(s.title_en) in words)>0 or position(marketplace_handoff_words(s.title_bn) in words)>0 or
         (s.work like '%-worker' and position(marketplace_handoff_words(regexp_replace(s.work,'-worker$','')) in words)>0)
         or (s.work='factory-worker' and raw ~ 'কারখানা|ফ্যাক্টরি'))
 into countries,kinds from public_offers s;
 if cardinality(countries)>1 or cardinality(kinds)>1 then return null; end if;
 requested_country:=coalesce(i.country,new.intake_country,prior.intake_country,countries[1]);
 requested_work:=coalesce(i.work,new.intake_work,prior.intake_work,kinds[1]);
 if (countries[1] is not null and countries[1]<>requested_country) or (kinds[1] is not null and kinds[1]<>requested_work) then return null; end if;
 update marketplace_inquiry set requested_agency=chosen,country=requested_country,work=requested_work where conversation=c.id;
 update conversation set kind='inquiry',campaign='marketplace-human',topic='Customer requested staff assistance',
    inquiry_key=encode(sha256(convert_to('human:'||c.id::text,'UTF8')),'hex'),preferred_agency=chosen,pending_reason='human_context_review_required'
 where id=c.id;
 update message m set status='applied',next_attempt='infinity' from event e where e.conversation=c.id
   and (m.account,m.provider_event)=(e.account,e.provider_event) and m.status='pending' and m.next_attempt='infinity';
 insert into audit(conversation,version,decision,actor) values(c.id,c.version,'customer_requested_human_routing','marketplace_intake');
 perform assign_pending(c.id,c.account);
 return null;
end $function$


-- lead_routing.marketplace_handoff_agencies(text)
CREATE OR REPLACE FUNCTION lead_routing.marketplace_handoff_agencies(raw text)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
 select array_agg(distinct a.id order by a.id) from (values
   ('alislah',array['al islah','আল ইসলাহ','rl 1628']),
   ('thawabet',array['thawabet','থাওয়াবেত','থাওয়াবেত','থাওয়াবেট','rl 1439']),
   ('srp',array['srp','এসআরপি','এস আর পি','rl 33']),
   ('mahmuda',array['mahmuda','mahmuda global','মাহমুদা','মাহমুদা গ্লোবাল']),
   ('ayman',array['fly ayman','ফ্লাই আয়মান','ফ্লাই আইমান'])) a(id,aliases)
 cross join lateral unnest(a.aliases) term
 where position(marketplace_handoff_words(term) in lead_routing.marketplace_handoff_words(raw))>0;
$function$


-- lead_routing.marketplace_handoff_words(text)
CREATE OR REPLACE FUNCTION lead_routing.marketplace_handoff_words(raw text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO 'pg_catalog'
AS $function$
 select ' '||btrim(regexp_replace(lower(normalize(raw,NFKC)),'[^a-z0-9ঀ-৿]+',' ','g'))||' '
$function$


-- lead_routing.journal_owner()
CREATE OR REPLACE FUNCTION lead_routing.journal_owner()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if row(new.agency,new.staff) is not distinct from row(old.agency,old.staff) then return new; end if;
  if old.staff is not null then raise exception 'Assigned ownership is permanent'; end if;
  new.version := old.version+1;
  insert into lead_routing.audit(conversation,version,agency,staff,decision,actor)
    values(new.id,new.version,new.agency,new.staff,'assign',current_user);
  insert into lead_routing.outbox values(new.id,new.version,new.agency,new.staff,null);
  return new;
end $function$


-- lead_routing.notify_communication_inbox()
CREATE OR REPLACE FUNCTION lead_routing.notify_communication_inbox()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a text; s text;
begin
 if tg_table_name='message' then
   select c.agency,c.staff into a,s from lead_routing.event e join lead_routing.conversation c on c.id=e.conversation
     where (e.account,e.provider_event)=(new.account,new.provider_event);
 elsif tg_table_name='audit' then a:=new.agency; s:=new.staff;
 else select c.agency,c.staff into a,s from lead_routing.conversation c where c.id=new.conversation;
 end if;
 if a is not null and s is not null then
   insert into public.communication_inbox_revision(agency,staff) values(a,s)
   on conflict(agency,staff) do update set revision=communication_inbox_revision.revision+1;
 end if;
 return new;
end $function$


-- lead_routing.official_whatsapp_preference()
CREATE OR REPLACE FUNCTION lead_routing.official_whatsapp_preference()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare peer text; command text; stop boolean;
begin
 command:=lower(btrim(regexp_replace(regexp_replace(new.content->>'text','[[:space:]]+',' ','g'),'[[:space:].!?।]+$','','g')));
 if command in ('stop','unsubscribe','বন্ধ','বন্ধ করুন','মেসেজ বন্ধ করুন','মেসেজ দেবেন না','মেসেজ দিবেন না','আমাকে মেসেজ দেবেন না','আমাকে মেসেজ দিবেন না',
   'please stop','stop messaging me','please stop messaging me','stop sending me messages','please stop sending me messages',
   'do not message me','do not contact me','please do not contact me','please unsubscribe me') then stop:=true;
 elsif lower(btrim(new.content->>'text')) in ('start','subscribe','আবার চালু') then stop:=false;
 else return new; end if;
 select e.peer_key into peer from ingress_identity e join peer_lane l using(account,peer_key)
 where e.account=new.account and e.provider_event=new.provider_event and l.lane='central';
 if peer is null then return new; end if;
 insert into official_whatsapp_preference_event(account,provider_event,peer_key,opted_out,occurred_at)
 values(new.account,new.provider_event,peer,stop,new.occurred_at) on conflict do nothing;
 insert into marketplace_consent(account,peer_key,opted_out,occurred_at,event_id)
 values(new.account,peer,stop,new.occurred_at,new.provider_event)
 on conflict(account,peer_key) do update set opted_out=excluded.opted_out,occurred_at=excluded.occurred_at,event_id=excluded.event_id
 where marketplace_consent.occurred_at<excluded.occurred_at or (marketplace_consent.occurred_at=excluded.occurred_at and excluded.opted_out);
 return new;
end $function$


-- lead_routing.mahmuda_legacy_preference(text)
CREATE OR REPLACE FUNCTION lead_routing.mahmuda_legacy_preference(p_text text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO 'pg_catalog'
AS $function$
  select case
    when lower(btrim(regexp_replace(regexp_replace(p_text,'[[:space:]]+',' ','g'),'[[:space:].!?।]+$','','g'))) in
      ('stop','unsubscribe','বন্ধ','বন্ধ করুন','মেসেজ বন্ধ করুন','মেসেজ দেবেন না','মেসেজ দিবেন না',
       'আমাকে মেসেজ দেবেন না','আমাকে মেসেজ দিবেন না','please stop','stop messaging me','please stop messaging me',
       'stop sending me messages','please stop sending me messages','do not message me','do not contact me',
       'please do not contact me','please unsubscribe me') then true
    when lower(btrim(p_text)) in ('start','subscribe','আবার চালু') then false end
$function$


-- lead_routing.mahmuda_legacy_inbound(text,text,text,text,timestamptz,jsonb,boolean)
CREATE OR REPLACE FUNCTION lead_routing.mahmuda_legacy_inbound(p_account text, p_event text, p_peer text, p_recipient text, p_at timestamp with time zone, p_content jsonb, p_allow_new boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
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
end $function$


-- lead_routing.current_staff_can_receive(text,text,uuid)
CREATE OR REPLACE FUNCTION lead_routing.current_staff_can_receive(p_agency text, p_staff text, p_subject uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE eligible boolean;
BEGIN
  IF EXISTS (
    SELECT FROM lead_routing.staff s WHERE s.agency = p_agency AND s.id = p_staff
      AND s.allocation_policy_until <= statement_timestamp()
  ) OR NOT EXISTS (
    SELECT FROM auth.users u WHERE u.id = p_subject AND u.confirmed_at IS NOT NULL
      AND u.deleted_at IS NULL AND u.is_anonymous IS FALSE
      AND (u.banned_until IS NULL OR u.banned_until <= statement_timestamp())
  ) OR EXISTS (
    SELECT FROM app_private.employee_deletions d WHERE d.company = p_agency AND d.staff_id::text = p_staff
  ) OR EXISTS (
    SELECT FROM app_private.employee_transfers t WHERE t.company = p_agency AND t.staff_id::text = p_staff
  ) THEN RETURN false; END IF;

  IF p_agency = 'alislah' THEN
    RETURN EXISTS (
      SELECT FROM public.staff_list s
      JOIN public.app_memberships m ON m.legacy_table = 'staff_list' AND m.legacy_id::text = s.id::text
      JOIN public.app_organizations o ON o.id = m.organization_id AND o.active
      WHERE s.id::text = p_staff AND s.on_ad IS TRUE AND s.role = 'Staff'
        AND m.user_id = p_subject AND m.active AND m.verified_at IS NOT NULL
        AND m.portal = 'management' AND 'portal.management' = ANY(m.permissions)
        AND 1 = (SELECT count(*) FROM public.app_memberships reverse_map
          WHERE reverse_map.organization_id = o.id AND reverse_map.legacy_table = 'staff_list'
            AND reverse_map.legacy_id::text = p_staff AND reverse_map.active)
    );
  END IF;

  IF NOT EXISTS (SELECT FROM lead_routing.agency WHERE id = p_agency)
    OR to_regclass(format('%I.staff_list', p_agency)) IS NULL
    OR to_regclass(format('%I.memberships', p_agency || '_private')) IS NULL
  THEN RETURN false; END IF;
  -- Schema identifiers come from the private registry. Subject and Staff ID remain bound parameters.
  EXECUTE format(
    'SELECT EXISTS (
       SELECT FROM %1$I.staff_list s JOIN %2$I.memberships m ON m.staff_id = s.id
       WHERE s.id::text = $1 AND s.role = ''Staff'' AND s.on_ad IS TRUE
         AND m.auth_user_id = $2 AND m.access_role = ''staff'' AND m.active
         AND m.verified_at IS NOT NULL AND m.verified_by IS NOT NULL
         AND 1 = (SELECT count(*) FROM %2$I.memberships x WHERE x.staff_id = s.id AND x.active)
     )', p_agency, p_agency || '_private'
  ) INTO eligible USING p_staff, p_subject;
  RETURN eligible;
END;
$function$


-- lead_routing.refresh_marketplace_directory(boolean)
CREATE OR REPLACE FUNCTION lead_routing.refresh_marketplace_directory(p_force boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare checked timestamptz; renewed_until timestamptz:=statement_timestamp()+interval '72 hours';
begin
  if not exists(select from marketplace_directory_control where singleton and initialized_at is not null and
    (p_force or checked_at is null or checked_at<statement_timestamp()-interval '4 hours')) then return false; end if;
  select checked_at into checked from marketplace_directory_control where singleton and initialized_at is not null for update;
  if not found or (not p_force and checked>=statement_timestamp()-interval '4 hours') then return false; end if;
  perform lead_routing.discover_marketplace_staff(false);
  with actual as materialized (select * from marketplace_directory_staff())
  update staff s set membership_verified_until=case when exists(select from actual d
    where (d.agency,d.staff,d.subject)=(s.agency,s.id,s.auth_user_id)) then renewed_until else statement_timestamp() end
    where s.central_directory_member;
  update agency set connection_verified_until=renewed_until where id in('alislah','srp','thawabet','mahmuda','ayman');
  update marketplace_directory_control set checked_at=statement_timestamp() where singleton;
  return true;
end $function$


-- lead_routing.marketplace_directory_staff()
CREATE OR REPLACE FUNCTION lead_routing.marketplace_directory_staff()
 RETURNS TABLE(agency text, staff text, subject uuid)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with native as (
    select 'alislah'::text as agency,s.id::text as staff,m.user_id as subject
    from public.staff_list s join public.app_memberships m on m.legacy_table='staff_list' and m.legacy_id::text=s.id::text
    join public.app_organizations o on o.id=m.organization_id and o.active
    where s.role='Staff' and m.active and m.verified_at is not null and m.portal='management'
      and 'portal.management'=any(m.permissions) and 1=(select count(*) from public.app_memberships x
        where x.organization_id=o.id and x.legacy_table='staff_list' and x.legacy_id=m.legacy_id and x.active)
    union all
    select 'srp',s.id::text,m.auth_user_id from srp.staff_list s join srp_private.memberships m on m.staff_id=s.id
    where s.role='Staff' and m.access_role='staff' and m.active and m.verified_at is not null and m.verified_by is not null
      and 1=(select count(*) from srp_private.memberships x where x.staff_id=s.id and x.active)
    union all
    select 'thawabet',s.id::text,m.auth_user_id from thawabet.staff_list s join thawabet_private.memberships m on m.staff_id=s.id
    where s.role='Staff' and m.access_role='staff' and m.active and m.verified_at is not null and m.verified_by is not null
      and 1=(select count(*) from thawabet_private.memberships x where x.staff_id=s.id and x.active)
    union all
    select 'mahmuda',s.id::text,m.auth_user_id from mahmuda.staff_list s join mahmuda_private.memberships m on m.staff_id=s.id
    where s.role='Staff' and m.access_role='staff' and m.active and m.verified_at is not null and m.verified_by is not null
      and 1=(select count(*) from mahmuda_private.memberships x where x.staff_id=s.id and x.active)
    union all
    select 'ayman',s.id::text,m.auth_user_id from ayman.staff_list s join ayman_private.memberships m on m.staff_id=s.id
    where s.role='Staff' and m.access_role='staff' and m.active and m.verified_at is not null and m.verified_by is not null
      and 1=(select count(*) from ayman_private.memberships x where x.staff_id=s.id and x.active)
  ), checked as (
    select n.*,count(*) over(partition by n.agency,n.staff) as ids,count(*) over(partition by n.agency,n.subject) as subjects
    from native n join auth.users u on u.id=n.subject where u.confirmed_at is not null and u.deleted_at is null and u.is_anonymous is false
      and (u.banned_until is null or u.banned_until<=statement_timestamp())
      and not exists(select from app_private.employee_transfers x where x.company=n.agency and x.staff_id::text=n.staff)
      and not exists(select from app_private.employee_deletions x where x.company=n.agency and x.staff_id::text=n.staff)
  ) select agency,staff,subject from checked where ids=1 and subjects=1
$function$


-- lead_routing.marketplace_receiving_directory_staff()
CREATE OR REPLACE FUNCTION lead_routing.marketplace_receiving_directory_staff()
 RETURNS TABLE(agency text, staff text, subject uuid)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with crm as materialized (
    select a.agency,entry->>'id' as staff from unnest(array['alislah','srp','thawabet','mahmuda','ayman']) a(agency)
    cross join lateral ai_private.customer_chat_eligible(a.agency) entry
  ) select d.agency,d.staff,d.subject from lead_routing.marketplace_directory_staff() d
    where exists(select from crm e where (e.agency,e.staff)=(d.agency,d.staff))
      and lead_routing.current_staff_can_receive(d.agency,d.staff,d.subject)
$function$


-- lead_routing.assign_campaign_pending(bigint,text)
CREATE OR REPLACE FUNCTION lead_routing.assign_campaign_pending(p_id bigint, p_account text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare c conversation%rowtype; previous_agency integer; picked record; reason text;
begin
  perform 1 from lead_routing.cursor where account=p_account for update;
  if not found then raise exception 'Missing routing cursor'; end if;
  select * into strict c from conversation where id=p_id and account=p_account and closed_at is null for update;
  if c.kind<>'inquiry' or c.staff is not null then return; end if;
  if not exists(select from ingress_control where account=p_account and not allocation_paused) then
    update conversation set pending_reason='allocation_paused' where id=c.id and pending_reason is null;
    if found then
      insert into audit(conversation,version,decision,actor) values(c.id,c.version,'allocation_paused',current_user);
    end if;
    return;
  end if;
  select a.position into previous_agency from agency a join lead_routing.cursor r on r.last_agency=a.id
    where r.account=p_account;
  select a.id as agency, p.id as staff into picked
    from campaign_agency allowed join agency a on a.id=allowed.agency
    join eligible_staff p on p.agency=a.id join staff policy on (policy.agency,policy.id)=(p.agency,p.id)
    left join staff prior on (prior.agency,prior.id)=(a.id,a.last_staff)
    where allowed.campaign=c.campaign and allowed.enabled and a.approved and a.receiving
      and a.connection_verified_until>now() and (c.preferred_agency is null or a.id=c.preferred_agency)
      and (policy.working_window is null or policy.working_window @> now())
      and (policy.max_open_inquiries is null or policy.max_open_inquiries>(
        select count(*) from conversation owned where owned.closed_at is null and (owned.agency,owned.staff)=(a.id,p.id)))
    order by coalesce(a.position<=previous_agency,false), a.position,
             coalesce(p.position<=prior.position,false), p.position limit 1 for update of a,policy;
  if found then
    update conversation set agency=picked.agency,staff=picked.staff,pending_reason=null where id=c.id;
    update agency set last_staff=picked.staff where id=picked.agency;
    if c.preferred_agency is null then
      update lead_routing.cursor set last_agency=picked.agency where account=p_account;
    end if;
  else
    reason := case when c.preferred_agency is not null then 'preferred_agency_unavailable_consent_required'
                   else 'no_eligible_campaign_staff' end;
    update conversation set pending_reason=reason where id=c.id and pending_reason is distinct from reason;
    if found then insert into audit(conversation,version,decision,actor) values(c.id,c.version,reason,current_user); end if;
  end if;
end $function$


-- lead_routing.mahmuda_chats_owned(text,boolean,bigint)
CREATE OR REPLACE FUNCTION lead_routing.mahmuda_chats_owned(p_scope text, p_mine boolean, p_id bigint)
 RETURNS TABLE(id bigint, owner_version bigint, staff text, staff_name text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
end $function$


-- lead_routing.reply_inbox_routes(bigint)
CREATE OR REPLACE FUNCTION lead_routing.reply_inbox_routes(p_id bigint)
 RETURNS text[]
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case
    when i.channel='whatsapp' and exists(select from lead_routing.marketplace_transport_target(c.id) d
      where d.channel='whatsapp' and d.recipient ~ '^[0-9]{5,30}$') and not exists(select from lead_routing.conversation held
      where (held.account,held.peer_key)=(c.account,c.peer_key) and held.closed_at is null and held.kind='clarification'
        and held.pending_reason is distinct from 'customer_contact_preference') then array['whatsapp']
    when i.channel in ('website','messenger') and (public.app_marketplace_channel_settings()->>'send_enabled')::boolean is true
      and exists(select from lead_routing.marketplace_contact_link l where l.conversation=c.id and l.account=c.account)
      and lead_routing.marketplace_verified_contact(c.id) ~ '^[0-9]{5,30}$' then array['linked_whatsapp']
    else array[]::text[] end
  from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation=c.id
  where c.id=p_id and c.account='1316430438228100' and c.closed_at is null
$function$


-- lead_routing.reply_inbox_staff(text)
CREATE OR REPLACE FUNCTION lead_routing.reply_inbox_staff(p_agency text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select s.id from lead_routing.staff s join lead_routing.agency a on a.id=s.agency
  where s.agency=p_agency and s.auth_user_id=auth.uid() and s.staff_role='Staff'
    and s.active and not s.suspended and s.lead_permission and s.membership_verified_until>statement_timestamp()
    and a.approved and a.connection_verified_until>statement_timestamp()
    and app_private.session_is_active() is true and coalesce(auth.jwt()->>'aal','') in ('aal1','aal2')
    and case when s.agency in ('alislah','ayman','mahmuda','srp','thawabet') then
      exists(select from lead_routing.marketplace_directory_staff() d
        where (d.agency,d.staff,d.subject)=(s.agency,s.id,s.auth_user_id))
    else lead_routing.marketplace_member_role(s.agency,s.id,s.auth_user_id)='staff' end
$function$


-- lead_routing.marketplace_transport_target(bigint)
CREATE OR REPLACE FUNCTION lead_routing.marketplace_transport_target(p_id bigint)
 RETURNS TABLE(channel text, recipient text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
 select i.channel,case i.channel when 'messenger' then fb.psid else wa.recipient end
 from conversation c join marketplace_inquiry i on i.conversation=c.id
 left join marketplace_page_peer fb on i.channel='messenger' and fb.peer_key=c.peer_key
 left join peer_lane wa on i.channel='whatsapp' and (wa.account,wa.peer_key)=(c.account,c.peer_key) and (wa.lane='central' or (wa.lane='legacy' and lead_routing.mahmuda_legacy_route(c.id)))
 where c.id=p_id and c.closed_at is null and exists(select from marketplace_write_control where singleton and enabled)
 and not exists(select from marketplace_consent where (account,peer_key)=(c.account,c.peer_key) and opted_out)
 and (public.app_marketplace_channel_settings()->>'send_enabled')::boolean
 and ((i.channel='messenger' and fb.psid is not null and exists(select from marketplace_page where page_id=fb.page_id and enabled and verified_at is not null and webhook_verified_at is not null))
   or (i.channel='whatsapp' and wa.recipient is not null and exists(select from ai_private.channels b where b.channel='whatsapp' and b.account_id=c.account and b.enabled and b.verified_at is not null and b.webhook_verified_at is not null)))
 and exists(select from event e join message m using(account,provider_event) where e.conversation=c.id and (public.app_marketplace_channel_settings()->>'send_enabled')::boolean
 and ((i.channel='messenger' and e.provider_event like 'fb:%') or (i.channel='whatsapp' and e.provider_event !~ '^(fb|web):')) and m.occurred_at between clock_timestamp()-interval '24 hours' and clock_timestamp() and m.content->>'type' not in('reaction','status'))
$function$


-- lead_routing.marketplace_operating_conditions(text,bigint)
CREATE OR REPLACE FUNCTION lead_routing.marketplace_operating_conditions(p_agency text, p_id bigint)
 RETURNS TABLE(id bigint, agency text, staff text, version bigint, kind text, began_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
 with live as materialized(
  select c.*,h.state as handover,h.requested_at from marketplace_operating_threads(p_agency,p_id) c
  cross join lateral marketplace_communication_facts(c.id) h where c.closed_at is null and h.state<>'resolved'
 ), facts as (
 select c.*,case when not exists(select from marketplace_consent x
   where (x.account,x.peer_key)=(c.account,c.peer_key) and x.opted_out) then f.due_at end as due_at,unanswered.since_at as first_unanswered,
   coalesce((select max(a.created_at) from audit a where a.conversation=c.id and a.version=c.version and a.decision='assign'),c.created_at) assigned_at,
   outbox.last_status as send_status,outbox.failure_at
 from live c
 left join marketplace_followup f on (f.conversation,f.agency,f.staff)=(c.id,c.agency,c.staff)
 left join lateral(
  select (array_agg(d.status order by d.started_at desc,d.attempt desc))[1] last_status,
         (array_agg(coalesce(d.receipt_at,d.started_at) order by d.started_at desc,d.attempt desc))[1] failure_at,
         max(d.started_at) filter(where d.status in ('accepted','sent','delivered','read')) replied_at
   from wa_cloud_delivery_rows(c.id,c.agency,null) d where c.channel='whatsapp'
 ) outbox on true
 left join lateral (
   select min(m.occurred_at) since_at from event e join message m using(account,provider_event)
   where e.conversation=c.id and m.content->>'type' not in ('reaction','status')
     and btrim(coalesce(m.content->>'text','')) !~* '^(PL-(ALLOW|REPLY|MORE|CONNECT)([[:space:]]|$)|CONNECT WHATSAPP$)'
     and not exists(select from marketplace_consent x where (x.account,x.peer_key)=(c.account,c.peer_key) and x.opted_out)
     and m.occurred_at>coalesce(greatest(outbox.replied_at,
       (select max(t.created_at) from marketplace_triage t where c.channel='website' and t.conversation=c.id and t.state='published'),
       (select max(r.created_at) from marketplace_staff_reply r where c.channel='website' and r.conversation=c.id)),'-infinity'::timestamptz)
 ) unanswered on true
 )
 select x.id,x.agency,x.staff,x.version,v.condition,v.since_at from facts x
 cross join lateral(values
  ('unassigned',case when x.kind='inquiry' and x.staff is null then x.created_at end),
  ('waiting_acceptance',case when x.handover='waiting_for_staff' then greatest(x.assigned_at,x.requested_at) end),
  ('overdue_followup',case when x.due_at<=statement_timestamp() then x.due_at end),
  ('unanswered',x.first_unanswered),
  ('failed_outgoing',case when x.send_status='failed' then x.failure_at end),
  ('handover_pending',case when x.handover in ('handover_requested','waiting_for_staff') then coalesce(x.requested_at,x.created_at) end),
  ('no_eligible_staff',case when x.staff is null and x.pending_reason in ('no_eligible_campaign_staff','preferred_agency_unavailable_consent_required','no_eligible_agency_or_staff') then x.created_at end)
 ) v(condition,since_at) where v.since_at is not null
$function$


-- lead_routing.marketplace_due_internal_notices(text,bigint)
CREATE OR REPLACE FUNCTION lead_routing.marketplace_due_internal_notices(p_agency text, p_id bigint)
 RETURNS TABLE(conversation bigint, owner_version bigint, agency text, staff text, kind text, audience text, began_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
 select c.id,c.version,c.agency,c.staff,c.kind,a.audience,c.began_at
 from marketplace_operating_conditions(p_agency,p_id) c
 left join marketplace_sla_policy p using(agency,kind)
 cross join lateral(values
 ('staff',case when c.kind='overdue_followup' then 0 else p.staff_minutes end),
 ('manager',p.manager_minutes)
 ) a(audience,minutes)
 where c.agency is not null and (a.audience='manager' or c.staff is not null)
 and a.minutes is not null and statement_timestamp()-c.began_at>=a.minutes*interval '1 minute'
$function$


-- lead_routing.marketplace_communication_facts(bigint)
CREATE OR REPLACE FUNCTION lead_routing.marketplace_communication_facts(p_id bigint)
 RETURNS TABLE(state text, channel text, agency text, staff text, version bigint, requested_at timestamp with time zone, accepted_at timestamp with time zone, resolved_at timestamp with time zone, country text, work text, preference text, disposition text, event_revision text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
 select case when c.closed_at is not null or (action.resolved is not null and action.resolved_id>coalesce(action.reopened_id,0) and
               coalesce(replied.last_reply,'-infinity'::timestamptz)<=action.resolved and
               coalesce(incoming.occurred_at,'-infinity'::timestamptz)<=action.resolved and not (
                 coalesce(incoming.occurred_at,'-infinity'::timestamptz)>=date_trunc('second',action.resolved)
                 and incoming.total>action.event_count)) then 'resolved'
             when acceptance.since is not null then 'staff_active'
             when requested.since is not null or old_owner.held then
                case when c.staff is null then 'handover_requested' else 'waiting_for_staff' end
             else 'ai_active' end,
   i.channel,c.agency,c.staff,c.version,requested.since,acceptance.since,
   coalesce(c.closed_at,action.resolved),i.country,i.work,i.requested_agency,latest.disposition,
   encode(sha256(convert_to(jsonb_build_array(c.version,incoming.provider_event,incoming.occurred_at,incoming.total,replied.last_reply,replied.total,action.resolved_id,action.reopened_id)::text,'UTF8')),'hex')
 from conversation c join marketplace_inquiry i on i.conversation=c.id
 left join official_whatsapp_takeover t on i.channel='whatsapp' and t.conversation=c.id
 left join lateral (select min(a.created_at) filter(where a.decision='website_staff_takeover') taken,
       (array_agg(a.created_at order by a.id desc) filter(where a.decision='communication_resolved'))[1] resolved,
       max(a.id) filter(where a.decision='communication_resolved') resolved_id,
       max(a.id) filter(where a.decision='website_staff_reopened') reopened_id,
       (array_agg(a.communication_event_count order by a.id desc) filter(where a.decision='communication_resolved'))[1] event_count
   from audit a where a.conversation=c.id and (a.version,a.agency,a.staff)=(c.version,c.agency,c.staff)) action on true
 left join lateral (select min(r.created_at) first_reply,max(r.created_at) last_reply,count(*) total from marketplace_staff_reply r where i.channel='website'
       and (r.conversation,r.version,r.agency,r.staff)=(c.id,c.version,c.agency,c.staff)) replied on true
 cross join lateral (select case when i.channel='whatsapp' and (t.owner_version,t.agency,t.staff)=(c.version,c.agency,c.staff)
       then t.taken_at when i.channel='website' then least(action.taken,replied.first_reply) end since) acceptance
 cross join lateral (select t.conversation is not null or exists(select from audit a where a.conversation=c.id
       and a.decision='website_staff_takeover') or exists(select from marketplace_staff_reply r where i.channel='website'
       and r.conversation=c.id) held) old_owner
 left join lateral (select min(q.created_at) since from marketplace_triage q where q.conversation=c.id
       and q.disposition='handover') requested on true
 left join lateral (select q.disposition from marketplace_triage q where q.conversation=c.id
       order by q.created_at desc,q.id desc limit 1) latest on true
 left join lateral (select m.provider_event,m.occurred_at,count(*) over(partition by date_trunc('second',m.occurred_at)) total from event e join message m using(account,provider_event)
       where e.conversation=c.id and m.content->>'type' not in ('reaction','status')
       order by m.occurred_at desc,m.provider_event desc limit 1) incoming on true
 where c.id=p_id and c.account='1316430438228100' and i.channel in ('website','whatsapp')
$function$


-- lead_routing.owner_scope(bigint,uuid)
CREATE OR REPLACE FUNCTION lead_routing.owner_scope(p_conversation bigint, p_actor uuid)
 RETURNS TABLE(agency_id text, staff_id text, owner_version bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
 select c.agency,c.staff,c.version from conversation c join staff s on (s.agency,s.id)=(c.agency,c.staff)
 join agency a on a.id=c.agency where c.id=p_conversation and c.closed_at is null
 and a.approved and a.connection_verified_until>now() and s.auth_user_id=p_actor
 and s.staff_role='Staff' and s.active and s.lead_permission and not s.suspended and s.membership_verified_until>now()
$function$


-- lead_routing.require_inquiry_reviewer(uuid)
CREATE OR REPLACE FUNCTION lead_routing.require_inquiry_reviewer(p_org uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
DECLARE actor_id uuid:=auth.uid(); acct constant text:='1316430438228100';
BEGIN
  IF actor_id IS NULL OR p_org IS NULL OR coalesce(auth.jwt()->>'aal','') NOT IN ('aal1','aal2')
    OR app_private.session_is_active() IS NOT TRUE OR app_private.master_identity(actor_id,p_org) IS NOT TRUE
    OR NOT EXISTS (SELECT FROM master_read_control WHERE account=acct AND organization_id=p_org)
    OR NOT EXISTS (SELECT FROM inquiry_reviewer WHERE organization_id=p_org AND subject=actor_id AND valid_until>statement_timestamp())
    THEN RAISE EXCEPTION 'REVIEW_AUTHORITY_REQUIRED' USING ERRCODE='42501'; END IF;
  RETURN actor_id;
END;
$function$


-- lead_routing.require_marketplace_master(uuid)
CREATE OR REPLACE FUNCTION lead_routing.require_marketplace_master(p_org uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or p_org is null or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2')
    or app_private.session_is_active() is not true or app_private.master_identity(auth.uid(),p_org) is not true
    or not exists(select from lead_routing.master_read_control where organization_id=p_org)
 then raise exception 'MASTER_ACCESS_DENIED' using errcode='42501'; end if;
end $function$


-- lead_routing.require_marketplace_writes()
CREATE OR REPLACE FUNCTION lead_routing.require_marketplace_writes()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
begin
  if (select enabled from marketplace_write_control where singleton for share) is not true then
    raise exception 'Central intake writes paused' using errcode='55000'; end if;
end $function$


-- public.app_marketplace_operations_tick()
CREATE OR REPLACE FUNCTION public.app_marketplace_operations_tick()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare result jsonb;
begin
 if not exists(select from marketplace_write_control where singleton and enabled) then return jsonb_build_object('paused',true); end if;
 if not pg_try_advisory_xact_lock(hashtextextended('lead_routing.marketplace_operations_tick',0)) then return jsonb_build_object('busy',true); end if;
 if not exists(select from marketplace_sla_policy where staff_minutes is not null or manager_minutes is not null)
  and not exists(select from marketplace_followup where due_at<=statement_timestamp())
  and not exists(select from marketplace_sla_notice where closed_at is null) then
   return jsonb_build_object('opened',0,'closed',0);
 end if;
 with due as materialized(
  select d.*,marketplace_sla_revision(d.agency,d.kind,d.audience,statement_timestamp()) as rule_version
  from marketplace_due_internal_notices(null,null) d
 ),
 added as (
  insert into marketplace_sla_notice as existing(conversation,owner_version,agency,staff,kind,audience,began_at,rule_version)
  select conversation,owner_version,agency,staff,kind,audience,began_at,rule_version from due
  on conflict(conversation,owner_version,agency,kind,audience,began_at) do update
    set closed_at=null,opened_at=statement_timestamp(),rule_version=excluded.rule_version
    where existing.closed_at is not null and excluded.rule_version>coalesce(existing.rule_version,
      marketplace_sla_revision(existing.agency,existing.kind,existing.audience,existing.opened_at))
  returning 1
 ), retired as (
  update marketplace_sla_notice n set closed_at=statement_timestamp() where n.closed_at is null
  and not exists(select from due d where (d.conversation,d.owner_version,d.agency,d.kind,d.audience,d.began_at)=
   (n.conversation,n.owner_version,n.agency,n.kind,n.audience,n.began_at)) returning 1
 )
 select jsonb_build_object('opened',(select count(*) from added),'closed',(select count(*) from retired)) into result;
 return result;
end $function$


-- public.app_marketplace_agent_begin(uuid,uuid,text,text,text)
CREATE OR REPLACE FUNCTION public.app_marketplace_agent_begin(p_id uuid, p_lease uuid, p_choice text, p_service text, p_agency text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare job marketplace_triage%rowtype; destination record; offer record; msg text; decision text; is_web boolean; connect_request boolean; ticket text;
begin
 select * into job from marketplace_triage where id=p_id and state='working' and lease=p_lease and lease_until>clock_timestamp() for update;
 if not found then return null; end if;
 select exists(select from marketplace_inquiry where conversation=job.conversation and channel='website') into is_web;
 select exists(select from message m join event e using(account,provider_event) join marketplace_inquiry i on i.conversation=e.conversation where e.conversation=job.conversation and m.provider_event=job.provider_event
  and i.channel='messenger' and m.content->>'text'='CONNECT WHATSAPP' and m.content->>'type'='text' and not m.content ? 'contextual') into connect_request;
 select * into destination from marketplace_transport_target(job.conversation);
 if (not found and not is_web) or not exists(select from marketplace_agent_control where singleton and enabled)
   or not exists(select from marketplace_write_control where singleton and enabled) or (not connect_request and exists(select from marketplace_staff_reply where conversation=job.conversation))
   or exists(select from marketplace_triage where conversation=job.conversation and created_at>job.created_at) then
   update marketplace_triage set state='suppressed' where id=job.id; return null; end if;
 msg:=job.reply;decision:=job.disposition;
 if job.disposition='clarification' then
   if p_choice='handover' then decision:='handover';msg:='আপনার অনুরোধটি মানব সহায়তার জন্য রাখা হয়েছে।';
   elsif p_choice='service' then
    select s.* into offer from public_offers s where s.id=p_service and (p_agency is null or s.agency=p_agency) limit 1;
    if found and is_web then msg:='আপনি কি এই কাজটি বোঝাতে চেয়েছেন? '||offer.title_bn||' ('||offer.country||')। ওয়েবসাইটের ফর্মে দেশ ও কাজ নির্বাচন করে নিশ্চিত করুন।';
    elsif found then msg:='আপনি কি এই কাজটি বোঝাতে চেয়েছেন? '||offer.title_bn||' ('||offer.country||')। সম্মত হলে নিচের লাইনটি পাঠান।'||chr(10)||'PL-INQUIRY '||offer.country||' '||offer.work||' '||offer.id||' '||coalesce(p_agency,'-'); end if;
   end if;
 end if;
 update marketplace_triage set reply=msg,disposition=decision,state=case when is_web then 'published' else 'sending' end,lease_until=null where id=job.id;
 if is_web then return null; end if;
 perform marketplace_transport_reserve(job.id,destination.channel,destination.recipient);
 if connect_request then
   if exists(select from conversation c where c.id=job.conversation and c.kind='inquiry' and c.closed_at is null
     and not exists(select from conversation other where (other.account,other.peer_key)=(c.account,c.peer_key) and other.id<>c.id and other.closed_at is null and other.pending_reason is distinct from 'customer_contact_preference')) then
     begin ticket:=marketplace_issue_contact_token(job.conversation);
     exception when object_not_in_prerequisite_state or sqlstate 'PT429' then ticket:=null; end;
   end if;
   msg:=case when ticket ~ '^[0-9a-f]{64}$' then 'এই ইনকোয়ারির জন্য PROBASH LINK-এর অফিসিয়াল WhatsApp চ্যাটে কোডটি পাঠাতে নিচের লিংক খুলুন। কোডটি অন্য কাউকে দেবেন না।'||chr(10)||'https://wa.me/8801321586501?text=PL-CONNECT%20'||ticket
     else 'কোন ইনকোয়ারিটি WhatsApp-এ চালাতে চান তা আগে নিশ্চিত করুন।' end;
 end if;
 return jsonb_build_object('channel',destination.channel,'recipient',destination.recipient,'text',msg);
end $function$


-- public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text)
CREATE OR REPLACE FUNCTION public.app_marketplace_agent_decide(p_id uuid, p_lease uuid, p_choice text, p_service text, p_agency text, p_language text, p_country text, p_work text, p_requested_agency text, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare j marketplace_triage%rowtype; c conversation%rowtype; i marketplace_inquiry%rowtype;
 previous marketplace_triage%rowtype; target record; country_id text; work_id text; agency_id text;
 src text; lang text; labels text; msg text; decision text; conflict boolean; matches integer; selected_id text;
begin
 select * into j from marketplace_triage where id=p_id and lease=p_lease and state='working';
 if not found then return null; end if;
 select * into i from marketplace_inquiry where conversation=j.conversation;
 if i.channel not in ('website','whatsapp') or not exists(select from conversation where id=j.conversation and account='1316430438228100') then
   return public.app_marketplace_agent_begin(p_id,p_lease,'clarification',null,null);
 end if;
 -- Keep the same order as native intake. Recheck the lease and current owner before mutating context.
 perform from lead_routing.cursor where account='1316430438228100' for update;
 select * into strict c from conversation where id=j.conversation for update;
 select * into j from marketplace_triage where id=p_id and lease=p_lease and state='working' and lease_until>clock_timestamp() for update;
 if not found then return null; end if;
 select * into strict i from marketplace_inquiry where conversation=c.id;
 if c.closed_at is not null or not exists(select from marketplace_agent_control where singleton and enabled)
   or not exists(select from marketplace_write_control where singleton and enabled)
   or exists(select from marketplace_consent where (account,peer_key)=(c.account,c.peer_key) and opted_out)
   or exists(select from marketplace_staff_reply where conversation=c.id)
   or exists(select from official_whatsapp_takeover where conversation=c.id)
   or exists(select from marketplace_triage t where t.conversation=c.id and t.id<>j.id and (t.created_at>j.created_at or t.disposition='handover'))
   or (i.channel='whatsapp' and not exists(select from marketplace_transport_target(c.id) where channel='whatsapp')) then
   update marketplace_triage set state='suppressed',lease_until=null where id=p_id;
   return null;
 end if;
 select m.content->>'text' into src from event e join message m using(account,provider_event)
 where e.conversation=c.id and (e.account,e.provider_event)=(c.account,j.provider_event);
 lang:=case when src ~ '[ঀ-৿]' then 'bn' else 'en' end;
 decision:=j.disposition; msg:=j.reply;
 select * into previous from marketplace_triage t where t.conversation=c.id and t.id<>p_id and
   t.state in ('published','accepted') and (t.intake_country is not null or t.intake_work is not null or t.intake_agency is not null)
 order by t.created_at desc,t.id limit 1;
 country_id:=coalesce(i.country,previous.intake_country);work_id:=coalesce(i.work,previous.intake_work);
 agency_id:=coalesce(i.requested_agency,c.preferred_agency,previous.intake_agency);
 conflict:=coalesce(p_reason='conflicting_preference',false) or (country_id is not null and p_country is not null and country_id<>p_country)
   or (work_id is not null and p_work is not null and work_id<>p_work) or (agency_id is not null and p_requested_agency is not null and agency_id<>p_requested_agency);
 if not conflict then
   if exists(select from public_offers where country=p_country) then country_id:=coalesce(country_id,p_country); end if;
   if exists(select from public_offers where work=p_work) then work_id:=coalesce(work_id,p_work); end if;
   if exists(select from marketplace_profile where agency=p_requested_agency and published) then agency_id:=coalesce(agency_id,p_requested_agency);
   elsif p_requested_agency is not null then conflict:=true; end if;
 end if;
 if decision='clarification' then
   if conflict or p_choice='handover' then decision:='handover';
   elsif p_choice in ('catalogue_jobs','catalogue_countries') then
     select string_agg(label,', ' order by label) into labels from (select distinct
       case when p_choice='catalogue_jobs' then left(case when lang='bn' then s.title_bn else s.title_en end,100)
       when lang='bn' and s.country='saudi-arabia' then 'সৌদি আরব' when lang='bn' and s.country='malaysia' then 'মালয়েশিয়া'
       when lang='bn' and s.country='qatar' then 'কাতার' when lang='bn' and s.country='uae' then 'সংযুক্ত আরব আমিরাত'
       else initcap(replace(s.country,'-',' ')) end as label from public_offers s where
       (country_id is null or s.country=country_id) and (work_id is null or s.work=work_id)
       and (agency_id is null or s.agency=agency_id) order by label limit 6) v;
     if labels is null then decision:='handover'; else decision:='acknowledged';
       msg:=case when lang='bn' then 'প্রকাশিত তথ্যতালিকায় রয়েছে ' else 'Our published information directory includes ' end||labels||
         case when lang='bn' then '। বর্তমান শূন্যপদ স্টাফের কাছে নিশ্চিত করতে পারেন।' else '. Staff can check current vacancies.' end;
     end if;
   elsif country_id is not null and work_id is not null then
     select count(distinct s.id),min(s.id) into matches,selected_id from public_offers s
       where s.country=country_id and s.work=work_id and (agency_id is null or s.agency=agency_id);
     if matches<>1 then decision:='handover';
     else
       select * into strict target from public_offers s where s.id=selected_id and (agency_id is null or s.agency=agency_id) limit 1;
       if i.channel='whatsapp' and p_choice='service' and p_service=selected_id and p_country=country_id and p_work=work_id
         and c.kind='clarification' and c.pending_reason='inquiry_context_required' and c.staff is null then
         begin
           perform marketplace_complete_context(c.id,country_id,work_id,selected_id,agency_id);
           select * into strict c from conversation where id=c.id;
           decision:='acknowledged';msg:=case when c.staff is null then case when lang='bn' then 'আপনার আগ্রহ নথিভুক্ত হয়েছে। যোগ্য স্টাফের অপেক্ষায় আছে।' else 'Your interest was recorded and is waiting for eligible staff.' end
             else case when lang='bn' then 'আপনার আগ্রহ নথিভুক্ত হয়েছে এবং স্টাফ বরাদ্দ হয়েছে।' else 'Your interest was recorded and assigned to staff.' end end;
         exception when invalid_parameter_value or unique_violation then decision:='handover'; end;
       else
         msg:=case when lang='bn' then 'আপনি কি '||target.title_bn||' বিষয়ে তথ্য চান?' else 'Would you like information about '||target.title_en||'?' end||
           case when i.channel='website' then case when lang='bn' then ' ফর্মে দেশ, কাজ ও পছন্দের এজেন্সি নিশ্চিত করুন।' else ' Confirm the country, work and your agency preference in the form.' end
           else case when lang='bn' then ' নিশ্চিত করতে এই লাইনটি পাঠান।' else ' To confirm, send this line.' end||chr(10)||'PL-INQUIRY '||country_id||' '||work_id||' '||selected_id||' '||coalesce(agency_id,'-') end;
       end if;
     end if;
   elsif previous.id is not null and p_country is null and p_work is null and p_requested_agency is null then decision:='handover';
   elsif country_id is not null then msg:=case when lang='bn' then 'কী ধরনের কাজে আপনি আগ্রহী?' else 'What type of work interests you?' end;
   elsif work_id is not null then msg:=case when lang='bn' then 'আপনি কোন দেশে কাজের তথ্য চান?' else 'Which country would you like information about?' end;
   elsif exists(select from marketplace_triage t where t.conversation=c.id and t.id<>p_id and t.disposition='clarification' and t.state in ('published','accepted')) then decision:='handover';
   end if;
 end if;
 if decision='handover' then
   msg:=case when lang='bn' then 'আমি এই তথ্য নিশ্চিত করতে পারছি না। আপনার অনুরোধটি স্টাফের পর্যালোচনার জন্য রাখা হয়েছে।'
     else 'I cannot confirm those details. Your request has been recorded for staff review.' end;
 end if;
 update marketplace_triage set intake_country=country_id,intake_work=work_id,intake_agency=agency_id,
   disposition=decision,reply=msg where id=p_id;
 return public.app_marketplace_agent_begin(p_id,p_lease,'clarification',null,null);
end $function$


-- public.app_marketplace_work_inbox(text,text,text,text,text,bigint,bigint,boolean)
CREATE OR REPLACE FUNCTION public.app_marketplace_work_inbox(p_agency text, p_scope text DEFAULT 'staff'::text, p_staff text DEFAULT NULL::text, p_view text DEFAULT 'all'::text, p_status text DEFAULT NULL::text, p_before bigint DEFAULT NULL::bigint, p_id bigint DEFAULT NULL::bigint, p_counts_only boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare personal text; result jsonb;
begin
  if auth.uid() is null or app_private.session_is_active() is not true or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2')
    then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
  if p_scope is null or p_scope not in ('staff','agency') or p_view is null
    or p_view not in ('all','new','assigned','awaiting_reply','followup_due','today','overdue')
    or (p_status is not null and p_status not in ('new','in_progress','waiting_customer','completed'))
    or (p_scope='staff' and p_staff is not null) or (p_before is not null and p_id is not null) or p_counts_only is null
    then raise exception 'INVALID_WORK_FILTER' using errcode='22023'; end if;
  if p_scope='agency' then
    if lead_routing.agency_inbox_supervisor(p_agency) is not true then raise exception 'AGENCY_ADMIN_REQUIRED' using errcode='42501'; end if;
  else
    personal:=lead_routing.reply_inbox_staff(p_agency);
    if personal is null then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501'; end if;
  end if;
  with owned as materialized (
    select c.id,c.agency,c.staff,c.version,c.closed_at is null as open
    from lead_routing.conversation c where c.agency=p_agency and c.staff is not null and (p_id is null or c.id=p_id)
      and case when p_scope='agency' then exists(select from lead_routing.marketplace_inquiry i where i.conversation=c.id)
        else c.staff=personal and c.closed_at is null and exists(select from public.app_marketplace_staff_scope(c.agency,c.id,null) g
          where (g.id,g.agency,g.staff,g.version)=(c.id::text,c.agency,c.staff,c.version::text)) end
  ), facts as materialized (
    select o.*,f.channel,f.country,f.work,f.topic,f.staff_name,f.assigned_at,f.followup_at,f.last_customer_at,f.awaiting_reply,
      case when not o.open then 'completed' when f.work_status is not null then f.work_status
        when f.has_staff_reply then 'in_progress' else 'new' end status
    from owned o join lead_routing.recorded_report_facts f on (f.id,f.agency,f.staff)=(o.id,o.agency,o.staff)
  ), filtered as materialized (
    select v.*,flags.today,flags.overdue from facts v
    cross join lateral lead_routing.recorded_report_followup_flags(v.open,v.status,v.followup_at,statement_timestamp()) flags
    where (p_staff is null or v.staff=p_staff) and (p_status is null or v.status=p_status)
  ), matches as materialized (
    select * from filtered where not p_counts_only and (p_before is null or id<p_before) and
      case p_view when 'assigned' then open when 'awaiting_reply' then open and awaiting_reply when 'new' then open and status='new'
      when 'followup_due' then today or overdue when 'today' then today when 'overdue' then overdue else true end
    order by id desc limit 51
  ), page as (select * from matches order by id desc limit 50)
  select jsonb_build_object('counts',(select jsonb_build_object('all',count(*),'assigned',count(*) filter(where open),
    'new',count(*) filter(where open and status='new'),'awaiting_reply',count(*) filter(where open and awaiting_reply),
    'followup_due',count(*) filter(where today or overdue),'today',count(*) filter(where today),'overdue',count(*) filter(where overdue)) from filtered),
    'assignments',coalesce((select jsonb_agg(jsonb_build_object('id',id::text,'agency',agency,'staff',staff,'version',version::text,
      'open',open,'channel',channel,'country',country,'work',work,'topic_bn',topic,'staff_name',staff_name,'assigned_at',assigned_at,
      'status',status,'followup',followup_at,'latest_customer_at',last_customer_at,'awaiting_reply',awaiting_reply) order by id desc) from page),'[]'::jsonb),
    'nextBefore',case when (select count(*) from matches)>50 then (select min(id)::text from page) end,
    'staffOptions',case when p_scope='agency' and not p_counts_only and p_id is null then (select coalesce(jsonb_agg(to_jsonb(options) order by staff),'[]')
      from (select staff,max(staff_name) staff_name from facts group by staff) options) end) into result;
  if p_id is not null and jsonb_array_length(result->'assignments')=0 then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
  return result;
end $function$


-- public.app_marketplace_inbox_detail(text,text,bigint,timestamptz,text,bigint)
CREATE OR REPLACE FUNCTION public.app_marketplace_inbox_detail(p_agency text, p_scope text, p_id bigint, p_before_time timestamp with time zone DEFAULT NULL::timestamp with time zone, p_before_event text DEFAULT NULL::text, p_profile_before bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare lead jsonb; history jsonb; profile jsonb; routes jsonb:='[]'; activity jsonb;
begin
  if p_id is null or (p_before_time is null)<>(p_before_event is null) then raise exception 'INVALID_INQUIRY' using errcode='22023'; end if;
  lead:=public.app_marketplace_work_inbox(p_agency,p_scope,null,'all',null,null,p_id,false)->'assignments'->0;
  if (lead->>'id',lead->>'agency') is distinct from (p_id::text,p_agency) then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(h) order by h.occurred_at desc,h.provider_event desc),'[]') into history from (
    select m.provider_event,m.occurred_at,m.kind,regexp_replace(m.body,
      '(?:https?://[^[:space:]]*[?&]text=)?PL-CONNECT(?:[[:space:]]|%20|[+])+[a-f0-9]{64}',
      '[যোগাযোগের যাচাইকরণ কোড গোপন রাখা হয়েছে]','gi') as body
    from lead_routing.communication_history m where m.conversation=p_id and (m.agency is null or m.agency=p_agency)
      and (p_before_time is null or (m.occurred_at,m.provider_event)<(p_before_time,p_before_event))
    order by m.occurred_at desc,m.provider_event desc limit 51
  ) h;
  if p_scope='staff' then
    activity:=public.app_marketplace_inquiry_activity(p_agency,p_id);
    -- The earlier profile is scoped to this same Staff subject, agency and peer.
    if exists(select from lead_routing.conversation c join lead_routing.marketplace_customer_identity k using(account,peer_key) where c.id=p_id)
      then
      profile:=public.app_marketplace_customer_profile(p_agency,p_id,p_profile_before);
      -- Recheck every linked inquiry under today's Staff grant. Never expose
      -- an invisible inquiry ID through the pagination cursor either.
      select jsonb_set(jsonb_set(profile,'{inquiries}',coalesce(jsonb_agg(r.item order by r.ord),'[]'::jsonb)),
        '{next}',case when bool_or(r.item->>'id'=profile->>'next') then profile->'next' else 'null'::jsonb end)
      into profile from jsonb_array_elements(profile->'inquiries') with ordinality r(item,ord)
      where exists(select from public.app_marketplace_staff_scope(p_agency,(r.item->>'id')::bigint,null) g
        where (g.id,g.agency,g.staff)=(r.item->>'id',p_agency,lead->>'staff'));
    end if;
  end if;
  if (lead->>'open')::boolean and lead->>'staff'=lead_routing.reply_inbox_staff(p_agency)
    and exists(select from public.app_marketplace_staff_scope(p_agency,p_id,null) s
      where (s.id,s.agency,s.staff,s.version)=(p_id::text,p_agency,lead->>'staff',lead->>'version'))
    then routes:=coalesce(to_jsonb(lead_routing.reply_inbox_routes(p_id)),'[]'::jsonb); end if;
  return jsonb_build_object('lead',lead,'messages',history-50,'activity',activity,'profile',profile,
    'replyRoutes',routes,'linkedWhatsapp',routes ? 'linked_whatsapp','next',case when jsonb_array_length(history)>50 then jsonb_build_object(
    'beforeTime',history->49->>'occurred_at','beforeEvent',history->49->>'provider_event') end);
end $function$


-- public.app_marketplace_prepare_inbox_reply(text,bigint,bigint,uuid,text,boolean)
CREATE OR REPLACE FUNCTION public.app_marketplace_prepare_inbox_reply(p_agency text, p_id bigint, p_version bigint, p_key uuid, p_body text, p_linked boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare owner_row lead_routing.conversation%rowtype; source text; linked_peer text; peer text; wanted text;
begin
  if p_key is null or p_version is null or p_linked is null or coalesce(length(btrim(p_body)),0) not between 1 and 1900
    then raise exception 'INVALID_REPLY' using errcode='22023'; end if;
  select * into owner_row from lead_routing.conversation c where c.id=p_id and c.agency=p_agency and c.version=p_version
    and c.closed_at is null and c.staff=lead_routing.reply_inbox_staff(p_agency) for share;
  if not found or not exists(select from public.app_marketplace_staff_scope(p_agency,p_id,null) g
    where (g.id,g.agency,g.staff,g.version)=(p_id::text,p_agency,owner_row.staff,p_version::text))
    then raise exception 'ASSIGNMENT_CHANGED' using errcode='42501'; end if;
  select i.channel into source from lead_routing.marketplace_inquiry i where i.conversation=p_id;
  if owner_row.account is distinct from '1316430438228100' or
     (p_linked and coalesce(source,'') not in ('website','messenger')) or (not p_linked and source is distinct from 'whatsapp')
    then raise exception 'CHANNEL_REPLY_NOT_READY' using errcode='55000'; end if;
  if p_linked then
    select l.wa_peer into linked_peer from lead_routing.marketplace_contact_link l
      where l.conversation=p_id and l.account=owner_row.account for share;
    if linked_peer is null then raise exception 'REPLY_ROUTE_UNAVAILABLE' using errcode='55000'; end if;
  end if;
  for peer in select distinct k from unnest(array[owner_row.peer_key,linked_peer]) k where k is not null order by k loop
    perform pg_advisory_xact_lock_shared(hashtextextended('marketplace-contact:'||owner_row.account||':'||peer,0));
    if exists(select from lead_routing.marketplace_consent s where (s.account,s.peer_key)=(owner_row.account,peer) and s.opted_out)
      then raise exception 'CUSTOMER_CONTACT_STOPPED' using errcode='55000'; end if;
  end loop;
  wanted:=case when p_linked then 'linked_whatsapp' else 'whatsapp' end;
  if (wanted=any(lead_routing.reply_inbox_routes(p_id))) is not true
    then raise exception 'REPLY_ROUTE_UNAVAILABLE' using errcode='55000'; end if;
  if p_linked then return public.app_marketplace_contact_reply(p_agency,p_id,p_key,p_body); end if;
  return public.app_marketplace_staff_reply(p_agency,p_id,p_key,p_body);
end $function$


-- public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)
CREATE OR REPLACE FUNCTION public.app_marketplace_staff_can_dispatch(p_id bigint, p_key uuid, p_route text, p_recipient text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare
  source_channel text;
  owner record;
begin
  if auth.uid() is null or p_key is null or p_recipient is null or p_recipient !~ '^[0-9]{5,30}$'
     or (public.app_marketplace_channel_settings()->>'send_enabled')::boolean is not true then
    return false;
  end if;
  select g.agency, g.staff, g.version::bigint as version, i.channel into owner
  from conversation c join marketplace_inquiry i on i.conversation=c.id
  cross join lateral public.app_marketplace_staff_scope(c.agency,c.id,null) g
  where c.id=p_id and c.account='1316430438228100' and c.closed_at is null
    and (c.id::text,c.agency,c.staff,c.version)=(g.id,g.agency,g.staff,g.version::bigint);
  if not found then return false; end if;
  if (p_route=any(lead_routing.reply_inbox_routes(p_id))) is not true
    or lead_routing.reply_inbox_staff(owner.agency) is distinct from owner.staff then return false; end if;
  source_channel := owner.channel;

  if p_route='linked_whatsapp' then
    return source_channel in ('website','messenger')
      and marketplace_verified_contact(p_id) is not distinct from p_recipient
      and exists(select from marketplace_contact_staff_reply r
        join marketplace_transport_attempt a on a.id=r.request_id
        where (r.request_id,r.conversation,r.agency,r.staff,r.version,r.subject)=
          (p_key,p_id,owner.agency,owner.staff,owner.version,auth.uid())
          and r.state='sending' and a.channel='whatsapp' and a.peer_hash=sha256(convert_to(p_recipient,'UTF8'))
          and a.provider_id is null and a.delivery is null);
  end if;

  if p_route is distinct from source_channel or p_route not in ('whatsapp','messenger')
    or not exists(select from marketplace_transport_target(p_id) dst
      where (dst.channel,dst.recipient)=(p_route,p_recipient))
    or exists(select from conversation c join conversation held using(account,peer_key)
      where c.id=p_id and held.closed_at is null and held.kind='clarification'
        and held.pending_reason<>'customer_contact_preference') then
    return false;
  end if;
  return exists(select from marketplace_staff_reply r
    where (r.request_id,r.conversation,r.agency,r.staff,r.version,r.subject)=
          (p_key,p_id,owner.agency,owner.staff,owner.version,auth.uid())
      and not exists(select from mahmuda_legacy_inquiry b where b.conversation=r.conversation and b.stopped_through>=r.created_at)
      and case p_route
        when 'whatsapp' then exists(select from send_attempt a
          where (a.request_id,a.conversation,a.subject,a.owner_version)=(r.request_id,r.conversation,r.subject,r.version)
            and a.body_digest=sha256(convert_to(r.body,'UTF8')) and a.state='sending'
            and a.provider_id is null and a.delivery is null)
        when 'messenger' then exists(select from marketplace_page_send s
          join marketplace_transport_attempt a on a.id=s.request_id
          where s.request_id=r.request_id and s.state='sending' and a.channel='messenger'
            and a.peer_hash=sha256(convert_to(p_recipient,'UTF8')) and a.provider_id is null and a.delivery is null)
      end);
end $function$


-- public.app_marketplace_verified_reply(text,bigint,bigint,uuid,uuid)
CREATE OR REPLACE FUNCTION public.app_marketplace_verified_reply(p_agency text, p_id bigint, p_version bigint, p_subject uuid, p_key uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
 select r.body from marketplace_staff_reply r join conversation c on c.id=r.conversation join peer_lane l using(account,peer_key)
   where (r.agency,r.conversation,r.version,r.subject,r.request_id)=(p_agency,p_id,p_version,p_subject,p_key)
   and (c.agency,c.staff,c.version)=(r.agency,r.staff,r.version) and c.closed_at is null and (l.lane='central' or (l.lane='legacy' and lead_routing.mahmuda_legacy_route(c.id)))
   and not exists(select from mahmuda_legacy_inquiry b where b.conversation=p_id and b.stopped_through>=r.created_at)
   and exists(select from marketplace_write_control where singleton and enabled)
   and exists(select from lead_routing.owner_scope(p_id,p_subject) s where (s.agency_id,s.owner_version)=(p_agency,p_version))
   and (p_agency in ('alislah','srp','ayman','thawabet','mahmuda') or lead_routing.marketplace_member_role(c.agency,c.staff,p_subject)='staff')
   and not exists(select from marketplace_consent pref where (pref.account,pref.peer_key)=(c.account,c.peer_key) and pref.opted_out)
   and not exists(select from conversation hold where (hold.account,hold.peer_key)=(c.account,c.peer_key) and hold.closed_at is null
     and hold.kind='clarification' and hold.pending_reason<>'customer_contact_preference')
   and exists(select from event e join message m using(account,provider_event) where e.conversation=c.id
     and m.occurred_at between now()-interval '24 hours' and now() and e.provider_event not like 'web:%'
     and coalesce(m.content->>'type','')<>'reaction')
$function$


-- public.app_marketplace_staff_reply(text,bigint,uuid,text)
CREATE OR REPLACE FUNCTION public.app_marketplace_staff_reply(p_agency text, p_id bigint, p_key uuid, p_body text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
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
end $function$


-- public.app_marketplace_staff_scope(text,bigint,bigint)
CREATE OR REPLACE FUNCTION public.app_marketplace_staff_scope(p_agency text, p_id bigint DEFAULT NULL::bigint, p_before bigint DEFAULT NULL::bigint)
 RETURNS TABLE(id text, agency text, staff text, version text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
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
end $function$



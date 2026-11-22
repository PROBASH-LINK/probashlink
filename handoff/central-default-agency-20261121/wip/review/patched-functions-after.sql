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
    target:=lead_routing.central_default_target(p_account,peer,p_event,p_content,slot);
    if target is not null then null;
    elsif slot is not null then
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
  else perform lead_routing.marketplace_save(target,p_event,p_at,p_content);
    perform lead_routing.central_default_saved(target,p_event); end if;
  return 'central';
end $function$


-- lead_routing.assign_pending(bigint,text)
CREATE OR REPLACE FUNCTION lead_routing.assign_pending(p_id bigint, p_account text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
declare context marketplace_inquiry%rowtype; inquiry conversation%rowtype; previous integer; picked record; reason text; fallback text;
begin
  select * into context from marketplace_inquiry where conversation=p_id;
  if not found then perform lead_routing.assign_campaign_pending(p_id,p_account); return; end if;
  perform 1 from lead_routing.cursor where account=p_account for update;
  if not found then raise exception 'Routing cursor unavailable'; end if;
  select * into strict inquiry from conversation where id=p_id and account=p_account and closed_at is null for update;
  if inquiry.staff is not null or inquiry.kind<>'inquiry' then return; end if;
  -- A Central WhatsApp inquiry with no customer-selected agency belongs to the configured default agency.
  if inquiry.preferred_agency is null and context.channel='whatsapp' and context.requested_agency is null then
    fallback:=lead_routing.central_default_claim(p_id,p_account);
  end if;
  perform lead_routing.refresh_marketplace_directory(false);
  if exists (select from ingress_control where account=p_account and not allocation_paused) then
    select a.position into previous from lead_routing.cursor cur join agency a on a.id=cur.last_agency where cur.account=p_account;
    select a.id as agency,s.id as staff into picked from agency a
      join staff s on s.agency=a.id left join staff prior on (prior.agency,prior.id)=(a.id,a.last_staff)
      where a.approved and a.receiving and a.connection_verified_until>now()
        and (inquiry.preferred_agency is null or a.id=inquiry.preferred_agency) and (fallback is null or a.id=fallback)
        and (fallback is not null or exists (select from public_offers offer where offer.agency=a.id and (context.service is null or offer.id=context.service)
          and ((offer.country=context.country and offer.work=context.work) or
           (inquiry.campaign='marketplace-human' and context.channel in ('website','whatsapp')
            and a.id in ('alislah','thawabet','srp','mahmuda','ayman')
            and exists(select from lead_routing.audit mark where mark.conversation=p_id and mark.decision='customer_requested_human_routing')
            and exists(select from lead_routing.marketplace_service topic where topic.id=offer.id and topic.opportunity_type='information')
            and (context.country is null or offer.country=context.country)
            and (context.work is null or offer.work=context.work)))))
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
      if inquiry.preferred_agency is null and fallback is null then update lead_routing.cursor set last_agency=picked.agency where account=p_account; end if;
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
 select c.id,coalesce(c.agency,c.preferred_agency,i.requested_agency,(select d.agency from lead_routing.central_default_inquiry d where d.conversation=c.id)),c.staff,c.version,i.channel,
 i.created_at,c.closed_at,c.kind,c.pending_reason,c.peer_key,c.account
 from conversation c join marketplace_inquiry i on i.conversation=c.id
 where c.account='1316430438228100' and (p_id is null or p_id=c.id)
 and (p_agency is null or p_agency=coalesce(c.agency,c.preferred_agency,i.requested_agency,(select d.agency from lead_routing.central_default_inquiry d where d.conversation=c.id)))
 and (i.channel='website' or (i.channel='whatsapp' and exists(select from peer_lane l
   where (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central'))))
$function$



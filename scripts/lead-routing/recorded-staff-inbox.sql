-- A statement snapshot of the earlier routing authority. Return only fields
-- backed by assigned inquiries and the history of this agency's conversation.
create function public.app_marketplace_recorded_inbox(p_agency text,p_scope text,p_id bigint,p_before bigint,
  p_before_time timestamptz,p_before_event text)
returns jsonb language plpgsql stable security definer set search_path='' as $body$
declare lead jsonb; items jsonb; messages jsonb; personal text;
begin
  if p_agency is null or p_agency not in ('alislah','thawabet','srp','mahmuda','ayman')
     or p_scope is null or p_scope not in ('agency','staff') or auth.uid() is null
     or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2') or app_private.session_is_active() is not true then
    raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501';
  end if;
  if (p_before_time is null)<>(p_before_event is null) or (p_id is null and p_before_time is not null)
     or (p_id is not null and p_before is not null) then raise exception 'INVALID_CURSOR' using errcode='22023'; end if;
  if p_scope='agency' then
    if lead_routing.agency_inbox_supervisor(p_agency) is not true then
      raise exception 'AGENCY_ADMIN_REQUIRED' using errcode='42501'; end if;
  else
    select s.id into personal from lead_routing.staff s join lead_routing.agency a on a.id=s.agency
    join lead_routing.marketplace_directory_staff() d on (d.agency,d.staff,d.subject)=(s.agency,s.id,s.auth_user_id)
    where s.agency=p_agency and s.auth_user_id=auth.uid() and s.staff_role='Staff' and s.active and not s.suspended
      and s.lead_permission and s.membership_verified_until>statement_timestamp() and a.approved
      and a.connection_verified_until>statement_timestamp();
    if personal is null then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501'; end if;
  end if;
  with visible as (
    select c.id sort_id,c.id::text id,c.agency,c.staff,c.version::text version,c.closed_at is null as open,
      i.channel,i.country,i.work
    from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation=c.id
    where c.agency=p_agency and c.staff is not null and (p_id is null or c.id=p_id)
      and (p_before is null or c.id<p_before) and (p_scope='agency' or
        (c.staff=personal and exists(select from public.app_marketplace_staff_scope(p_agency,c.id,null) g where
          (g.id,g.agency,g.staff,g.version)=(c.id::text,c.agency,c.staff,c.version::text))))
    order by c.id desc limit 51
  ) select coalesce(jsonb_agg(to_jsonb(v)-'sort_id' order by v.sort_id desc),'[]') into items from visible v;
  if p_id is null then
    return jsonb_build_object('mode','recorded','assignments',items-50,'nextBefore',
      case when jsonb_array_length(items)>50 then items->49->>'id' end);
  end if;
  lead:=items->0;
  if lead is null then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(h) order by h.occurred_at desc,h.provider_event desc),'[]') into messages from (
    select m.provider_event,m.occurred_at,m.kind,regexp_replace(m.body,
      '(?:https?://[^[:space:]]*[?&]text=)?PL-CONNECT(?:[[:space:]]|%20|[+])+[a-f0-9]{64}',
      '[যোগাযোগের যাচাইকরণ কোড গোপন রাখা হয়েছে]','gi') as body
    from lead_routing.communication_history m where m.conversation=p_id and (m.agency is null or m.agency=p_agency)
      and (p_before_time is null or (m.occurred_at,m.provider_event)<(p_before_time,p_before_event))
    order by m.occurred_at desc,m.provider_event desc limit 51
  ) h;
  return jsonb_build_object('mode','recorded','lead',lead,'messages',messages-50,'next',
    case when jsonb_array_length(messages)>50 then jsonb_build_object(
      'beforeTime',messages->49->>'occurred_at','beforeEvent',messages->49->>'provider_event') end);
end $body$;

-- Serialize new Staff drafts against the proven per-channel consent writer.
-- Use the same lock namespace as the later consent package.
create function lead_routing.recorded_consent_write_lock() returns trigger
language plpgsql set search_path='' as $body$
begin
  perform pg_advisory_xact_lock(hashtextextended('marketplace-contact:'||new.account||':'||new.peer_key,0));
  return new;
end $body$;

create function lead_routing.recorded_staff_reply_stop() returns trigger
language plpgsql set search_path='' as $body$
declare c lead_routing.conversation%rowtype; peer text; linked text;
begin
  select * into strict c from lead_routing.conversation where id=new.conversation for share;
  if tg_table_name='marketplace_contact_staff_reply' then
    select wa_peer into strict linked from lead_routing.marketplace_contact_link where conversation=c.id for share;
  end if;
  for peer in select distinct k from unnest(array[c.peer_key,linked]) k where k is not null order by k loop
    perform pg_advisory_xact_lock_shared(hashtextextended('marketplace-contact:'||c.account||':'||peer,0));
    if exists(select from lead_routing.marketplace_consent s where s.account=c.account and s.peer_key=peer and s.opted_out) then
      raise exception 'CUSTOMER_CONTACT_STOPPED' using errcode='55000';
    end if;
  end loop;
  return new;
end $body$;

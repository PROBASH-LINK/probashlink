-- An agency supervisor can view their agency. Preparing a reply additionally
-- requires the signed-in Staff actor's exact current assignment and version.
create function lead_routing.reply_inbox_staff(p_agency text)
returns text language sql stable set search_path='' as $body$
  select s.id from lead_routing.staff s join lead_routing.agency a on a.id=s.agency
  where s.agency=p_agency and s.auth_user_id=auth.uid() and s.staff_role='Staff'
    and s.active and not s.suspended and s.lead_permission and s.membership_verified_until>statement_timestamp()
    and a.approved and a.connection_verified_until>statement_timestamp()
    and app_private.session_is_active() is true and coalesce(auth.jwt()->>'aal','') in ('aal1','aal2')
    and case when s.agency in ('alislah','ayman','mahmuda','srp','thawabet') then
      exists(select from lead_routing.marketplace_directory_staff() d
        where (d.agency,d.staff,d.subject)=(s.agency,s.id,s.auth_user_id))
    else lead_routing.marketplace_member_role(s.agency,s.id,s.auth_user_id)='staff' end
$body$;

-- No addresses leave this helper. The linked route is explicitly verified by
-- this conversation, its official account, and both independent peer keys.
create function lead_routing.reply_inbox_routes(p_id bigint)
returns text[] language sql stable set search_path='' as $body$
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
$body$;

create function public.app_marketplace_work_inbox(p_agency text,p_scope text default 'staff',p_staff text default null,
  p_view text default 'all',p_status text default null,p_before bigint default null,p_id bigint default null,
  p_counts_only boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $body$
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
end $body$;

create function public.app_marketplace_inbox_detail(p_agency text,p_scope text,p_id bigint,p_before_time timestamptz default null,
  p_before_event text default null,p_profile_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $body$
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
end $body$;

create function public.app_marketplace_prepare_inbox_reply(p_agency text,p_id bigint,p_version bigint,
  p_key uuid,p_body text,p_linked boolean)
returns text language plpgsql security definer set search_path='' as $body$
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
end $body$;

-- Older callers and existing service-only approved templates share the draft
-- tables. Serialize only the key here. They keep their own authorization.
create function lead_routing.reply_inbox_request_key() returns trigger
language plpgsql set search_path='' as $body$
begin
  perform pg_advisory_xact_lock(hashtextextended('inbox-reply:'||new.request_id::text,0));
  if (tg_table_name='marketplace_staff_reply' and exists(select from lead_routing.marketplace_contact_staff_reply where request_id=new.request_id))
    or (tg_table_name='marketplace_contact_staff_reply' and exists(select from lead_routing.marketplace_staff_reply where request_id=new.request_id))
    then raise exception 'REQUEST_CONFLICT' using errcode='23505'; end if;
  return new;
end $body$;

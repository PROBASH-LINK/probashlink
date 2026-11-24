-- Metadata from the existing routing directory and staff-bound official Meta readers.
-- This adapter has no provider clients, outbound operations, or campaign configuration writers.
begin;
create function app_private.s16_channel_flags(p_thread uuid,p_conversation bigint,p_agency text) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare reply_window text:='unknown'; preference text:='unknown'; takeover text:='unknown';
begin
  begin
    -- Native dispatch also consults other conversations for the same peer. Only this bound thread's
    -- clock and consent observations are appropriate for a staff-facing read model.
    select case when count(*)=0 then 'unknown' when bool_or(e.received_at>statement_timestamp()-interval '24 hours' and
      (case when e.channel='whatsapp' and e.payload->>'timestamp' ~ '^[0-9]{1,12}$' then to_timestamp((e.payload->>'timestamp')::double precision)
       when e.channel='messenger' and e.payload->>'timestamp' ~ '^[0-9]{1,15}$' then to_timestamp((e.payload->>'timestamp')::double precision/1000) end)
        between statement_timestamp()-interval '24 hours' and statement_timestamp()+interval '5 minutes') then 'open' else 'closed' end
      into reply_window from lead_routing.official_meta_thread t join lead_routing.official_meta_event e
        on e.thread=t.id and (e.channel,e.account,e.peer)=(t.channel,t.account,t.peer) where t.id=p_thread and e.kind='message';
    -- Positive opt-out evidence only. A missing STOP or an open reply window is never represented as consent.
    if exists(select from lead_routing.official_meta_thread t join lead_routing.official_meta_event e
      on e.thread=t.id and (e.channel,e.account,e.peer)=(t.channel,t.account,t.peer) where t.id=p_thread and e.kind='message'
      and lower(btrim(coalesce(e.payload#>>'{text,body}',e.payload#>>'{message,text}'))) in
        ('stop','unsubscribe','do not contact me','বন্ধ','বন্ধ করুন','মেসেজ দেবেন না')) then preference:='stop_observed';reply_window:='closed';end if;
  exception when undefined_table or undefined_column or undefined_function or invalid_schema_name then null; end;
  begin
    select h.state into takeover from lead_routing.marketplace_handover h join lead_routing.conversation c on c.id=h.conversation
      where c.id=p_conversation and c.agency=p_agency and c.staff=app_private.s16_roster(p_agency)
      and (h.state='awaiting_staff' or h.state='staff_active' and h.taken_by=auth.uid())
      and exists(select from lead_routing.audit a where (a.conversation,a.version,a.agency,a.staff)=(c.id,c.version,c.agency,c.staff)
        and ((h.state='staff_active' and a.decision='staff_took_over' and a.actor=auth.uid()::text)
          or (h.state='awaiting_staff' and a.decision='human_assistance_requested')));
  exception when undefined_table or undefined_column or undefined_function or invalid_schema_name then null; end;
  return jsonb_build_object('replyWindow',coalesce(reply_window,'unknown'),'preference',preference,'takeover',coalesce(takeover,'unknown'));
end $$;

create function app_private.s16_channel_part(p_agency text,part text,q text,filter_status text,page_offset int,page_size int,keys jsonb) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare source_sql text; n bigint; attributed bigint; items jsonb:='[]'; state text; required_key text; allow_count boolean;
begin
  required_key:=case part when 'campaigns' then 'campaign.view' when 'whatsappMessages' then 'whatsapp.view'
    when 'messengerMessages' then 'messenger.view' when 'facebookComments' then 'facebook.comment.view' end;
  if required_key is null then raise invalid_parameter_value;end if;
  if not coalesce(keys ? required_key,false) then state:='denied';
  elsif app_private.s16_roster(p_agency) is null or to_regprocedure('lead_routing.marketplace_work_visible(text,text,bigint)') is null then state:='unavailable';
  else begin
    allow_count:=keys ?& array['campaign.report.view','inquiry.view'];
    if part='campaigns' then
      -- A routing campaign is not a provider ad campaign. A current member must own a linked inquiry.
      source_sql:=$source$select 'campaign-'||encode(sha256(convert_to(ca.campaign,'UTF8')),'hex') as id,
        left(ca.campaign,200) label,case when ca.enabled then 'routing_enabled' else 'routing_disabled' end status,
        'campaign-routing'::text source,null::timestamptz at,
        case when $6 then count(*) end n,'{}'::jsonb flags
        from lead_routing.campaign_agency ca join lead_routing.conversation c
          on (c.agency,c.campaign)=(ca.agency,ca.campaign) and c.kind='inquiry' and c.closed_at is null
        where ca.agency=$1 and c.staff=app_private.s16_roster($1) and app_private.s16_work_owned($1,c.id)
          and length(btrim(ca.campaign)) between 1 and 200 and ca.campaign !~ '[[:cntrl:]]'
        group by ca.campaign,ca.enabled$source$;
    elsif part in ('whatsappMessages','messengerMessages') then
      -- Preserve the canonical reader's recent 200-entry window and its native sender/receipt correlation.
      source_sql:=$source$select m.direction||'-'||encode(sha256(convert_to(m.channel||':'||m.id,'UTF8')),'hex') id,
        (case m.channel when 'whatsapp' then 'WhatsApp' else 'Messenger' end)||' · #'||t.inquiry label,
        case when m.direction='inbound' then 'received' when m.delivery_status in ('queued','sending','accepted','sent','delivered','read','failed','uncertain')
          then m.delivery_status else 'unknown' end status, m.channel source,m.received_at at,null::bigint n,
        app_private.s16_channel_flags(t.id,t.inquiry,$1) flags
        from public.official_meta_staff_messages($1) m join lead_routing.official_meta_thread t
          on t.id::text=m.thread and t.inquiry::text=m.inquiry and t.channel=m.channel
        where m.direction in ('inbound','outbound') and (t.channel,t.account)=
          (case $7 when 'whatsappMessages' then 'whatsapp' else 'messenger' end,
           case $7 when 'whatsappMessages' then '1495328603655136' else '1444015505466912' end)
          and app_private.s16_work_owned($1,t.inquiry)
          and (m.direction='inbound' and exists(select from lead_routing.official_meta_event e where e.id::text=m.id
              and e.thread=t.id and e.kind='message' and (e.channel,e.account,e.peer)=(t.channel,t.account,t.peer))
            or m.direction='outbound' and exists(select from lead_routing.official_meta_reply r join lead_routing.conversation c on c.id=t.inquiry
              where r.request_id::text=m.id and r.thread=t.id and r.ownership_version=c.version))$source$;
    else
      -- Comments are readable only after the existing native operator explicitly binds the verified Page comment to an inquiry.
      source_sql:=$source$select 'comment-'||encode(sha256(convert_to(x.provider_id,'UTF8')),'hex') id,
        'Facebook · #'||x.inquiry label,x.state status,'facebook_comment'::text source,
        x.observed_at at,null::bigint n,'{}'::jsonb flags
        from jsonb_to_recordset(public.official_meta_staff_interactions($1)) r(surface text,provider_id text,inquiry text,state text)
        join lead_routing.official_meta_interaction x on x.surface=r.surface and x.provider_id=r.provider_id and x.inquiry::text=r.inquiry
        where x.surface='comment' and x.detail->>'account'='1444015505466912' and x.state in ('open','edited','removed')
        and app_private.s16_work_owned($1,x.inquiry)$source$;
    end if;
    execute 'with matched as materialized (select * from ('||source_sql||') entries where ($2='''' or position(lower($2) in lower(label))>0) and ($3='''' or status=$3)),
      page as (select * from matched order by at desc nulls last,id limit $5 offset $4)
      select (select count(*) from matched),(select coalesce(sum(n),0)::bigint from matched),
        coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(''id'',id,''label'',label,''status'',status,''source'',source,''updatedAt'',at,
          ''attributedInquiries'',n))||flags order by at desc nulls last,id),''[]''::jsonb) from page'
      into n,attributed,items using p_agency,q,filter_status,page_offset,page_size,allow_count,part;
    state:=case when n=0 then 'empty' else 'available' end;
  exception when undefined_table or undefined_column or undefined_function or invalid_schema_name or insufficient_privilege then
    state:='unavailable';n:=null;attributed:=null;items:='[]';end;
  end if;
  return jsonb_build_object('state',state,'total',n,'items',items,'attributed',case when part='campaigns' and allow_count then attributed end);
end $$;

create function app_private.s16_channel_metric(key text,result jsonb) returns jsonb
language sql immutable security invoker set search_path='' as $$
 select jsonb_build_object('key',key,'label',case key when 'campaigns' then 'Assigned routing campaigns'
   when 'campaignAssignedInquiries' then 'Assigned campaign-linked inquiries' when 'whatsappMessages' then 'Recent assigned WhatsApp messages'
   when 'messengerMessages' then 'Recent assigned Messenger messages' when 'facebookComments' then 'Recent assigned Page comments' end,
   'state',result->'state','value',result->'total')
$$;

create function app_private.s16_channel_metrics(p_agency text,keys jsonb) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare metrics jsonb:='[]'; part text; result jsonb;
begin
  foreach part in array array['campaigns','whatsappMessages','messengerMessages','facebookComments'] loop
    result:=app_private.s16_channel_part(p_agency,part,'','',0,0,keys);
    metrics:=metrics||jsonb_build_array(app_private.s16_channel_metric(part,result));
    if part='campaigns' then
      metrics:=metrics||jsonb_build_array(app_private.s16_channel_metric('campaignAssignedInquiries',case when keys ?& array['campaign.view','campaign.report.view','inquiry.view']
        then jsonb_build_object('state',result->'state','total',result->'attributed') else '{"state":"denied","total":null}'::jsonb end));
    end if;
  end loop;
  return metrics;
end $$;

-- A request is a staff action. A worker's provider acknowledgement is only an inbox status.
create function app_private.s16_channel_history(p_agency text) returns table(id text,label text,at timestamptz)
language plpgsql stable security invoker set search_path='' as $$
declare keys jsonb:=app_private.s16_keys(p_agency);
begin
  if not (keys ?& array['marketing.dashboard.view','audit.view']) then raise insufficient_privilege;end if;
  if not (keys ?| array['whatsapp.view','messenger.view']) then return;end if;
  if app_private.s16_roster(p_agency) is null or to_regprocedure('lead_routing.marketplace_work_visible(text,text,bigint)') is null then
    raise exception 'COMMUNICATION_ACTIVITY_UNAVAILABLE' using errcode='55000';end if;
  return query select 'official-'||encode(sha256(convert_to(r.request_id::text,'UTF8')),'hex'),
    'official.'||t.channel||'.reply_requested',r.created_at
    from lead_routing.official_meta_reply r join lead_routing.official_meta_thread t on r.thread=t.id
    join lead_routing.conversation c on c.id=t.inquiry and c.agency=p_agency and r.ownership_version=c.version
    where r.subject=auth.uid() and app_private.s16_work_owned(p_agency,c.id)
      and ((keys?'whatsapp.view' and (t.channel,t.account)=('whatsapp','1495328603655136'))
        or (keys?'messenger.view' and (t.channel,t.account)=('messenger','1444015505466912')));
exception when undefined_table or undefined_function or undefined_column or invalid_schema_name then
  raise exception 'COMMUNICATION_ACTIVITY_UNAVAILABLE' using errcode='55000';
end $$;

create function public.s16_marketing_channel(p_agency text,p_section text,p_query text,p_status text,p_offset int,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare keys jsonb:=app_private.s16_keys(p_agency); part text; result jsonb; metrics jsonb:='[]'; rows jsonb:='[]'; n bigint:=0;
  unknown_source boolean:=false; page jsonb; state text; more boolean;
begin
  if p_section is null or p_section not in ('campaigns','inbox') or p_query is null or p_status is null or length(p_query)>80 or length(p_status)>40
    or p_query~'[[:cntrl:]]' or p_status~'[[:cntrl:]]' or p_offset is null or p_offset not between 0 and 100000 or p_limit is null or p_limit not between 1 and 50 then raise invalid_parameter_value;end if;
  if not coalesce(keys?'marketing.dashboard.view',false) or (p_section='campaigns' and not keys?'campaign.view')
    or (p_section='inbox' and not (keys ?| array['whatsapp.view','messenger.view','facebook.comment.view'])) then raise insufficient_privilege;end if;
  if p_section='campaigns' then
    result:=app_private.s16_channel_part(p_agency,'campaigns',p_query,p_status,p_offset,p_limit,keys);
    metrics:=jsonb_build_array(app_private.s16_channel_metric('campaigns',result),
      app_private.s16_channel_metric('campaignAssignedInquiries',case when keys ?& array['campaign.report.view','inquiry.view']
        then jsonb_build_object('state',result->'state','total',result->'attributed') else '{"state":"denied","total":null}'::jsonb end));
    n:=(result->>'total')::bigint;page:=result->'items';state:=result->>'state';more:=coalesce(n>p_offset+p_limit,false);
  else
    foreach part in array array['whatsappMessages','messengerMessages','facebookComments'] loop
      result:=app_private.s16_channel_part(p_agency,part,p_query,p_status,0,200,keys);
      metrics:=metrics||jsonb_build_array(app_private.s16_channel_metric(part,result));
      if result->>'state'='unavailable' then unknown_source:=true;end if;
      rows:=rows||(result->'items');n:=n+coalesce((result->>'total')::int,0);
    end loop;
    select coalesce(jsonb_agg(value order by (value->>'updatedAt')::timestamptz desc nulls last,value->>'id'),'[]') into page
      from (select value from jsonb_array_elements(rows) order by (value->>'updatedAt')::timestamptz desc nulls last,value->>'id' limit p_limit offset p_offset) sub;
    more:=n>p_offset+p_limit;
    state:=case when n>0 then 'available' when unknown_source then 'unavailable' else 'empty' end;
    if unknown_source then n:=null;end if;
  end if;
  return jsonb_build_object('role','marketing_staff','agencyId',p_agency,'section',p_section,'state',state,'asOf',statement_timestamp(),
    'rows',page,'metrics',metrics,'total',n,'hasMore',more);
end $$;
revoke all on function app_private.s16_channel_flags(uuid,bigint,text),app_private.s16_channel_part(text,text,text,text,int,int,jsonb),
 app_private.s16_channel_metric(text,jsonb),app_private.s16_channel_metrics(text,jsonb),app_private.s16_channel_history(text),public.s16_marketing_channel(text,text,text,text,int,int)
 from public,anon,authenticated,service_role;
grant execute on function public.s16_marketing_channel(text,text,text,text,int,int) to authenticated;
commit;

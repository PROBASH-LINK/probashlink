-- Phase 4 Master monitoring. One fact per customer inquiry, one predicate per clickable number.
begin;

-- Current routing evidence for a single pending drill row. This reads the
-- allocator's published coverage, roster and retry gates without claiming work.
create function lead_routing.phase4_pending_routing(p_id bigint)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  c lead_routing.conversation%rowtype; preferred text; handover text; blocker text;
  options jsonb; retryable boolean;
begin
  select owner.* into strict c from lead_routing.conversation owner
  where owner.id=p_id and owner.staff is null and owner.closed_at is null;
  select case when c.kind='clarification' then i.requested_agency else c.preferred_agency end into strict preferred
  from lead_routing.marketplace_inquiry i where i.conversation=c.id;
  handover := lead_routing.marketplace_routing_handover_status(c.id);
  retryable := c.pending_reason in ('preferred_agency_unavailable_consent_required','no_eligible_campaign_staff','allocation_paused');
  blocker := case
    when exists(select from lead_routing.marketplace_consent o
      where (o.account,o.peer_key)=(c.account,c.peer_key) and o.opted_out) then 'customer_opted_out'
    when handover='conflicting_preference' then 'conflicting_preference'
    when c.kind<>'inquiry' then coalesce(c.pending_reason,'inquiry_context_required')
    when c.campaign is null or c.campaign not in ('marketplace','marketplace-human') then 'routing_review_required'
    when c.campaign='marketplace-human' and (handover is distinct from 'awaiting_staff'
      or c.pending_reason='human_context_review_required') then 'human_context_review_required'
    when retryable is not true then coalesce(c.pending_reason,'routing_review_required')
    when not exists(select from lead_routing.marketplace_write_control where singleton and enabled) then 'central_writes_paused'
    when not exists(select from lead_routing.ingress_control where account=c.account and not allocation_paused) then 'allocation_paused'
    when not exists(select from lead_routing.cursor cur where cur.account=c.account) then 'routing_cursor_missing'
  end;

  with coverage as materialized (
    select o.id from lead_routing.marketplace_covered_agencies(c.id) o(id)
    where c.kind='inquiry' and c.campaign in ('marketplace','marketplace-human')
      and (preferred is null or o.id=preferred)
  ), candidates as (
    select a.id,a.position,a.approved,a.receiving,a.connection_verified_until,(o.id is not null) as covered
    from lead_routing.agency a left join coverage o on o.id=a.id
    where a.id in ('alislah','thawabet','srp','mahmuda','ayman')
      and (a.id=preferred or (preferred is null and o.id is not null))
  ), reasons as (
    select a.id,a.position,case
      when c.kind<>'inquiry' or c.campaign is null or c.campaign not in ('marketplace','marketplace-human') then blocker
      when not a.covered then coalesce(case when blocker in ('human_context_review_required','conflicting_preference')
        then blocker end,'topic_not_covered')
      when not a.approved or not a.receiving then 'agency_not_receiving'
      when (a.connection_verified_until>statement_timestamp()) is not true then 'agency_connection_expired'
      else coalesce(lead_routing.marketplace_agency_staff_gap(a.id,c.id),blocker,
        case when c.marketplace_retry_at>statement_timestamp() then 'retry_scheduled' else 'ready_for_retry' end)
    end as reason from candidates a
  )
  select coalesce(jsonb_agg(jsonb_build_object('agency',r.id,'reason',r.reason) order by r.position,r.id),'[]'::jsonb)
  into options from reasons r;
  return jsonb_build_object('routingOptions',options,
    'routingBlocker',coalesce(blocker,case when options='[]'::jsonb then 'topic_not_covered' end),
    'lastWaitReason',coalesce(c.marketplace_wait_reason,c.pending_reason));
end $$;
revoke all on function lead_routing.phase4_pending_routing(bigint) from public,anon,authenticated,service_role;

create function public.app_master_inquiry_report(
  p_org uuid, p_from date default null, p_to date default null,
  p_start_time time default null, p_end_time time default null, p_agency text default null,
  p_channel text default null, p_metric text default null, p_drill_agency text default null,
  p_staff text default null, p_before bigint default null, p_as_of timestamptz default null,
  p_revision text default null
) returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare
  agency_ids constant text[] := array['alislah','thawabet','srp','mahmuda','ayman'];
  metric_names constant text[] := array['inquiries','assigned','awaiting','pending','firstReplies',
    'followups','completed','ai','requested','taken','open','today','overdue','waitingFirst','timedFirst'];
  reference_time timestamptz := coalesce(p_as_of,statement_timestamp());
  report_window tstzrange;
  base_counts jsonb;
  result jsonb;
  signature text;
begin
  perform lead_routing.require_marketplace_master(p_org);
  if (p_from is null)<>(p_to is null) or (p_start_time is null)<>(p_end_time is null)
    or (p_start_time is not null and p_from is null)
    or not isfinite(p_from) or not isfinite(p_to) or p_from>p_to
    or (p_from=p_to and p_start_time>p_end_time)
    or p_start_time>=time '24:00' or p_end_time>=time '24:00'
    or extract(second from p_start_time)<>0 or extract(second from p_end_time)<>0
    or p_channel not in ('website','whatsapp','messenger')
    or (p_agency is not null and p_agency<>'__central' and not (p_agency=any(agency_ids)))
    or (p_drill_agency is not null and p_drill_agency<>'__central' and not (p_drill_agency=any(agency_ids)))
    or (p_agency is not null and p_drill_agency is not null and p_agency<>p_drill_agency)
    or (p_metric is not null and not (p_metric=any(metric_names)))
    or (p_staff is not null and (coalesce(p_drill_agency,p_agency) is null or length(p_staff) not between 1 and 120))
    or (p_metric is null and (p_drill_agency is not null or p_staff is not null or p_before is not null))
    or (p_as_of is null)<>(p_revision is null) or p_revision !~ '^[a-f0-9]{64}$'
    or (p_metric is not null and p_revision is null)
    or p_before<=0 or not isfinite(reference_time) or reference_time>statement_timestamp()
  then raise exception 'INVALID_REPORT_FILTER' using errcode='22023'; end if;

  if p_from is null then report_window:=tstzrange(null,null,'()');
  elsif p_start_time is null then
    report_window:=tstzrange(p_from::timestamp at time zone 'Asia/Dhaka',
      (p_to+1)::timestamp at time zone 'Asia/Dhaka','[)');
  else
    report_window:=tstzrange((p_from+p_start_time) at time zone 'Asia/Dhaka',
      ((p_to+p_end_time)+interval '1 minute') at time zone 'Asia/Dhaka','[)');
  end if;
  if exists(select from unnest(agency_ids) a(id) left join lead_routing.marketplace_profile p on p.agency=a.id
      where p.agency is null) then raise exception 'REPORT_AGENCY_DIRECTORY_INCOMPLETE' using errcode='PT503'; end if;
  select jsonb_object_agg(k,0) into base_counts from unnest(metric_names) k;

  with scoped as (
    select f.*, (select max(t.at) from unnest(f.completion_times) t(at)
      where report_window @> t.at and t.at<=reference_time) as completed_at,
      coalesce(f.agency,f.routing_preference,'__central') as report_agency,
      (p_from is null or report_window @> f.created_at) as in_cohort,
      due.active as active_followup,due.today as due_today,due.overdue as due_overdue,
      case when f.can_await_staff_reply and f.staff is not null and not f.has_staff_reply
        and (f.work_status is distinct from 'completed' or f.awaiting_reply)
        and f.assigned_at<=reference_time then floor(extract(epoch from reference_time-f.assigned_at))::bigint end as first_wait_seconds
    from lead_routing.phase4_inquiry_facts f
    cross join lateral lead_routing.marketplace_followup_flags(f.is_open,f.work_status,f.followup_at,reference_time) due
    where (f.created_at<=reference_time or (f.created_at is null and (f.assigned_at is null or f.assigned_at<=reference_time)))
      and (p_channel is null or f.channel=p_channel)
      and (coalesce(f.agency,f.routing_preference) is null or coalesce(f.agency,f.routing_preference)=any(agency_ids))
      and (p_agency is null or coalesce(f.agency,f.routing_preference,'__central')=p_agency)
  ), classified as (
    -- Activity metrics use the date of each business event. Current chat and
    -- handover states use the receipt-date cohort. Staff follow-ups use due time;
    -- yesterday's receipt can therefore appear in today's follow-up list.
    select f.*,array_remove(array[
      case when in_cohort and is_new_inquiry then 'inquiries' end,
      case when report_window @> assigned_at and assigned_at<=reference_time then 'assigned'
           when p_from is null and assigned_at is null and agency is not null and staff is not null then 'assigned' end,
      case when in_cohort and is_open and awaiting_reply then 'awaiting' end,
      case when in_cohort and is_open and is_pending then 'pending' end,
      case when (report_window @> first_staff_reply_at and first_staff_reply_at<=reference_time)
        or (p_from is null and first_reply_time_unknown) then 'firstReplies' end,
      case when report_window @> first_staff_reply_at and first_staff_reply_at<=reference_time
        and first_staff_reply_at>=assigned_at then 'timedFirst' end,
      case when active_followup and report_window @> followup_at then 'followups' end,
      case when (report_window @> completed_at and completed_at<=reference_time)
        or (p_from is null and is_completed and completed_at is null) then 'completed' end,
      case when in_cohort and is_open and handover_state='ai' then 'ai' end,
      case when in_cohort and is_open and handover_state='awaiting_staff' then 'requested' end,
      case when in_cohort and is_open and handover_state='staff_active' then 'taken' end,
      case when in_cohort and is_open and staff is not null then 'open' end,
      case when due_today and report_window @> followup_at then 'today' end,
      -- A window containing "now" includes the open overdue backlog carried into it.
      -- For a closed historical window count open items whose due time fell in that window.
      case when due_overdue
        and (report_window @> reference_time or report_window @> followup_at) then 'overdue' end,
      case when in_cohort and first_wait_seconds is not null then 'waitingFirst' end
    ],null) as flags,
    case when first_staff_reply_at>=assigned_at then floor(extract(epoch from first_staff_reply_at-assigned_at))::bigint end
      as first_reply_seconds
    from scoped f
  ), facts as materialized (
    select * from classified where cardinality(flags)>0
  ), directory as (
    select p.agency id,p.display_name as name,a.position from lead_routing.marketplace_profile p
    join lead_routing.agency a on a.id=p.agency where p.agency=any(agency_ids)
      and (p_agency is null or p_agency=p.agency)
    union all
    select '__central','Central · Agency pending',2147483647
    where p_agency='__central' or exists(select from facts where report_agency='__central')
  ), metric_groups as (
    select f.report_agency,f.staff,m.metric,count(*) as n,
      grouping(f.report_agency,f.staff) as level
    from facts f cross join lateral unnest(f.flags) m(metric)
    group by grouping sets ((m.metric),(f.report_agency,m.metric),(f.report_agency,f.staff,m.metric))
  ), counts as materialized (
    select report_agency,staff,level,jsonb_object_agg(metric,n) as metrics
    from metric_groups group by report_agency,staff,level
  ), staff_names as (
    select r.agency,r.staff,r.staff_name,1 as priority from lead_routing.phase4_staff_roster r
    where r.agency=any(agency_ids) and (p_agency is null or r.agency=p_agency)
    union all
    select distinct f.agency,f.staff,f.staff_name,2 from facts f where f.agency is not null and f.staff is not null
  ), roster as (
    select distinct on (agency,staff) agency,staff,coalesce(staff_name,staff) name
    from staff_names order by agency,staff,(staff_name is null),priority,staff_name
  ), response_times as (
    select f.agency,f.staff,
      round(avg(f.first_reply_seconds) filter(where 'timedFirst'=any(flags)))::bigint as mean_seconds,
      max(f.first_wait_seconds) filter(where 'waitingFirst'=any(flags)) as max_seconds
    from facts f where f.staff is not null group by f.agency,f.staff
  ), agency_report as (
    select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'counts',base_counts||coalesce(g.metrics,'{}'))
      order by a.position,a.id),'[]') as rows from directory a left join counts g on g.report_agency=a.id and g.level=1
  ), staff_report as (
    select coalesce(jsonb_agg(jsonb_build_object('agency',r.agency,'id',r.staff,'name',r.name,
      'counts',base_counts||coalesce(g.metrics,'{}'),'avgFirstReplySeconds',t.mean_seconds,
      'longestWaitSeconds',t.max_seconds) order by d.position,r.name,r.staff),'[]') as rows
    from roster r join directory d on d.id=r.agency
    left join counts g on (g.report_agency,g.staff)=(r.agency,r.staff) and g.level=0
    left join response_times t on (t.agency,t.staff)=(r.agency,r.staff)
  ), gaps as (
    select count(*) filter(where completion_time_missing) as completion_time,
      count(*) filter(where staff is not null and assigned_at is null) as assignment_time,
      count(*) filter(where created_at is null) as receipt_time,
      count(*) filter(where first_reply_time_unknown) as first_reply_time from scoped
  ), summary as (
    select jsonb_build_object('agencies',a.rows,'staff',s.rows,
      'dataGaps',jsonb_build_object('completionTime',g.completion_time,'assignmentTime',g.assignment_time,
        'receiptTime',g.receipt_time,'firstReplyTime',g.first_reply_time),
      'totals',base_counts||coalesce((select metrics from counts where level=3),'{}')) as body
    from agency_report a cross join staff_report s cross join gaps g
  ), matching as materialized (
    select f.* from facts f where p_metric=any(f.flags)
      and (p_drill_agency is null or f.report_agency=p_drill_agency)
      and (p_staff is null or f.staff=p_staff)
  ), drill as materialized (
    select * from matching where p_before is null or id<p_before
    order by id desc limit 51
  ), page as (
    select * from drill order by id desc limit 50
  ), detail as (
    select coalesce(jsonb_agg(jsonb_build_object('id',id::text,'customer',customer_label,'channel',channel,
      'country',country,'work',work,'topic',topic,'service',service,'requestedAgency',preferred_agency,
      'routingPreference',routing_preference,'agency',agency,'staff',staff,'staffName',staff_name,
      'receivedAt',created_at,'assignedAt',assigned_at,'lastInboundAt',last_customer_at,'firstReplyAt',first_staff_reply_at,
      'requestedAt',handover_at,'takenAt',taken_at,'takenBy',taken_by_label,'dueAt',followup_at,'closedAt',closed_at,'completedAt',completed_at,
      'handover',handover_state,'waitReason',wait_reason,'firstReplySeconds',first_reply_seconds,
      'firstWaitSeconds',first_wait_seconds,'firstReplyTimeUnknown',first_reply_time_unknown,'hasStaffReply',has_staff_reply,
      'workStatus',work_status,'chatOpen',is_open,
      'waitingSeconds',case
        when p_metric='pending' and is_pending then floor(extract(epoch from reference_time-created_at))::bigint
        when p_metric='awaiting' and awaiting_reply and reply_wait_since<=reference_time then
          floor(extract(epoch from reference_time-reply_wait_since))::bigint end) ||
      case when is_pending then lead_routing.phase4_pending_routing(id)
        else jsonb_build_object('routingOptions','[]'::jsonb,'routingBlocker',null,'lastWaitReason',null) end
      order by id desc),'[]') as items,
      case when (select count(*) from drill)>50 then min(id)::text end as next_id from page
  ), fingerprint as (
    -- Include drill membership and timestamps, not just totals. A moved inquiry
    -- can otherwise replace another in a count without changing the number.
    select coalesce(string_agg(md5(to_jsonb(f)::text),'' order by f.id),'') as body from facts f
  )
  select encode(sha256(convert_to(jsonb_build_array(p_org,p_from,p_to,p_start_time,p_end_time,
      p_agency,p_channel,reference_time,s.body,h.body)::text,'UTF8')),'hex'),
    jsonb_build_object('asOf',reference_time,'from',p_from,'to',p_to) ||
    case when p_metric is null then s.body else jsonb_build_object('items',d.items,'next',d.next_id,
      'matchedCount',(select count(*) from matching)) end
    into signature,result from summary s cross join detail d cross join fingerprint h;
  if p_revision is not null and p_revision<>signature then raise exception 'REPORT_CHANGED' using errcode='40001'; end if;
  return result || jsonb_build_object('revision',signature);
end $$;

revoke all on function public.app_master_inquiry_report(uuid,date,date,time,time,text,text,text,text,text,bigint,timestamptz,text)
  from public,anon,authenticated,service_role;
grant execute on function public.app_master_inquiry_report(uuid,date,date,time,time,text,text,text,text,text,bigint,timestamptz,text)
  to authenticated;

-- Keep the Phase 1 Master timeline for its original inquiry set, and admit
-- only an owned legacy conversation already in the five-agency report.
-- No message body, recipient or provider ID is returned by this reader.
create or replace function public.app_master_marketplace_message_status(
  p_org uuid,p_id bigint,p_before_time timestamptz default null,p_before_event text default null)
returns table(provider_event text,occurred_at timestamptz,kind text,direction text,delivery_status text,
  delivery_at timestamptz,source text,channel text)
language plpgsql stable security definer set search_path='' as $$
declare legacy boolean;
begin
  perform lead_routing.require_marketplace_master(p_org);
  if (p_before_time is null)<>(p_before_event is null) then
    raise exception 'Invalid cursor' using errcode='22023';
  end if;
  legacy := not exists(select from lead_routing.marketplace_inquiry i where i.conversation=p_id);
  if legacy and not exists(select from lead_routing.phase4_inquiry_facts f where f.id=p_id
    and f.staff is not null and f.agency in ('alislah','thawabet','srp','mahmuda','ayman')) then return; end if;
  return query
    with history(event_id,at,kind,direction,status,receipt_at,source,channel) as (
      select h.provider_event,h.occurred_at,h.kind,h.direction,h.delivery_status,h.delivery_at,h.source,h.channel
      from lead_routing.marketplace_message_rows h where h.conversation=p_id
      union all
      select 'native:'||wa.request_id,wa.started,'staff_reply','outbound',coalesce(wa.delivery,wa.state),
        wa.receipt_at,'staff','whatsapp' from lead_routing.send_attempt wa
      where legacy and wa.conversation=p_id and not exists(select from lead_routing.marketplace_staff_reply r
        where (r.request_id,r.conversation)=(wa.request_id,wa.conversation))
    ), masked as (
      select 'msg:'||encode(sha256(convert_to(h.event_id,'UTF8')),'hex') as event_key,h.*
      from history h
    )
    select m.event_key,m.at,m.kind,m.direction,m.status,m.receipt_at,m.source,m.channel from masked m
    where p_before_time is null or (m.at,m.event_key)<(p_before_time,p_before_event)
    order by m.at desc,m.event_key desc limit 50;
end $$;
commit;

-- Read-only Central projection for the original handover, preference and retry authorities.
create view lead_routing.recorded_report_facts with (security_invoker=true) as
select c.id,i.created_at,d.assigned_at,inbound.last_customer_at,
  replies.first_at as first_staff_reply_at,replies.has_reply as has_staff_reply,
  replies.has_reply and replies.first_at is null as first_reply_time_unknown,
  h.requested_at as handover_at, human.requested_at as customer_requested_at, h.accepted_at as taken_at, prior.taken_at as prior_taken_at,
  case when c.closed_at is null and h.state is distinct from 'resolved' and w.status is distinct from 'completed'
    then f.due_at end as followup_at,c.closed_at,completion.times as completion_times,
  coalesce(w.status='completed',false) as is_completed,w.status='completed' and completion.times is null as completion_time_missing,
  c.closed_at is null as is_open,
  coalesce(w.status,case when h.state='staff_active' then 'in_progress' end) as work_status,
  c.closed_at is null and c.staff is not null and not coalesce(opt.opted_out,false)
    and h.state is distinct from 'resolved' as can_await_staff_reply,
  case when takeover.subject=s.auth_user_id then d.staff_name end as taken_by_label,
  coalesce(i.channel,'whatsapp') as channel,i.requested_agency as preferred_agency,
  case when c.kind='clarification' then i.requested_agency else c.preferred_agency end as routing_preference,
  c.agency,c.staff,d.staff_name,
  'Customer '||profile.customer_id::text as customer_label,
  i.country,i.work,i.service,coalesce(d.topic_bn,d.topic) as topic,
  case when c.staff is null and c.closed_at is null then coalesce(c.marketplace_wait_reason,c.pending_reason) end as wait_reason,
  case when c.closed_at is not null then null when h.state='staff_active' then 'staff_active'
       when h.state in ('handover_requested','waiting_for_staff') then 'awaiting_staff'
       when h.state='ai_active' and human.requested_at is not null then
         case when w.status is distinct from 'completed' and not coalesce(opt.opted_out,false) then 'awaiting_staff' else 'untracked' end
       when h.state='ai_active' then 'ai' when h.state='resolved' then 'resolved' else 'untracked' end as handover_state,
  wait.since is not null as awaiting_reply,wait.since as reply_wait_since,
  i.conversation is not null and c.staff is null and c.closed_at is null as is_pending,
  i.conversation is not null and not exists(select from lead_routing.marketplace_transfer t
    where t.successor=c.id and t.state='approved') as is_new_inquiry,
  case when preference.changed_at is null then 'unknown' else 'recorded_change' end as fallback_consent,
  preference.changed_at as fallback_consent_at,
  transfer.evidence as transfer_evidence,
  case when opt.opted_out then 'opted_out' when opt.opted_out is false then 'opted_in' end as contact_preference,
  opt.occurred_at as contact_preference_at,
  case when h.state='resolved' then h.resolved_at end as resolved_at,
  retry.evidence as ingress_retry
from lead_routing.conversation c
left join lead_routing.marketplace_inquiry i on i.conversation=c.id
join lead_routing.marketplace_assignment_details d on d.id=c.id
left join lead_routing.marketplace_inquiry_work w on (w.conversation,w.version,w.agency,w.staff)=(c.id,c.version,c.agency,c.staff)
left join lead_routing.marketplace_followup f on (f.conversation,f.agency,f.staff)=(c.id,c.agency,c.staff)
left join lateral lead_routing.marketplace_communication_facts(c.id) h
  on (h.channel,h.agency,h.staff,h.version) is not distinct from (i.channel,c.agency,c.staff,c.version)
left join lead_routing.official_whatsapp_takeover takeover on i.channel='whatsapp' and
  (takeover.conversation,takeover.agency,takeover.staff,takeover.owner_version)=(c.id,c.agency,c.staff,c.version)
-- The native human-routing trigger journals this decision before assignment:
-- its agency/staff are empty and its version can precede the current owner.
left join lateral (
  select min(a.created_at) requested_at from lead_routing.audit a
  where a.conversation=c.id and a.version between 0 and c.version and i.channel in ('website','whatsapp')
    and a.decision='customer_requested_human_routing' and a.actor='marketplace_intake'
    and a.agency is null and a.staff is null
) human on true
-- Use the most recent older assignment version that has retained takeover
-- evidence. The official WhatsApp projection is authoritative when the audit
-- and projection both survive for that version. Never map by a customer peer.
left join lateral (
  select a.taken_at from (
    select t.owner_version as version, t.taken_at, 0 as source_order
    from lead_routing.official_whatsapp_takeover t
    where i.channel='whatsapp' and (t.conversation,t.agency)=(c.id,c.agency) and t.owner_version<c.version
    union all
    select j.version, j.created_at, 1
    from lead_routing.audit j
    where (j.conversation,j.agency)=(c.id,c.agency) and j.version<c.version and j.staff is not null
      and ((i.channel='website' and j.decision='website_staff_takeover') or
           (i.channel='whatsapp' and j.decision='official_whatsapp_staff_takeover'))
      and j.actor ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) a order by a.version desc, a.source_order, a.taken_at limit 1
) prior on true
left join lead_routing.staff s on (s.agency,s.id)=(c.agency,c.staff)
left join lead_routing.marketplace_customer_identity profile on (profile.account,profile.peer_key)=(c.account,c.peer_key)
left join lead_routing.marketplace_consent opt on (opt.account,opt.peer_key)=(c.account,c.peer_key)
left join lateral (
  select array_agg(a.created_at order by a.created_at) times,max(a.created_at) last_at
  from lead_routing.audit a where (a.conversation,a.version,a.agency,a.staff)=(c.id,c.version,c.agency,c.staff)
    and a.decision='inquiry_completed'
) completion on true
left join lateral (
  select max(a.created_at) changed_at from lead_routing.audit a where a.conversation=c.id
    and i.channel='website' and c.peer_key like 'web:%'
    and a.decision='customer_consented_preference_change' and a.actor='website_customer' and a.agency is not null
) preference on true
left join lateral (
  select jsonb_build_object('state',t.state,'fromAgency',t.from_agency,'toAgency',t.to_agency,
    'requestedAt',t.requested_at,'reviewedAt',t.reviewed_at) evidence from lead_routing.marketplace_transfer t
  where i.channel='website' and (t.source=c.id or (t.state='approved' and t.successor=c.id))
    and t.from_agency in ('alislah','thawabet','srp','mahmuda','ayman')
    and t.to_agency in ('alislah','thawabet','srp','mahmuda','ayman')
    and t.peer_key=c.peer_key and exists(select from lead_routing.marketplace_web_event r
      where (r.peer_key,r.request_id,r.conversation)=(t.peer_key,t.source_receipt,t.source))
  order by t.requested_at desc,t.id desc limit 1
) transfer on true
left join lateral (
  select count(*)>0 has_reply,count(*) filter(where r.answers_customer)>0 has_answer,
    case when count(*)=count(r.replied_at) or min(r.replied_at)<min(r.not_before) filter(where r.replied_at is null)-interval '1 second'
      then min(r.replied_at) end first_at,
    case when count(*) filter(where r.answers_customer and r.replied_at is null and r.known_by is null)=0 then
      max(coalesce(r.replied_at,r.known_by)) filter(where r.answers_customer) end latest_possible
  from lead_routing.recorded_report_human_replies r where (r.conversation,r.agency,r.staff,r.version)=(c.id,c.agency,c.staff,c.version)
) replies on true
left join lateral (
  select max(m.occurred_at) last_customer_at,min(m.occurred_at) filter(where
    (not replies.has_answer or m.occurred_at>replies.latest_possible)
    and (w.status is distinct from 'completed' or m.occurred_at>completion.last_at)) unanswered_since
  from lead_routing.event e join lead_routing.message m using(account,provider_event)
  where (e.account,e.conversation)=(c.account,c.id) and coalesce(m.content->>'type','') not in ('reaction','status')
    and coalesce(m.content->>'text','') !~* '^(CONNECT WHATSAPP|PL-(ALLOW|REPLY|MORE|CONNECT)([[:space:]].*)?)$'
    -- A reserved preference-only message is not proof of a preference grant, or a new customer question.
    and coalesce(m.content->>'text','') not in ('এই অনুসন্ধান অন্য যোগ্য এজেন্সিকে দেওয়ার অনুমতি দিচ্ছি।',
      'I consent to another eligible agency receiving this inquiry.')
    and not exists(select from lead_routing.official_whatsapp_preference_event p
      where (p.account,p.provider_event,p.peer_key)=(e.account,e.provider_event,c.peer_key))
) inbound on true
left join lateral (
  select case when c.staff is not null and inbound.unanswered_since is not null then greatest(d.assigned_at,inbound.unanswered_since)
    when c.staff is null and h.state='handover_requested' then coalesce(h.requested_at,human.requested_at,inbound.unanswered_since)
    when c.staff is null and h.state='ai_active' and w.status is distinct from 'completed' then human.requested_at end since
  where c.closed_at is null and h.state is distinct from 'resolved' and not coalesce(opt.opted_out,false)
) wait on true
left join lateral (
  select jsonb_build_object('state',case when r.conflict_at is not null then 'conflict' when r.failed_at is not null then 'failed'
      when r.result='central' then 'recovered' when r.next_at is not null then 'scheduled' else 'unknown' end,
    'receivedAt',r.received_at,'nextAt',r.next_at,'failedAt',r.failed_at,'conflictAt',r.conflict_at,
    'attempts',r.attempts,'totalAttempts',r.total_attempts) evidence
  from lead_routing.event e join lead_routing.marketplace_signed_event r
    on r.event_key=sha256(convert_to(jsonb_build_array('whatsapp',e.account,'message',e.provider_event)::text,'UTF8'))
  where (e.account,e.conversation)=(c.account,c.id) and coalesce(i.channel,'whatsapp')='whatsapp'
    and e.provider_event !~ '^(web|fb):' and r.channel='whatsapp' and r.kind='message'
    -- The first attempt can succeed without any retry. An unattempted queue item
    -- does not prove a retry either. Later ordinary receipts must not hide one.
    and (r.failed_at is not null or r.conflict_at is not null or r.total_attempts>1
      or (r.result is null and r.next_at is not null and r.total_attempts>=1))
    and ((r.args is null and r.result='central') or ((r.args->>'p_account',r.args->>'p_event')=(e.account,e.provider_event)
      and r.fingerprint=sha256(convert_to(r.args::text,'UTF8'))))
  order by r.received_at desc,r.event_key desc limit 1
) retry on true
where c.account='1316430438228100' and
  (c.staff is not null or (i.conversation is not null and (c.kind='inquiry'
    or (c.kind='clarification' and c.pending_reason='inquiry_context_required'))));

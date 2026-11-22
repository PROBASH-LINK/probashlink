-- Central Studio, read only. One row of evidence for the default route.
-- Returns identifiers, counts, states and timestamps. No message bodies, names or customer numbers.
-- For an owner test, set a fresh unique marker and the time interval around the inbound.
with input(marker, since_at, until_at) as (
  values (null::text, now() - interval '1 hour', now())
), test as (
  select * from input where marker ~ '^MG-[A-Z0-9-]{6,40}$'
    and until_at > since_at and until_at <= since_at + interval '2 hours'
), route as (
  select r.*, lead_routing.central_default_agency(r.account) as effective_agency
  from lead_routing.central_default_route r where r.account = '1316430438228100'
), roster as (
  select s.id, s.position,
    s.staff_role = 'Staff' and s.active and not s.suspended and not s.on_leave and s.available and s.effective_ads
      and s.lead_permission and s.membership_verified_until > now()
      and (s.duty_until > now() or (s.central_directory_member and s.availability_source = 'live_crm'))
      and (s.allocation_policy_until is null or s.allocation_policy_until > now())
      and (s.working_window is null or s.working_window @> now())
      and lead_routing.current_staff_can_receive(s.agency, s.id, s.auth_user_id)
      and exists (select from ai_private.customer_chat_eligible(s.agency) e where e->>'id' = s.id) as eligible,
    (select count(*) from lead_routing.conversation c where c.closed_at is null and (c.agency, c.staff) = (s.agency, s.id)) as open_inquiries
  from lead_routing.staff s join route r on r.agency = s.agency
), marked as (
  select m.provider_event, m.occurred_at
  from test t join lead_routing.message m on m.account = '1316430438228100'
    and m.occurred_at between t.since_at and t.until_at and strpos(m.content->>'text', t.marker) > 0
), legacy as (
  select m.id from test t join public.whatsapp_messages m on m.sender_type = 'customer'
    and m.created_at between t.since_at and t.until_at and strpos(m.content, t.marker) > 0
)
select jsonb_build_object(
  'asOf', now(),
  'route', (select jsonb_build_object('agency', agency, 'enabled', enabled, 'effectiveAgency', effective_agency,
      'unmappedAds', unmapped_ads, 'adoptHoldsSince', adopt_holds_since, 'changedAt', changed_at) from route),
  'schedule', (select jsonb_agg(jsonb_build_object('name', jobname, 'schedule', schedule, 'active', active))
      from cron.job where jobname in ('probashlink-central-default-recovery', 'probashlink-wa-ingress-recovery')),
  'agency', (select jsonb_build_object('approved', a.approved, 'receiving', a.receiving,
      'connectionValid', a.connection_verified_until > now(), 'lastStaff', a.last_staff)
      from lead_routing.agency a join route r on r.agency = a.id),
  'staff', (select jsonb_build_object('eligible', count(*) filter (where eligible), 'total', count(*),
      'roster', jsonb_agg(jsonb_build_object('id', id, 'position', position, 'eligible', eligible, 'open', open_inquiries) order by position))
      from roster),
  'claims', (select jsonb_build_object('total', count(*), 'assigned', count(*) filter (where c.staff is not null),
      'waiting', count(*) filter (where c.staff is null and c.closed_at is null),
      'otherAgency', count(*) filter (where c.agency is not null and c.agency <> d.agency),
      'bySource', (select jsonb_object_agg(source, n) from (select source, count(*) n from lead_routing.central_default_inquiry group by 1) s),
      'byStaff', (select jsonb_object_agg(staff, n) from (select c2.staff, count(*) n from lead_routing.central_default_inquiry d2
        join lead_routing.conversation c2 on c2.id = d2.conversation where c2.staff is not null group by 1) s))
      from lead_routing.central_default_inquiry d join lead_routing.conversation c on c.id = d.conversation),
  'waiting', (select coalesce(jsonb_agg(jsonb_build_object('conversation', c.id, 'reason', c.pending_reason,
      'attempts', r.attempts, 'errors', r.errors, 'state', coalesce(r.state, 'retry'), 'nextAt', r.next_at) order by c.id), '[]'::jsonb)
      from lead_routing.central_default_inquiry d join lead_routing.conversation c on c.id = d.conversation
      left join lead_routing.central_default_recovery r on r.conversation = c.id where c.staff is null and c.closed_at is null),
  'holds', (select coalesce(jsonb_agg(jsonb_build_object('conversation', h.id, 'reason', h.pending_reason,
      'adoptable', lead_routing.central_default_adoptable(h.id, (select unmapped_ads from route), true),
      'mergeable', lead_routing.central_default_adoptable(h.id, (select unmapped_ads from route), false),
      'recordedAt', (select min(a.created_at) from lead_routing.audit a where a.conversation = h.id),
      'insideWindow', (select min(a.created_at) from lead_routing.audit a where a.conversation = h.id) >= (select adopt_holds_since from route),
      'messages', (select count(*) from lead_routing.event e where e.conversation = h.id)) order by h.id), '[]'::jsonb)
      from lead_routing.conversation h where h.account = '1316430438228100' and h.closed_at is null and h.kind = 'clarification'
        and lead_routing.central_default_hold(h.id)),
  'ingress', (select jsonb_build_object('retryScheduled', count(*) filter (where next_at is not null and failed_at is null and conflict_at is null),
      'failed', count(*) filter (where failed_at is not null), 'conflicts', count(*) filter (where conflict_at is not null))
      from lead_routing.marketplace_signed_event where channel = 'whatsapp' and kind = 'message'),
  'recent', (select coalesce(jsonb_agg(lead_routing.central_default_trace(e.provider_event) order by e.occurred_at desc, e.provider_event desc), '[]'::jsonb)
      from (select m.provider_event, m.occurred_at from lead_routing.message m where m.account = '1316430438228100'
        and m.provider_event !~ '^(web|fb):' order by m.occurred_at desc, m.provider_event desc limit 10) e),
  'history', (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'conversation', l.conversation, 'action', l.action,
      'outcome', l.outcome, 'detail', l.detail - 'note' - 'result') order by l.id desc), '[]'::jsonb)
      from (select * from lead_routing.central_default_log order by id desc limit 15) l),
  'ownerTest', (select jsonb_build_object('routedMessages', (select count(*) from marked),
      'legacyCopies', (select count(*) from legacy),
      'stages', (select coalesce(jsonb_agg(lead_routing.central_default_trace(provider_event) order by occurred_at), '[]'::jsonb) from marked))
      from test)
) as evidence;

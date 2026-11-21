-- Display the central routing decision using the existing Master, Agency and owner scopes.
begin;

-- Both Staff editors sign the same configuration and lock the same roster row.
alter view lead_routing.staff_duty_setup rename to staff_identity_duty_setup;
create view lead_routing.staff_duty_setup with (security_invoker = true) as
select d.agency, d.id, d.config || jsonb_build_object('topicMode', s.topic_mode, 'topics',
  coalesce((select jsonb_agg(t.service order by t.service collate "C")
            from lead_routing.marketplace_staff_topic t
            where (t.agency,t.staff) = (s.agency,s.id)), '[]'::jsonb)) as config
from lead_routing.staff_identity_duty_setup d
join lead_routing.staff s on (s.agency,s.id) = (d.agency,d.id);
revoke all on lead_routing.staff_duty_setup from public, anon, authenticated, service_role;

alter table lead_routing.marketplace_setup_audit drop constraint marketplace_setup_audit_action_check,
  add constraint marketplace_setup_audit_action_check check (action in ('information_topic','staff_duty','staff_topics'));

create function public.app_master_edit_staff_topics(p_org uuid, p_agency text, p_staff text,
  p_expected text, p_mode text, p_topics text[]) returns jsonb
language plpgsql security definer set search_path = '' set timezone = 'UTC' as $$
declare initial jsonb; refreshed jsonb; selected text[];
begin
  perform lead_routing.require_marketplace_master(p_org);
  perform lead_routing.require_marketplace_writes();
  if p_expected is null or p_mode is null or p_mode not in ('all','selected') or p_topics is null
    or (p_mode = 'all' and cardinality(p_topics) <> 0)
    or exists(select from unnest(p_topics) t where not exists(select from lead_routing.marketplace_service s where s.id = t))
  then raise exception 'INVALID_STAFF_TOPICS' using errcode = '22023'; end if;
  select coalesce(array_agg(t order by t collate "C"), array[]::text[]) into selected from
    (select distinct t from unnest(p_topics) t) distinct_topics;
  if cardinality(selected) <> cardinality(p_topics) then
    raise exception 'DUPLICATE_STAFF_TOPIC' using errcode = '22023'; end if;
  perform from lead_routing.staff s where (s.agency,s.id) = (p_agency,p_staff) for update;
  select config into strict initial from lead_routing.staff_duty_setup where (agency,id) = (p_agency,p_staff);
  if initial->>'topicMode' = p_mode and initial->'topics' = to_jsonb(selected) then
    return lead_routing.setup_with_revision(initial); end if;
  if lead_routing.setup_with_revision(initial)->>'revision' <> p_expected then
    raise exception 'STALE_SETUP' using errcode = '40001'; end if;
  update lead_routing.staff set topic_mode = p_mode where (agency,id) = (p_agency,p_staff);
  delete from lead_routing.marketplace_staff_topic
    where (agency,staff) = (p_agency,p_staff) and not (service = any(selected));
  insert into lead_routing.marketplace_staff_topic(agency,staff,service)
    select p_agency,p_staff,t from unnest(selected) t on conflict do nothing;
  select config into strict refreshed from lead_routing.staff_duty_setup where (agency,id) = (p_agency,p_staff);
  insert into lead_routing.marketplace_setup_audit(organization_id,actor,action,resource,before_state,after_state)
    values(p_org,auth.uid(),'staff_topics',p_agency||'/'||p_staff,initial,refreshed);
  return lead_routing.setup_with_revision(refreshed);
exception when no_data_found then raise exception 'VERIFIED_STAFF_REQUIRED' using errcode = '42501';
end $$;

create index marketplace_assignment_journal_time on lead_routing.audit (conversation, version, created_at)
  where decision = 'assign';

create view lead_routing.marketplace_assignment_details with (security_invoker = true) as
select c.id, i.channel, i.country, i.work,
       coalesce(service.title_en, i.work, c.topic) as topic,
       coalesce(service.title_bn, i.work, c.topic) as topic_bn,
       case when i.conversation is null then c.preferred_agency else i.requested_agency end as requested_agency,
       staff.config->>'name' as staff_name, journal.assigned_at, i.created_at as received_at
from lead_routing.conversation c
left join lead_routing.marketplace_inquiry i on i.conversation = c.id
left join lead_routing.marketplace_service service on service.id = i.service
left join lead_routing.staff_identity_duty_setup staff on (staff.agency, staff.id) = (c.agency, c.staff)
left join lateral (
  select min(a.created_at) as assigned_at
  from lead_routing.audit a
  where a.conversation = c.id and a.version = c.version and a.decision = 'assign'
) journal on true;

revoke all on lead_routing.marketplace_assignment_details from public, anon, authenticated, service_role;

-- Reuse the Master gate and history. A preferred agency has no owner on a waiting row,
-- so include its pending inquiries only in the Master's agency filter.
create function public.app_master_marketplace_routing_results(p_org uuid, p_agency text, p_view text, p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb; enriched jsonb; pending jsonb; merged jsonb;
  waiting_count bigint; clarification_count bigint; counts jsonb;
begin
  result := public.app_master_routing_overview(p_org, p_agency, p_view, p_before);
  if p_agency is not null then
    select count(*) filter (where c.kind = 'inquiry'), count(*) filter (where c.kind = 'clarification')
    into waiting_count, clarification_count
    from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation = c.id
    where c.account='1316430438228100' and c.closed_at is null and c.agency is null and c.staff is null and
      (c.preferred_agency = p_agency or (c.kind = 'clarification' and i.requested_agency = p_agency));
    counts := result->'counts';
    result := jsonb_set(result, '{counts}', counts || jsonb_build_object(
      'total', (counts->>'total')::bigint + waiting_count,
      'unassigned', (counts->>'unassigned')::bigint + waiting_count,
      'clarifications', coalesce((counts->>'clarifications')::bigint, 0) + clarification_count));
    if p_view in ('assignments', 'unassigned') and waiting_count + clarification_count > 0 then
      select coalesce(jsonb_agg(jsonb_build_object('lead', w.id::text, 'state', w.state,
        'pending_scope_agency', w.scope_agency) order by w.id desc), '[]'::jsonb)
      into pending from (
        select c.id, coalesce(c.pending_reason, 'unassigned') as state,
          case when c.preferred_agency = p_agency then c.preferred_agency else i.requested_agency end as scope_agency
        from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation = c.id
        where c.account='1316430438228100' and c.closed_at is null and c.agency is null and c.staff is null and
          (c.preferred_agency = p_agency or (c.kind = 'clarification' and i.requested_agency = p_agency))
          and (p_view = 'unassigned' or c.kind = 'inquiry') and (p_before is null or c.id < p_before)
        order by c.id desc limit 26
      ) w;
      select coalesce(jsonb_agg(p.item order by (p.item->>'lead')::bigint desc), '[]'::jsonb) into merged
      from (select item from jsonb_array_elements((result->'rows') || pending) as r(item)
            order by (item->>'lead')::bigint desc limit 25) p;
      result := result || jsonb_build_object('rows', merged, 'next', case
        when result->>'next' is not null or jsonb_array_length(result->'rows') + jsonb_array_length(pending) > 25
        then merged->-1->>'lead' end);
    end if;
  end if;
  select coalesce(jsonb_agg(r.item || jsonb_strip_nulls(jsonb_build_object(
    'channel', d.channel, 'country', d.country, 'work', d.work, 'topic', d.topic,
    'requested_agency', d.requested_agency, 'received_at', d.received_at,
    'assigned_at', case when p_view <> 'history' then d.assigned_at end,
    'staff_name', case when r.item->>'agency' = c.agency and r.item->>'staff' = c.staff then d.staff_name end,
    'wait_reason', case when p_view <> 'history' and c.staff is null then
      coalesce(case when d.channel is not null and c.kind = 'inquiry'
                    then lead_routing.marketplace_wait_detail(c.id) end, c.pending_reason) end,
    'owner_needs_followup', case when d.channel is not null and c.staff is not null and p_view <> 'history' then
      not exists(select from lead_routing.marketplace_staff_routing_status(c.agency) s
                 where s.staff = c.staff and (s.gap is null or s.gap = 'staff_capacity_full')) end
  )) order by r.n), '[]'::jsonb) into enriched
  from jsonb_array_elements(result->'rows') with ordinality r(item, n)
  join lead_routing.conversation c on c.id = (r.item->>'lead')::bigint
  join lead_routing.marketplace_assignment_details d on d.id = c.id;
  return jsonb_set(result, '{rows}', enriched);
end $$;

create function public.app_master_marketplace_assignment_setup(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb; agencies jsonb; staff_topics jsonb;
begin
  result := public.app_master_communication_setup(p_org);
  select coalesce(jsonb_agg(a.item || jsonb_build_object(
    'staffGap', lead_routing.marketplace_agency_staff_gap(a.item->>'id')
  ) order by a.n), '[]'::jsonb) into agencies
  from jsonb_array_elements(result->'agencies') with ordinality a(item, n);
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'country', s.country, 'title', s.title_en,
    'published', coalesce(s.published_at <= now() and (s.valid_until is null or s.valid_until > now()), false))
    order by s.country, s.title_en, s.id), '[]'::jsonb) into staff_topics
  from lead_routing.marketplace_service s;
  return result || jsonb_build_object('agencies', agencies, 'staffTopics', staff_topics);
end $$;

-- Only grants returned by the authenticated owner's scope can acquire these fields.
create function public.app_marketplace_staff_assignments(p_agency text, p_id bigint default null, p_before bigint default null)
returns table(id text, agency text, staff text, version text, channel text, country text, work text,
              topic_bn text, assigned_at timestamptz, staff_name text)
language sql stable security definer set search_path = '' as $$
  select g.id, g.agency, g.staff, g.version, d.channel, d.country, d.work, d.topic_bn, d.assigned_at, d.staff_name
  from public.app_marketplace_staff_scope(p_agency, p_id, p_before) g
  join lead_routing.marketplace_assignment_details d on d.id = g.id::bigint
  order by d.id desc
$$;

-- The Agency supervisor RPC authorizes both the Agency and the particular conversation.
create function public.app_marketplace_agency_assignment_inbox(p_agency text, p_before bigint default null,
  p_id bigint default null, p_before_time timestamptz default null, p_before_event text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb; enriched jsonb;
begin
  result := public.app_marketplace_agency_inbox(p_agency, p_before, p_id, p_before_time, p_before_event);
  if p_id is not null then
    select jsonb_build_object('topic_bn', d.topic_bn, 'assigned_at', d.assigned_at, 'staff_name', d.staff_name)
    into strict enriched from lead_routing.marketplace_assignment_details d where d.id = (result->'lead'->>'id')::bigint;
    return jsonb_set(result, '{lead}', (result->'lead') || enriched);
  end if;
  select coalesce(jsonb_agg(a.item || jsonb_build_object(
    'topic_bn', d.topic_bn, 'assigned_at', d.assigned_at, 'staff_name', d.staff_name
  ) order by a.n), '[]'::jsonb) into enriched
  from jsonb_array_elements(result->'assignments') with ordinality a(item, n)
  join lead_routing.marketplace_assignment_details d on d.id = (a.item->>'id')::bigint;
  return jsonb_set(result, '{assignments}', enriched);
end $$;

revoke all on function public.app_master_marketplace_routing_results(uuid,text,text,bigint),
  public.app_master_edit_staff_topics(uuid,text,text,text,text,text[]),
  public.app_master_marketplace_assignment_setup(uuid),
  public.app_marketplace_staff_assignments(text,bigint,bigint),
  public.app_marketplace_agency_assignment_inbox(text,bigint,bigint,timestamptz,text)
from public, anon, authenticated, service_role;
grant execute on function public.app_master_marketplace_routing_results(uuid,text,text,bigint),
  public.app_master_edit_staff_topics(uuid,text,text,text,text,text[]),
  public.app_master_marketplace_assignment_setup(uuid),
  public.app_marketplace_staff_assignments(text,bigint,bigint),
  public.app_marketplace_agency_assignment_inbox(text,bigint,bigint,timestamptz,text)
to authenticated;
commit;

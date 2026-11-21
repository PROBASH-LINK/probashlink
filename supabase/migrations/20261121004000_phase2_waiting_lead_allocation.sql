-- Central marketplace allocation only. Receipt, channel and message ownership APIs retain their contracts.
begin;
set local search_path = pg_catalog, lead_routing;

alter table lead_routing.conversation
  add column marketplace_wait_reason text,
  add column marketplace_retry_at timestamptz not null default now();

alter table lead_routing.staff add column topic_mode text not null default 'all'
  check(topic_mode in ('all','selected'));
create table lead_routing.marketplace_staff_topic(
  agency text not null,
  staff text not null,
  service text not null references lead_routing.marketplace_service(id),
  primary key(agency,staff,service),
  foreign key(agency,staff) references lead_routing.staff(agency,id) on delete cascade
);
alter table lead_routing.marketplace_staff_topic enable row level security;
revoke all on lead_routing.marketplace_staff_topic from public,anon,authenticated,service_role;

create index marketplace_due_allocations on lead_routing.conversation(account,marketplace_retry_at,id)
  where closed_at is null and staff is null and kind='inquiry'
    and pending_reason in ('preferred_agency_unavailable_consent_required','no_eligible_campaign_staff','allocation_paused');

-- A verified employee may be off duty when first discovered. Expose that identity to the
-- existing Master duty editor, preserving its explicit opt-in for newly discovered staff.
-- The original bootstrap argument still accepts only employees able to receive in the CRM.
create or replace function lead_routing.discover_marketplace_staff(p_receive boolean) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  with members as materialized (
    select d.* from marketplace_directory_staff() d where not p_receive
    union all
    select d.* from marketplace_receiving_directory_staff() d where p_receive
  ), additions as (
    select m.*,row_number() over(partition by m.agency order by m.staff collate "C") as position_offset
    from members m where not exists(select from lead_routing.staff s
      where s.agency=m.agency and (s.id=m.staff or s.auth_user_id=m.subject))
  )
  insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,effective_ads,
    available,duty_until,staff_role,active,lead_permission,suspended,on_leave,central_directory_member,availability_source)
  select m.agency,m.staff,(coalesce((select max(s.position) from lead_routing.staff s where s.agency=m.agency),0)
    +m.position_offset)::integer,m.subject,statement_timestamp()+interval '72 hours',true,p_receive,null,
    'Staff',true,true,false,false,true,'live_crm'
  from additions m on conflict do nothing;
end $$;

-- Use the same current directory/CRM identity as the signed-in staff inbox. No employee
-- identity, receiving permission, work schedule, topic or capacity is seeded here.
create function lead_routing.marketplace_staff_routing_status(p_agency text)
returns table(staff text,gap text) language plpgsql stable set search_path=pg_catalog,lead_routing as $$
declare
  native boolean := p_agency in ('alislah','srp','thawabet','mahmuda','ayman');
  verified text[];
  crm text[];
begin
  if native then
    select array(select d.staff from marketplace_directory_staff() d join lead_routing.staff s
      on (s.agency,s.id,s.auth_user_id)=(d.agency,d.staff,d.subject) where d.agency=p_agency) into verified;
    select array(select e->>'id' from ai_private.customer_chat_eligible(p_agency) e) into crm;
  end if;
  return query select s.id,case
    when s.staff_role is distinct from 'Staff' or not s.active or s.suspended
      or (s.membership_verified_until>statement_timestamp()) is not true
      or (native and not (s.id=any(verified)))
      or (not native and marketplace_member_role(p_agency,s.id,s.auth_user_id) is distinct from 'staff')
      then 'verified_membership_missing'
    when not s.lead_permission or not s.effective_ads or s.allocation_policy_until<=statement_timestamp()
      or (native and not current_staff_can_receive(p_agency,s.id,s.auth_user_id)) then 'staff_lead_permission_missing'
    when s.on_leave then 'staff_on_leave'
    when not s.available or (s.working_window is not null and not (s.working_window @> statement_timestamp()))
      or ((s.duty_until>statement_timestamp()) is not true and not
          (native and s.central_directory_member and s.availability_source='live_crm')) then 'staff_off_duty'
    when s.max_open_inquiries is not null and s.max_open_inquiries <= (
      select count(*) from conversation owned where owned.closed_at is null and (owned.agency,owned.staff)=(s.agency,s.id))
      then 'staff_capacity_full'
    when native and not (s.id=any(crm)) then 'staff_crm_unavailable'
  end from lead_routing.staff s where s.agency=p_agency;
end $$;

-- An independently installed Phase 1 handover can supply partial context. Preserve its
-- own review holds even when the card is revisited later by the roster worker.
create function lead_routing.marketplace_routing_handover_status(p_id bigint) returns text
language plpgsql stable set search_path='' as $$
declare result text;
begin
  if to_regclass('lead_routing.marketplace_handover') is null then return null; end if;
  execute 'select case when reason=''conflicting_preference'' then reason else state end
    from lead_routing.marketplace_handover where conversation=$1' into result using p_id;
  return result;
end $$;

create function lead_routing.marketplace_routing_offers(p_id bigint) returns table(agency text,service text)
language sql stable set search_path='' as $$
  select o.agency,o.id from lead_routing.marketplace_inquiry i
  join lead_routing.conversation c on c.id=i.conversation
  join lead_routing.public_offers o on (i.service is null or o.id=i.service)
  join lead_routing.marketplace_service s on s.id=o.id
  where i.conversation=p_id and (
    (o.country,o.work)=(i.country,i.work)
    or (c.campaign='marketplace-human' and s.opportunity_type='information'
      and (i.country is not null or i.work is not null or c.preferred_agency is not null)
      and (i.country is null or o.country=i.country) and (i.work is null or o.work=i.work)
      and lead_routing.marketplace_routing_handover_status(p_id)='awaiting_staff')
  )
$$;

-- With no explicit service, use the customer's country and work filters. A restricted
-- staff member still needs a configured match among the offers of their own agency.
create function lead_routing.marketplace_topic_staff_status(p_agency text,p_id bigint)
returns table(staff text,gap text) language sql stable set search_path='' as $$
  with offers as materialized (
    select o.service from lead_routing.marketplace_routing_offers(p_id) o where o.agency=p_agency
  )
  select status.staff,case when s.topic_mode='selected' and not exists (
    select from lead_routing.marketplace_staff_topic t where (t.agency,t.staff)=(s.agency,s.id)
      and case when p_id is null then exists(select from lead_routing.public_offers o
        where (o.agency,o.id)=(s.agency,t.service)) else exists(select from offers o where o.service=t.service) end
  ) then 'staff_topic_not_qualified' else status.gap end
  from lead_routing.marketplace_staff_routing_status(p_agency) status
  join lead_routing.staff s on (s.agency,s.id)=(p_agency,status.staff)
$$;

create function lead_routing.marketplace_agency_staff_gap(p_agency text,p_id bigint) returns text
language plpgsql stable set search_path=pg_catalog,lead_routing as $$
declare best text; listed boolean;
begin
  select r.gap into best from marketplace_topic_staff_status(p_agency,p_id) r
  order by array_position(array['staff_capacity_full','staff_off_duty','staff_on_leave','staff_crm_unavailable',
    'staff_lead_permission_missing','verified_membership_missing','staff_topic_not_qualified'],r.gap) nulls first limit 1;
  if found then return best; end if;
  if exists(select from marketplace_directory_staff() d where d.agency=p_agency) then return 'staff_mapping_missing'; end if;
  select case p_agency
    when 'alislah' then exists(select from public.staff_list where role='Staff')
    when 'srp' then exists(select from srp.staff_list where role='Staff')
    when 'thawabet' then exists(select from thawabet.staff_list where role='Staff')
    when 'mahmuda' then exists(select from mahmuda.staff_list where role='Staff')
    when 'ayman' then exists(select from ayman.staff_list where role='Staff')
    else exists(select from marketplace_member m where m.agency=p_agency and m.role='staff') end into listed;
  return case when listed then 'verified_membership_missing' else 'staff_identity_missing' end;
end $$;

create function lead_routing.marketplace_agency_staff_gap(p_agency text) returns text
language sql stable set search_path='' as $$
  select lead_routing.marketplace_agency_staff_gap(p_agency,null)
$$;

-- Coverage comes from the published topic and the Master's agency switches.
create function lead_routing.marketplace_covered_agencies(p_id bigint) returns setof text
language sql stable set search_path='' as $$
  select distinct o.agency from lead_routing.marketplace_routing_offers(p_id) o
$$;

create function lead_routing.marketplace_allocation_gap(p_id bigint,p_preferred text) returns text
language plpgsql stable set search_path=pg_catalog,lead_routing as $$
declare result text;
begin
  with gaps as materialized (
    select case when not a.approved or not a.receiving then 'agency_not_receiving'
      when (a.connection_verified_until>statement_timestamp()) is not true then 'agency_connection_expired'
      else marketplace_agency_staff_gap(a.id,p_id) end as gap
    from marketplace_covered_agencies(p_id) o(id) join agency a using(id)
    where p_preferred is null or a.id=p_preferred
  )
  select case when count(*)=0 then 'topic_not_covered'
    when count(gap)=count(*) and count(distinct gap)=1 then min(gap)
    else 'no_eligible_campaign_staff' end into result from gaps;
  return result;
end $$;

create function lead_routing.marketplace_wait_detail(p_id bigint) returns text
language sql stable set search_path='' as $$
  select case when c.staff is null and c.closed_at is null then
    case when c.pending_reason in ('preferred_agency_unavailable_consent_required','no_eligible_campaign_staff')
      and c.campaign in ('marketplace','marketplace-human') then coalesce(c.marketplace_wait_reason,
        lead_routing.marketplace_allocation_gap(c.id,c.preferred_agency))
      else c.pending_reason end
    end
  from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation=c.id where c.id=p_id
$$;

-- Retain the installed allocator for other campaigns. Human handovers still use their
-- original partial-context constraints and now respect the same staff topic permissions.
alter function lead_routing.assign_pending(bigint,text) rename to assign_before_marketplace_phase2;
create function lead_routing.assign_pending(p_id bigint,p_account text) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare
  lead conversation%rowtype;
  prior_position integer;
  candidate record;
  reason text;
  detail text;
begin
  if not exists(select from conversation c join marketplace_inquiry i on i.conversation=c.id
    where c.id=p_id and c.account=p_account and c.campaign in ('marketplace','marketplace-human')) then
    perform lead_routing.assign_before_marketplace_phase2(p_id,p_account);
    return;
  end if;
  perform from lead_routing.cursor where account=p_account for update;
  if not found then raise exception 'Routing cursor unavailable'; end if;
  select * into lead from conversation where id=p_id and account=p_account for update;
  if not found or lead.kind<>'inquiry' or lead.staff is not null or lead.closed_at is not null then return; end if;
  if lead.campaign='marketplace-human' and (marketplace_routing_handover_status(p_id) is distinct from 'awaiting_staff'
    or lead.pending_reason='human_context_review_required') then return; end if;
  perform refresh_marketplace_directory(false);
  if exists(select from ingress_control where account=p_account and not allocation_paused) then
    select a.position into prior_position from lead_routing.cursor cur join agency a on a.id=cur.last_agency where cur.account=p_account;
    -- Eligible agencies rotate first. Within an agency, start after its last successful assignee.
    for candidate in
      select a.id as agency,s.id as staff from marketplace_covered_agencies(p_id) o(id)
      join agency a using(id)
      join lateral marketplace_topic_staff_status(a.id,p_id) eligible on eligible.gap is null
      join lead_routing.staff s on (s.agency,s.id)=(a.id,eligible.staff)
      left join lead_routing.staff prior on (prior.agency,prior.id)=(a.id,a.last_staff)
      where (lead.preferred_agency is null or a.id=lead.preferred_agency)
        and a.approved and a.receiving and a.connection_verified_until>statement_timestamp()
      order by coalesce(a.position<=prior_position,false),a.position,coalesce(s.position<=prior.position,false),s.position
    loop
      -- Duty edits can commit while a candidate is being selected. Lock and read its current eligibility.
      perform from agency a join lead_routing.staff s on s.agency=a.id
        where (a.id,s.id)=(candidate.agency,candidate.staff) and a.approved and a.receiving
          and a.connection_verified_until>statement_timestamp() for update of a,s;
      if found and exists(select from marketplace_topic_staff_status(candidate.agency,p_id) st
        where st.staff=candidate.staff and st.gap is null)
        and exists(select from marketplace_covered_agencies(p_id) o(id) where o.id=candidate.agency) then
        -- journal_owner writes the immutable owner history and delivery outbox on this very UPDATE.
        update conversation set agency=candidate.agency,staff=candidate.staff,pending_reason=null,marketplace_wait_reason=null
          where id=p_id;
        update agency set last_staff=candidate.staff where id=candidate.agency;
        if lead.preferred_agency is null then
          update lead_routing.cursor set last_agency=candidate.agency where account=p_account;
        end if;
        return;
      end if;
    end loop;
    reason:=case when lead.preferred_agency is null then 'no_eligible_campaign_staff' else 'preferred_agency_unavailable_consent_required' end;
    detail:=marketplace_allocation_gap(p_id,lead.preferred_agency);
  else
    reason:='allocation_paused';
    detail:=reason;
  end if;
  update conversation set pending_reason=reason,marketplace_wait_reason=detail
    where id=p_id and (pending_reason,marketplace_wait_reason) is distinct from (reason,detail);
  if found then
    insert into audit(conversation,version,agency,decision,actor) values(p_id,lead.version,lead.preferred_agency,reason,current_user);
  end if;
end $$;

-- The existing minute worker calls this service-only RPC. A delayed shift, restored permission
-- or freed slot can make the original lead routable even without a new inbound message.
create or replace function public.app_marketplace_refresh_roster() returns boolean
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare
  central_account text;
  refreshed boolean;
  due record;
  started timestamptz:=clock_timestamp();
begin
  -- Same lock order as intake: write switch, central cursor, directory, conversation, staff.
  perform from marketplace_write_control where singleton and enabled for share;
  if not found then return refresh_marketplace_directory(false); end if;
  select cur.account into central_account from lead_routing.cursor cur
    join ingress_control ic on ic.account=cur.account and not ic.allocation_paused
    where cur.account='1316430438228100' for update of cur skip locked;
  if not found then
    -- Do not compete for directory/staff locks with an active intake transaction.
    if exists(select from lead_routing.cursor where account='1316430438228100')
      and exists(select from ingress_control where account='1316430438228100' and not allocation_paused) then return false; end if;
    return refresh_marketplace_directory(false);
  end if;
  refreshed:=refresh_marketplace_directory(false);
  for due in
    select c.id from conversation c join marketplace_inquiry i on i.conversation=c.id
    where c.account=central_account and c.closed_at is null and c.staff is null and c.kind='inquiry'
      and c.pending_reason in ('preferred_agency_unavailable_consent_required','no_eligible_campaign_staff','allocation_paused')
      and c.marketplace_retry_at<=statement_timestamp()
      and not exists(select from marketplace_consent opt where (opt.account,opt.peer_key)=(c.account,c.peer_key) and opt.opted_out)
      and marketplace_routing_handover_status(c.id) is distinct from 'conflicting_preference'
    order by c.marketplace_retry_at,c.id limit 8 for update of c skip locked
  loop
    perform lead_routing.assign_pending(due.id,central_account);
    update conversation set marketplace_retry_at=clock_timestamp()+interval '1 minute' where id=due.id and staff is null;
    exit when clock_timestamp()-started>=interval '2 seconds';
  end loop;
  return refreshed;
end $$;

revoke all on function lead_routing.marketplace_staff_routing_status(text),lead_routing.marketplace_agency_staff_gap(text),
  lead_routing.marketplace_agency_staff_gap(text,bigint),lead_routing.marketplace_topic_staff_status(text,bigint),
  lead_routing.marketplace_routing_offers(bigint),lead_routing.marketplace_routing_handover_status(bigint),
  lead_routing.marketplace_covered_agencies(bigint),lead_routing.marketplace_allocation_gap(bigint,text),
  lead_routing.marketplace_wait_detail(bigint),lead_routing.assign_pending(bigint,text),
  lead_routing.assign_before_marketplace_phase2(bigint,text),public.app_marketplace_refresh_roster()
  from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_refresh_roster() to service_role;
commit;

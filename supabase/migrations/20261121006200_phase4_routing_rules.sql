-- Local Phase 4 extension to the Master routing rule editor.
begin;

-- All three Staff edits use one locked roster row and one revision. Capacity is
-- already enforced by the Phase 2 allocator on new assignments and queue retries.
create or replace view lead_routing.staff_duty_setup with (security_invoker=true) as
select d.agency,d.id,d.config || jsonb_build_object(
  'topicMode',s.topic_mode,
  'topics',coalesce((select jsonb_agg(t.service order by t.service collate "C")
    from lead_routing.marketplace_staff_topic t where (t.agency,t.staff)=(s.agency,s.id)),'[]'::jsonb),
  'capacity',s.max_open_inquiries
) as config
from lead_routing.staff_identity_duty_setup d
join lead_routing.staff s on (s.agency,s.id)=(d.agency,d.id);

alter table lead_routing.marketplace_setup_audit drop constraint marketplace_setup_audit_action_check,
  add constraint marketplace_setup_audit_action_check check
    (action in ('information_topic','staff_duty','staff_topics','staff_capacity','agency_receiving','staff_receiving'));
create index marketplace_setup_history_by_org on lead_routing.marketplace_setup_audit(organization_id,id desc);

create function public.app_master_edit_communication_workload(
  p_org uuid,p_agency text,p_staff text,p_expected text,p_source text,p_available boolean,
  p_start timestamptz,p_end timestamptz,p_capacity integer)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare initial jsonb; updated jsonb; same_duty boolean;
begin
  perform lead_routing.require_marketplace_master(p_org);
  perform lead_routing.require_marketplace_writes();
  if p_expected is null or p_capacity<0 or p_source is null or p_available is null then
    raise exception 'INVALID_WORKLOAD' using errcode='22023';
  end if;
  perform from lead_routing.staff where (agency,id)=(p_agency,p_staff) for update;
  select config into strict initial from lead_routing.staff_duty_setup where (agency,id)=(p_agency,p_staff);
  same_duty := (initial->>'source',(initial->>'available')::boolean,
    (initial->>'start')::timestamptz,(initial->>'end')::timestamptz)
    is not distinct from (p_source,p_available,p_start,p_end);
  if same_duty and (initial->>'capacity')::integer is not distinct from p_capacity then
    return lead_routing.setup_with_revision(initial);
  end if;
  if lead_routing.setup_with_revision(initial)->>'revision'<>p_expected then
    raise exception 'STALE_SETUP' using errcode='40001';
  end if;
  if not same_duty then
    -- Reuse the existing source, date-window, permissions and journal rules.
    perform public.app_master_edit_communication_duty(p_org,p_agency,p_staff,p_expected,p_source,p_available,p_start,p_end);
  end if;
  if (initial->>'capacity')::integer is distinct from p_capacity then
    update lead_routing.staff set max_open_inquiries=p_capacity where (agency,id)=(p_agency,p_staff);
    insert into lead_routing.marketplace_setup_audit(organization_id,actor,action,resource,before_state,after_state)
    values(p_org,auth.uid(),'staff_capacity',p_agency||'/'||p_staff,
      jsonb_build_object('capacity',initial->'capacity'),jsonb_build_object('capacity',p_capacity));
  end if;
  select config into strict updated from lead_routing.staff_duty_setup where (agency,id)=(p_agency,p_staff);
  return lead_routing.setup_with_revision(updated);
exception when no_data_found then raise exception 'VERIFIED_STAFF_REQUIRED' using errcode='42501';
end $$;

-- Existing receiving-toggle clients keep their return value and receipt. New
-- changes also carry the organization in the same journal as the setup forms.
create or replace function public.app_master_distribution_rule(p_org uuid,p_agency text,p_staff text,p_expected boolean,p_enabled boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare previous boolean;
begin
  perform lead_routing.require_marketplace_master(p_org);
  perform lead_routing.require_marketplace_writes();
  if p_expected is null or p_enabled is null then raise exception 'INVALID_RULE' using errcode='22023'; end if;
  if p_staff is null then
    select receiving into strict previous from lead_routing.agency where id=p_agency for update;
  else
    select available into strict previous from lead_routing.staff where (agency,id)=(p_agency,p_staff) for update;
  end if;
  if previous=p_enabled then return previous; end if;
  if previous<>p_expected then raise exception 'STALE_RULE' using errcode='40001'; end if;
  if p_staff is null then
    update lead_routing.agency set receiving=p_enabled where id=p_agency;
  else
    update lead_routing.staff set available=p_enabled where (agency,id)=(p_agency,p_staff);
  end if;
  insert into lead_routing.distribution_rule_audit(agency,staff,enabled,actor) values(p_agency,p_staff,p_enabled,auth.uid());
  insert into lead_routing.marketplace_setup_audit(organization_id,actor,action,resource,before_state,after_state)
  values(p_org,auth.uid(),case when p_staff is null then 'agency_receiving' else 'staff_receiving' end,
    concat_ws('/',p_agency,p_staff),jsonb_build_object('receiving',previous),jsonb_build_object('receiving',p_enabled));
  return p_enabled;
exception when no_data_found then raise exception 'UNKNOWN_RULE' using errcode='22023';
end $$;

create function public.app_master_phase4_routing_setup(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare prior jsonb; agencies jsonb;
begin
  prior:=public.app_master_marketplace_assignment_setup(p_org);
  select coalesce(jsonb_agg(a.item||jsonb_build_object('receiving',r.receiving,'approved',r.approved,
    'connectionVerified',coalesce(r.connection_verified_until>statement_timestamp(),false)) order by a.n),'[]'::jsonb) into agencies
  from jsonb_array_elements(prior->'agencies') with ordinality a(item,n)
  join lead_routing.agency r on r.id=a.item->>'id';
  return jsonb_set(prior,'{agencies}',agencies);
end $$;

create function public.app_master_routing_rule_history(p_org uuid,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  perform lead_routing.require_marketplace_master(p_org);
  if p_before<=0 then raise exception 'INVALID_CURSOR' using errcode='22023'; end if;
  with recent as materialized (
    select h.* from lead_routing.marketplace_setup_audit h where h.organization_id=p_org
      and (p_before is null or h.id<p_before) order by h.id desc limit 26
  ), page as (select * from recent order by id desc limit 25)
  select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object(
    'id',h.id::text,'at',h.changed_at,'actor',h.actor,'actorName',actor_name.display_name,
    'action',h.action,'resource',h.resource,'before',h.before_state,'after',h.after_state
    ) order by h.id desc),'[]'::jsonb),
    'next',case when (select count(*) from recent)>25 then min(h.id)::text end)
    into result
  from page h left join lateral (
    select case when count(distinct s.id)=1 then min(nullif(btrim(to_jsonb(s)->>'name'),'')) end as display_name
    from public.app_memberships m join public.staff_list s on s.id::text=m.legacy_id::text
    where m.user_id=h.actor and m.organization_id=h.organization_id and m.legacy_table='staff_list'
      and m.active and m.verified_at is not null
  ) actor_name on true;
  return result;
end $$;

revoke all on function public.app_master_phase4_routing_setup(uuid),public.app_master_routing_rule_history(uuid,bigint),
  public.app_master_edit_communication_workload(uuid,text,text,text,text,boolean,timestamptz,timestamptz,integer)
from public,anon,authenticated,service_role;
grant execute on function public.app_master_phase4_routing_setup(uuid),public.app_master_routing_rule_history(uuid,bigint),
  public.app_master_edit_communication_workload(uuid,text,text,text,text,boolean,timestamptz,timestamptz,integer)
to authenticated;
commit;

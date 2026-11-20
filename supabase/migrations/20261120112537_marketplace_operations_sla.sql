-- Additive internal workflow for official Central WhatsApp and website inquiries.
begin;
set local lock_timeout='3s';
set local search_path=pg_catalog,lead_routing;
create table lead_routing.marketplace_sla_policy (
 agency text not null references lead_routing.agency(id), kind text not null,
 version bigint not null, staff_minutes integer, manager_minutes integer,
 changed_at timestamptz not null default statement_timestamp(), changed_by uuid not null,
 primary key(agency,kind), check(kind in ('unassigned','waiting_acceptance','overdue_followup','unanswered','failed_outgoing','handover_pending','no_eligible_staff')),
 check(staff_minutes>0 and manager_minutes>0 and manager_minutes>=staff_minutes)
);
create table lead_routing.marketplace_sla_history (
 agency text not null, kind text not null, version bigint not null, staff_minutes integer, manager_minutes integer,
 changed_by uuid not null, changed_at timestamptz not null default statement_timestamp(), primary key(agency,kind,version)
);
create table lead_routing.marketplace_sla_notice (
 id bigint generated always as identity primary key,
 conversation bigint not null references lead_routing.conversation(id), owner_version bigint not null,
 agency text not null references lead_routing.agency(id), staff text, kind text not null,
 audience text not null check(audience in ('staff','manager')), began_at timestamptz not null,
 opened_at timestamptz not null default statement_timestamp(), closed_at timestamptz,
 unique(conversation,owner_version,agency,kind,audience,began_at)
);
create index marketplace_sla_notice_active on marketplace_sla_notice(agency,audience,id desc) where closed_at is null;
alter table lead_routing.marketplace_sla_policy enable row level security;
alter table lead_routing.marketplace_sla_history enable row level security;
alter table lead_routing.marketplace_sla_notice enable row level security;
revoke all on marketplace_sla_policy,marketplace_sla_history,marketplace_sla_notice from public,anon,authenticated,service_role;

create function lead_routing.marketplace_operating_threads(p_agency text,p_id bigint)
returns table(id bigint,agency text,staff text,version bigint,channel text,created_at timestamptz,
 closed_at timestamptz,kind text,pending_reason text,peer_key text,account text)
language sql stable set search_path=pg_catalog,lead_routing as $$
 select c.id,coalesce(c.agency,c.preferred_agency,i.requested_agency),c.staff,c.version,i.channel,
 i.created_at,c.closed_at,c.kind,c.pending_reason,c.peer_key,c.account
 from conversation c join marketplace_inquiry i on i.conversation=c.id
 where c.account='1316430438228100' and (p_id is null or p_id=c.id)
 and (p_agency is null or p_agency=coalesce(c.agency,c.preferred_agency,i.requested_agency))
 and (i.channel='website' or (i.channel='whatsapp' and exists(select from peer_lane l
   where (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central'))))
$$;

-- Report the beginning of an incident, and keep its notice identity stable until the relevant source changes.
create function lead_routing.marketplace_operating_conditions(p_agency text,p_id bigint)
returns table(id bigint,agency text,staff text,version bigint,kind text,began_at timestamptz)
language sql stable set search_path=pg_catalog,lead_routing as $$
 with live as materialized(
  select c.*,h.state as handover,h.requested_at from marketplace_operating_threads(p_agency,p_id) c
  cross join lateral marketplace_communication_facts(c.id) h where c.closed_at is null and h.state<>'resolved'
 ), facts as (
 select c.*,case when not exists(select from marketplace_consent x
   where (x.account,x.peer_key)=(c.account,c.peer_key) and x.opted_out) then f.due_at end as due_at,unanswered.since_at as first_unanswered,
   coalesce((select max(a.created_at) from audit a where a.conversation=c.id and a.version=c.version and a.decision='assign'),c.created_at) assigned_at,
   outbox.last_status as send_status,outbox.failure_at
 from live c
 left join marketplace_followup f on (f.conversation,f.agency,f.staff)=(c.id,c.agency,c.staff)
 left join lateral(
  select (array_agg(d.status order by d.started_at desc,d.attempt desc))[1] last_status,
         (array_agg(coalesce(d.receipt_at,d.started_at) order by d.started_at desc,d.attempt desc))[1] failure_at,
         max(d.started_at) filter(where d.status in ('accepted','sent','delivered','read')) replied_at
   from wa_cloud_delivery_rows(c.id,c.agency,null) d where c.channel='whatsapp'
 ) outbox on true
 left join lateral (
   select min(m.occurred_at) since_at from event e join message m using(account,provider_event)
   where e.conversation=c.id and m.content->>'type' not in ('reaction','status')
     and btrim(coalesce(m.content->>'text','')) !~* '^(PL-(ALLOW|REPLY|MORE|CONNECT)([[:space:]]|$)|CONNECT WHATSAPP$)'
     and not exists(select from marketplace_consent x where (x.account,x.peer_key)=(c.account,c.peer_key) and x.opted_out)
     and m.occurred_at>coalesce(greatest(outbox.replied_at,
       (select max(t.created_at) from marketplace_triage t where c.channel='website' and t.conversation=c.id and t.state='published'),
       (select max(r.created_at) from marketplace_staff_reply r where c.channel='website' and r.conversation=c.id)),'-infinity'::timestamptz)
 ) unanswered on true
 )
 select x.id,x.agency,x.staff,x.version,v.condition,v.since_at from facts x
 cross join lateral(values
  ('unassigned',case when x.kind='inquiry' and x.staff is null then x.created_at end),
  ('waiting_acceptance',case when x.handover='waiting_for_staff' then greatest(x.assigned_at,x.requested_at) end),
  ('overdue_followup',case when x.due_at<=statement_timestamp() then x.due_at end),
  ('unanswered',x.first_unanswered),
  ('failed_outgoing',case when x.send_status='failed' then x.failure_at end),
  ('handover_pending',case when x.handover in ('handover_requested','waiting_for_staff') then coalesce(x.requested_at,x.created_at) end),
  ('no_eligible_staff',case when x.staff is null and x.pending_reason in ('no_eligible_campaign_staff','preferred_agency_unavailable_consent_required','no_eligible_agency_or_staff') then x.created_at end)
 ) v(condition,since_at) where v.since_at is not null
$$;

create function lead_routing.marketplace_due_internal_notices(p_agency text,p_id bigint)
returns table(conversation bigint,owner_version bigint,agency text,staff text,kind text,audience text,began_at timestamptz)
language sql stable set search_path=pg_catalog,lead_routing as $$
 select c.id,c.version,c.agency,c.staff,c.kind,a.audience,c.began_at
 from marketplace_operating_conditions(p_agency,p_id) c
 left join marketplace_sla_policy p using(agency,kind)
 cross join lateral(values
 ('staff',case when c.kind='overdue_followup' then 0 else p.staff_minutes end),
 ('manager',p.manager_minutes)
 ) a(audience,minutes)
 where c.agency is not null and (a.audience='manager' or c.staff is not null)
 and a.minutes is not null and statement_timestamp()-c.began_at>=a.minutes*interval '1 minute'
$$;

-- The existing minute worker calls this service-only RPC. Notices stay inside the authorized Inbox.
create function public.app_marketplace_operations_tick()
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare result jsonb;
begin
 if not exists(select from marketplace_write_control where singleton and enabled) then return jsonb_build_object('paused',true); end if;
 if not pg_try_advisory_xact_lock(hashtextextended('lead_routing.marketplace_operations_tick',0)) then return jsonb_build_object('busy',true); end if;
 if not exists(select from marketplace_sla_policy where staff_minutes is not null or manager_minutes is not null)
  and not exists(select from marketplace_followup where due_at<=statement_timestamp())
  and not exists(select from marketplace_sla_notice where closed_at is null) then
   return jsonb_build_object('opened',0,'closed',0);
 end if;
 with due as materialized(select * from marketplace_due_internal_notices(null,null)),
 added as (
  insert into marketplace_sla_notice(conversation,owner_version,agency,staff,kind,audience,began_at)
  select conversation,owner_version,agency,staff,kind,audience,began_at from due on conflict do nothing returning 1
 ), retired as (
  update marketplace_sla_notice n set closed_at=statement_timestamp() where n.closed_at is null
  and not exists(select from due d where (d.conversation,d.owner_version,d.agency,d.kind,d.audience,d.began_at)=
   (n.conversation,n.owner_version,n.agency,n.kind,n.audience,n.began_at)) returning 1
 )
 select jsonb_build_object('opened',(select count(*) from added),'closed',(select count(*) from retired)) into result;
 return result;
end $$;

-- Recheck the source at read time, including intervening ownership, due-date or policy changes.
create function lead_routing.marketplace_current_notices(p_agency text,p_id bigint)
returns setof lead_routing.marketplace_sla_notice
language sql stable set search_path=pg_catalog,lead_routing as $$
 select n.* from marketplace_sla_notice n join marketplace_due_internal_notices(p_agency,p_id) d
 using(conversation,owner_version,agency,kind,audience,began_at)
 where n.closed_at is null and (p_agency is null or n.agency=p_agency) and (p_id is null or n.conversation=p_id)
$$;

create function public.app_marketplace_operations(p_agency text,p_id bigint)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,lead_routing as $$
declare result jsonb; subject_staff text; is_supervisor boolean;
begin
 if p_id is null or p_agency is null or auth.uid() is null or app_private.session_is_active() is not true then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
 is_supervisor:=agency_inbox_supervisor(p_agency);
 select s.staff into subject_staff from public.app_marketplace_staff_scope(p_agency,p_id,null) s where s.id=p_id::text;
 if subject_staff is null and is_supervisor is not true then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
 with active_notices as materialized(select n.* from marketplace_current_notices(p_agency,p_id) n)
 select jsonb_build_object('asOf',statement_timestamp(),'followupAt',f.due_at,
 'followupTasks',case when t.closed_at is not null or marketplace_communication_state(t.id)='resolved' or exists(
    select from marketplace_consent c where (c.account,c.peer_key)=(t.account,t.peer_key) and c.opted_out)
  then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('kind',v.kind,'mode','manual_review') order by v.kind),'[]'::jsonb)
   from (values
    ('new_inquiry_ack', t.kind='inquiry' and marketplace_communication_state(t.id)='staff_active' and not exists(select from marketplace_triage j where j.conversation=t.id and j.state<>'suppressed')
      and not exists(select from marketplace_staff_reply r where r.conversation=t.id)
      and not exists(select from wa_cloud_delivery_rows(t.id,t.agency,null) d )),
    ('missing_information',t.kind='clarification' and t.pending_reason='inquiry_context_required'),
    ('pending_assignment',t.kind='inquiry' and t.staff is null),
    ('staff_followup',f.due_at<=statement_timestamp())
   ) v(kind,present) where v.present) end,
 'conditions',coalesce((select jsonb_agg(s.kind order by s.kind) from marketplace_operating_conditions(p_agency,p_id) s),'[]'::jsonb),
 'reminders',coalesce((select jsonb_agg(n.kind order by n.kind) from active_notices n where n.audience='staff'),'[]'::jsonb),
 'escalations',coalesce((select jsonb_agg(n.kind order by n.kind) from active_notices n where n.audience='manager'),'[]'::jsonb))
 into result from marketplace_operating_threads(p_agency,p_id) t
 left join marketplace_followup f on (f.conversation,f.agency,f.staff)=(t.id,t.agency,t.staff)
 where is_supervisor is true or (subject_staff is not null and t.staff=subject_staff);
 if result is null then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
 return result;
end $$;

create function public.app_marketplace_agency_escalations(p_agency text,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,lead_routing as $$
declare result jsonb;
begin
 if p_agency is null or agency_inbox_supervisor(p_agency) is not true then raise exception 'AGENCY_ADMIN_REQUIRED' using errcode='42501'; end if;
 with items as materialized(select n.* from marketplace_current_notices(p_agency,null) n
 where n.audience='manager' and (p_before is null or n.id<p_before) order by n.id desc limit 21),
 shown as (select * from items order by id desc limit 20)
 select jsonb_build_object('rows',coalesce((select jsonb_agg(jsonb_build_object('id',id::text,'conversation',conversation::text,
 'kind',kind,'openedAt',opened_at) order by id desc) from shown),'[]'::jsonb),'more',(select count(*)>20 from items)) into result;
 return result;
end $$;

create function public.app_master_marketplace_operations(p_org uuid,p_agency text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,lead_routing as $$
declare result jsonb; settings jsonb;
begin
 perform require_marketplace_master(p_org);
 if p_agency is not null and not exists(select from agency a where a.id=p_agency) then raise exception 'UNKNOWN_AGENCY' using errcode='22023'; end if;
 settings:=public.app_marketplace_channel_settings();
 with conditions as materialized(select * from marketplace_operating_conditions(p_agency,null)),
 threads as materialized(select * from marketplace_operating_threads(p_agency,null)),
 current_notices as materialized(select * from marketplace_current_notices(p_agency,null))
 select jsonb_build_object('asOf',statement_timestamp(),'counts',jsonb_build_object(
 'unassigned',count(*) filter(where kind='unassigned'),'waitingAcceptance',count(*) filter(where kind='waiting_acceptance'),
 'overdueFollowup',count(*) filter(where kind='overdue_followup'),'unanswered',count(*) filter(where kind='unanswered'),
 'failedOutgoing',count(*) filter(where kind='failed_outgoing'),'handoverPending',count(*) filter(where kind='handover_pending'),
 'noEligibleStaff',count(*) filter(where kind='no_eligible_staff'),
 'aiHandled',(select count(distinct t.conversation) from marketplace_triage t join threads c on c.id=t.conversation
     where (c.channel='website' and t.state='published') or (c.channel='whatsapp' and t.state='accepted' and t.provider_id is not null)),
 'failedAi',(select count(distinct t.conversation) from marketplace_triage t join threads c on c.id=t.conversation where t.state='review' and t.processing_exhausted)),
 'agenciesWithoutRoster',coalesce((select jsonb_agg(a.id order by a.position) from agency a
   where a.id in ('alislah','thawabet','srp','mahmuda','ayman') and (p_agency is null or a.id=p_agency)
   and not exists(select from lead_routing.marketplace_receiving_directory_staff() d where d.agency=a.id)),'[]'::jsonb),
 'automation',jsonb_build_object('assistantEnabled',settings->'assistant_enabled','sendEnabled',settings->'send_enabled'),
 'reminders',(select count(*) from current_notices where audience='staff'),'escalations',(select count(*) from current_notices where audience='manager'),
 'policy',coalesce((select jsonb_agg(jsonb_build_object('agency',p.agency,'kind',p.kind,'version',p.version,'staffMinutes',staff_minutes,
 'managerMinutes',manager_minutes) order by agency,kind) from marketplace_sla_policy p where p_agency is null or p.agency=p_agency),'[]'::jsonb),
 'recentAudit',(select jsonb_build_object('opened',count(*) filter(where opened_at>=now()-interval '30 days'),'closed',count(*) filter(where closed_at>=now()-interval '30 days'),
 'lastAt',greatest(max(opened_at),max(closed_at))) from marketplace_sla_notice n where p_agency is null or p_agency=n.agency)) into result from conditions;
 return result;
end $$;

create function public.app_master_marketplace_sla(p_org uuid,p_agency text,p_kind text,p_expected bigint,p_staff_minutes integer,p_manager_minutes integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare found_rule marketplace_sla_policy%rowtype;
begin
 perform require_marketplace_master(p_org);
 perform require_marketplace_writes();
 if p_expected is null or p_expected<0 or p_kind is null or p_kind not in ('unassigned','waiting_acceptance','overdue_followup','unanswered','failed_outgoing','handover_pending','no_eligible_staff')
  or p_agency is null or not exists(select from agency a where a.id=p_agency)
  or p_staff_minutes<=0 or p_manager_minutes<=0 or p_manager_minutes<p_staff_minutes
  or (p_kind in ('unassigned','no_eligible_staff') and p_staff_minutes is not null)
  or (p_kind='overdue_followup' and p_staff_minutes is not null) then raise exception 'INVALID_SLA_POLICY' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('lead_routing.sla:'||p_agency||':'||p_kind,0));
 select * into found_rule from marketplace_sla_policy where agency=p_agency and kind=p_kind;
 if found_rule.staff_minutes is distinct from p_staff_minutes or found_rule.manager_minutes is distinct from p_manager_minutes then
  if coalesce(found_rule.version,0)<>p_expected then raise exception 'STALE_SLA_POLICY' using errcode='40001'; end if;
  insert into marketplace_sla_policy(agency,kind,version,staff_minutes,manager_minutes,changed_by)
  values(p_agency,p_kind,coalesce(found_rule.version,0)+1,p_staff_minutes,p_manager_minutes,auth.uid())
  on conflict(agency,kind) do update set version=excluded.version,staff_minutes=excluded.staff_minutes,manager_minutes=excluded.manager_minutes,
   changed_by=excluded.changed_by,changed_at=statement_timestamp() returning * into found_rule;
  insert into marketplace_sla_history select found_rule.agency,found_rule.kind,found_rule.version,found_rule.staff_minutes,
    found_rule.manager_minutes,found_rule.changed_by,found_rule.changed_at;
 end if;
 return jsonb_build_object('version',coalesce(found_rule.version,0),'staffMinutes',found_rule.staff_minutes,'managerMinutes',found_rule.manager_minutes);
end $$;

revoke all on function lead_routing.marketplace_operating_threads(text,bigint),lead_routing.marketplace_operating_conditions(text,bigint),
 lead_routing.marketplace_due_internal_notices(text,bigint),lead_routing.marketplace_current_notices(text,bigint),
 public.app_marketplace_operations_tick(),public.app_marketplace_operations(text,bigint),public.app_marketplace_agency_escalations(text,bigint),
 public.app_master_marketplace_operations(uuid,text),public.app_master_marketplace_sla(uuid,text,text,bigint,integer,integer)
 from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_operations_tick() to service_role;
grant execute on function public.app_marketplace_operations(text,bigint),public.app_marketplace_agency_escalations(text,bigint),
 public.app_master_marketplace_operations(uuid,text),public.app_master_marketplace_sla(uuid,text,text,bigint,integer,integer) to authenticated;
commit;

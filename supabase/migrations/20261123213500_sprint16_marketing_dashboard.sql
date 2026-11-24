-- Explicit Marketing grants and existing CRM and assigned-inquiry sources only.
begin;
set local lock_timeout='5s';
create or replace function app_private.s11_role_permissions(p_role app_private.s11_agency_role) returns text[]
language sql immutable security invoker set search_path='' as $$
  select case when p_role='agency_admin' then app_private.s11_delegable_permissions() || array['staff.access.assign','staff.access.revoke','marketing.dashboard.view','inquiry.edit','campaign.report.view','messenger.view','facebook.comment.view','finance.view','finance.receipt.edit','finance.payment.view','finance.payment.verify','finance.export']
    when p_role='central_admin' then app_private.s11_delegable_permissions()
    else array['staff.task.view','staff.task.edit','audit.view'] || case p_role
      when 'finance_staff' then array['finance.receipt.view','finance.receipt.create','finance.payment.approve',
        'finance.payment.reject','finance.adjustment.create','finance.report.view','finance.view','finance.receipt.edit',
        'finance.payment.view','finance.payment.verify','finance.export']
      when 'operations_staff' then array['passport.view','passport.edit','visa.view','visa.edit','medical.view',
        'medical.edit','bmet.view','bmet.edit','flight.view','flight.edit','iqama.view','iqama.edit',
        'document.view','document.create','whatsapp.view','whatsapp.create','report.view']
      when 'team_leader' then array['staff.view','staff.task.assign','passport.view','visa.view','medical.view',
        'bmet.view','flight.view','iqama.view','lead.view','inquiry.view','report.view']
      when 'marketing_staff' then array['marketing.dashboard.view','inquiry.edit','campaign.report.view','messenger.view','facebook.comment.view','lead.view','lead.edit','lead.assign','inquiry.view','inquiry.assign',
        'campaign.view','campaign.edit','marketing.report.view','whatsapp.view','whatsapp.create']
    end end
$$;

-- A narrowly executable gateway lets the outer lead update run with the authenticated
-- caller's real table privileges and RLS. No privileges on app_private are added.
create schema s16_marketing_gateway;
revoke all on schema s16_marketing_gateway from public,anon,authenticated,service_role;
grant usage on schema s16_marketing_gateway to authenticated;

-- Reattach the same append-only table, indexes and identity sequence after a downgrade.
do $journal$
declare archived oid:=to_regclass('sprint16_downgrade_archive.s16_marketing_events');
begin
 if to_regclass('app_private.s16_marketing_events') is not null then raise exception 'REVIEW_EXISTING_MARKETING_JOURNAL';end if;
 if archived is not null then
  if not exists(select from pg_class c where c.oid=archived and c.relkind='r' and c.relrowsecurity and pg_has_role(current_user,c.relowner,'USAGE'))
   or not exists(select from pg_trigger t where t.tgrelid=archived and t.tgname='s16_marketing_events_append_only'
    and t.tgfoid=to_regprocedure('app_private.s11_protect_audit()') and t.tgenabled in ('O','A'))
   or exists(select from unnest(array['anon','authenticated','service_role']) r
    where has_table_privilege(r,archived,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') or has_any_column_privilege(r,archived,'SELECT,INSERT,UPDATE')) then
   raise exception 'REVIEW_ARCHIVED_MARKETING_JOURNAL';
  end if;
  alter table sprint16_downgrade_archive.s16_marketing_events set schema app_private;
 else
create table app_private.s16_marketing_events(
  id bigint generated always as identity primary key,actor uuid not null,agency text not null,
  section text not null check(section in ('leads','inquiries','tasks')),target bigint not null check(target>0),
  action text not null check(action in ('status','followup','note')),before_revision text not null,value_hash text not null,
  occurred_at timestamptz not null default clock_timestamp(),unique(actor,agency,section,target,before_revision,action,value_hash)
);
create index s16_marketing_events_actor on app_private.s16_marketing_events(actor,agency,occurred_at desc);
alter table app_private.s16_marketing_events enable row level security;
revoke all on app_private.s16_marketing_events from public,anon,authenticated,service_role;
revoke all on sequence app_private.s16_marketing_events_id_seq from public,anon,authenticated,service_role;
create trigger s16_marketing_events_append_only before update or delete or truncate on app_private.s16_marketing_events
  for each statement execute function app_private.s11_protect_audit();
 end if;
end $journal$;

-- One bounded confirmation slot per user. An abandoned direct prepare cannot authorize another transaction.
create table app_private.s16_lead_intents(
 actor uuid primary key,transaction_id xid8 not null,nonce uuid not null,agency text not null,target bigint not null,
 action text not null check(action in ('status','followup')),before_revision text not null,value_hash text not null
);
alter table app_private.s16_lead_intents enable row level security;
revoke all on app_private.s16_lead_intents from public,anon,authenticated,service_role;

create function app_private.s16_keys(agency text) returns jsonb language plpgsql stable set search_path='' as $$
declare keys jsonb;
begin
 select g->'permissions' into strict keys from jsonb_array_elements(public.s11_access_context()->'grants') g
 where g->>'role'='marketing_staff' and g->>'agencyId'=agency and g->'permissions'?'marketing.dashboard.view';
 return keys;
exception when no_data_found or too_many_rows then raise insufficient_privilege;
end $$;
create function public.s16_marketing_context() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c jsonb:=public.s11_access_context(); assignments jsonb;
begin
 select jsonb_agg(jsonb_build_object('role','marketing_staff','agencyId',a.id,'name',coalesce(nullif(btrim(p.display_name),''),a.id),
   'permissions',g->'permissions') order by a.id) into assignments from jsonb_array_elements(c->'grants') g
 join lead_routing.agency a on a.id=g->>'agencyId' left join lead_routing.marketplace_profile p on p.agency=a.id
 where g->>'role'='marketing_staff' and g->'permissions'?'marketing.dashboard.view';
 if assignments is null then raise insufficient_privilege; end if;
 return jsonb_build_object('userId',c->'userId','asOf',statement_timestamp(),'assignments',assignments);
end $$;
create function app_private.s16_roster(agency text) returns text language plpgsql stable set search_path='' as $$
declare staff_id text;
begin
 select s.id into strict staff_id from lead_routing.staff s join lead_routing.agency a on a.id=s.agency
 where a.id=$1 and s.auth_user_id=auth.uid() and s.active and not s.suspended and s.membership_verified_until>statement_timestamp()
 and a.approved and a.connection_verified_until>statement_timestamp() and s.staff_role='Staff' and s.lead_permission;
 return staff_id;
exception when undefined_table or undefined_column or no_data_found or too_many_rows then return null;
end $$;
create function app_private.s16_work_owned(agency text,record_id bigint) returns boolean language plpgsql stable set search_path='' as $$
begin
 return exists(select from lead_routing.conversation c where c.id=record_id and c.agency=$1 and c.staff=app_private.s16_roster($1)
   and lead_routing.marketplace_work_visible($1,'staff',c.id));
exception when undefined_table or undefined_column or undefined_function then return false;
end $$;
create function app_private.s16_perm(section text) returns text language sql immutable set search_path='' as $$
select case $1 when 'leads' then 'lead.view' when 'adLeads' then 'lead.view' when 'inquiries' then 'inquiry.view'
 when 'tasks' then 'staff.task.view' when 'activity' then 'audit.view' when 'analytics' then 'marketing.report.view'
 when 'overview' then 'marketing.dashboard.view' end
$$;
create function app_private.s16_statuses() returns text[] language sql immutable set search_path='' as $$
select array['New','Interested','Follow Up','In Discussion','Talked Successfully','Will Visit Office','Qualified','Converted','Lost','Not Interested','Cancelled','No Answer']
$$;
create function app_private.s16_lead_status(value text) returns text language sql immutable set search_path='' as $$
select case when lower(btrim(value))=any(array(select lower(v) from unnest(app_private.s16_statuses()) v))
 then replace(lower(btrim(value)),' ','_') else app_private.s13_status(value) end
$$;
create function app_private.s16_source(value text) returns text language sql immutable set search_path='' as $$
select case lower(btrim(value)) when 'web' then 'website' when 'website' then 'website' when 'facebook' then 'facebook'
 when 'whatsapp' then 'whatsapp' when 'messenger' then 'messenger' when 'referral' then 'referral'
 when 'lead_ads' then 'lead_ads' when 'manual' then 'manual' else case when nullif(btrim(value),'') is null then 'unknown' else 'other' end end
$$;
create function app_private.s16_hash(value jsonb) returns text language sql immutable set search_path='' as $$
select encode(sha256(convert_to(value::text,'UTF8')),'hex')
$$;
create function app_private.s16_lead_version(org uuid,record_id bigint,row_version text) returns text language sql stable set search_path='' as $$
select app_private.s16_hash(jsonb_build_array(auth.uid(),org,'leads',record_id,row_version))
$$;
-- Each row must independently match the source assignment, current native authorization and explicit organization owner.
-- The definer projection can only use the verified AL assigned-leads read policy.
-- Any new restrictive SELECT/ALL policy disables the adapter until independently reviewed.
create function app_private.s16_crm_read_ready() returns boolean language sql stable set search_path='' as $$
 with policies as (
   select p.polpermissive,md5(regexp_replace(pg_get_expr(p.polqual,p.polrelid),'[[:space:]]','','g')) definition
   from pg_policy p where p.polrelid=to_regclass('public.leads') and p.polcmd in ('r','*')
    and (0=any(p.polroles) or exists(select from unnest(p.polroles) r where r<>0 and pg_has_role('authenticated',r,'member'))))
 select exists(select from policies where polpermissive and definition='bae6a73279c44c7fa0fa320820b232fa')
   and not exists(select from policies where not polpermissive and definition is distinct from 'ff099c7b7df1468b44725e89df3f4667')
   and not exists(select from unnest(array['id','status','source','next_followup_date','assigned_to','created_at']) c
     where not coalesce(has_column_privilege('authenticated',to_regclass('public.leads'),c,'SELECT'),false))
$$;
create function app_private.s16_lead_rows(agency text,record_id bigint default null)
returns table(id bigint,status text,source text,due date,created timestamptz,revision text)
language plpgsql stable set search_path='' as $$
declare org uuid:=app_private.s15_org(agency); aliases text[]:=app_private.s15_staff_aliases(agency);
begin
 if org is null or aliases is null or not app_private.s15_table('leads') or not app_private.s16_crm_read_ready() or not app_private.s15_table('app_record_ownership') then
  raise exception 'CRM_UNAVAILABLE' using errcode='55000';end if;
 if not exists(select from public.app_memberships m where m.user_id=auth.uid() and m.organization_id=org and m.active and m.verified_at is not null
    and 'portal.management'=any(m.permissions)) then raise exception 'CRM_UNAVAILABLE' using errcode='55000'; end if;
 return query select l.id,app_private.s16_lead_status(l.status),app_private.s16_source(l.source),l.next_followup_date::date,l.created_at,
   app_private.s16_lead_version(org,l.id,jsonb_build_array(l.xmin::text,l.status,l.next_followup_date,l.assigned_to)::text) from public.leads l
 where (record_id is null or l.id=record_id) and exists(select from unnest(aliases) v where lower(btrim(l.assigned_to))=lower(v))
   and lower(btrim(l.assigned_to))=any(app_private.workspace_aliases())
   and (app_private.workspace_role() is distinct from 'Operations' or app_private.operations_record_matches(l.assigned_to))
   and exists(select from public.app_record_ownership o where (o.table_name,o.record_id,o.organization_id,o.assigned_user_id)=('leads',l.id::text,org,auth.uid()) and o.verified_at is not null)
   and app_private.s15_bound(org,'leads',l.id::text,auth.uid()) and public.app_can_access_record('leads',l.id::text,'portal.management',org);
end $$;
create function app_private.s16_work_rows(agency text,record_id bigint default null)
returns table(id bigint,status text,source text,due timestamptz,revision text,version bigint,note text,awaiting boolean)
language plpgsql stable set search_path='' as $$
declare mine text:=app_private.s16_roster(agency);
begin
 if mine is null then raise exception 'INQUIRY_SOURCE_UNAVAILABLE' using errcode='55000';end if;
 return query select w.id,w.status,app_private.s16_source(w.channel),w.followup,w.revision,w.version,w.note,w.awaiting_reply
 from lead_routing.marketplace_work_items w where w.agency=$1 and w.staff=mine and (record_id is null or w.id=record_id)
 and lead_routing.marketplace_work_visible($1,'staff',w.id);
end $$;
create function app_private.s16_ad_rows(agency text,record_id bigint default null)
returns table(id bigint,created timestamptz) language plpgsql stable set search_path='' as $$
begin
 if app_private.s16_roster(agency) is null then raise exception 'SOURCE_UNAVAILABLE' using errcode='55000';end if;
 return query select a.conversation,a.submitted_at from lead_routing.marketplace_ad_lead a join lead_routing.conversation c on c.id=a.conversation
 where c.agency=$1 and (record_id is null or a.conversation=record_id) and app_private.s16_work_owned($1,a.conversation);
end $$;

create function app_private.s16_history(agency text,section text,record_id bigint)
returns table(id text,label text,at timestamptz) language plpgsql stable set search_path='' as $$
declare keys jsonb:=app_private.s16_keys(agency);
begin
 if not(keys?'audit.view') then raise insufficient_privilege;end if;
 if section in ('activity','communicationActivity') and keys ?| array['whatsapp.view','messenger.view'] then begin
  if to_regprocedure('app_private.s16_channel_history(text)') is null then raise exception using errcode='55000';end if;
  return query execute 'select h.id,h.label,h.at from app_private.s16_channel_history($1) h' using agency;
 exception when undefined_table or undefined_column or undefined_function or object_not_in_prerequisite_state then
  if section='communicationActivity' then raise;end if;end;end if;
 if section in ('activity','crmActivity','leads') and keys?'lead.view' then begin
  perform l.id from app_private.s16_lead_rows(agency,0) l;
  return query select 'marketing-'||e.id,('lead.'||e.action||'.changed'),e.occurred_at from app_private.s16_marketing_events e
   where e.agency=$1 and e.actor=auth.uid() and e.section='leads' and ($2<>'leads' or e.target=$3)
   and exists(select from app_private.s16_lead_rows($1,e.target));
 exception when undefined_table or undefined_column or undefined_function or object_not_in_prerequisite_state then
  if section<>'activity' then raise;end if;end;end if;
 if section in ('activity','workActivity','inquiries','tasks','adLeads') and keys ?| array['inquiry.view','staff.task.view'] then begin
  if app_private.s16_roster(agency) is null then raise exception using errcode='55000';end if;
  return query select 'routing-'||a.id,a.decision,a.created_at from lead_routing.audit a
   where a.agency=$1 and a.actor=auth.uid()::text and a.decision in
   ('inquiry_work_updated','inquiry_completed','followup_scheduled','followup_cleared','assigned','reassigned')
   and ($2 in ('activity','workActivity') or a.conversation=$3) and app_private.s16_work_owned($1,a.conversation);
 exception when undefined_table or undefined_column or undefined_function or object_not_in_prerequisite_state then
  if section<>'activity' then raise;end if;end;end if;
end $$;
create function app_private.s16_rows(agency text,section text,record_id bigint default null)
returns table(ord numeric,item jsonb) language plpgsql stable set search_path='' set timezone='UTC' as $$
begin
 case section
 when 'leads' then return query select l.id::numeric,jsonb_build_object('id',l.id::text,'label','Lead #'||l.id,
  'status',l.status,'source',l.source,'owner','self','followUpAt',l.due,'updatedAt',l.created) from app_private.s16_lead_rows($1,$3) l;
 when 'adLeads' then return query select a.id::numeric,jsonb_build_object('id',a.id::text,'label','Lead Ads #'||a.id,
  'status','submitted','source','lead_ads','owner','self','updatedAt',a.created) from app_private.s16_ad_rows($1,$3) a;
 when 'activity' then return query select extract(epoch from h.at),jsonb_build_object('id',h.id,'label',h.label,'status','recorded','updatedAt',h.at)
  from app_private.s16_history($1,'activity',null) h;
 else return query select w.id::numeric,jsonb_build_object('id',w.id::text,'label',case when section='tasks' then 'Task #' else 'Inquiry #' end||w.id,
  'status',w.status,'source',w.source,'owner','self','followUpAt',w.due) from app_private.s16_work_rows($1,$3) w;
 end case;
end $$;
create function app_private.s16_metric(key text,value numeric,state text default null) returns jsonb language sql immutable set search_path='' as $$
select jsonb_build_object('key',key,'label',key,'value',value,'state',coalesce(state,case when value is null then 'unavailable' when value=0 then 'empty' else 'available' end))
$$;
create function app_private.s16_summary(agency text,keys jsonb,analytics boolean) returns jsonb language plpgsql stable set search_path='' as $$
declare metrics jsonb:='[]'; block jsonb; channels jsonb; count_key text; state text; n bigint; pending bigint; wait_count bigint; today bigint;
 late bigint; completed bigint; converted bigint; response numeric; lead_keys text[]:=array['leads','newLeads','assignedLeads']; work_keys text[];
begin
 if analytics then lead_keys:=lead_keys||array['convertedLeads','assignedStaff'];end if;
 begin
  if not(keys?'lead.view') then raise insufficient_privilege;end if;
  with leads as materialized(select * from app_private.s16_lead_rows(agency)) select count(*),count(*) filter(where l.status='new'),
    count(*) filter(where l.status='converted'),
    case when analytics or keys?'marketing.report.view' then coalesce((select jsonb_agg(app_private.s16_metric(k,v) order by k) from (
      select 'leadStatus_'||l.status k,count(*) v from leads l group by l.status union all
      select 'leadSource_'||l.source,count(*) from leads l where analytics group by l.source) breakdown),'[]'::jsonb) else '[]'::jsonb end
    into n,pending,converted,block from leads l;
  metrics:=metrics||jsonb_build_array(app_private.s16_metric('leads',n),app_private.s16_metric('newLeads',pending),app_private.s16_metric('assignedLeads',n))||block;
  if analytics then metrics:=metrics||jsonb_build_array(app_private.s16_metric('convertedLeads',converted),app_private.s16_metric('assignedStaff',least(1,n)));end if;
 exception when insufficient_privilege or undefined_table or undefined_column or undefined_function or object_not_in_prerequisite_state then
  state:=case when sqlstate='42501' then 'denied' else 'unavailable' end;
  foreach count_key in array lead_keys loop metrics:=metrics||jsonb_build_array(app_private.s16_metric(count_key,null,state));end loop;
 end;
 begin
  if not (keys?'lead.view') then raise insufficient_privilege;end if;
  select count(*) into n from app_private.s16_ad_rows(agency);metrics:=metrics||jsonb_build_array(app_private.s16_metric('adLeads',n));
 exception when insufficient_privilege or undefined_table or undefined_column or undefined_function or object_not_in_prerequisite_state then
  metrics:=metrics||jsonb_build_array(app_private.s16_metric('adLeads',null,case when sqlstate='42501' then 'denied' else 'unavailable' end));
 end;
 state:=null;
 if keys ?| array['inquiry.view','staff.task.view'] then begin
  select count(*),count(*) filter(where w.status<>'completed'),count(*) filter(where w.awaiting),
    count(*) filter(where w.status<>'completed' and (w.due at time zone 'Asia/Dhaka')::date=(statement_timestamp() at time zone 'Asia/Dhaka')::date),
    count(*) filter(where w.status<>'completed' and w.due<statement_timestamp()),count(*) filter(where w.status='completed')
    into n,pending,wait_count,today,late,completed from app_private.s16_work_rows(agency) w;
 exception when undefined_table or undefined_column or undefined_function or object_not_in_prerequisite_state then state:='unavailable';end;end if;
 select jsonb_agg(app_private.s16_metric(v.k,case when keys ? v.p and state is null then v.n end,case when not(keys?v.p) then 'denied' else state end))
 into block from (values('inquiries','inquiry.view',n),('pendingInquiries','inquiry.view',pending),('awaitingReply','inquiry.view',wait_count),
 ('tasks','staff.task.view',n),('today','staff.task.view',today),('overdue','staff.task.view',late),('completedTasks','staff.task.view',completed)) v(k,p,n);
 metrics:=metrics||block;
 if analytics then
  state:=case when not(keys?'inquiry.view') then 'denied' end;
  if state is null then begin
   if app_private.s16_roster(agency) is null then raise exception using errcode='55000';end if;
   select round(avg(extract(epoch from f.first_staff_reply_at-f.assigned_at))/60,1) into response from lead_routing.phase4_inquiry_facts f
    where f.agency=$1 and f.staff=app_private.s16_roster($1) and f.first_staff_reply_at>=f.assigned_at and f.first_staff_reply_at<=statement_timestamp() and app_private.s16_work_owned($1,f.id);
   if response is null then state:='unavailable';end if;
  exception when undefined_table or undefined_column or undefined_function or object_not_in_prerequisite_state then state:='unavailable';end;end if;
  metrics:=metrics||jsonb_build_array(app_private.s16_metric('responseMinutes',response,state));
 end if;
 if to_regprocedure('app_private.s16_channel_metrics(text,jsonb)') is not null then
  execute 'select app_private.s16_channel_metrics($1,$2)' into channels using agency,keys;
  metrics:=metrics||coalesce(channels,'[]');
 else
  for count_key,state in select v.k,case when keys ?& v.p then 'unavailable' else 'denied' end from (values
  ('campaigns',array['campaign.view']),('campaignAssignedInquiries',array['campaign.view','campaign.report.view','inquiry.view']),
  ('whatsappMessages',array['whatsapp.view']),('messengerMessages',array['messenger.view']),('facebookComments',array['facebook.comment.view'])) v(k,p)
  loop metrics:=metrics||jsonb_build_array(app_private.s16_metric(count_key,null,state));end loop;
 end if;
 return metrics;
end $$;
create function public.s16_marketing_workspace(p_agency text,p_section text,p_query text,p_status text,p_offset int,p_limit int)
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare keys jsonb:=app_private.s16_keys(p_agency); state text:='available'; total bigint; items jsonb:='[]'; metrics jsonb:='[]'; checked text; source_name text; source_state text; source_count bigint; source_metrics jsonb:='[]';
begin
 checked:=app_private.s16_perm(p_section);
 if checked is null or not(keys?checked) then raise insufficient_privilege;end if;
 if p_query is null or length(p_query)>80 or p_status is null or length(p_status)>40 or (p_query||p_status)~'[[:cntrl:]]'
   or p_offset is null or p_offset not between 0 and 100000 or p_limit is null or p_limit not between 1 and 100 then raise invalid_parameter_value;end if;
 if p_section in ('overview','analytics') then metrics:=app_private.s16_summary(p_agency,keys,p_section='analytics');
 else begin
  with matching as materialized(select r.ord,r.item from app_private.s16_rows(p_agency,p_section) r where
   (p_query='' or position(lower(p_query) in lower(r.item->>'label'))>0 or r.item->>'id'=p_query or r.item->>'source'=lower(p_query)) and
   (p_status='' or r.item->>'status'=p_status or (p_section='tasks' and r.item->>'status'<>'completed' and case p_status
     when 'today' then ((r.item->>'followUpAt')::timestamptz at time zone 'Asia/Dhaka')::date=(statement_timestamp() at time zone 'Asia/Dhaka')::date
     when 'overdue' then (r.item->>'followUpAt')::timestamptz<statement_timestamp() else false end))),
   page as (select * from matching order by ord desc,item->>'id' limit p_limit offset p_offset)
   select (select count(*) from matching),coalesce(jsonb_agg(item order by ord desc,item->>'id'),'[]') into total,items from page;
  state:=case when total=0 then 'empty' else 'available' end;
 exception when undefined_table or undefined_column or undefined_function or object_not_in_prerequisite_state then state:='unavailable';end;
 if p_section='activity' then
  foreach source_name in array array['crmActivity','workActivity','communicationActivity'] loop
   source_state:=null;source_count:=null;
   if (source_name='crmActivity' and not(keys?'lead.view')) or (source_name='workActivity' and not(keys ?| array['inquiry.view','staff.task.view']))
     or (source_name='communicationActivity' and not(keys ?| array['whatsapp.view','messenger.view'])) then source_state:='denied';
   else begin
    select count(*) into source_count from app_private.s16_history(p_agency,source_name,null);
   exception when undefined_table or undefined_column or undefined_function or object_not_in_prerequisite_state then source_state:='unavailable';end;end if;
   source_metrics:=source_metrics||jsonb_build_array(app_private.s16_metric(source_name,source_count,source_state));
  end loop;
  if total=0 and exists(select from jsonb_array_elements(source_metrics) m where m->>'state'='unavailable')
   then state:='unavailable';total:=null;end if;
 end if;
 metrics:=jsonb_build_array(app_private.s16_metric(p_section,total,state))||source_metrics; end if;
 return jsonb_build_object('agencyId',p_agency,'role','marketing_staff','section',p_section,'asOf',statement_timestamp(),'state',state,'total',total,
 'rows',items,'hasMore',coalesce(total>p_offset+p_limit,false),'metrics',metrics);
end $$;

create function app_private.s16_lead_editable(agency text,record_id bigint,field_name text) returns boolean
language plpgsql stable set search_path='' as $$
declare tbl oid:=to_regclass('public.leads');
begin
 return field_name in ('status','next_followup_date') and app_private.s15_table('leads')
 and current_setting('session_replication_role')='origin'
 and has_column_privilege('authenticated',tbl,'id','SELECT') and has_column_privilege('authenticated',tbl,field_name,'UPDATE')
 and exists(select from pg_catalog.pg_policy p where p.polrelid=tbl and p.polcmd in ('w','*') and p.polpermissive)
 and exists(select from pg_catalog.pg_trigger t where t.tgrelid=tbl and t.tgfoid=to_regprocedure('app_private.s16_record_lead_event()')
   and t.tgname='s16_marketing_lead_event' and t.tgenabled in ('O','A'))
 and public.app_can_access_record('leads',record_id::text,'leads.update',app_private.s15_org(agency));
exception when undefined_table or undefined_column or undefined_function then return false;
end $$;
create function public.s16_marketing_detail(p_agency text,p_section text,p_id bigint) returns jsonb
language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare keys jsonb:=app_private.s16_keys(p_agency); record_row jsonb; rev text; actions text[]:='{}'; options text[]:='{}';
  status_text text; history jsonb:='[]'; history_state text:='denied'; current_note text;
begin
 if p_id is null or p_id<1 then raise invalid_parameter_value;end if;
 if p_section is null or p_section not in ('leads','adLeads','inquiries','tasks') or not(keys?app_private.s16_perm(p_section)) then raise insufficient_privilege;end if;
 select r.item into strict record_row from app_private.s16_rows(p_agency,p_section,p_id) r;
 if p_section='leads' then
  select l.revision into rev from app_private.s16_lead_rows(p_agency,p_id) l;
  if keys?'lead.edit' then
   if app_private.s16_lead_editable(p_agency,p_id,'status') then actions:=array_append(actions,'status'); options:=app_private.s16_statuses();end if;
   if app_private.s16_lead_editable(p_agency,p_id,'next_followup_date') then actions:=array_append(actions,'followup');end if;
  end if;
 elsif p_section in ('tasks','inquiries') then
  select w.revision,w.status,case when p_section='inquiries' and keys?'inquiry.edit' then w.note end into rev,status_text,current_note from app_private.s16_work_rows(p_agency,p_id) w;
  if keys ? (case when p_section='tasks' then 'staff.task.edit' else 'inquiry.edit' end)
   and exists(select from lead_routing.marketplace_write_control c where c.singleton and c.enabled) then
   actions:=array['status']; options:=array['new','in_progress','waiting_customer','completed'];
   if status_text<>'completed' then actions:=array_append(actions,'followup');end if;
   if p_section='inquiries' then actions:=array_append(actions,'note');end if;
  end if;
 end if;
 if keys?'audit.view' then begin
  select coalesce(jsonb_agg(jsonb_build_object('id',h.id,'label',h.label,'status','recorded','updatedAt',h.at) order by h.at desc,h.id),'[]')
   into history from (select * from app_private.s16_history(p_agency,p_section,p_id) order by at desc,id limit 30) h;
  history_state:=case when jsonb_array_length(history)=0 then 'empty' else 'available' end;
 exception when undefined_table or undefined_column or undefined_function or object_not_in_prerequisite_state then history_state:='unavailable';end;end if;
 return jsonb_build_object('agencyId',p_agency,'role','marketing_staff','section',p_section,'id',p_id::text,'record',record_row,
 'actions',actions,'statusOptions',options,'revision',case when cardinality(actions)>0 then rev end,'history',history,'historyState',history_state,'note',current_note);
exception when no_data_found or too_many_rows then raise insufficient_privilege;
end $$;

create function app_private.s16_lock(agency text,required text[]) returns void language plpgsql volatile set search_path='' as $$
declare actor uuid:=app_private.s11_actor();
begin
 if not(app_private.s16_keys(agency)?&required) then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,611));
 perform 1 from app_private.s11_role_grants r where r.user_id=actor and r.role='marketing_staff' for share;
 perform 1 from app_private.s11_agency_grants g where g.user_id=actor and g.role='marketing_staff' and g.agency_id=$1 for share;
 perform app_private.s12_lock_agency(agency);
 perform 1 from auth.users u where u.id=actor for share;
 perform 1 from auth.sessions s where s.user_id=actor and s.id::text=auth.jwt()->>'session_id' for share;
 if not(app_private.s16_keys(agency)?&required) then raise insufficient_privilege;end if;
end $$;

-- Log only an actual changed native row, after the authenticated table update has passed RLS.
-- A session setting is an operation selector, never an authorization or proof of a changed row.
create function app_private.s16_record_lead_event() returns trigger language plpgsql security definer set search_path='' as $$
declare intent app_private.s16_lead_intents%rowtype; org uuid; old_version text; value text;
begin
 if nullif(current_setting('probashlink.s16_lead_intent',true),'') is null then return new;end if;
 select i.* into strict intent from app_private.s16_lead_intents i where i.actor=app_private.s11_actor() and i.transaction_id=pg_current_xact_id()
  and i.nonce::text=current_setting('probashlink.s16_lead_intent',true) for update;
 org:=app_private.s15_org(intent.agency);
 if tg_relid<>to_regclass('public.leads') or intent.agency<>'alislah' or old.id<>new.id or new.id<>intent.target
  or not (app_private.s16_keys(intent.agency)?&array['lead.view','lead.edit'])
  or not exists(select from app_private.s16_lead_rows(intent.agency,new.id))
  or not public.app_can_access_record('leads',new.id::text,'leads.update',org) then raise insufficient_privilege;end if;
 if intent.action='status' and new.status is distinct from old.status and new.status=any(app_private.s16_statuses())
  and new.next_followup_date is not distinct from old.next_followup_date then value:=new.status;
 elsif intent.action='followup' and new.next_followup_date is distinct from old.next_followup_date
  and new.status is not distinct from old.status then value:=new.next_followup_date::date::text;
 else raise invalid_parameter_value;end if;
 old_version:=app_private.s16_lead_version(org,old.id,jsonb_build_array(old.xmin::text,old.status,old.next_followup_date,old.assigned_to)::text);
 if old_version<>intent.before_revision or app_private.s16_hash(jsonb_build_array(value))<>intent.value_hash then raise serialization_failure;end if;
 insert into app_private.s16_marketing_events(actor,agency,section,target,action,before_revision,value_hash)
 values(intent.actor,intent.agency,'leads',new.id,intent.action,old_version,intent.value_hash);
 delete from app_private.s16_lead_intents i where i.actor=intent.actor and i.nonce=intent.nonce;
 perform set_config('probashlink.s16_lead_intent','',true);
 return new;
exception when no_data_found then raise insufficient_privilege;
end $$;
do $$begin
 if app_private.s15_table('leads') and (select count(*)=4 from pg_attribute where attrelid=to_regclass('public.leads') and not attisdropped
 and attname in ('id','status','next_followup_date','assigned_to')) then
  execute 'create trigger s16_marketing_lead_event after update of status,next_followup_date on public.leads for each row execute function app_private.s16_record_lead_event()';
 end if;
end $$;

create function s16_marketing_gateway.prepare(p_agency text,p_section text,p_id bigint,p_action text,p_value text,p_expected text,p_confirmed boolean)
returns text language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
<<write_request>>
declare actor uuid:=app_private.s11_actor(); org uuid; w record; l record; due timestamptz; desired text; note_text text; result jsonb;
  required text[]; field_name text; request_hash text; nonce uuid; same boolean; rev text; lead_status text; lead_due date;
begin
 if p_confirmed is not true or p_id is null or p_id<1 or p_expected is null or p_expected!~'^[0-9a-f]{64}$' then raise invalid_parameter_value;end if;
 if p_section is null or p_section not in ('leads','inquiries','tasks') or p_action is null or p_action not in ('status','followup','note')
  or (p_section<>'inquiries' and p_action='note') then raise insufficient_privilege;end if;
 required:=array[app_private.s16_perm(p_section),case p_section when 'leads' then 'lead.edit' when 'inquiries' then 'inquiry.edit' else 'staff.task.edit' end];
 perform app_private.s16_lock(p_agency,required);
 if p_action='note' and (p_value is null or length(p_value)>2000 or regexp_replace(p_value,E'[\n\t]','','g')~'[[:cntrl:]]') then raise invalid_parameter_value;end if;
 if p_section='leads' then
  org:=app_private.s15_org(p_agency);
  field_name:=case p_action when 'status' then 'status' else 'next_followup_date' end;
  if p_action='status' and (p_value is null or not(p_value=any(app_private.s16_statuses()))) then raise invalid_parameter_value;end if;
  if p_action='followup' and p_value is not null and (p_value!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or p_value::date<(statement_timestamp() at time zone 'Asia/Dhaka')::date) then raise invalid_parameter_value;end if;
  if not app_private.s16_lead_editable(p_agency,p_id,field_name) then raise insufficient_privilege;end if;
  perform 1 from public.app_organizations o where o.id=org and o.active for share;
  perform 1 from public.app_memberships m join public.staff_list s on s.id::text=m.legacy_id::text where m.user_id=actor and
   m.organization_id=org and m.legacy_table='staff_list' and m.active and m.verified_at is not null and m.portal='management' for share of m,s;
  perform 1 from public.app_record_ownership o where (o.table_name,o.record_id,o.organization_id,o.assigned_user_id)=('leads',p_id::text,org,actor)
   and o.verified_at is not null for share;
  if not found then raise insufficient_privilege;end if;
  select n.status,n.next_followup_date into strict lead_status,lead_due from public.leads n where n.id=p_id for update;
  select * into strict l from app_private.s16_lead_rows(p_agency,p_id);rev:=l.revision;
  if not app_private.s16_lead_editable(p_agency,p_id,field_name) then raise insufficient_privilege;end if;
  same:=case p_action when 'status' then lead_status is not distinct from p_value else lead_due is not distinct from p_value::date end;
 else
  perform 1 from lead_routing.staff s where s.agency=p_agency and s.id=app_private.s16_roster(p_agency) and s.auth_user_id=actor for share;
  perform 1 from lead_routing.conversation c where c.agency=p_agency and c.id=p_id and app_private.s16_work_owned(p_agency,p_id) for update;
  if not found or not app_private.s16_work_owned(p_agency,p_id) then raise insufficient_privilege;end if;
  select * into strict w from app_private.s16_work_rows(p_agency,p_id);
  desired:=w.status; due:=w.due;note_text:=w.note;rev:=w.revision;
  case p_action when 'status' then
   if p_value is null or p_value not in ('new','in_progress','waiting_customer','completed') then raise invalid_parameter_value;end if;
   desired:=p_value;
   when 'followup' then
   if w.status='completed' or (p_value is not null and (p_value!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(Z|[+-][0-9]{2}:[0-9]{2})$'
    or p_value::timestamptz<=statement_timestamp())) then raise invalid_parameter_value;end if;
   due:=p_value::timestamptz;
   when 'note' then note_text:=p_value;
  end case;
  same:=(desired,due,note_text) is not distinct from (w.status,w.due,w.note);
 end if;
 request_hash:=app_private.s16_hash(jsonb_build_array(p_value));
 if rev<>p_expected then
  if same and exists(select from app_private.s16_marketing_events e where (e.actor,e.agency,e.section,e.target,e.action,e.before_revision,e.value_hash)=
   (write_request.actor,p_agency,p_section,p_id,p_action,p_expected,request_hash)) then return 'done';end if;raise serialization_failure;
 end if;
 if same then return 'done';end if;
 if p_section='leads' then
  nonce:=gen_random_uuid();
  insert into app_private.s16_lead_intents(actor,transaction_id,nonce,agency,target,action,before_revision,value_hash)
   values(actor,pg_current_xact_id(),nonce,p_agency,p_id,p_action,p_expected,request_hash)
   on conflict on constraint s16_lead_intents_pkey do update set transaction_id=excluded.transaction_id,nonce=excluded.nonce,agency=excluded.agency,
    target=excluded.target,action=excluded.action,before_revision=excluded.before_revision,value_hash=excluded.value_hash;
  perform set_config('probashlink.s16_lead_intent',nonce::text,true);
  return field_name;
 end if;
 result:=public.app_marketplace_save_work(p_agency,p_id,desired,due,note_text,w.revision,w.version);
 if result->>'status' is distinct from desired or result->>'note' is distinct from note_text or
  (result->>'followup')::timestamptz is distinct from (case when desired='completed' then null else due end) then
  raise exception 'MARKETING_WORK_UNCONFIRMED' using errcode='55000';end if;
 insert into app_private.s16_marketing_events(actor,agency,section,target,action,before_revision,value_hash)
 values(actor,p_agency,p_section,p_id,p_action,p_expected,request_hash);
 return 'done';
exception when no_data_found or too_many_rows then raise insufficient_privilege;
 when invalid_datetime_format or datetime_field_overflow then raise invalid_parameter_value;
end $$;

create function public.s16_marketing_update(p_agency text,p_section text,p_id bigint,p_action text,p_value text,p_expected text,p_confirmed boolean)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare mode text; changed int; actual text;
begin
 mode:=s16_marketing_gateway.prepare(p_agency,p_section,p_id,p_action,p_value,p_expected,p_confirmed);
 if mode<>'done' then
  if mode='status' then update public.leads l set status=p_value where l.id=p_id returning l.status into actual;
  elsif mode='next_followup_date' then update public.leads l set next_followup_date=p_value::date where l.id=p_id returning l.next_followup_date::text into actual;
  else raise insufficient_privilege;end if;
  get diagnostics changed=row_count;
  if changed<>1 or actual is distinct from p_value or nullif(current_setting('probashlink.s16_lead_intent',true),'') is not null then raise insufficient_privilege;end if;
 end if;
 return jsonb_build_object('ok',true,'agencyId',p_agency,'role','marketing_staff','section',p_section,'id',p_id::text);
end $$;
revoke all on all functions in schema s16_marketing_gateway from public,anon,authenticated,service_role;
grant execute on function s16_marketing_gateway.prepare(text,text,bigint,text,text,text,boolean) to authenticated;
revoke all on function app_private.s16_keys(text),
  public.s16_marketing_context(),
  app_private.s16_roster(text),
  app_private.s16_work_owned(text,bigint),
  app_private.s16_perm(text),
  app_private.s16_statuses(),
  app_private.s16_lead_status(text),
  app_private.s16_source(text),
  app_private.s16_hash(jsonb),
  app_private.s16_lead_version(uuid,bigint,text),
  app_private.s16_crm_read_ready(),
  app_private.s16_lead_rows(text,bigint),
  app_private.s16_work_rows(text,bigint),
  app_private.s16_ad_rows(text,bigint),
  app_private.s16_history(text,text,bigint),
  app_private.s16_rows(text,text,bigint),
  app_private.s16_metric(text,numeric,text),
  app_private.s16_summary(text,jsonb,boolean),
  public.s16_marketing_workspace(text,text,text,text,int,int),
  app_private.s16_lead_editable(text,bigint,text),
  public.s16_marketing_detail(text,text,bigint),
  app_private.s16_lock(text,text[]),
  app_private.s16_record_lead_event(),
  public.s16_marketing_update(text,text,bigint,text,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.s16_marketing_context(),
  public.s16_marketing_workspace(text,text,text,text,int,int),
  public.s16_marketing_detail(text,text,bigint),
  public.s16_marketing_update(text,text,bigint,text,text,text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;

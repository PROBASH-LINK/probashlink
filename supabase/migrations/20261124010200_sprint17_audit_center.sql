-- Read existing evidence. No historical role is inferred from current grants or current staff labels.
begin;
set local lock_timeout='5s';

create function app_private.s17_keys(p_role text,p_agency text) returns text[]
language plpgsql stable set search_path='' as $$
declare k jsonb; keys text[]; who uuid:=app_private.s11_actor();
begin
  if who is null then raise exception using errcode='28000',message='AUTH_REQUIRED'; end if;
  if p_role='master_admin' then
    perform app_private.s12_master_actor();
    if p_agency is not null and not exists(select from lead_routing.agency a where a.id=p_agency)
      then raise insufficient_privilege; end if;
    return array['audit.view','audit.export'];
  end if;
  if p_agency is null then raise insufficient_privilege; end if;
  case p_role
    when 'central_admin' then k:=app_private.s13_permissions(p_agency);
    when 'agency_admin' then keys:=(app_private.s14_own(p_agency)).permissions;
    when 'marketing_staff' then k:=app_private.s16_keys(p_agency);
    when 'team_leader','operations_staff','finance_staff' then k:=app_private.s15_keys(p_role,p_agency);
    else raise insufficient_privilege;
  end case;
  if keys is null then keys:=array(select jsonb_array_elements_text(k)); end if;
  if not ('audit.view'=any(keys)) then raise insufficient_privilege; end if;
  return keys;
end $$;

-- This gate also runs downstream of every adapter before totals, search, grouping and pagination.
-- Staff module permissions are selected from their current role, never unioned across roles.
create function app_private.s17_module_allowed(r text,m text,k text[]) returns boolean
language sql immutable set search_path='' as $$
 select case when r='master_admin' then true
  when r='finance_staff' and m not in ('finance','tasks') then false
  when r='operations_staff' and m not in ('passports','interviews','medical','visa','bmet','flight','iqama','documents','tasks') then false
  when r='marketing_staff' and m not in ('leads','inquiries','tasks','campaigns','whatsapp','messenger','facebook','notifications') then false
  when r='team_leader' and m not in ('tasks','leads','inquiries') then false
  when m='staff' then k @> array['staff.view','user.view']
  when m='interviews' then k @> array['report.view','passport.view']
  else coalesce((case m when 'access' then 'user.view' when 'security' then 'activity.audit' when 'agency' then 'agency.view'
    when 'exports' then 'audit.export' when 'finance' then 'finance.receipt.view' when 'tasks' then 'staff.task.view'
    when 'leads' then 'lead.view' when 'inquiries' then 'inquiry.view' when 'medical' then 'medical.view'
    when 'visa' then 'visa.view' when 'bmet' then 'bmet.view' when 'flight' then 'flight.view' when 'iqama' then 'iqama.view'
    when 'passports' then 'passport.view' when 'documents' then 'document.view' when 'campaigns' then 'campaign.view'
    when 'whatsapp' then 'whatsapp.view' when 'messenger' then 'messenger.view' when 'facebook' then 'facebook.comment.view'
    when 'notifications' then 'inquiry.view' end)=any(k),false) end
$$;
create function app_private.s17_team_subjects(agency text) returns uuid[]
language plpgsql stable set search_path='' as $$
declare org uuid:=app_private.s15_org(agency); aliases text[]:=app_private.s15_staff_aliases(agency);
begin
 if org is null or aliases is null then return null; end if;
 return array(select distinct t.subject from app_private.s15_team(agency,org,aliases) t
     where t.unique_name and t.subject is not null);
exception when undefined_table or undefined_column then return null;
end $$;

create function app_private.s17_core_events(r text,agency text,keys text[],start_at timestamptz,end_at timestamptz)
returns setof app_private.s17_event language plpgsql stable set search_path='' set plan_cache_mode='force_custom_plan' as $$
begin
 if r not in ('master_admin','central_admin','agency_admin') then return; end if;
 return query
 select 'access:'||h.id,h.occurred_at,h.agency_id,h.actor_id,'human'::text,
    case when h.action='audit.exported' then h.export_role
         when h.action in ('platform_master.assigned','platform_master.revoked','platform_master.suspended') then 'master_admin' end,
    c.mod,h.action,case h.action when 'approval.approved' then 'approved' when 'approval.rejected' then 'rejected'
      else case when h.outcome='denied' then 'denied' else 'success' end end,
    'access_journal'::text,
    case when r='master_admin' and h.target_user_id is not null and c.mod='access' then 'user' end,
    case when r='master_admin' and c.mod='access' then h.target_user_id::text end,h.export_request::text,
    case when h.action='permission.changed' then 'permissions.changed'
      when h.target_role is not null and c.mod='access' then 'target.'||h.target_role::text
      when h.action='audit.exported' then 'export.generated' end
 from app_private.s11_audit h cross join lateral (select case
   when h.action='audit.exported' then 'exports'
   when h.action in ('grant.denied','access.denied') then 'security'
   when h.action in ('approval.approved','approval.rejected') then 'finance' else 'access' end mod) c
 where ($2 is null or h.agency_id=$2) and h.occurred_at>=start_at and h.occurred_at<end_at
   and app_private.s17_module_allowed(r,c.mod,keys)
   and (c.mod<>'finance' or r='master_admin' or 'finance.payment.view'=any(keys)
          or h.permission_key=any(keys));
 if app_private.s17_module_allowed(r,'agency',keys) then
   return query select 'agency:'||h.id,h.occurred_at,h.agency_id,h.actor_id,'human'::text,'master_admin'::text,
     'agency'::text,'agency_access.'||case when h.state='active' then 'activated' else 'suspended' end,'success'::text,
     'agency_lifecycle'::text,null::text,null::text,null::text,
     case when h.previous_state is null then 'initial.decision' else 'state.changed' end
    from app_private.s12_agency_history h where ($2 is null or h.agency_id=$2)
      and h.occurred_at>=start_at and h.occurred_at<end_at;
 end if;
 if app_private.s17_module_allowed(r,'staff',keys) then
   -- Each immutable event timestamp has its own access path. The response can be
   -- recovered after fulfillment because only an already accepted response can be fulfilled.
   return query select 'invite:'||i.id||':issued',i.created_at,i.agency,i.inviter,'human'::text,'agency_admin'::text,
     'staff'::text,'invitation.issued'::text,'requested'::text,'staff_invitations'::text,
     null::text,null::text,i.id::text,'target.'||i.role::text
     from app_private.s14_invitations i where ($2 is null or i.agency=$2) and i.created_at>=start_at and i.created_at<end_at
   union all select 'invite:'||i.id||':answered',i.answered_at,i.agency,i.subject,'human',null,
     'staff',case when i.state='declined' then 'invitation.declined' else 'invitation.accepted' end,
     case when i.state='declined' then 'rejected' else 'accepted' end,'staff_invitations',null,null,i.id::text,'target.'||i.role::text
     from app_private.s14_invitations i where ($2 is null or i.agency=$2) and i.answered_at>=start_at and i.answered_at<end_at
   union all select 'invite:'||i.id||':fulfilled',i.fulfilled_at,i.agency,i.inviter,'human','agency_admin',
     'staff','invitation.fulfilled','success','staff_invitations',null,null,i.id::text,'target.'||i.role::text
     from app_private.s14_invitations i where ($2 is null or i.agency=$2) and i.fulfilled_at>=start_at and i.fulfilled_at<end_at;
 end if;
end $$;

create function app_private.s17_coverage(r text,a text,who uuid,keys text[],start_at timestamptz,end_at timestamptz,selected text,team uuid[])
returns table(source text,module text,state text) language sql stable set search_path='' as $$
 with candidates as (
  select * from (values ('access_journal','access','available'),('access_journal','security','partial'),
    ('access_journal','finance','partial'),('access_journal','exports','available'),('agency_lifecycle','agency','available'),
    ('staff_invitations','staff','available')) c(source,module,state)
    where r in ('master_admin','central_admin','agency_admin')
  union all select c.source,c.module,c.state from app_private.s17_source_coverage(r,a,who,keys,start_at,end_at) c
 )
 select c.source,c.module,case when not app_private.s17_module_allowed(r,c.module,keys) then 'denied'
    when (c.source,c.module)=('access_journal','finance') and r<>'master_admin'
      and not keys && array['finance.payment.view','finance.payment.approve','finance.payment.reject'] then 'denied'
    when r='team_leader' and 'audit.team.view'=any(keys) and team is null and c.state='available' then 'partial'
    else c.state end
 from candidates c where selected is null or c.module=selected
$$;

-- The same scoped, filtered data set powers the timeline, export and all breakdowns.
-- Function arguments holding authority are private and are never exposed through PostgREST.
create function app_private.s17_page(p_role text,p_agency text,p_from date,p_to date,p_staff uuid,p_actor_role text,
  p_module text,p_action text,p_outcome text,p_query text,p_cursor_at timestamptz,p_cursor_id text,p_limit int,
  p_cutoff timestamptz,p_export boolean) returns jsonb
language plpgsql stable set search_path='' set timezone='UTC' as $$
declare keys text[]:=app_private.s17_keys(p_role,p_agency); viewer uuid:=auth.uid(); today_dhaka date:=(statement_timestamp() at time zone 'Asia/Dhaka')::date;
 start_day date:=coalesce(p_from,coalesce(p_to,today_dhaka)-29); end_day date:=coalesce(p_to,today_dhaka);
 start_at timestamptz; end_at timestamptz; needle text:=lower(btrim(coalesce(p_query,''))); event_page jsonb;
 roles text[]:=array['master_admin','central_admin','agency_admin','finance_staff','operations_staff','team_leader','marketing_staff'];
 modules text[]:=array['access','agency','staff','security','exports','finance','leads','inquiries','tasks','medical','flight','whatsapp',
  'messenger','facebook','documents','passports','interviews','visa','bmet','iqama','campaigns','notifications'];
 outcomes text[]:=array['success','failure','denied','requested','accepted','delivered','approved','rejected','unknown'];
 owners uuid[]; team uuid[]; can_export boolean:=p_role='master_admin' or (p_role in ('central_admin','agency_admin') and 'audit.export'=any(keys));
begin
 if p_export and not can_export then raise insufficient_privilege; end if;
 if not isfinite(start_day) or not isfinite(end_day) or start_day>end_day or end_day-start_day>92
  or start_day<date '0001-01-01' or end_day>date '9999-12-30' or (p_agency is not null and length(p_agency) not between 1 and 128)
  or p_limit is null or p_limit not between 1 and (case when p_export then 500 else 100 end)
  or (p_actor_role is not null and not p_actor_role=any(roles)) or (p_module is not null and not p_module=any(modules))
  or (p_action is not null and p_action !~ '^[a-z][a-z0-9_.-]{0,95}$') or (p_outcome is not null and not p_outcome=any(outcomes))
  or length(coalesce(p_query,''))>100 or coalesce(p_query,'') ~ '[[:cntrl:]]'
  or (p_cursor_at is null)<>(p_cursor_id is null) or (p_cursor_id is not null and p_cursor_id !~ '^[A-Za-z0-9:_.-]{1,180}$')
  or (p_cursor_at is not null and not isfinite(p_cursor_at)) then raise exception using errcode='22023',message='INVALID_AUDIT_FILTER'; end if;
 start_at:=start_day::timestamp at time zone 'Asia/Dhaka';
 end_at:=least((end_day+1)::timestamp at time zone 'Asia/Dhaka',p_cutoff);
 if p_role='team_leader' and 'audit.team.view'=any(keys) then team:=app_private.s17_team_subjects(p_agency); end if;
 if p_role not in ('master_admin','central_admin','agency_admin') then owners:=array[viewer]||coalesce(team,'{}'::uuid[]);end if;
 with coverage as materialized (
    select c.* from app_private.s17_coverage(p_role,p_agency,viewer,keys,start_at,end_at,p_module,team) c
 ), known as (
   select count(*) filter(where c.state in ('available','partial')) measured,
     count(*) filter(where c.state in ('partial','unavailable')) incomplete,
     count(*) filter(where c.state='denied') denied,
     count(*) filter(where c.state<>'denied') permitted,
     coalesce(array_agg(distinct c.module) filter(where c.state in ('available','partial')),'{}') measured_modules,
     bool_or(c.state in ('available','partial') and c.source in ('staff_receipts','marketing_leads','routing_history',
       'operations_journal','official_preferences','internal_notices','agency_lifecycle','staff_invitations','marketplace_registration')
       or c.state in ('available','partial') and c.source='access_journal' and c.module<>'security') has_success,
     bool_or(c.state in ('available','partial') and c.source='official_delivery' and c.module='whatsapp') has_provider_failure,
     bool_or(c.state in ('available','partial') and (c.source,c.module)=('access_journal','finance')) has_finance_decision,
     bool_or(c.state in ('available','partial') and (c.source,c.module)=('staff_invitations','staff')) has_invitation_decision,
     coalesce(jsonb_agg(jsonb_build_object('source',c.source,'module',c.module,'state',c.state) order by c.module,c.source),'[]') as coverage
   from coverage c
 ), raw as (
   select * from app_private.s17_core_events(p_role,p_agency,keys,start_at,end_at)
   union all select * from app_private.s17_source_events(p_role,p_agency,viewer,keys,start_at,end_at)
 ), scoped as materialized (
   select e.* from raw e where (p_agency is null or e.agency_id=p_agency)
     and e.occurred_at>=start_at and e.occurred_at<end_at
     and (owners is null or (e.actor_kind='human' and e.actor_id=any(owners)))
     and app_private.s17_module_allowed(p_role,e.module,keys)
     and exists(select from coverage c where (c.source,c.module)=(e.source,e.module) and c.state in ('available','partial'))
     and (p_module is null or e.module=p_module) and (p_action is null or e.action=p_action)
     and (p_outcome is null or e.outcome=p_outcome) and (p_staff is null or (e.actor_kind='human' and e.actor_id=p_staff))
     and (p_actor_role is null or e.actor_role=p_actor_role)
     and (needle='' or strpos(lower(concat_ws(' ',e.id,e.agency_id,e.actor_id,e.actor_role,e.module,e.action,
         e.outcome,e.source,e.record_kind,e.record_id,e.correlation,e.summary)),needle)>0)
 ), totals as (
   select count(*) total, count(*) filter(where (e.occurred_at at time zone 'Asia/Dhaka')::date=today_dhaka) today,
    count(*) filter(where e.outcome in ('success','approved')) succeeded,
    count(*) filter(where e.outcome='failure') failed,
    count(*) filter(where e.action='permission.changed') perm_changed,
    count(*) filter(where e.action in ('agency.revoked','role.revoked','platform_master.revoked')) revoked,
    count(*) filter(where e.outcome='approved') approved,
    count(*) filter(where e.outcome='rejected') rejected,
    count(*) filter(where e.module in ('leads','inquiries','tasks','medical','flight','passports','interviews','visa','bmet','iqama')) workflow,
    count(*) filter(where e.module='security') security
   from scoped e
 ), grouped as (
   select case when grouping(e.agency_id)=0 then 'byAgency' when grouping(e.actor_id)=0 then 'byStaff' else 'byModule' end dimension,
     case when grouping(e.agency_id)=0 then e.agency_id when grouping(e.actor_id)=0 then e.actor_id::text else e.module end k,
     count(*) n from scoped e group by grouping sets ((e.agency_id),(e.actor_id),(e.module))
 ), ranked as (
   select *,row_number() over(partition by dimension order by n desc,k collate "C" nulls last) rn from grouped
 ), breakdown as (
   select dimension,jsonb_agg(jsonb_build_object('key',k,'count',n) order by rn) filter(where rn<=128) vals,
     bool_or(rn>128) truncated from ranked group by dimension
 ), page_window as materialized (
   select e.* from scoped e where p_cursor_at is null or e.occurred_at<p_cursor_at
      or (e.occurred_at=p_cursor_at and e.id collate "C"<p_cursor_id collate "C")
   order by e.occurred_at desc,e.id collate "C" desc limit p_limit+1
 ), page as (
   select * from page_window order by occurred_at desc,id collate "C" desc limit p_limit
 ), rows_json as (
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'at',occurred_at,'agencyId',agency_id,'actorId',actor_id,'actorKind',actor_kind,
     'actorRole',actor_role,'module',module,'action',action,'outcome',outcome,'source',source,'recordKind',record_kind,
     'recordId',record_id,'correlation',correlation,'summary',summary) order by occurred_at desc,id collate "C" desc),'[]') items from page
 )
 select jsonb_build_object('role',p_role,'userId',viewer,'agencyId',p_agency,'from',start_day,'to',end_day,'asOf',p_cutoff,'canExport',can_export,
   'state',case when p_module is not null and not app_private.s17_module_allowed(p_role,p_module,keys) then 'denied'
    when k.measured=0 then case when k.permitted=0 and k.denied>0 then 'denied' else 'unavailable' end
    when k.incomplete>0 then 'partial' when t.total=0 then 'empty' else 'available' end,
   'coverage',k.coverage,'items',j.items,'hasMore',more.has_more,
   'next',case when more.has_more then (select jsonb_build_object('at',occurred_at,'id',id) from page order by occurred_at,id collate "C" limit 1) end,
   'summary',jsonb_build_object('total',case when k.measured>0 then t.total end,
    'today',case when k.measured>0 and today_dhaka between start_day and end_day then t.today end,
    'succeeded',case when k.has_success then t.succeeded end,
    'failed',case when k.has_provider_failure and p_staff is null and p_actor_role is null then t.failed end,
    'permissionChanges',case when 'access'=any(k.measured_modules) then t.perm_changed end,
    'revocations',case when 'access'=any(k.measured_modules) then t.revoked end,
    'approvals',case when k.has_finance_decision and (p_role='master_admin'
      or keys && array['finance.payment.view','finance.payment.approve']) then t.approved end,
    'rejections',case when k.has_invitation_decision or (k.has_finance_decision and (p_role='master_admin'
      or keys && array['finance.payment.view','finance.payment.reject'])) then t.rejected end,
    'workflowChanges',case when k.measured_modules && array['leads','inquiries','tasks','medical','flight','passports','interviews','visa','bmet','iqama'] then t.workflow end,
    'securityEvents',case when 'security'=any(k.measured_modules) then t.security end,
    'byAgency',coalesce((select vals from breakdown where dimension='byAgency'),'[]'),
    'byStaff',coalesce((select vals from breakdown where dimension='byStaff'),'[]'),
    'byModule',coalesce((select vals from breakdown where dimension='byModule'),'[]'),
    'groupTruncated',jsonb_build_object('byAgency',coalesce((select truncated from breakdown where dimension='byAgency'),false),
      'byStaff',coalesce((select truncated from breakdown where dimension='byStaff'),false),
      'byModule',coalesce((select truncated from breakdown where dimension='byModule'),false))))
 into event_page from totals t,known k,rows_json j,(select count(*)>p_limit has_more from page_window) more;
 return event_page;
end $$;

create function public.s17_audit_read(p_role text,p_agency text default null,p_from date default null,p_to date default null,
 p_staff uuid default null,p_actor_role text default null,p_module text default null,p_action text default null,
 p_outcome text default null,p_query text default null,p_cursor_at timestamptz default null,p_cursor_id text default null,p_limit int default 25)
returns jsonb language sql stable security definer set search_path='' set timezone='UTC' set statement_timeout='12s' as $$
 select app_private.s17_page($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,statement_timestamp(),false)
$$;

create function public.s17_audit_export(p_role text,p_agency text default null,p_from date default null,p_to date default null,
 p_staff uuid default null,p_actor_role text default null,p_module text default null,p_action text default null,
 p_outcome text default null,p_query text default null,p_request uuid default null,p_confirmed boolean default false)
returns jsonb language plpgsql volatile security definer set search_path='' set timezone='UTC' set lock_timeout='5s' as $$
declare viewer uuid:=app_private.s11_actor(); keys text[]; cutoff timestamptz; result jsonb;
 prior app_private.s11_audit%rowtype; query_hash text; result_hash text; journal_id bigint; n integer;
begin
 if viewer is null then raise exception using errcode='28000',message='AUTH_REQUIRED'; end if;
 keys:=app_private.s17_keys(p_role,p_agency);
 if p_role not in ('master_admin','central_admin','agency_admin') or not ('audit.export'=any(keys)) then raise insufficient_privilege; end if;
 if p_confirmed is not true or p_request is null then raise exception using errcode='22023',message='EXPORT_CONFIRMATION_REQUIRED'; end if;
 -- Same per-user write lock as Sprint 11/12. Journal read, evidence selection and
 -- append share this transaction; a second nonce cannot overwrite a prior decision.
 perform pg_advisory_xact_lock(hashtextextended(viewer::text,611));
 perform 1 from auth.users u where u.id=viewer for share;
 perform 1 from auth.sessions s where s.user_id=viewer and s.id::text=auth.jwt()->>'session_id' for share;
 if p_role<>'master_admin' then
   perform 1 from app_private.s11_role_grants g where g.user_id=viewer and g.role::text=p_role for share;
   perform 1 from app_private.s11_agency_grants g where (g.user_id,g.role::text,g.agency_id)=(viewer,p_role,p_agency) for share;
   perform 1 from app_private.s12_agency_access a where a.agency_id=p_agency for share;
   if not found then
     -- FK acquisition serializes a concurrent first lifecycle decision for this
     -- one agency. Do not create an artificial activation decision for an export.
     perform 1 from lead_routing.agency a where a.id=p_agency for update;
   end if;
 else
   perform 1 from app_private.s11_platform_masters m where m.user_id=viewer for share;
   if app_private.s11_legacy_master(viewer) then
     -- Legacy company Master revocations use the native grant store, which does
     -- not share Sprint 11's grant lock. Stabilize this principal's identity only.
     perform 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id
       join public.staff_list s on m.legacy_table='staff_list' and s.id::text=m.legacy_id::text
       where m.user_id=viewer and m.active and m.portal='management' for share of m,o,s;
     perform 1 from app_private.master_grants g where g.user_id=viewer and g.active for share;
   end if;
 end if;
 select h.* into prior from app_private.s11_audit h
    where h.actor_id=viewer and h.export_request=p_request and h.action='audit.exported';
 cutoff:=coalesce(prior.export_cutoff,statement_timestamp());
 result:=app_private.s17_page(p_role,p_agency,p_from,p_to,p_staff,p_actor_role,p_module,p_action,p_outcome,p_query,null,null,500,cutoff,true);
 if result->>'state'='denied' then raise insufficient_privilege; end if;
 if result->>'state'='unavailable' then raise exception using errcode='55000',message='AUDIT_SOURCE_UNAVAILABLE'; end if;
 if (result->>'hasMore')::boolean then raise exception using errcode='54000',message='AUDIT_EXPORT_LIMIT'; end if;
 n:=jsonb_array_length(result->'items');
 query_hash:=encode(sha256(convert_to(jsonb_build_array(p_role,p_agency,result->'from',result->'to',p_staff,
   p_actor_role,p_module,p_action,p_outcome,lower(btrim(coalesce(p_query,''))))::text,'UTF8')),'hex');
 result_hash:=encode(sha256(convert_to(jsonb_build_array(result->'items',result->'state',result->'coverage')::text,'UTF8')),'hex');
 if prior.id is not null then
   if (prior.export_query_hash,prior.export_result_hash) is distinct from (query_hash,result_hash)
      then raise exception using errcode='40001',message='AUDIT_EXPORT_CHANGED'; end if;
   journal_id:=prior.id;
 else
   insert into app_private.s11_audit(actor_id,action,outcome,agency_id,permission_key,export_request,export_role,
     export_cutoff,export_query_hash,export_result_hash,export_count)
   values(viewer,'audit.exported','allowed',p_agency,'audit.export',p_request,p_role,cutoff,query_hash,result_hash,n)
   returning id into journal_id;
 end if;
 return result||jsonb_build_object('exportId','access:'||journal_id,'requestId',p_request);
exception when unique_violation then
 -- A repeatable-read writer can have an old snapshot after winning the user lock.
 -- Never return contents for an export without its verified matching journal entry.
 raise exception using errcode='40001',message='RETRY_AUDIT_EXPORT';
end $$;

revoke all on function app_private.s17_keys(text,text),app_private.s17_module_allowed(text,text,text[]),
 app_private.s17_team_subjects(text),app_private.s17_core_events(text,text,text[],timestamptz,timestamptz),
 app_private.s17_coverage(text,text,uuid,text[],timestamptz,timestamptz,text,uuid[]),
 app_private.s17_page(text,text,date,date,uuid,text,text,text,text,text,timestamptz,text,int,timestamptz,boolean),
 public.s17_audit_read(text,text,date,date,uuid,text,text,text,text,text,timestamptz,text,int),
 public.s17_audit_export(text,text,date,date,uuid,text,text,text,text,text,uuid,boolean)
 from public,anon,authenticated,service_role;
grant execute on function public.s17_audit_read(text,text,date,date,uuid,text,text,text,text,text,timestamptz,text,int),
 public.s17_audit_export(text,text,date,date,uuid,text,text,text,text,text,uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;

begin;
drop function app_private.s17_source_events(text,text,uuid,text[],timestamptz,timestamptz),
 app_private.s17_source_coverage(text,text,uuid,text[],timestamptz,timestamptz),
 app_private.s18_audit_module(text),app_private.s18_repeated_failure(text,bigint,uuid),app_private.s18_reminders(text,text,uuid,int,int),app_private.s18_meta_blocker(text,bigint,uuid);
alter function app_private.s17_pre_workflow_events(text,text,uuid,text[],timestamptz,timestamptz) rename to s17_source_events;
alter function app_private.s17_pre_workflow_coverage(text,text,uuid,text[],timestamptz,timestamptz) rename to s17_source_coverage;

-- Preserve the Sprint 17 cursor, filters and role checks; only the measured workflow source
-- qualifies its journaled decisions for quantitative summaries.
create or replace function app_private.s17_page(p_role text,p_agency text,p_from date,p_to date,p_staff uuid,p_actor_role text,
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
commit;

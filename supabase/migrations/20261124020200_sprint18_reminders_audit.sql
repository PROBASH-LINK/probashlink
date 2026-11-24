begin;
set local lock_timeout='5s';

-- Projection of native WhatsApp one-use consent for a requested inquiry follow-up. The live
-- provider catalog check in marketplace-channel/wa-inquiry-template.ts is outside this
-- read-only feature. A reviewed draft must pass that check before any separate dispatch.
create function app_private.s18_meta_blocker(agency text,inquiry bigint,subject uuid) returns text
language plpgsql stable set search_path='' as $$
declare c record; latest_pref timestamptz; positive text; withdrawal text; other_withdrawal text; proof record;
begin
 if $3 is distinct from auth.uid() then return 'recipient_unverified';end if;
 if exists(select from (values
   ('lead_routing.marketplace_inquiry',array['conversation','channel']),('lead_routing.peer_lane',array['account','peer_key','lane','recipient']),
   ('lead_routing.marketplace_consent',array['account','peer_key','opted_out','occurred_at']),
   ('lead_routing.event',array['conversation','account','provider_event']),('lead_routing.message',array['account','provider_event','content','occurred_at']),
   ('lead_routing.ingress_identity',array['account','provider_event','peer_key']),('lead_routing.official_wa_template_attempt',array['conversation','consent_event']),
   ('lead_routing.official_whatsapp_takeover',array['conversation','agency','staff','owner_version','subject','taken_at'])
 ) required(name,fields) where not app_private.s17_protected_source(name,fields)) then return 'sender_unavailable';end if;
 select x.account,x.peer_key,x.staff,x.version into strict c from lead_routing.conversation x
  join lead_routing.marketplace_inquiry i on i.conversation=x.id and i.channel='whatsapp'
  where x.id=$2 and x.agency=$1 and x.closed_at is null and x.account='1316430438228100'
    and exists(select from lead_routing.owner_scope(x.id,$3) o where (o.agency_id,o.staff_id,o.owner_version)=(x.agency,x.staff,x.version));
 if not exists(select from lead_routing.peer_lane l where (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central')
    and l.recipient~'^[1-9][0-9]{7,14}$') then return 'recipient_unverified';end if;
 if (public.app_marketplace_channel_settings()->>'send_enabled')::boolean is not true then return 'sender_unavailable';end if;
 if exists(select from lead_routing.marketplace_consent x where (x.account,x.peer_key)=(c.account,c.peer_key) and x.opted_out) then return 'opted_out';end if;
 select max(x.occurred_at) into latest_pref from lead_routing.marketplace_consent x where (x.account,x.peer_key)=(c.account,c.peer_key);
 positive:=lead_routing.official_wa_template_consent_text($2,'requested_followup','bn',true);
 withdrawal:=lead_routing.official_wa_template_consent_text($2,'requested_followup','bn',false);
 other_withdrawal:=lead_routing.official_wa_template_consent_text($2,'requested_followup','en_US',false);
 select m.provider_event,m.occurred_at,btrim(m.content->>'text')=positive granted into strict proof
 from lead_routing.event e join lead_routing.message m using(account,provider_event) join lead_routing.ingress_identity g using(account,provider_event)
 where e.conversation=$2 and e.account=c.account and g.peer_key=c.peer_key and m.provider_event like 'wamid.%' and m.content->>'type'='text'
 and m.occurred_at between greatest(statement_timestamp()-interval '7 days',coalesce(latest_pref,'-infinity')) and statement_timestamp()
 and btrim(m.content->>'text') in (positive,withdrawal,other_withdrawal)
 order by m.occurred_at desc,(btrim(m.content->>'text')=positive) asc,m.provider_event desc limit 1;
 if not proof.granted or latest_pref>=proof.occurred_at or exists(select from lead_routing.official_wa_template_attempt a
    where a.conversation=$2 and a.consent_event=proof.provider_event) then return 'consent_unavailable';end if;
 if not exists(select from lead_routing.official_whatsapp_takeover t where t.taken_at<=proof.occurred_at and
    (t.conversation,t.agency,t.staff,t.subject,t.owner_version)=($2,$1,c.staff,$3,c.version)) then return 'takeover_required';end if;
 return 'template_confirmation_required';
exception when no_data_found or too_many_rows then return 'consent_unavailable';
 when undefined_table or undefined_function or undefined_column or invalid_schema_name or insufficient_privilege then return 'sender_unavailable';
end $$;

-- Two actual requests with independently correlated failed receipts, both made by the current
-- holder of the same inquiry version. Retries of a single webhook are one request outcome.
create function app_private.s18_repeated_failure(a text,record_id bigint,actor uuid) returns boolean
language plpgsql stable set search_path='' as $$
begin
 if actor is distinct from auth.uid() or not app_private.s17_protected_source('lead_routing.official_meta_reply',
   array['request_id','thread','subject','ownership_version','created_at','accepted_at','provider_id','status'])
   or not app_private.s17_protected_source('lead_routing.official_meta_thread',array['id','channel','account','peer','inquiry'])
   or not app_private.s17_protected_source('lead_routing.official_meta_event',array['id','thread','channel','account','peer','payload','kind','received_at'])
   then return false;end if;
 return (with last_requests as materialized (
   select r.request_id,r.provider_id,r.accepted_at,r.status,t.id thread,t.account,t.peer
   from lead_routing.conversation c join lead_routing.staff s on (s.agency,s.id)=(c.agency,c.staff)
   join lead_routing.official_meta_thread t on t.inquiry=c.id and t.channel='whatsapp' and t.account='1495328603655136'
   join lead_routing.official_meta_reply r on (r.thread,r.subject,r.ownership_version)=(t.id,$3,c.version)
   where c.id=$2 and c.agency=$1 and c.closed_at is null and s.auth_user_id=$3
    and lead_routing.marketplace_work_visible($1,'staff',$2)
    and app_private.s17_request_agency(c.id,c.version,$1)=$1
    and r.created_at between statement_timestamp()-interval '7 days' and statement_timestamp()
   order by r.created_at desc,r.request_id desc limit 2
 ), failed as (
   select l.request_id from last_requests l where l.status='accepted' and l.accepted_at is not null and nullif(l.provider_id,'') is not null
   and not exists(select from lead_routing.official_meta_reply o join lead_routing.official_meta_thread t on t.id=o.thread
      where o.request_id<>l.request_id and o.provider_id=l.provider_id and t.channel='whatsapp' and t.account=l.account)
   and exists(select from lead_routing.official_meta_event e where e.kind='receipt' and e.channel='whatsapp'
      and (e.account,e.peer)=(l.account,l.peer) and (e.thread is null or e.thread=l.thread)
      and e.payload->>'id'=l.provider_id and e.payload->>'status'='failed' and e.received_at between l.accepted_at and statement_timestamp())
   and not exists(select from lead_routing.official_meta_event e where e.kind='receipt' and e.channel='whatsapp'
      and (e.account,e.peer)=(l.account,l.peer) and (e.thread is null or e.thread=l.thread)
      and e.payload->>'id'=l.provider_id and e.payload->>'status' in ('read','delivered') and e.received_at between l.accepted_at and statement_timestamp())
 ) select count(*)=2 from failed);
exception when undefined_table or undefined_function or undefined_column or invalid_schema_name then return false;
end $$;

-- Reminder rows use each live source task and authenticated recipient, with no cron side effect.
-- A row disappears on revocation, expiry, reallocation or completion. No outbox is populated.
create function app_private.s18_reminders(p_role text,p_agency text,p_actor uuid,p_offset int,p_limit int)
returns jsonb language plpgsql stable set search_path='' set timezone='UTC' set plan_cache_mode='force_custom_plan' as $$
declare keys text[];items jsonb; n bigint;
begin
 if p_actor is null or p_actor is distinct from app_private.s11_actor() then raise insufficient_privilege;end if;
 keys:=app_private.s18_keys(p_role,p_agency);
 if p_offset is null or p_offset not between 0 and 100000 or p_limit is null or p_limit not between 1 and 100 then raise invalid_parameter_value;end if;
 with tasks as materialized(
  select t.*,app_private.s18_proof(p_role,t.agency,t.module,t.record_id,p_actor,false) proof,
     t.assignee=p_actor and t.assignee_role=p_role mine,
     app_private.s18_actions(p_role,t.agency,p_actor,keys,t) && array['approve','verify','reject','correct'] reviewer,
     t.creator=p_actor and t.creator_role=p_role and t.creator<>t.assignee
       and p_role in ('team_leader','agency_admin','central_admin','master_admin') and 'staff.task.assign'=any(keys) manager
  from app_private.s18_tasks t where (p_agency is null or t.agency=p_agency)
   and t.status not in ('completed','cancelled','rejected') and (t.expires_at is null or t.expires_at>statement_timestamp())
   and ((t.assignee,t.assignee_role)=(p_actor,p_role) or (t.creator,t.creator_role)=(p_actor,p_role)
     or t.status in ('awaiting_approval','verified') and 'workflow.approve'=any(keys))
   and app_private.s18_visible(p_role,p_agency,p_actor,t)
   and app_private.s18_member(t.agency,t.assignee,t.assignee_role,t.module)
   and 'staff.task.view'=any(app_private.s18_effective(t.creator_role,t.agency,t.creator))
   and app_private.s18_proof(t.assignee_role,t.agency,t.module,t.record_id,t.assignee,false) is not null
 ), candidates as materialized(
  select t.*,k.kind from tasks t cross join lateral (values
    ('overdue',t.mine and t.due_at<statement_timestamp()),
    ('due_soon',t.mine and t.due_at>=statement_timestamp() and t.due_at<((statement_timestamp() at time zone 'Asia/Dhaka')::date+2)::timestamp at time zone 'Asia/Dhaka'),
    ('approval_pending',t.reviewer and (t.module='internal' or t.source_version=t.proof->>'revision')),
    ('approval_escalation',t.manager and t.status in ('awaiting_approval','verified') and (t.escalated or t.due_at<statement_timestamp())),
    ('repeated_provider_failure',case when t.mine and t.module='inquiry' and 'whatsapp.view'=any(keys)
       then app_private.s18_repeated_failure(t.agency,t.record_id::bigint,p_actor) else false end),
    ('document_missing',t.mine and t.module='document' and t.proof->>'state'='missing'),
    ('processing_delayed',t.manager and t.module in ('visa','medical','bmet','flight','iqama','interview') and t.due_at<statement_timestamp()),
    ('dependency_blocked',t.mine and t.module<>'internal' and t.source_version is distinct from t.proof->>'revision')
  ) k(kind,eligible) where k.eligible and t.proof is not null
 ), page as materialized (select * from candidates order by due_at nulls last,id,kind limit p_limit offset p_offset),
 draft as materialized (select p.*,case when p.module='inquiry' and p.mine and p.kind in ('due_soon','overdue') and 'whatsapp.view'=any(keys)
     then app_private.s18_meta_blocker(p.agency,p.record_id::bigint,p_actor) end blocker from page p)
 select (select count(*) from candidates),coalesce(jsonb_agg(jsonb_build_object(
   'id',encode(sha256(convert_to(jsonb_build_array(p.id,p.kind,p_actor,p_role,
     case when p.kind in ('approval_pending','approval_escalation') then extract(epoch from p.submitted_at)
          when p.kind in ('due_soon','overdue','processing_delayed') then extract(epoch from p.due_at) end)::text,'UTF8')),'hex'),
   'taskId',p.id,'kind',p.kind,'agencyId',p.agency,'module',p.module,'status',p.status,'priority',p.priority,'dueAt',p.due_at,
   'version',p.version,'recipientRole',p_role,'scope',case when p.kind='approval_pending' or p.mine then 'self' else 'escalation' end,'delivery','internal',
   'metaBlocker',p.blocker,'metaDraft',case when p.blocker='template_confirmation_required' then jsonb_build_object(
      'state','draft','purpose','requested_followup','language','bn','templateStatus','provider_confirmation_required') end) order by p.due_at nulls last,p.id,p.kind),'[]'::jsonb)
   into n,items from draft p;
 return jsonb_build_object('total',n,'state',case when n=0 then 'empty' else 'available' end,'rows',items,'hasMore',n>p_offset+p_limit);
end $$;

-- Keep Sprint 17 public RPCs and filters intact. Compose their original private readers with
-- a projection of the workflow journal. The wrapper never invents a second physical audit row.
alter function app_private.s17_source_events(text,text,uuid,text[],timestamptz,timestamptz) rename to s17_pre_workflow_events;
alter function app_private.s17_source_coverage(text,text,uuid,text[],timestamptz,timestamptz) rename to s17_pre_workflow_coverage;

create function app_private.s18_audit_module(kind text) returns text language sql immutable set search_path='' as $$
 select case kind when 'internal' then 'tasks' when 'lead' then 'leads' when 'inquiry' then 'inquiries' when 'passport' then 'passports'
   when 'document' then 'documents' when 'interview' then 'interviews' when 'receipt' then 'finance' else kind end
$$;
create function app_private.s17_source_coverage(p_role text,p_agency text,p_actor uuid,p_keys text[],p_from timestamptz,p_until timestamptz)
returns table(source text,module text,state text) language plpgsql stable set search_path='' as $$
begin
 return query select * from app_private.s17_pre_workflow_coverage(p_role,p_agency,p_actor,p_keys,p_from,p_until);
 return query select 'workflow_history'::text,m.name,case when app_private.s17_module_allowed(p_role,m.name,p_keys)
   and (p_role='master_admin' or 'staff.task.view'=any(p_keys)) then 'available' else 'denied' end
 from unnest(array['tasks','leads','inquiries','passports','documents','interviews','medical','visa','bmet','flight','iqama','finance']) m(name);
end $$;
create function app_private.s17_source_events(p_role text,p_agency text,p_actor uuid,p_keys text[],p_from timestamptz,p_until timestamptz)
returns setof app_private.s17_event language plpgsql stable set search_path='' set plan_cache_mode='force_custom_plan' as $$
begin
 return query select * from app_private.s17_pre_workflow_events(p_role,p_agency,p_actor,p_keys,p_from,p_until);
 return query select 'workflow-task:'||h.id,h.occurred_at,h.agency,h.actor,'human',h.actor_role,m.name,'workflow.'||h.action,
   case h.action when 'reject' then 'rejected' when 'approve' then 'approved' when 'submit' then 'requested' else 'success' end,
   'workflow_history','workflow_task',h.task_id::text,h.request_id::text,
   concat_ws('.',coalesce(h.prior_status,'new'),h.status,h.reason)
 from app_private.s18_history h join app_private.s18_tasks t on (t.id,t.agency,t.module)=(h.task_id,h.agency,h.module)
 cross join lateral(select app_private.s18_audit_module(h.module) name) m
 where h.occurred_at>=p_from and h.occurred_at<p_until and (p_agency is null or h.agency=p_agency)
   and app_private.s17_module_allowed(p_role,m.name,p_keys) and app_private.s18_visible(p_role,p_agency,p_actor,t);
end $$;
revoke all on function app_private.s18_meta_blocker(text,bigint,uuid),app_private.s18_repeated_failure(text,bigint,uuid),app_private.s18_reminders(text,text,uuid,int,int),
 app_private.s18_audit_module(text),app_private.s17_source_events(text,text,uuid,text[],timestamptz,timestamptz),
 app_private.s17_source_coverage(text,text,uuid,text[],timestamptz,timestamptz) from public,anon,authenticated,service_role;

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
       'operations_journal','official_preferences','internal_notices','agency_lifecycle','staff_invitations','marketplace_registration','workflow_history')
       or c.state in ('available','partial') and c.source='access_journal' and c.module<>'security') has_success,
     bool_or(c.state in ('available','partial') and c.source='official_delivery' and c.module='whatsapp') has_provider_failure,
     bool_or(c.state in ('available','partial') and (c.source,c.module)=('access_journal','finance')) has_finance_decision,
     bool_or(c.state in ('available','partial') and (c.source,c.module)=('staff_invitations','staff')) has_invitation_decision,
     bool_or(c.state in ('available','partial') and c.source='workflow_history') has_workflow_decision,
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
    count(*) filter(where e.source='workflow_history' or e.module in ('leads','inquiries','tasks','medical','flight','passports','interviews','visa','bmet','iqama')) workflow,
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
    'approvals',case when k.has_workflow_decision or k.has_finance_decision and (p_role='master_admin'
      or keys && array['finance.payment.view','finance.payment.approve']) then t.approved end,
    'rejections',case when k.has_workflow_decision or k.has_invitation_decision or (k.has_finance_decision and (p_role='master_admin'
      or keys && array['finance.payment.view','finance.payment.reject'])) then t.rejected end,
    'workflowChanges',case when k.has_workflow_decision or k.measured_modules && array['leads','inquiries','tasks','medical','flight','passports','interviews','visa','bmet','iqama'] then t.workflow end,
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

-- Operational coordination only. Native applicant, inquiry and financial ledgers remain authoritative.
begin;
set local lock_timeout='5s';
create or replace function app_private.s11_role_permissions(p_role app_private.s11_agency_role) returns text[]
language sql immutable security invoker set search_path='' as $$
  select case when p_role='agency_admin' then app_private.s11_delegable_permissions() || array['workflow.approve','audit.team.view','audit.export','staff.access.assign','staff.access.revoke','marketing.dashboard.view','inquiry.edit','campaign.report.view','messenger.view','facebook.comment.view','finance.view','finance.receipt.edit','finance.payment.view','finance.payment.verify','finance.export']
    when p_role='central_admin' then app_private.s11_delegable_permissions() || array['workflow.approve','audit.export']
    else array['staff.task.view','staff.task.edit','audit.view'] || case p_role
      when 'finance_staff' then array['workflow.approve','finance.receipt.view','finance.receipt.create','finance.payment.approve',
        'finance.payment.reject','finance.adjustment.create','finance.report.view','finance.view','finance.receipt.edit',
        'finance.payment.view','finance.payment.verify','finance.export']
      when 'operations_staff' then array['passport.view','passport.edit','visa.view','visa.edit','medical.view',
        'medical.edit','bmet.view','bmet.edit','flight.view','flight.edit','iqama.view','iqama.edit',
        'document.view','document.create','whatsapp.view','whatsapp.create','report.view']
      when 'team_leader' then array['audit.team.view','staff.view','staff.task.assign','passport.view','visa.view','medical.view',
        'bmet.view','flight.view','iqama.view','lead.view','inquiry.view','report.view']
      when 'marketing_staff' then array['marketing.dashboard.view','inquiry.edit','campaign.report.view','messenger.view','facebook.comment.view','lead.view','lead.edit','lead.assign','inquiry.view','inquiry.assign',
        'campaign.view','campaign.edit','marketing.report.view','whatsapp.view','whatsapp.create']
    end end
$$;

-- On reapplication reuse the retained data under its original OID, policies and append-only guard.
create table if not exists app_private.s18_tasks(
 id uuid primary key default gen_random_uuid(),agency text not null references lead_routing.agency(id),
 module text not null check(module in ('internal','inquiry','lead','passport','medical','visa','bmet','flight','iqama','document','interview','receipt','finance')),
 task_code text,record_id text,source_version text,origin_version text,creator uuid not null references auth.users(id),creator_role text not null,
 assignee uuid not null references auth.users(id),assignee_role text not null,priority text not null check(priority in ('low','normal','high','urgent')),
 due_at timestamptz,status text not null check(status in ('assigned','in_progress','awaiting_approval','verified','needs_correction','approved','rejected','completed','cancelled')),
 version int not null check(version>0),submitted_by uuid,submitted_role text,submitted_at timestamptz,expires_at timestamptz,
 verified_by uuid,verified_role text,decided_by uuid,decided_role text,escalated boolean not null default false,
 created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
 check ((module='internal')=(task_code is not null)),check(task_code in ('follow_up','review','verify_documents','prepare_handover')),check ((module='internal')=(record_id is null)),check ((module='internal')=(source_version is null)),check ((module='internal')=(origin_version is null)),
 check (record_id ~ '^[1-9][0-9]{0,17}$'), check(source_version ~ '^[0-9a-f]{64}$'),
 check(verified_by is null or (verified_by<>creator and verified_by<>submitted_by)),check(decided_by is null or decided_by<>submitted_by)
);
-- One open coordination request per native record/module even when the native record is edited meanwhile.
create unique index if not exists s18_original_event on app_private.s18_tasks(agency,module,record_id,origin_version) where record_id is not null;
create unique index if not exists s18_open_record on app_private.s18_tasks(agency,module,record_id)
 where record_id is not null and status not in ('rejected','completed','cancelled');
create index if not exists s18_task_agency_order on app_private.s18_tasks(agency,updated_at desc,id);
create index if not exists s18_task_agency_state on app_private.s18_tasks(agency,status,updated_at desc,id);
create index if not exists s18_task_assignee on app_private.s18_tasks(agency,assignee,assignee_role,updated_at desc,id);
create index if not exists s18_task_due on app_private.s18_tasks(agency,due_at,id) where status not in ('completed','rejected','cancelled');
create index if not exists s18_task_time on app_private.s18_tasks(updated_at desc,id);
create table if not exists app_private.s18_history(
 id bigint generated always as identity primary key,task_id uuid not null references app_private.s18_tasks(id),
 agency text not null,module text not null,actor uuid not null,actor_role text not null,action text not null
 check(action in ('create','reassign','accept','start','submit','correct','verify','approve','reject','complete','execute','cancel','withdraw','escalate')),
 prior_status text,status text not null,version int not null,occurred_at timestamptz not null default clock_timestamp(),
 request_id uuid not null,reason text check(reason in ('workload','coverage','correction','incomplete','duplicate','withdrawn','other')),
 prior_assignee uuid,assignee uuid not null,assignee_role text not null,request_hash text not null check(request_hash~'^[0-9a-f]{64}$'),
 unique(actor,request_id),unique(task_id,version)
);
create index if not exists s18_history_agency_time on app_private.s18_history(agency,occurred_at desc,id desc);
create index if not exists s18_history_time on app_private.s18_history(occurred_at desc,id desc);
alter table app_private.s18_tasks enable row level security;
alter table app_private.s18_history enable row level security;
revoke all on app_private.s18_tasks,app_private.s18_history from public,anon,authenticated,service_role;
revoke all on sequence app_private.s18_history_id_seq from public,anon,authenticated,service_role;
do $$begin
 if not exists(select from pg_trigger where tgrelid='app_private.s18_history'::regclass and tgname='s18_append_only') then
  create trigger s18_append_only before update or delete or truncate on app_private.s18_history for each statement execute function app_private.s11_protect_audit();
 end if;
 if not exists(select from pg_trigger where tgrelid='app_private.s18_tasks'::regclass and tgname='s18_task_retention') then
  create trigger s18_task_retention before delete or truncate on app_private.s18_tasks for each statement execute function app_private.s11_protect_audit();
 end if;
end$$;

-- Private subject checks resolve another participant's current authorization without impersonating a JWT.
create function app_private.s18_effective(p_role text,p_agency text,p_user uuid) returns text[]
language plpgsql stable set search_path='' as $$
declare keys text[];
begin
 if not exists(select from auth.users u where u.id=p_user and app_private.s12_eligible_user(u)) then return null;end if;
 if p_role='master_admin' then
   if app_private.s11_master(p_user) and (p_agency is null or exists(select from lead_routing.agency a where a.id=p_agency)) then
    return app_private.s11_role_permissions('agency_admin')||array['platform.configure'];end if;return null;
 end if;
 if p_agency is null or exists(select from app_private.s12_agency_access a where a.agency_id=p_agency and a.state='suspended') then return null;end if;
 select g.permissions into keys from app_private.s11_agency_grants g join app_private.s11_role_grants r using(user_id,role)
 where (g.user_id,g.role::text,g.agency_id)=(p_user,p_role,p_agency) and g.state='active' and r.state='active'
  and (r.expires_at is null or r.expires_at>statement_timestamp()) and (g.expires_at is null or g.expires_at>statement_timestamp())
  and (g.delegated_staff_id is null or app_private.s14_verified_staff(g.agency_id,g.delegated_staff_id,g.user_id))
  and (p_role<>'marketing_staff' or 'marketing.dashboard.view'=any(g.permissions));
 return keys;
end$$;
create function app_private.s18_keys(r text,a text) returns text[] language plpgsql stable set search_path='' as $$
declare who uuid:=app_private.s11_actor();keys text[];
begin
 if who is null then raise exception using errcode='28000',message='AUTH_REQUIRED';end if;
 keys:=app_private.s18_effective(r,a,who);
 if keys is null or not ('staff.task.view'=any(keys)) then raise insufficient_privilege;end if;
 return keys;
end$$;
create function app_private.s18_domain(r text,m text,k text[]) returns boolean language plpgsql stable set search_path='' as $$
begin
 if k is null then return false;end if;
 if m='internal' then return true;end if;
 if m='finance' then return r='master_admin' or (r in ('finance_staff','agency_admin','central_admin') and
   (k && array['finance.payment.verify','finance.payment.approve','finance.payment.reject'] or
    k @>array['finance.receipt.create','finance.view']));end if;
 return r='master_admin' or coalesce(app_private.s18_source_permission(m)=any(k),false);
end$$;
create function app_private.s18_proof(r text,a text,m text,rec text,u uuid,locked boolean) returns jsonb
language plpgsql set search_path='' as $$
declare evidence jsonb;
begin
 if m='internal' then return jsonb_build_object('state','available','completed',true);end if;
 evidence:=app_private.s18_source(r,a,m,rec,u,locked);
 if evidence->>'agencyId'=a and evidence->>'id'=rec and evidence->>'kind'=m
   and evidence->>'revision'~'^[0-9a-f]{64}$' then return evidence;end if;
 return null;
end$$;
create function app_private.s18_member(a text,u uuid,r text,m text) returns boolean language plpgsql stable set search_path='' as $$
declare k text[]:=app_private.s18_effective(r,a,u);
begin
 return coalesce(r in ('agency_admin','operations_staff','finance_staff','marketing_staff','team_leader','central_admin')
    and k @> array['staff.task.view','staff.task.edit'] and app_private.s18_domain(r,m,k),false);
end$$;
create function app_private.s18_in_team(a text,u uuid) returns boolean language sql stable set search_path='' as $$
 select coalesce(u=any(app_private.s17_team_subjects(a)),false)
$$;
create function app_private.s18_visible(p_role text,p_agency text,p_user uuid,p_task app_private.s18_tasks) returns boolean
language plpgsql stable set search_path='' as $$
declare k text[]:=app_private.s18_effective(p_role,p_task.agency,p_user); scoped boolean;
begin
 if p_user is distinct from auth.uid() or (p_agency is not null and p_task.agency<>p_agency) or
  (p_agency is null and p_role<>'master_admin') or k is null or not ('staff.task.view'=any(k)) or not app_private.s18_domain(p_role,p_task.module,k)
  then return false;end if;
 scoped:=p_role in ('master_admin','central_admin','agency_admin') or (p_task.assignee,p_task.assignee_role)=(p_user,p_role)
   or (p_role='finance_staff' and p_task.module='finance' and k && array['finance.payment.verify','finance.payment.approve','finance.payment.reject']
      and 'workflow.approve'=any(k)
      and (p_task.status in ('awaiting_approval','verified') or p_user=p_task.verified_by or p_user=p_task.decided_by))
   or (p_role='team_leader' and k @>array['staff.view','staff.task.assign'] and app_private.s18_in_team(p_task.agency,p_task.assignee)
      and app_private.s18_member(p_task.agency,p_task.assignee,p_task.assignee_role,p_task.module));
 return coalesce(scoped,false) and app_private.s18_proof(p_role,p_task.agency,p_task.module,p_task.record_id,p_user,false) is not null;
end$$;

-- Historical review decisions confer authority only while their participants retain their current grants.
create function app_private.s18_review_grants(t app_private.s18_tasks) returns boolean
language sql stable set search_path='' as $$
 select not exists (
   select from (values
     (t.submitted_by,t.submitted_role,array['staff.task.view','staff.task.edit']),
     (t.verified_by,t.verified_role,array['staff.task.view','workflow.approve','finance.payment.verify']),
     (t.decided_by,t.decided_role,case when t.module in ('finance','receipt') then array['staff.task.view','workflow.approve','finance.payment.approve']
          else array['staff.task.view','workflow.approve'] end)
   ) needed(subject,role,permissions)
   cross join lateral (select app_private.s18_effective(needed.role,t.agency,needed.subject) as keys offset 0) current_access
   where needed.subject is not null and (current_access.keys is null or not (current_access.keys @> needed.permissions)
    or not app_private.s18_domain(needed.role,t.module,current_access.keys))
 )
$$;
create function app_private.s18_actions(r text,a text,u uuid,k text[],t app_private.s18_tasks) returns text[]
language plpgsql stable set search_path='' as $$
declare allowed text[]:='{}'; own boolean:=(t.assignee,t.assignee_role)=(u,r);
 manager boolean:=r in ('master_admin','agency_admin','central_admin','team_leader') and 'staff.task.assign'=any(k);
 checker boolean:='workflow.approve'=any(k) and r in ('master_admin','agency_admin','central_admin','finance_staff');
 review_live boolean:=t.expires_at>statement_timestamp(); expired boolean:=coalesce(t.expires_at<=statement_timestamp(),false);
begin
 if k is null or t.status in ('completed','rejected','cancelled') then return allowed;end if;
 if r='team_leader' then manager:=manager and 'staff.view'=any(k) and app_private.s18_in_team(a,t.assignee);end if;
 if t.module='finance' then manager:=false;end if;
 if own and 'staff.task.edit'=any(k) then
  if t.status in ('assigned','needs_correction') then allowed:=allowed||array['accept','start'];end if;
  if t.status in ('in_progress','needs_correction') then allowed:=allowed||'submit'::text;end if;
  if t.status in ('awaiting_approval','verified','approved') and u=t.submitted_by then allowed:=allowed||'withdraw'::text;end if;
  if t.status='approved' and not expired then
    allowed:=allowed||case when t.module='finance' then 'execute' else 'complete' end;end if;
 end if;
 if t.status in ('assigned','in_progress','needs_correction') and manager then allowed:=allowed||'reassign'::text;end if;
 if t.status in ('assigned','in_progress','needs_correction','awaiting_approval','verified','approved') and (manager or own and 'staff.task.edit'=any(k))
    then allowed:=allowed||'cancel'::text;end if;
 if not t.escalated and ('staff.task.edit'=any(k) and own or manager) then allowed:=allowed||'escalate'::text;end if;
 if t.status in ('awaiting_approval','verified') and review_live and checker and u<>t.submitted_by and u<>t.assignee then
  if t.module='finance' then
   if u=t.creator then return allowed;end if;
   if t.status='awaiting_approval' and 'finance.payment.verify'=any(k) then allowed:=allowed||'verify'::text;end if;
   if t.status='verified' and u<>t.verified_by and 'finance.payment.approve'=any(k) then allowed:=allowed||'approve'::text;end if;
   if 'finance.payment.reject'=any(k) then allowed:=allowed||array['reject','correct'];end if;
  elsif t.module='receipt' then
   if 'finance.payment.approve'=any(k) then allowed:=allowed||'approve'::text;end if;
   if 'finance.payment.reject'=any(k) then allowed:=allowed||array['reject','correct'];end if;
  elsif r<>'finance_staff' then allowed:=allowed||array['approve','reject','correct'];end if;
 end if;
 if allowed && array['approve','verify','reject','correct','complete','execute'] and not app_private.s18_review_grants(t) then
  allowed:=array(select x from unnest(allowed) x where x not in ('approve','verify','reject','correct','complete','execute'));end if;
 return allowed;
end$$;
create function app_private.s18_dto(r text,a text,u uuid,k text[],t app_private.s18_tasks) returns jsonb
language plpgsql stable set search_path='' as $$
declare proof jsonb:=app_private.s18_proof(r,t.agency,t.module,t.record_id,u,false);actions text[]:=app_private.s18_actions(r,t.agency,u,k,t);
 terms jsonb;
begin
 if t.module='finance' then terms:=app_private.s18_receipt_terms(t.id);end if;
 if t.module<>'internal' and t.source_version is distinct from proof->>'revision' then
   actions:=array(select x from unnest(actions) x where x in ('cancel','withdraw','escalate','submit'));end if;
 if not coalesce((proof->>'completed')::boolean,false) then actions:=array_remove(actions,'complete');end if;
 return jsonb_build_object('id',t.id,'agencyId',t.agency,'module',t.module,'recordId',t.record_id,'taskCode',t.task_code,'status',t.status,'version',t.version,
 'creatorId',t.creator,'assigneeId',t.assignee,'assigneeRole',t.assignee_role,'priority',t.priority,'dueAt',t.due_at,
 'submittedBy',t.submitted_by,'verifiedBy',t.verified_by,'decidedBy',t.decided_by,'createdAt',t.created_at,'updatedAt',t.updated_at,
 'actions',actions,'sourceState',case when t.module='internal' then 'internal' when t.source_version=proof->>'revision' then 'current' else 'changed' end,
 'escalated',t.escalated,'receipt',terms);
end$$;

create function app_private.s18_lock_person(a text,u uuid) returns void language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,611));
 perform 1 from auth.users x where x.id=u for share;
 perform 1 from app_private.s11_role_grants x where x.user_id=u for share;
 perform 1 from app_private.s11_agency_grants x where (x.user_id,x.agency_id)=(u,a) for share;
 perform 1 from app_private.s11_platform_masters x where x.user_id=u for share;
 perform 1 from app_private.master_grants x where x.user_id=u and x.active for share;
 perform 1 from public.app_memberships x where x.user_id=u and x.active for share;
 perform 1 from lead_routing.staff x where x.agency=a and x.auth_user_id=u for share;
 if a='alislah' and to_regclass('public.remote_staff_list') is not null then
   perform 1 from public.remote_staff_list s join public.app_memberships m on m.legacy_table='remote_staff_list' and m.legacy_id::text=s.id::text
    where m.user_id=u and m.active and m.organization_id=app_private.s15_org(a) for share of s;
 end if;
end$$;

create function public.s18_workflow_action(p_role text,p_agency text,p_command jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' set timezone='UTC' set lock_timeout='5s' as $$
declare u uuid:=app_private.s11_actor(); keys text[]:=app_private.s18_keys(p_role,p_agency);
 cmd text:=p_command->>'action'; nonce uuid; subject uuid; new_assignee uuid; new_role text:=p_command->>'assigneeRole';
 requested_id uuid; expected int; due_time timestamptz; reason_code text:=p_command->>'reason';m text:=p_command->>'module';
 rec text:=p_command->>'recordId'; fingerprint text; t app_private.s18_tasks; old_t app_private.s18_tasks; h app_private.s18_history;
 receipt_org uuid; user_proof jsonb; recipient_proof jsonb; proof jsonb; person uuid; role_name text; allowed_fields text[];
begin
 if p_agency is null or length(p_agency) not between 1 and 128 then raise insufficient_privilege;end if;
 if jsonb_typeof(p_command) is distinct from 'object' or pg_column_size(p_command)>4096
    or (p_command->'confirmed') is distinct from 'true'::jsonb or cmd is null then raise exception using errcode='22023',message='INVALID_WORKFLOW_COMMAND';end if;
 if cmd='create' then allowed_fields:=array['module','taskCode','recordId','sourceRevision','priority','dueAt','assigneeId','assigneeRole','receipt'];
 elsif cmd='reassign' then allowed_fields:=array['id','version','assigneeId','assigneeRole','reason'];
 elsif cmd in ('correct','reject','cancel','withdraw','escalate') then allowed_fields:=array['id','version','reason'];
 elsif cmd in ('accept','start','submit','verify','approve','complete','execute') then allowed_fields:=array['id','version'];
 else raise exception using errcode='22023',message='INVALID_WORKFLOW_ACTION';end if;
 if exists(select from jsonb_object_keys(p_command) f where f<>all(allowed_fields||array['action','requestId','confirmed'])) then
  raise exception using errcode='22023',message='INVALID_WORKFLOW_FIELDS';end if;
 begin
  nonce:=(p_command->>'requestId')::uuid;requested_id:=(p_command->>'id')::uuid;new_assignee:=(p_command->>'assigneeId')::uuid;
  expected:=(p_command->>'version')::int;due_time:=(p_command->>'dueAt')::timestamptz;
 exception when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow or invalid_datetime_format then
  raise exception using errcode='22023',message='INVALID_WORKFLOW_FIELDS';end;
 if nonce is null or (cmd<>'create' and (requested_id is null or jsonb_typeof(p_command->'version') is distinct from 'number' or expected is null or expected<1))
  or (cmd in ('create','reassign') and (new_assignee is null or new_role is null))
  or (cmd in ('reassign','correct','reject','cancel','withdraw','escalate') and coalesce(reason_code,'') not in ('workload','coverage','correction','incomplete','duplicate','withdrawn','other'))
  or cmd='create' and (m is null or m not in ('internal','inquiry','lead','passport','medical','visa','bmet','flight','iqama','document','interview','receipt','finance')
   or coalesce(p_command->>'priority','') not in ('low','normal','high','urgent') or (m='internal')<>(rec is null)
   or (m='internal' and p_command?'sourceRevision') or (m<>'internal' and coalesce(p_command->>'sourceRevision','')!~'^[0-9a-f]{64}$') or (p_command?'taskCode' and (m<>'internal' or coalesce(p_command->>'taskCode','') not in ('follow_up','review','verify_documents','prepare_handover'))) or (m='finance')<>(p_command?'receipt') or (rec is not null and rec!~'^[1-9][0-9]{0,17}$')
   or (due_time is not null and (not isfinite(due_time) or (p_command->>'dueAt')!~'(Z|[+-][0-9]{2}:[0-9]{2})$'))) then
  raise exception using errcode='22023',message='INVALID_WORKFLOW_FIELDS';end if;
 if cmd='create' and m='finance' then
  if jsonb_typeof(p_command->'receipt') is distinct from 'object' then raise invalid_parameter_value;end if;
  if ((p_command->'receipt')-array['accountId','amount','revision'])<>'{}'::jsonb
    or jsonb_typeof(p_command#>'{receipt,accountId}') is distinct from 'string' or (p_command#>>'{receipt,accountId}') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or jsonb_typeof(p_command#>'{receipt,amount}') is distinct from 'string' or (p_command#>>'{receipt,amount}') !~ '^(0|[1-9][0-9]{0,10})([.][0-9]{1,2})?$'
    or jsonb_typeof(p_command#>'{receipt,revision}') is distinct from 'string' or (p_command#>>'{receipt,revision}') !~ '^[0-9a-f]{64}$'
    then raise invalid_parameter_value;end if;
 end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(p_role,p_agency,p_command)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(u::text||nonce::text,618));
 select * into h from app_private.s18_history e where e.actor=u and e.request_id=nonce;
 if h.id is not null then
  if h.request_hash<>fingerprint then raise exception using errcode='40001',message='WORKFLOW_REQUEST_CONFLICT';end if;
  select * into t from app_private.s18_tasks w where w.id=h.task_id and w.agency=p_agency;
  if t.id is null or not app_private.s18_visible(p_role,p_agency,u,t) then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true,'id',t.id,'version',h.version,'status',h.status,'replayed',true);
 end if;
 if cmd<>'create' then
  select * into t from app_private.s18_tasks w where w.id=requested_id and w.agency=p_agency for update;
  if t.id is null or not app_private.s18_visible(p_role,p_agency,u,t) then raise insufficient_privilege;end if;
  if t.version<>expected then raise exception using errcode='40001',message='STALE_WORKFLOW_VERSION';end if;
  old_t:=t;m:=t.module;rec:=t.record_id;
 end if;
 for subject in select distinct x from unnest(array[u,new_assignee,t.creator,t.assignee,t.submitted_by,t.verified_by,t.decided_by]) x
   where x is not null order by x loop perform app_private.s18_lock_person(p_agency,subject);end loop;
 perform 1 from app_private.s12_agency_access a where a.agency_id=p_agency for share;
 if not found then perform 1 from lead_routing.agency a where a.id=p_agency for update;end if;
 perform 1 from auth.sessions s where s.user_id=u and s.id::text=auth.jwt()->>'session_id' for share;
 keys:=app_private.s18_keys(p_role,p_agency);
 if not app_private.s18_domain(p_role,m,keys) then raise insufficient_privilege;end if;
 if cmd<>'create' then
  if not app_private.s18_visible(p_role,p_agency,u,t) then raise insufficient_privilege;end if;
  if not cmd=any(app_private.s18_actions(p_role,p_agency,u,keys,t)) then raise exception using errcode='42501',message='WORKFLOW_ACTION_DENIED';end if;
 end if;
 if cmd='execute' and m='finance' then
  -- The S15 and original receipt writers serialize on this organization before locking the passport.
  receipt_org:=app_private.s15_org(p_agency);
  if receipt_org is null then raise insufficient_privilege;end if;
  perform pg_advisory_xact_lock(hashtextextended(receipt_org::text,0));
 end if;
 user_proof:=app_private.s18_proof(p_role,p_agency,m,rec,u,true);
 if user_proof is null then raise exception using errcode='42501',message='WORKFLOW_SOURCE_DENIED';end if;
 if cmd='create' and m<>'internal' and user_proof->>'revision' is distinct from p_command->>'sourceRevision' then raise exception using errcode='40001',message='STALE_WORKFLOW_SOURCE';end if;
 if cmd in ('create','reassign') then
  if p_role='central_admin' and new_assignee=u then raise insufficient_privilege;end if;
  if not app_private.s18_member(p_agency,new_assignee,new_role,m) then raise insufficient_privilege;end if;
  if (new_assignee,new_role) is distinct from (u,p_role) or cmd='reassign' then
   if p_role not in ('master_admin','central_admin','agency_admin','team_leader') or not ('staff.task.assign'=any(keys))
     or (p_role='team_leader' and (not ('staff.view'=any(keys)) or not app_private.s18_in_team(p_agency,new_assignee)))
     then raise insufficient_privilege;end if;
  end if;
  if cmd='reassign' and (new_assignee,new_role)=(t.assignee,t.assignee_role) then raise exception using errcode='22023',message='UNCHANGED_ASSIGNEE';end if;
  recipient_proof:=app_private.s18_proof(new_role,p_agency,m,rec,new_assignee,true);
  if recipient_proof is null or (m<>'internal' and recipient_proof->>'revision' is distinct from user_proof->>'revision') then raise insufficient_privilege;end if;
 end if;
 if cmd<>'create' and m<>'internal' and cmd not in ('submit','cancel','withdraw','escalate') and t.source_version is distinct from user_proof->>'revision'
   then raise exception using errcode='40001',message='STALE_WORKFLOW_SOURCE';end if;
 if cmd in ('verify','approve','reject','correct','complete','execute') then
  -- The decision chain's current grants were rechecked by s18_actions after all participant locks.
  for person,role_name in select * from (values (t.submitted_by,t.submitted_role),
    (t.verified_by,t.verified_role),(t.decided_by,t.decided_role)) v(x,r) where x is not null loop
    proof:=app_private.s18_proof(role_name,p_agency,m,rec,person,true);
    if proof is null or (m<>'internal' and proof->>'revision' is distinct from t.source_version) then raise insufficient_privilege;end if;
  end loop;
 end if;
 case cmd
 when 'create' then
   if m='finance' and (p_role<>'finance_staff' or (new_assignee,new_role) is distinct from (u,p_role)) then raise insufficient_privilege;end if;
   insert into app_private.s18_tasks(agency,module,task_code,record_id,source_version,origin_version,creator,creator_role,assignee,assignee_role,priority,due_at,status,version)
    values(p_agency,m,case when m='internal' then coalesce(p_command->>'taskCode','follow_up') end,rec,user_proof->>'revision',user_proof->>'revision',u,p_role,new_assignee,new_role,p_command->>'priority',due_time,'assigned',1) returning * into t;
   if m='finance' then perform app_private.s18_prepare_receipt(t.id,(p_command#>>'{receipt,accountId}')::uuid,
     p_command#>>'{receipt,amount}',p_command#>>'{receipt,revision}');end if;
 when 'reassign' then t.submitted_by:=null;t.submitted_role:=null;t.submitted_at:=null;t.verified_by:=null;t.verified_role:=null;
   t.decided_by:=null;t.decided_role:=null;t.expires_at:=null;t.assignee:=new_assignee;t.assignee_role:=new_role;t.status:='assigned';t.escalated:=false;
 when 'accept','start' then t.status:='in_progress';
 when 'submit' then
   t.status:='awaiting_approval';t.submitted_by:=u;t.submitted_role:=p_role;t.submitted_at:=clock_timestamp();t.expires_at:=t.submitted_at+interval '7 days';
   t.verified_by:=null;t.verified_role:=null;t.decided_by:=null;t.decided_role:=null;t.source_version:=user_proof->>'revision';
 when 'verify' then t.status:='verified';t.verified_by:=u;t.verified_role:=p_role;
 when 'approve' then t.status:='approved';t.decided_by:=u;t.decided_role:=p_role;
 when 'reject' then t.status:='rejected';t.decided_by:=u;t.decided_role:=p_role;
 when 'correct' then t.status:='needs_correction';t.decided_by:=u;t.decided_role:=p_role;t.verified_by:=null;t.verified_role:=null;
 when 'complete' then
   if not coalesce((user_proof->>'completed')::boolean,false) then raise exception using errcode='55000',message='NATIVE_COMPLETION_REQUIRED';end if;t.status:='completed';
 when 'execute' then perform app_private.s18_post_receipt(t.id);t.status:='completed';
 when 'cancel' then t.status:='cancelled';
 when 'withdraw' then t.status:='in_progress';t.submitted_by:=null;t.submitted_role:=null;t.submitted_at:=null;t.expires_at:=null;
   t.verified_by:=null;t.verified_role:=null;t.decided_by:=null;t.decided_role:=null;
 when 'escalate' then t.escalated:=true;
 end case;
 if cmd<>'create' then
  update app_private.s18_tasks w set status=t.status,version=w.version+1,assignee=t.assignee,assignee_role=t.assignee_role,
   source_version=t.source_version,submitted_by=t.submitted_by,submitted_role=t.submitted_role,submitted_at=t.submitted_at,expires_at=t.expires_at,
   verified_by=t.verified_by,verified_role=t.verified_role,decided_by=t.decided_by,decided_role=t.decided_role,
   escalated=t.escalated,updated_at=clock_timestamp() where w.id=t.id returning * into t;
 end if;
 insert into app_private.s18_history(task_id,agency,module,actor,actor_role,action,prior_status,status,version,request_id,reason,prior_assignee,assignee,assignee_role,request_hash)
 values(t.id,p_agency,m,u,p_role,cmd,old_t.status,t.status,t.version,nonce,reason_code,old_t.assignee,t.assignee,t.assignee_role,fingerprint);
 return jsonb_build_object('ok',true,'id',t.id,'version',t.version,'status',t.status,'replayed',false);
exception when unique_violation then raise exception using errcode='40001',message='WORKFLOW_CONFLICT';
end$$;

create function public.s18_workflow_read(p_role text,p_agency text default null,p_view text default 'tasks',p_status text default null,
 p_module text default null,p_offset int default 0,p_limit int default 25,p_assignee uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' set timezone='UTC' set plan_cache_mode='force_custom_plan' as $$
declare who uuid:=auth.uid();keys text[]:=app_private.s18_keys(p_role,p_agency);can_assign boolean;
 modules text[]:=array['internal','inquiry','lead','passport','medical','visa','bmet','flight','iqama','document','interview','receipt','finance'];
 create_modules text[];result jsonb; counts jsonb;items jsonb; n bigint; state text; scopes uuid[];
begin
 if p_offset is null or p_offset not between 0 and 100000 or p_limit is null or p_limit not between 1 and 100
  or p_view is null or p_view not in ('tasks','mine','team','approvals','submitted','overdue','corrections','history','recipients','sources','reminders')
  or p_module is not null and p_module<>all(modules) or p_status is not null and p_status not in
    ('assigned','in_progress','awaiting_approval','verified','needs_correction','approved','rejected','completed','cancelled')
  or p_view in ('sources','recipients','reminders') and (p_status is not null or p_assignee is not null)
  or p_view='reminders' and p_module is not null then raise exception using errcode='22023',message='INVALID_WORKFLOW_FILTER';end if;
 can_assign:=p_agency is not null and p_role in ('master_admin','agency_admin','central_admin','team_leader') and 'staff.task.assign'=any(keys)
     and (p_role<>'team_leader' or 'staff.view'=any(keys));
 if p_module is not null and not app_private.s18_domain(p_role,p_module,keys) then raise insufficient_privilege;end if;
 if p_view='team' and (p_role<>'team_leader' or not can_assign) then raise insufficient_privilege;end if;
 if p_view='approvals' and not ('workflow.approve'=any(keys)) then raise insufficient_privilege;end if;
 create_modules:=array(select m from unnest(modules) m where p_agency is not null and (can_assign or 'staff.task.edit'=any(keys))
   and app_private.s18_domain(p_role,m,keys) and (m<>'finance' or p_role='finance_staff'
      and keys @>array['finance.receipt.create','finance.payment.verify','finance.payment.approve','staff.task.edit']));
 if p_role='team_leader' then scopes:=app_private.s17_team_subjects(p_agency);end if;
 if p_view='recipients' then
  if p_agency is null then raise exception using errcode='22023',message='SELECT_WORKFLOW_AGENCY';end if;
  with eligible as materialized (
   select g.user_id,g.role::text role,
    coalesce((select 'Staff '||min(s.position) from lead_routing.staff s where (s.agency,s.auth_user_id)=(g.agency_id,g.user_id)
      and s.active and not s.suspended and s.membership_verified_until>statement_timestamp() having count(*)=1),
      'Staff '||left(g.user_id::text,8)||'…'||right(g.user_id::text,4)) label
    from app_private.s11_agency_grants g where g.agency_id=p_agency and not (p_role='central_admin' and g.user_id=who)
     and ((can_assign and (p_role<>'team_leader' or g.user_id=any(scopes))) or (g.user_id,g.role::text)=(who,p_role))
     and app_private.s18_member(p_agency,g.user_id,g.role::text,coalesce(p_module,'internal'))
  ), roster as (select * from eligible order by role,user_id offset p_offset limit p_limit), workload as (
    select t.assignee,t.assignee_role,count(*) filter(where t.status not in ('completed','cancelled','rejected')) opened,
     count(*) filter(where t.status not in ('completed','cancelled','rejected') and t.due_at<statement_timestamp()) late,
     count(*) filter(where t.status='completed') done from app_private.s18_tasks t join roster x on(x.user_id,x.role)=(t.assignee,t.assignee_role)
    where t.agency=p_agency and (p_module is null or t.module=p_module) and app_private.s18_visible(p_role,p_agency,who,t) group by t.assignee,t.assignee_role
  ) select (select count(*) from eligible),coalesce(jsonb_agg(jsonb_build_object('id',x.user_id,'userId',x.user_id,'agencyId',p_agency,'role',x.role,'label',x.label,
      'workload',jsonb_build_object('open',coalesce(w.opened,0),'overdue',coalesce(w.late,0),'completed',coalesce(w.done,0)))
      order by x.role,x.user_id),'[]') into n,items from roster x left join workload w on (w.assignee,w.assignee_role)=(x.user_id,x.role);
 elsif p_view in ('reminders','sources') then
  if p_agency is null then raise exception using errcode='22023',message='SELECT_WORKFLOW_AGENCY';end if;
  if p_view='sources' then
    if p_module is null or p_module='internal' then raise exception using errcode='22023',message='SELECT_SOURCE_MODULE';end if;
    result:=app_private.s18_source_options(p_role,p_agency,who,p_module,p_offset,p_limit);
  else result:=app_private.s18_reminders(p_role,p_agency,who,p_offset,p_limit);end if;
  n:=(result->>'total')::bigint;state:=result->>'state';items:=coalesce(result->'rows','[]');
 elsif p_view='history' then
  with visible as materialized (select h.* from app_private.s18_history h join app_private.s18_tasks t on t.id=h.task_id
    where (p_agency is null or h.agency=p_agency) and (p_module is null or h.module=p_module) and (p_status is null or h.status=p_status)
     and (p_assignee is null or h.assignee=p_assignee) and app_private.s18_visible(p_role,p_agency,who,t)
     and (p_role in ('master_admin','central_admin','agency_admin') or (h.actor,h.actor_role)=(who,p_role)
       or (h.assignee,h.assignee_role)=(who,p_role) or (p_role='team_leader' and (h.assignee=any(scopes) or h.actor=any(scopes))))),
    page as (select * from visible order by occurred_at desc,id desc offset p_offset limit p_limit)
  select (select count(*) from visible),coalesce(jsonb_agg(jsonb_build_object('id','workflow-'||h.id,'taskId',h.task_id,'agencyId',h.agency,
      'module',h.module,'actorId',h.actor,'actorRole',h.actor_role,'action',h.action,'previousStatus',h.prior_status,'status',h.status,
      'version',h.version,'at',h.occurred_at,'requestId',h.request_id,'reason',h.reason,'priorAssigneeId',case when p_role in ('master_admin','central_admin','agency_admin') or h.prior_assignee=who or h.prior_assignee=any(scopes) then h.prior_assignee end,'assigneeId',h.assignee)
      order by h.occurred_at desc,h.id desc),'[]') into n,items from page h;
 else
  with scoped as materialized (select t.* from app_private.s18_tasks t where (p_agency is null or t.agency=p_agency)
   and (p_module is null or t.module=p_module) and (p_status is null or t.status=p_status)
   and (p_assignee is null or t.assignee=p_assignee) and app_private.s18_visible(p_role,p_agency,who,t)),
  visible as materialized(select s.* from scoped s where case p_view
    when 'mine' then (s.assignee,s.assignee_role)=(who,p_role) when 'team' then s.assignee=any(scopes)
    when 'approvals' then s.status in ('awaiting_approval','verified') and s.expires_at>statement_timestamp()
      and s.submitted_by<>who and app_private.s18_actions(p_role,s.agency,who,keys,s) && array['verify','approve','correct','reject']
    when 'submitted' then (s.submitted_by,s.submitted_role)=(who,p_role)
    when 'overdue' then s.due_at<statement_timestamp() and s.status not in ('completed','cancelled','rejected')
    when 'corrections' then s.status='needs_correction' else true end),
  page as (select v.* from visible v order by updated_at desc,id offset p_offset limit p_limit)
  select (select count(*) from visible),
    (select jsonb_build_object('total',count(*),'mine',count(*) filter(where (s.assignee,s.assignee_role)=(who,p_role)),
       'pending',count(*) filter(where s.status in ('awaiting_approval','verified') and s.expires_at>statement_timestamp()),
       'overdue',count(*) filter(where s.due_at<statement_timestamp() and s.status not in ('completed','cancelled','rejected')),
       'completed',count(*) filter(where s.status='completed')) from scoped s),
    (select coalesce(jsonb_agg(app_private.s18_dto(p_role,p.agency,who,keys,p) order by p.updated_at desc,p.id),'[]') from page p)
    into n,counts,items;
 end if;
 if p_view='team' and scopes is null then state:='unavailable';n:=null;counts:=null;end if;
 if p_view='recipients' and p_role='team_leader' and scopes is null then state:=case when n>0 then 'partial' else 'unavailable' end;if n=0 then n:=null;end if;end if;
 return jsonb_build_object('userId',who,'role',p_role,'agencyId',p_agency,'asOf',statement_timestamp(),'view',p_view,
  'state',coalesce(state,case when n>0 then 'available' when n=0 then 'empty' else 'unavailable' end),'total',n,
  'hasMore',coalesce(n>p_offset+p_limit,false),'items',coalesce(items,'[]'),'summary',coalesce(counts,
    jsonb_build_object('total',null,'mine',null,'pending',null,'overdue',null,'completed',null)),
  'createModules',create_modules,'canAssign',can_assign);
end$$;

revoke all on function app_private.s18_effective(text,text,uuid),app_private.s18_keys(text,text),app_private.s18_domain(text,text,text[]),
 app_private.s18_proof(text,text,text,text,uuid,boolean),app_private.s18_member(text,uuid,text,text),app_private.s18_in_team(text,uuid),
 app_private.s18_visible(text,text,uuid,app_private.s18_tasks),app_private.s18_review_grants(app_private.s18_tasks),app_private.s18_actions(text,text,uuid,text[],app_private.s18_tasks),
 app_private.s18_dto(text,text,uuid,text[],app_private.s18_tasks),app_private.s18_lock_person(text,uuid),
 public.s18_workflow_action(text,text,jsonb),public.s18_workflow_read(text,text,text,text,text,int,int,uuid) from public,anon,authenticated,service_role;
grant execute on function public.s18_workflow_action(text,text,jsonb),public.s18_workflow_read(text,text,text,text,text,int,int,uuid) to authenticated;
notify pgrst,'reload schema';
commit;

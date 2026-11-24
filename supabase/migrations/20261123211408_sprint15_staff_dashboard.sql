-- Central installation. Existing grants remain explicit. No identity, grant, ledger, or applicant is seeded.
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;
create or replace function app_private.s11_role_permissions(p_role app_private.s11_agency_role) returns text[]
language sql immutable security invoker set search_path='' as $$
  select case when p_role='agency_admin' then app_private.s11_delegable_permissions() || array['staff.access.assign','staff.access.revoke','finance.view','finance.receipt.edit','finance.payment.view','finance.payment.verify','finance.export']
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
      when 'marketing_staff' then array['lead.view','lead.edit','lead.assign','inquiry.view','inquiry.assign',
        'campaign.view','campaign.edit','marketing.report.view','whatsapp.view','whatsapp.create']
    end end
$$;

create function app_private.s15_staff_roles() returns text[] language sql immutable set search_path='' as $$
  select array['finance_staff','operations_staff','team_leader']
$$;
create function public.s15_staff_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c jsonb:=public.s11_access_context(); entries jsonb;
begin
  if not (c->'roles' ?| app_private.s15_staff_roles()) then raise insufficient_privilege; end if;
  select coalesce(jsonb_agg(jsonb_build_object('role',g->>'role','agencyId',a.id,'name',coalesce(nullif(btrim(p.display_name),''),a.id),
    'permissions',g->'permissions') order by g->>'role',a.id),'[]') into entries
    from jsonb_array_elements(c->'grants') g join lead_routing.agency a on a.id=g->>'agencyId'
    left join lead_routing.marketplace_profile p on p.agency=a.id where g->>'role'=any(app_private.s15_staff_roles());
  return jsonb_build_object('userId',c->'userId','asOf',statement_timestamp(),'assignments',entries);
end $$;
create function app_private.s15_keys(selected_role text,agency text) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare keys jsonb;
begin
  select g->'permissions' into strict keys from jsonb_array_elements(public.s11_access_context()->'grants') g
    where g->>'role'=selected_role and g->>'agencyId'=agency and selected_role=any(app_private.s15_staff_roles());
  return keys;
exception when no_data_found or too_many_rows then raise insufficient_privilege;
end $$;

-- This installation's verified original workspace is independent of routing/advertising approval.
create function app_private.s15_org(agency text) returns uuid language sql stable security invoker set search_path='' as $$
  select c.organization_id from lead_routing.master_read_control c join public.app_organizations o on o.id=c.organization_id and o.active
    where agency='alislah' and app_private.s13_business_schema(agency,'processing')='public'
$$;
create function app_private.s15_table(name text) returns boolean language sql stable set search_path='' as $$
  select exists(select from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname=$1 and c.relkind in ('r','p') and c.relrowsecurity)
$$;

-- Match the real native identity, then allow a stored name/username only when no other staff
-- record in this source can claim that token (including a name colliding with another username).
create function app_private.s15_staff_aliases(agency text) returns text[]
language plpgsql stable security invoker set search_path='' as $$
declare org uuid:=app_private.s15_org(agency); holder text; aliases text[];
begin
  if org is null or not app_private.s15_table('staff_list') then return null; end if;
  select m.legacy_id::text into strict holder from public.app_memberships m where m.user_id=auth.uid() and m.organization_id=org and m.active;
  if not exists(select from public.app_memberships m where (m.user_id,m.organization_id)=(auth.uid(),org) and m.active and m.verified_at is not null
    and m.legacy_table='staff_list' and m.portal='management' and 'portal.management'=any(m.permissions) and m.legacy_id::text=holder)
    or (select count(*) from public.app_memberships m where m.organization_id=org and m.active and m.legacy_table='staff_list' and m.legacy_id::text=holder)<>1
    or exists(select from app_private.employee_deletions d where d.company=agency and d.staff_id::text=holder)
    or exists(select from app_private.employee_transfers t where t.company=agency and t.staff_id::text=holder) then return null; end if;
  select array(select distinct btrim(token) from unnest(array[s.name,s.username]) token where nullif(btrim(token),'') is not null
    and not exists(select from public.staff_list x where x.id<>s.id and lower(btrim(token)) in (lower(btrim(x.name)),lower(btrim(x.username)))))
    into aliases from public.staff_list s where s.id::text=holder;
  if cardinality(aliases)>0 then return aliases; end if;
  return null;
exception when no_data_found or too_many_rows or undefined_table or undefined_column then return null;
end $$;
create function app_private.s15_bound(org uuid,source_name text,source_id text,expected_user uuid) returns boolean
language plpgsql stable security invoker set search_path='' as $$
begin
  return (select count(*)=1 and count(*) filter(where o.organization_id=$1 and o.verified_at is not null
      and (o.assigned_user_id is null or o.assigned_user_id=$4))=1
    from public.app_record_ownership o where o.table_name=$2 and o.record_id=$3);
end $$;

-- Team membership comes from the approved remote roster's actual team_leader field. Map its
-- optional task identity through a separately verified subject, never by equal numeric staff IDs.
create function app_private.s15_team(agency text,org uuid,aliases text[])
returns table(id text,label text,subject uuid,unique_name boolean)
language plpgsql stable security invoker set search_path='' as $$
begin
  return query with members as (
    select r.id::text native_id,r.full_name::text member_name,
      (select (array_agg(m.user_id))[1] from public.app_memberships m where m.organization_id=org and m.active
        and m.legacy_table='remote_staff_list' and m.legacy_id::text=r.id::text having count(*)=1
        and bool_and(m.verified_at is not null and m.portal='remote' and 'portal.remote'=any(m.permissions)
          and exists(select from auth.users u where u.id=m.user_id and app_private.s12_eligible_user(u))) and count(*) filter(where not exists(
          select from public.app_memberships x where x.user_id=m.user_id and x.organization_id=org and x.active
            and (x.legacy_table,x.legacy_id::text) is distinct from (m.legacy_table,m.legacy_id::text)))=1) member_user,
      (select count(*)=1 from public.remote_staff_list x where lower(btrim(x.full_name))=lower(btrim(r.full_name)))
        and not exists(select from public.staff_list n where lower(btrim(r.full_name)) in (lower(btrim(n.name)),lower(btrim(n.username)))) unambiguous
    from public.remote_staff_list r where agency='alislah' and btrim(r.team_leader)=any(aliases) and r.status='Approved'
      and nullif(btrim(r.full_name),'') is not null)
  select m.native_id,m.member_name,m.member_user,m.unambiguous from members m where app_private.s15_bound(org,'remote_staff_list',m.native_id,m.member_user);
end $$;

-- The status projection never returns an unvalidated URL, object name, personal document number, or note.
create function app_private.s15_doc_name(raw text) returns text language plpgsql immutable strict set search_path='' as $$
declare n text;
begin
  n:=substring(raw from '^https://(?:qxuxaymcsrjpzjserwzd\.supabase\.co|api\.alislahint\.com)/storage/v1/object/(?:public|authenticated)/tickets/([A-Za-z0-9_. /-]+)(?:\?t=[0-9]{1,16})?$');
  if n is null then n:=substring(raw from '^(?:https://(?:probashlink\.com|alislahint\.com|www\.alislahint\.com))?/api/legacy-documents\?bucket=tickets&name=([A-Za-z0-9_.%/-]+)$');
    -- Decode only the literal slash encoding issued by URLSearchParams. All other exotic names fail closed.
    n:=replace(replace(n,'%2F','/'),'%2f','/');
  end if;
  if n is null or length(n)>1024 or n !~ '^[A-Za-z0-9_. -]+(/[A-Za-z0-9_. -]+)*$'
    or n ~ '(^|/)[.]{1,2}(/|$)' then return null; end if;
  return n;
end $$;
create function app_private.s15_doc_binding(raw text) returns text language plpgsql stable security invoker set search_path='' as $$
declare n text:=app_private.s15_doc_name(raw); proof jsonb;
begin
  if n is null then return null; end if;
  proof:=public.app_legacy_document_access('tickets',n);
  if (proof->>'bucket',proof->>'name')=('tickets',n) then return n; end if;
  return null;
exception when undefined_function or insufficient_privilege or no_data_found then return null;
end $$;

create function public.s15_staff_document(p_role text,p_agency text,p_id bigint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare keys jsonb:=app_private.s15_keys(p_role,p_agency); obj text; aliases text[]:=app_private.s15_staff_aliases(p_agency);
begin
  if p_role<>'operations_staff' or not (keys ? 'document.view') or not app_private.s15_table('passport_list')
    or not app_private.s15_table('app_record_ownership') or aliases is null then raise insufficient_privilege; end if;
  select app_private.s15_doc_binding(p.passport_scan) into obj from public.passport_list p where p.id=p_id and btrim(p.staff)=any(aliases)
    and app_private.s15_bound(app_private.s15_org(p_agency),'passport_list',p.id::text,auth.uid());
  if obj is null then raise insufficient_privilege; end if;
  return jsonb_build_object('userId',auth.uid(),'agencyId',p_agency,'role',p_role,'id',p_id::text,'kind','passport-scan','bucket','tickets','name',obj);
end $$;

-- Section keys control entry and each metric. Checked again in the public RPC and the source itself.
create function app_private.s15_sections(rolename text) returns table(section text,permission text,title text)
language sql immutable set search_path='' as $$
 select v.k,v.p,v.t from (values
 ('all','tasks','staff.task.view','আমার নির্ধারিত কাজ'),('all','activity','audit.view','আমার কার্যক্রম'),
 ('operations_staff','passport','passport.view','নির্ধারিত পাসপোর্ট'),('operations_staff','visa','visa.view','ভিসা'),
 ('operations_staff','medical','medical.view','মেডিকেল'),('operations_staff','bmet','bmet.view','BMET'),
 ('operations_staff','flight','flight.view','ফ্লাইট'),('operations_staff','iqama','iqama.view','ইকামা'),
 ('operations_staff','documents','document.view','পাসপোর্ট স্ক্যান'),
 ('finance_staff','finance','finance.view','নির্ধারিত আর্থিক রেকর্ড'),('finance_staff','receipts','finance.receipt.view','মানি রসিদ'),
 ('finance_staff','payments','finance.payment.view','নথিভুক্ত অনুমোদিত পেমেন্ট'),('finance_staff','financeReport','finance.report.view','আর্থিক রিপোর্ট'),
 ('team_leader','team','staff.view','আমার টিম'),('team_leader','teamTasks','staff.task.view','টিমের কাজ'),
 ('team_leader','teamActivity','audit.view','টিমের কার্যক্রম'),('team_leader','teamReport','report.view','টিমের সম্পন্ন কাজ'),
 ('team_leader','applicants','passport.view','টিমের আবেদনকারীর অবস্থা')) v(r,k,p,t)
 where v.r='all' or v.r=$1
$$;
-- Call only for one already authorized roster member. Missing routing identity is distinct
-- from a verified empty workload. The ledger is shared with the Team Work and Report sections.
create function app_private.s15_team_workload(agency text,subject uuid) returns text
language plpgsql stable security invoker set search_path='' as $$
declare staff_ref text; detail text;
begin
  select s.id into strict staff_ref from lead_routing.staff s where s.agency=$1 and s.auth_user_id=$2 and s.active
    and not s.suspended and s.membership_verified_until>statement_timestamp();
  select format('Open %s · Overdue %s · Completed %s',
    count(*) filter(where w.open and w.status<>'completed'),
    count(*) filter(where w.open and w.status<>'completed' and w.followup<statement_timestamp()),
    count(*) filter(where w.staff_completed)) into detail from lead_routing.marketplace_work_items w where (w.agency,w.staff)=($1,staff_ref);
  return detail;
exception when undefined_table or undefined_column or no_data_found or too_many_rows then return 'Workload unavailable';
end $$;

-- The original Operations writer attributes each changed field to its signed-in actor.
-- Optional native history must never displace the staff member's routing or receipt history.
create function app_private.s15_operations_history(rolename text,agency text,keys jsonb)
returns table(event_id bigint,event_label text,event_at timestamptz)
language plpgsql stable security invoker set search_path='' as $$
declare source_oid oid:=to_regclass('app_private.operations_work_audit'); org uuid; aliases text[];
begin
  if rolename<>'operations_staff' or agency<>'alislah' or not (keys ? 'audit.view')
    or not (keys ?| array['medical.view','flight.view']) or source_oid is null
    or not exists(select from pg_catalog.pg_class c where c.oid=source_oid and c.relkind='r' and c.relrowsecurity and c.relowner='postgres'::regrole)
    or exists(select from unnest(array['anon','authenticated']) r
      where has_table_privilege(r,source_oid,'INSERT,UPDATE,DELETE,TRUNCATE') or has_any_column_privilege(r,source_oid,'INSERT,UPDATE'))
    or not app_private.s15_table('passport_list') or not app_private.s15_table('app_record_ownership') then return; end if;
  org:=app_private.s15_org(agency); aliases:=app_private.s15_staff_aliases(agency);
  if org is null or aliases is null then return; end if;
  return query select a.id,case a.field when 'medical_status' then 'medical.workflow.updated' else 'flight.workflow.updated' end,a.created_at
    from app_private.operations_work_audit a join public.passport_list p on p.id=a.passport_id
    where a.actor_id=auth.uid() and a.company=agency and btrim(p.staff)=any(aliases)
      and app_private.s15_bound(org,'passport_list',p.id::text,auth.uid())
      and ((keys ? 'medical.view' and a.field='medical_status' and a.new_value in ('IN-PROGRESS','UNDER REVIEW'))
        or (keys ? 'flight.view' and a.field='ticket_status' and a.new_value='BOOKING'));
exception when undefined_table or undefined_column or undefined_function or datatype_mismatch then return;
end $$;

create function app_private.s15_page(rolename text,agency text,viewname text,q text,filter_status text,off int,lim int,keys jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' set timezone='UTC' as $$
declare permission text; label text; state text; items jsonb:='[]'; metrics jsonb; n bigint; overdue bigint; missing bigint;
  approved_sum text; due_sum text; report_count bigint; rows_sql text; col text; status_expr text; condition text;
  org uuid; aliases text[]; tenant_scope text; related_staff text; amount_valid text;
begin
  select s.permission,s.title into permission,label from app_private.s15_sections(rolename) s where s.section=viewname;
  if permission is null then raise insufficient_privilege; end if;
  if not (keys ? permission) then state:='denied';
  else begin
    if viewname not in ('tasks','activity') then
      org:=app_private.s15_org(agency); aliases:=app_private.s15_staff_aliases(agency);
      if org is null or aliases is null or not app_private.s15_table('app_record_ownership') then state:='unavailable'; end if;
    end if;
    if state is null and viewname='tasks' and (select count(*) from lead_routing.staff s where s.agency=$2 and s.auth_user_id=auth.uid()
        and s.active and not s.suspended and s.membership_verified_until>statement_timestamp())<>1 then state:='unavailable';
    elsif state is null and viewname='tasks' then
      rows_sql:=$src$select w.id ord,jsonb_build_object('id',w.id::text,'label','কাজ #'||w.id,'status',case when w.status in ('new','in_progress','waiting_customer','completed') then w.status else 'other' end,
        'canEdit',e.ok,'version',case when e.ok then w.version::text end,'revision',case when e.ok then w.revision end,
        'followUpAt',w.followup,'detail',case when w.followup is not null then 'ফলো-আপ '||to_char(w.followup at time zone 'Asia/Dhaka','YYYY-MM-DD HH24:MI') end) item,
        w.followup<statement_timestamp() and w.status<>'completed' late
        from lead_routing.marketplace_work_items w join lead_routing.staff s on (s.agency,s.id)=(w.agency,w.staff)
        cross join lateral(select ($8 ? 'staff.task.edit') and w.open and exists(select from lead_routing.marketplace_write_control where singleton and enabled) ok) e
        where w.agency=$1 and s.auth_user_id=auth.uid() and s.active and not s.suspended and s.membership_verified_until>statement_timestamp()
          and lead_routing.marketplace_work_visible($1,'staff',w.id)$src$;
    elsif state is null and viewname='activity' then
      -- An action is personal only when its authoritative actor matches the verified caller. Grant-subject is not actor.
      rows_sql:=$src$select x.ord,jsonb_build_object('id',x.id,'label',x.label,'status',x.status,'updatedAt',x.at) item,false late
        from (select extract(epoch from a.created_at) ord,'work-'||a.id id,a.decision label,'recorded' status,a.created_at at
          from lead_routing.audit a where a.agency=$1 and a.actor=auth.uid()::text and a.decision in
          ('inquiry_work_updated','inquiry_completed','followup_scheduled','followup_cleared','assigned','reassigned')
          union all select extract(epoch from h.occurred_at),'access-'||h.id,h.action,h.outcome,h.occurred_at
          from app_private.s11_audit h where h.agency_id=$1 and h.actor_id=auth.uid() and h.target_role::text=$9
          union all select extract(epoch from a.occurred_at),'receipt-'||a.receipt_id,'receipt.posted','recorded',a.occurred_at
          from app_private.s15_posted_requests a where $9='finance_staff' and a.agency=$1 and a.actor=auth.uid()
          union all select extract(epoch from e.event_at),'workflow-'||e.event_id,e.event_label,'recorded',e.event_at
          from app_private.s15_operations_history($9,$1,$8) e) x$src$;
    elsif state is null and rolename='team_leader' then
      if not app_private.s15_table('remote_staff_list') then state:='unavailable';
      elsif viewname='team' then
        rows_sql:=$src$select m.id::numeric ord,jsonb_strip_nulls(jsonb_build_object('id',m.id,'label',left(m.label,120),'status','approved','detail',
          case when $5>0 and $8 ? 'staff.task.view' then app_private.s15_team_workload($1,m.subject) end)) item,false late
          from app_private.s15_team($1,$6,$7) m$src$;
      elsif viewname='applicants' then
        if not app_private.s15_table('interview_list') then state:='unavailable';
        else rows_sql:=$src$select i.id ord,jsonb_build_object('id',i.id::text,'label','আবেদন # '||i.id,'status',
          case lower(btrim(i.result)) when 'sent to hq' then 'referred' when 'passed' then 'medical_fit'
          when 'selected' then 'selected' when 'not selected' then 'not_selected' else 'recorded' end) item,false late
          from public.interview_list i join app_private.s15_team($1,$6,$7) m on m.unique_name and i.staff_ref=m.label
          where app_private.s15_bound($6,'interview_list',i.id::text,m.subject) and lower(btrim(i.result)) in ('sent to hq','passed','selected','not selected')$src$; end if;
      elsif viewname in ('teamTasks','teamReport','teamActivity') and exists(
        select from public.remote_staff_list r where r.status='Approved' and btrim(r.team_leader)=any(aliases)
          and exists(select from public.app_record_ownership o where (o.table_name,o.record_id,o.organization_id)=('remote_staff_list',r.id::text,org)
            and o.verified_at is not null) and not exists(select from app_private.s15_team(agency,org,aliases) m
              where m.id=r.id::text and m.subject is not null)) then state:='unavailable';
      elsif viewname='teamActivity' then
        rows_sql:=$src$select extract(epoch from a.created_at) ord,jsonb_build_object('id','work-'||a.id,'label',a.decision,
          'status','recorded','updatedAt',a.created_at) item,false late
          from lead_routing.audit a join app_private.s15_team($1,$6,$7) m on m.subject::text=a.actor
          join lead_routing.staff s on (s.agency,s.id,s.auth_user_id)=(a.agency,a.staff,m.subject)
          where a.agency=$1 and s.active and not s.suspended and s.membership_verified_until>statement_timestamp()
            and a.decision in ('inquiry_work_updated','inquiry_completed','followup_scheduled','followup_cleared')$src$;
      else
        related_staff:=' from lead_routing.marketplace_work_items w join lead_routing.staff s on (s.agency,s.id)=(w.agency,w.staff)
          join app_private.s15_team($1,$6,$7) m on m.subject=s.auth_user_id
          where w.agency=$1 and s.active and not s.suspended and s.membership_verified_until>statement_timestamp()';
        if viewname='teamReport' then
          execute 'select count(*)'||related_staff||' and w.staff_completed' into n using agency,q,filter_status,off,lim,org,aliases;
        else rows_sql:=$src$select w.id ord,jsonb_build_object('id',w.id::text,'label','টিমের কাজ #'||w.id,'status',case when w.status in ('new','in_progress','waiting_customer','completed') then w.status else 'other' end,
          'assignee',left(m.label,120),'followUpAt',w.followup) item,w.open and w.status<>'completed' and w.followup<statement_timestamp() late$src$||related_staff; end if;
      end if;
    elsif state is null then
      if not app_private.s15_table('passport_list') then state:='unavailable';
      else
        tenant_scope:=' btrim(p.staff)=any($7) and app_private.s15_bound($6,''passport_list'',p.id::text,auth.uid())';
        if viewname in ('receipts','payments','financeReport') and not app_private.s15_table('money_receipts') then state:='unavailable';
        elsif viewname in ('receipts','payments') then
          rows_sql:=$src$select r.id ord,jsonb_strip_nulls(jsonb_build_object('id',r.id::text,'label',case when $10='payments'
            then 'পেমেন্ট #' else 'রসিদ #' end||r.id,'status',app_private.s13_status(r.status),'detail',
            case when r.amount::text ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$' then r.amount::numeric(16,2)::text||' BDT' end,
            'updatedAt',r.created_at)) item,false late from public.money_receipts r join public.passport_list p on p.id=r.passport_id
            where app_private.s15_bound($6,'money_receipts',r.id::text,auth.uid()) and ($10='receipts' or r.status='Approved') and $src$||tenant_scope;
        elsif viewname='financeReport' then
          execute 'select count(*),case when count(*) filter(where r.amount is null or r.amount::text !~ ''^[0-9]{1,13}(\.[0-9]{1,2})?$'')=0
            then coalesce(sum(r.amount),0)::numeric(34,2)::text end from public.money_receipts r join public.passport_list p on p.id=r.passport_id
            where r.status=''Approved'' and app_private.s15_bound($6,''money_receipts'',r.id::text,auth.uid()) and '||tenant_scope
            into n,approved_sum using agency,q,filter_status,off,lim,org,aliases;
          amount_valid:=$amount$p.amount is null or p.paid is null or p.due is null or p.amount::text !~ '^[0-9]{1,13}(\.[0-9]{1,2})?$'
            or p.paid::text !~ '^[0-9]{1,13}(\.[0-9]{1,2})?$' or p.due::text !~ '^[0-9]{1,13}(\.[0-9]{1,2})?$' or p.amount-p.paid<>p.due$amount$;
          execute 'select count(*),case when count(*) filter(where '||amount_valid||
            ')=0 then coalesce(sum(p.due),0)::numeric(34,2)::text end from public.passport_list p where '||tenant_scope
            into report_count,due_sum using agency,q,filter_status,off,lim,org,aliases;
        else
          col:=case viewname when 'visa' then 'visa_status' when 'medical' then 'medical_status' when 'bmet' then 'bmet_status'
            when 'flight' then 'ticket_status' when 'iqama' then 'ksa_status' else 'status' end;
          status_expr:=case viewname when 'documents' then 'case when nullif(btrim(p.passport_scan),'''') is null then ''missing'' else ''recorded'' end'
            when 'finance' then '''assigned'''
            when 'medical' then $v$case upper(btrim(p.medical_status)) when 'IN-PROGRESS' then 'in_progress'
              when 'UNDER REVIEW' then 'under_review' else app_private.s13_status(p.medical_status) end$v$
            when 'flight' then $v$case when lower(btrim(p.status))='flight confirmed' then 'confirmed' when p.flight_date is not null then 'scheduled'
              when upper(btrim(p.ticket_status))='NOT BOOKED' then 'not_booked' when upper(btrim(p.ticket_status))='BOOKING' then 'booking'
              else app_private.s13_status(p.ticket_status) end$v$
            when 'iqama' then $v$case when nullif(btrim(p.iqama_no),'') is not null then 'issued' else app_private.s13_status(p.ksa_status) end$v$
            else format('app_private.s13_status(p.%I)',col) end;
          condition:=case when viewname='flight' then $v$ and (p.flight_date is not null or lower(btrim(p.status))='flight confirmed'
              or coalesce(lower(btrim(p.ticket_status)),'') not in ('','none'))$v$
            when viewname='iqama' then $v$ and (nullif(btrim(p.iqama_no),'') is not null or p.in_work_date is not null or p.in_room_date is not null)$v$
            when viewname in ('visa','medical','bmet') then format(' and nullif(btrim(p.%I),'''') is not null',col) else '' end;
          rows_sql:=format($src$select p.id ord,jsonb_strip_nulls(jsonb_build_object('id',p.id::text,'label','রেকর্ড #'||p.id,
            'status',%s,'canOpen',%s)) item,false late from public.passport_list p where %s %s$src$,
            status_expr,case when viewname='documents' and lim>0 then 'app_private.s15_doc_binding(p.passport_scan) is not null' else 'null::boolean' end,tenant_scope,condition);
        end if;
      end if;
    end if;
    if rows_sql is not null then
      execute 'with matched as not materialized (select ord,item,late from ('||rows_sql||') r where
        ($2='''' or item->>''id''=$2 or position(lower($2) in lower(item->>''label''))>0)
        and ($3='''' or $3=item->>''status'' or ($3=''overdue'' and late))),
        page as (select * from matched order by ord desc,item->>''id'' limit $5 offset $4)
        select (select count(*) from matched),coalesce(jsonb_agg(item order by ord desc,item->>''id''),''[]''::jsonb),
        (select count(*) from matched where late),(select count(*) from matched where item->>''status''=''missing'') from page'
        into n,items,overdue,missing using agency,q,filter_status,off,lim,org,aliases,keys,rolename,viewname;
    end if;
  exception when undefined_table or undefined_column or undefined_function or invalid_schema_name then
    state:='unavailable'; n:=null; items:='[]'; report_count:=null; approved_sum:=null; due_sum:=null;
  end; end if;
  state:=coalesce(state,case when n=0 then 'empty' else 'available' end);
  metrics:=jsonb_build_array(app_private.s13_metric(viewname,label,to_jsonb(n),state));
  if viewname in ('tasks','teamTasks','documents') then
    if viewname='documents' then overdue:=missing; end if;
    metrics:=metrics||jsonb_build_array(app_private.s13_metric(case viewname when 'tasks' then 'overdue' when 'teamTasks' then 'teamOverdue' else 'missingDocuments' end,
      case viewname when 'documents' then 'অনুপস্থিত পাসপোর্ট স্ক্যান' else 'সময় পেরোনো ফলো-আপ' end,to_jsonb(overdue),
      case when overdue=0 then 'empty' else state end));
  elsif viewname='financeReport' then
    metrics:=metrics||jsonb_build_array(app_private.s13_metric('approvedAmount','নথিভুক্ত অনুমোদিত অর্থ',to_jsonb(approved_sum),
      case when state='denied' then 'denied' when approved_sum is null then 'unavailable' when n=0 then 'empty' else 'available' end,'BDT'),
      app_private.s13_metric('outstandingDue','যাচাইকৃত বকেয়া',to_jsonb(due_sum),case when state='denied' then 'denied'
      when due_sum is null then 'unavailable' when report_count=0 then 'empty' else 'available' end,'BDT'));
    if n=0 and coalesce(report_count,0)>0 then state:='available'; end if;
  end if;
  return jsonb_build_object('role',rolename,'agencyId',agency,'section',viewname,'asOf',statement_timestamp(),'state',state,
    'total',n,'rows',items,'metrics',metrics,'hasMore',lim>0 and viewname not in ('teamReport','financeReport') and coalesce(n>off+lim,false));
end $$;

create function public.s15_staff_workspace(p_role text,p_agency text,p_section text,p_query text,p_status text,p_offset int,p_limit int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare keys jsonb:=app_private.s15_keys(p_role,p_agency); section_name text; metrics jsonb:='[]'; result jsonb;
begin
  if p_section is null or p_query is null or length(p_query)>80 or p_status is null or length(p_status)>40 or p_offset is null
    or p_offset not between 0 and 100000 or p_limit is null or p_limit not between 1 and 50 then
    raise exception using errcode='22023',message='INVALID_PAGE'; end if;
  if p_section='overview' then
    for section_name in select s.section from app_private.s15_sections(p_role) s loop
      result:=app_private.s15_page(p_role,p_agency,section_name,'','',0,0,keys); metrics:=metrics||(result->'metrics');
    end loop;
    return jsonb_build_object('role',p_role,'agencyId',p_agency,'section','overview','asOf',statement_timestamp(),'state','available',
      'total',null,'rows','[]'::jsonb,'metrics',metrics,'hasMore',false);
  end if;
  result:=app_private.s15_page(p_role,p_agency,p_section,btrim(p_query),btrim(p_status),p_offset,p_limit,keys);
  if result->>'state'='denied' then raise insufficient_privilege; end if;
  return result;
end $$;

create function app_private.s15_lock(rolename text,agency text,required text[]) returns void
language plpgsql volatile security invoker set search_path='' as $$
declare actor uuid:=app_private.s11_actor(); keys jsonb:=app_private.s15_keys(rolename,agency);
begin
  if not (keys ?& required) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,611));
  perform 1 from app_private.s11_role_grants r where r.user_id=actor and r.role::text=rolename for share;
  perform 1 from app_private.s11_agency_grants g where g.user_id=actor and g.role::text=rolename and g.agency_id=agency for share;
  perform app_private.s12_lock_agency(agency);
  perform 1 from auth.users u where u.id=actor for share;
  perform 1 from auth.sessions s where s.user_id=actor and s.id::text=auth.jwt()->>'session_id' for share;
  perform 1 from lead_routing.staff s where s.agency=$2 and s.auth_user_id=actor for share;
  if not (app_private.s15_keys(rolename,agency) ?& required) then raise insufficient_privilege; end if;
end $$;
create function app_private.s15_task_change(rolename text,agency text,task bigint,desired_status text,due timestamptz,
  expected text,version_no bigint,confirmed boolean,change_date boolean) returns jsonb
language plpgsql volatile security invoker set search_path='' as $$
declare work record; actor uuid:=app_private.s11_actor(); result jsonb;
begin
  perform app_private.s15_lock(rolename,agency,array['staff.task.view','staff.task.edit']);
  if confirmed is not true or task is null or task<=0 or expected is null or expected !~ '^[0-9a-f]{64}$'
    or version_no is null or version_no<1 or (not change_date and (desired_status is null or desired_status not in ('new','in_progress','waiting_customer','completed')))
    or (change_date and due is not null and (not isfinite(due) or due<=statement_timestamp())) then
    raise exception 'INVALID_TASK_CHANGE' using errcode='22023'; end if;
  perform 1 from lead_routing.conversation c where c.agency=$2 and c.id=task
    and lead_routing.marketplace_work_visible($2,'staff',task) for update;
  if not found or lead_routing.marketplace_work_visible($2,'staff',task) is not true then raise insufficient_privilege; end if;
  select w.status,w.note,w.followup into strict work from lead_routing.marketplace_work_items w join lead_routing.staff s on (s.agency,s.id)=(w.agency,w.staff)
    where w.agency=$2 and w.id=task and w.open and s.active and not s.suspended and s.auth_user_id=actor and s.membership_verified_until>statement_timestamp();
  if change_date and due is not null and work.status='completed' then raise exception 'COMPLETED_TASK' using errcode='55000'; end if;
  result:=public.app_marketplace_save_work(agency,task,case when change_date then work.status else desired_status end,
    case when change_date then due else work.followup end,work.note,expected,version_no);
  if change_date then
    if (result->>'followup')::timestamptz is distinct from due then raise exception 'FOLLOWUP_NOT_CONFIRMED' using errcode='55000'; end if;
    return jsonb_build_object('ok',true,'role',rolename,'agencyId',agency,'id',task::text,'due',due);
  end if;
  if result->>'status' is distinct from desired_status then raise exception 'STATUS_NOT_CONFIRMED' using errcode='55000'; end if;
  return jsonb_build_object('ok',true,'role',rolename,'agencyId',agency,'id',task::text,'status',desired_status);
exception when no_data_found or too_many_rows then raise insufficient_privilege;
end $$;
create function public.s15_staff_task_status(p_role text,p_agency text,p_id bigint,p_status text,p_expected text,p_version bigint,p_confirmed boolean)
returns jsonb language sql volatile security definer set search_path='' as $$
 select app_private.s15_task_change($1,$2,$3,$4,null,$5,$6,$7,false)
$$;
create function public.s15_staff_task_followup(p_role text,p_agency text,p_id bigint,p_due timestamptz,p_expected text,p_version bigint,p_confirmed boolean)
returns jsonb language sql volatile security definer set search_path='' as $$
 select app_private.s15_task_change($1,$2,$3,null,$4,$5,$6,$7,true)
$$;

-- Extra immutable receipt metadata binds the staff's reviewed version to the canonical
-- writer's native request UUID. Accounting, balance updates and vouchers remain in its ledger.
create table app_private.s15_posted_requests(
  org uuid not null references public.app_organizations(id),request_id uuid not null,actor uuid not null references auth.users(id),
  agency text not null references lead_routing.agency(id),receipt_id bigint not null check(receipt_id>0),
  fingerprint text not null check(fingerprint~'^[0-9a-f]{64}$'),occurred_at timestamptz not null default clock_timestamp(),
  primary key(org,request_id),unique(org,receipt_id)
);
alter table app_private.s15_posted_requests enable row level security;
revoke all on app_private.s15_posted_requests from public,anon,authenticated,service_role;
create index s15_receipt_actor on app_private.s15_posted_requests(actor,agency,occurred_at desc);
create trigger s15_posting_history before update or delete or truncate on app_private.s15_posted_requests
  for each statement execute function app_private.s11_protect_audit();

create function app_private.s15_post_keys() returns text[] language sql immutable set search_path='' as $$
 select array['finance.receipt.create','finance.payment.verify','finance.payment.approve']
$$;
create function app_private.s15_collector(agency text) returns uuid
language plpgsql stable security invoker set search_path='' as $$
declare native jsonb; org uuid:=app_private.s15_org(agency);
begin
  if org is null or not app_private.s15_table('passport_list') or not app_private.s15_table('app_record_ownership')
    or app_private.s15_staff_aliases(agency) is null or not exists(select from pg_catalog.pg_proc p
      where p.oid=to_regprocedure('public.app_receipt_accounts_create(uuid,uuid,jsonb)') and p.prosecdef
        and encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')='46a29af8cb15bbea7c7ef7aa2fa332f876f56b58b9e0378894ceefd2cafaf862') then return null; end if;
  native:=receipt_accounts_private.actor();
  if native->>'organization_id' is distinct from org::text or coalesce(native->>'role','') not in ('HR','Admin')
    or not exists(select from public.app_memberships m where m.user_id=auth.uid() and m.organization_id=org and m.active
      and m.legacy_id::text=native->>'id' and m.legacy_table='staff_list' and m.verified_at is not null)
    or not exists(select from receipt_accounts_private.config c where c.organization_id=org and c.company='alislah' and c.enabled) then return null; end if;
  return org;
exception when insufficient_privilege or undefined_function or invalid_schema_name or undefined_table or undefined_column then return null;
end $$;
create function app_private.s15_receipt_version(org uuid,passport bigint,billed numeric,paid numeric,due numeric,assignment text,updated text) returns text
language sql immutable set search_path='' as $$
 select encode(sha256(convert_to(jsonb_build_array($1,$2,$3,$4,$5,$6,$7)::text,'UTF8')),'hex')
$$;
create function public.s15_staff_receipt_options(p_role text,p_agency text,p_query text,p_offset int,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare keys jsonb:=app_private.s15_keys(p_role,p_agency); org uuid; options jsonb:='[]'; accounts jsonb:='[]'; n bigint:=0;
begin
  if p_role<>'finance_staff' or not (keys ?& app_private.s15_post_keys()) then raise insufficient_privilege; end if;
  if p_query is null or length(p_query)>80 or p_offset is null or p_offset not between 0 and 100000 or p_limit is null or p_limit not between 1 and 50 then
    raise exception 'INVALID_PAGE' using errcode='22023'; end if;
  org:=app_private.s15_collector(p_agency);
  if org is not null then begin
    select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'label',left(coalesce(nullif(btrim(x.account_name),''),'Cash'),100)) order by x.id),'[]')
      into accounts from receipt_accounts_private.accounts x where x.organization_id=org and x.company='alislah' and x.active and x.kind='CASH';
    with eligible as (select p.id,p.due,app_private.s15_receipt_version(org,p.id,p.amount,p.paid,p.due,p.staff,p.xmin::text) revision
      from public.passport_list p where btrim(p.staff)=any(app_private.s15_staff_aliases(p_agency))
        and exists(select from public.app_record_ownership o where o.table_name='passport_list' and o.record_id=p.id::text
          and o.organization_id=org and o.verified_at is not null and o.assigned_user_id=auth.uid())
        and app_private.s15_bound(org,'passport_list',p.id::text,auth.uid()) and p.referred_by is null and p.country is not null
        and p.amount::text ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$' and p.paid::text ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$'
        and p.due::text ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$' and p.amount=p.due+p.paid and p.due>0.01
        and (btrim(p_query)='' or p.id::text=btrim(p_query))),
    page as (select * from eligible order by id desc limit p_limit offset p_offset)
    select (select count(*) from eligible),coalesce(jsonb_agg(jsonb_build_object('id',x.id::text,'label','রেকর্ড #'||x.id,'due',x.due::numeric(16,2)::text,
      'revision',x.revision) order by x.id desc),'[]') into n,options from page x;
  exception when undefined_column or undefined_table then org:=null;options:='[]';accounts:='[]';n:=0;
  end; end if;
  return jsonb_build_object('role',p_role,'agencyId',p_agency,'available',org is not null,'passports',options,'accounts',accounts,'hasMore',n>p_offset+p_limit);
end $$;

create function public.s15_staff_receipt_create(p_role text,p_agency text,p_passport bigint,p_account uuid,p_request uuid,
  p_amount text,p_expected text,p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='5s' as $$
<<posting>>
declare org uuid; actor uuid:=app_private.s11_actor(); raw record; fp text; previous app_private.s15_posted_requests;
  original jsonb; posted_id bigint; amount numeric; observed text;
begin
  if p_role is distinct from 'finance_staff' then raise insufficient_privilege; end if;
  perform app_private.s15_lock(p_role,p_agency,app_private.s15_post_keys());
  if p_confirmed is not true or p_passport is null or p_passport<1 or p_account is null or p_request is null or p_amount is null
    or p_amount !~ '^(0|[1-9][0-9]{0,10})(\.[0-9]{1,2})?$' or p_expected is null or p_expected !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_RECEIPT_REQUEST' using errcode='22023'; end if;
  amount:=p_amount::numeric(14,2);
  if amount<=0 or amount>10000000000 then raise exception 'INVALID_AMOUNT' using errcode='22023'; end if;
  org:=app_private.s15_collector(p_agency);
  if org is null then raise exception 'VERIFIED_COLLECTOR_UNAVAILABLE' using errcode='55000'; end if;

  -- Match the native writer's per-organization order. Lock the explicit subject mapping
  -- as well as the named staff row: a name alone cannot authorize cash collection.
  perform pg_advisory_xact_lock(hashtextextended(org::text,0));
  perform 1 from public.app_organizations o where o.id=org and o.active for share;
  perform 1 from public.app_memberships m join public.staff_list s on s.id::text=m.legacy_id::text
    where m.user_id=actor and m.organization_id=org and m.active and m.legacy_table='staff_list' for share of m,s;
  perform 1 from public.app_record_ownership o where o.table_name='passport_list' and o.record_id=p_passport::text
    and o.organization_id=org and o.verified_at is not null and o.assigned_user_id=actor for share;
  if not found then raise insufficient_privilege; end if;
  if app_private.s15_collector(p_agency) is distinct from org then raise insufficient_privilege; end if;
  select p.id,p.staff,p.amount,p.paid,p.due,p.referred_by,p.country,p.xmin::text stamp into strict raw from public.passport_list p
    where p.id=p_passport and btrim(p.staff)=any(app_private.s15_staff_aliases(p_agency)) and app_private.s15_bound(org,'passport_list',p.id::text,auth.uid()) for update;
  perform 1 from receipt_accounts_private.accounts a where a.organization_id=org and a.company='alislah' and a.id=p_account and a.kind='CASH' and a.active for share;
  if not found then raise insufficient_privilege; end if;
  fp:=encode(sha256(convert_to(jsonb_build_array(actor,p_role,p_agency,p_passport,p_account,amount,p_expected)::text,'UTF8')),'hex');
  select * into previous from app_private.s15_posted_requests h where h.org=posting.org and h.request_id=p_request;
  if previous.request_id is not null then
    if (previous.actor,previous.fingerprint) is distinct from (actor,fp) then raise exception 'RECEIPT_REQUEST_CONFLICT' using errcode='40001'; end if;
    posted_id:=previous.receipt_id;
  else
    observed:=app_private.s15_receipt_version(org,raw.id,raw.amount,raw.paid,raw.due,raw.staff,raw.stamp);
    if p_expected<>observed then raise exception 'STALE_PASSPORT_BALANCE' using errcode='40001'; end if;
    -- Partial cash Visa Payment excludes commission unlock and payments affecting another person's referral balance.
    if raw.referred_by is not null or raw.country is null or raw.due is null or amount>=raw.due or
      raw.amount-raw.paid is distinct from raw.due then raise exception 'PAYMENT_REQUIRES_REVIEW' using errcode='55000'; end if;
    if exists(select from receipt_accounts_private.receipt_create_requests r where r.organization_id=org and r.request_id=p_request) then
      raise exception 'REQUEST_ALREADY_USED' using errcode='40001'; end if;
    original:=public.app_receipt_accounts_create(p_account,p_request,jsonb_build_object('passportId',p_passport,'gross',amount,
      'charge',0,'purpose','Visa Payment','reference','','note','','attachment',null,'date',(statement_timestamp() at time zone 'Asia/Dhaka')::date));
    if original->>'posted' is distinct from 'true' or original->>'status' is distinct from 'Approved' or
      original->>'account_id' is distinct from p_account::text or (original->>'amount')::numeric is distinct from amount
      or coalesce(original->>'receipt_id','') !~ '^[1-9][0-9]{0,18}$' then raise exception 'RECEIPT_NOT_CONFIRMED' using errcode='55000'; end if;
    posted_id:=(original->>'receipt_id')::bigint;
    if not exists(select from public.money_receipts r where r.id=posted_id and r.passport_id=p_passport and r.status='Approved' and r.amount=posting.amount
      and app_private.s15_bound(org,'money_receipts',r.id::text,auth.uid())) then raise exception 'RECEIPT_BINDING_UNCONFIRMED' using errcode='55000'; end if;
    insert into app_private.s15_posted_requests(org,request_id,actor,agency,receipt_id,fingerprint) values(org,p_request,actor,p_agency,posted_id,fp);
    perform app_private.s11_record_decision('approval.approved','finance.payment.approve',p_agency,posted_id::text);
  end if;
  return jsonb_build_object('ok',true,'role',p_role,'agencyId',p_agency,'id',posted_id::text,'status','approved','amount',amount::numeric(14,2)::text);
exception when no_data_found or too_many_rows then raise insufficient_privilege;
end $$;

revoke all on function app_private.s15_staff_roles(),
  app_private.s15_keys(text,text),
  app_private.s15_org(text),
  app_private.s15_table(text),
  app_private.s15_staff_aliases(text),
  app_private.s15_bound(uuid,text,text,uuid),
  app_private.s15_team(text,uuid,text[]),
  app_private.s15_doc_name(text),
  app_private.s15_doc_binding(text),
  app_private.s15_sections(text),
  app_private.s15_team_workload(text,uuid),
  app_private.s15_operations_history(text,text,jsonb),
  app_private.s15_page(text,text,text,text,text,int,int,jsonb),
  app_private.s15_lock(text,text,text[]),
  app_private.s15_task_change(text,text,bigint,text,timestamptz,text,bigint,boolean,boolean),
  app_private.s15_post_keys(),
  app_private.s15_collector(text),
  app_private.s15_receipt_version(uuid,bigint,numeric,numeric,numeric,text,text),
  public.s15_staff_context(),
  public.s15_staff_workspace(text,text,text,text,text,int,int),
  public.s15_staff_task_status(text,text,bigint,text,text,bigint,boolean),
  public.s15_staff_task_followup(text,text,bigint,timestamptz,text,bigint,boolean),
  public.s15_staff_document(text,text,bigint),
  public.s15_staff_receipt_options(text,text,text,int,int),
  public.s15_staff_receipt_create(text,text,bigint,uuid,uuid,text,text,boolean)
 from public,anon,authenticated,service_role;
grant execute on function public.s15_staff_context(),
  public.s15_staff_workspace(text,text,text,text,text,int,int),
  public.s15_staff_task_status(text,text,bigint,text,text,bigint,boolean),
  public.s15_staff_task_followup(text,text,bigint,timestamptz,text,bigint,boolean),
  public.s15_staff_document(text,text,bigint),
  public.s15_staff_receipt_options(text,text,text,int,int),
  public.s15_staff_receipt_create(text,text,bigint,uuid,uuid,text,text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;

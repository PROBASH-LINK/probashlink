-- Central only. Optional source attestations begin empty. No agency, role or permission is assigned here.
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;

-- Agency-specific business data may be routed to an independent destination. A local relation
-- of the same name can be an old copy. An operator must verify the active source for each domain.
create table app_private.s13_central_sources (
  agency_id text not null references lead_routing.agency(id) check (agency_id in ('srp','ayman','mahmuda','thawabet')),
  domain text not null check (domain in ('processing','leads','receipts')),
  verified_at timestamptz not null, verified_until timestamptz not null check(verified_until>verified_at),
  evidence_ref text not null check(length(btrim(evidence_ref)) between 1 and 240), primary key(agency_id,domain)
);
alter table app_private.s13_central_sources enable row level security;
revoke all on app_private.s13_central_sources from public,anon,authenticated,service_role;

create function app_private.s13_central_context() returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare context jsonb:=public.s11_access_context(); grants jsonb; n integer; unique_agencies integer;
begin
  if not coalesce(context->'roles' ? 'central_admin',false) then raise insufficient_privilege; end if;
  select coalesce(jsonb_agg(g order by g->>'agencyId'),'[]'),count(*),count(distinct g->>'agencyId') into grants,n,unique_agencies
    from jsonb_array_elements(context->'grants') g where g->>'role'='central_admin';
  if n>3 or unique_agencies<>n then raise insufficient_privilege; end if;
  return jsonb_build_object('userId',context->'userId','grants',grants);
end $$;
create function app_private.s13_permissions(agency text) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare keys jsonb;
begin
  select g->'permissions' into keys from jsonb_array_elements(app_private.s13_central_context()->'grants') g where g->>'agencyId'=agency;
  if keys is null then raise insufficient_privilege; end if;
  return keys;
end $$;
create function public.s13_central_agencies() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare context jsonb:=app_private.s13_central_context(); agencies jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',coalesce(nullif(btrim(p.display_name),''),a.id),
    'permissions',g->'permissions','state',case when s.revision>0 then 'active' else 'inherited' end) order by a.id),'[]') into agencies
    from jsonb_array_elements(context->'grants') g join lead_routing.agency a on a.id=g->>'agencyId'
    left join lead_routing.marketplace_profile p on p.agency=a.id left join app_private.s12_agency_access s on s.agency_id=a.id;
  return jsonb_build_object('userId',context->'userId','asOf',statement_timestamp(),'agencies',agencies);
end $$;

-- No user-supplied schema names. AL ISLAH's management tables belong to the registered Central installation.
create function app_private.s13_business_schema(agency text,domain_name text) returns text
language sql stable security invoker set search_path='' as $$
  select case when auth.jwt()->>'iss'='https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'
    and (select count(*) from lead_routing.master_read_control c join public.app_organizations o on o.id=c.organization_id where o.active)=1 then
    case when agency='alislah' then 'public' when exists(select from app_private.s13_central_sources s
      where s.agency_id=agency and s.domain=domain_name and s.verified_at<=statement_timestamp() and s.verified_until>statement_timestamp())
      then agency end end
$$;
-- Allow operational status codes, never free-text notes, identifiers, or raw document field contents.
create function app_private.s13_status(raw text) returns text language sql immutable security invoker set search_path='' as $$
  select case when raw is null or btrim(raw)='' then 'unknown'
    when lower(btrim(raw))=any(array['new','contacted','interested','will visit office','not interested','converted','closed',
      'active','inactive','pending','processing','in progress','in_progress','submitted','approved','rejected','cancelled','canceled',
      'done','completed','issued','not issued','fit','unfit','scheduled','pending medical','flight confirmed',
      'in room','in work','delivered','departed','received','ready','booked','waiting','paid','unpaid'])
      then replace(lower(btrim(raw)),' ','_') else 'other' end
$$;
create function app_private.s13_metric(k text,label text,v jsonb,state text,unit text default null) returns jsonb
language sql immutable security invoker set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('key',k,'label',label,'state',state,'unit',unit)) || jsonb_build_object('value',v)
$$;
create function app_private.s13_page(agency text,section text,query_text text,status_filter text,page_offset int,page_size int,keys jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' set timezone='UTC' as $$
declare required_key text; label text; result_state text; section_sql text; schema_name text; relation_name text;
  status_col text; extra_filter text; roster_label text; workload text; total bigint; items jsonb; metrics jsonb; amount_text text; overdue bigint; pending bigint;
  due_count bigint; due_amount text; due_state text; unavailable boolean:=false; data_value jsonb; summary_only boolean:=page_size=0; empty_rows jsonb:='[]';
begin
  select m.permission,m.title into required_key,label from (values
    ('staff','staff.view','এজেন্সির রাউটিং কর্মী'),('tasks','staff.task.view','নির্ধারিত ইনকোয়ারি ফলো-আপ'),
    ('leads','lead.view','এজেন্সির লিড'),('inquiries','inquiry.view','এজেন্সিকে দেওয়া ইনকোয়ারি'),
    ('audit','audit.view','এজেন্সির অডিট ঘটনা'),('passport','passport.view','পাসপোর্ট রেকর্ড'),
    ('visa','visa.view','ভিসার অবস্থা নথিভুক্ত'),('medical','medical.view','মেডিকেলের অবস্থা নথিভুক্ত'),
    ('bmet','bmet.view','BMET অবস্থা নথিভুক্ত'),('flight','flight.view','ফ্লাইটের তথ্য নথিভুক্ত'),
    ('iqama','iqama.view','ইকামা ফলো-আপের রেকর্ড'),('finance','finance.receipt.view','মানি রসিদ'),
    ('financeReport','finance.report.view','অনুমোদিত রসিদের মোট'),('documents','document.view','পাসপোর্ট স্ক্যানের অবস্থা'),
    ('interviews',null,'ইন্টারভিউ')) m(k,permission,title) where m.k=section;
  if label is null then raise exception using errcode='22023',message='INVALID_SECTION'; end if;
  if required_key is null then result_state:='unavailable';
  elsif not (keys ? required_key) then result_state:='denied'; end if;
  if result_state is null then begin
    if section='staff' then
      roster_label:='null::text'; workload:='null::text';
      if to_regclass('lead_routing.phase4_staff_roster') is not null then
        roster_label:=$name$(select nullif(btrim(left(r.staff_name,120)),'') from lead_routing.phase4_staff_roster r where (r.agency,r.staff)=(s.agency,s.id))$name$;
      end if;
      if not summary_only and keys ? 'staff.task.view' and to_regclass('lead_routing.marketplace_work_items') is not null then
        workload:=$performance$(select format('নির্ধারিত ফলো-আপ %s · সময় পেরিয়েছে %s · সম্পন্ন ইনকোয়ারি %s',
          count(*) filter(where w.open and w.status<>'completed' and w.followup is not null),
          count(*) filter(where w.open and w.status<>'completed' and w.followup<statement_timestamp()),
          count(*) filter(where w.staff_completed)) from lead_routing.marketplace_work_items w where (w.agency,w.staff)=(s.agency,s.id))$performance$;
      end if;
      section_sql:=format($src$select s.position::bigint ord,jsonb_strip_nulls(jsonb_build_object('id',s.position::text,
        'label',coalesce(%s,'রাউটিং কর্মী #'||s.position),'detail',%s,
        'status',case when s.suspended then 'suspended' when not s.active then 'inactive'
          when s.membership_verified_until is null or s.membership_verified_until<=statement_timestamp() then 'unverified'
          when s.on_leave then 'on_leave' else 'active' end)) item from lead_routing.staff s where s.agency=$1$src$,roster_label,workload);
    elsif section in ('tasks','inquiries') then
      -- All exposed columns belong to the current conversation assignment. Neither messages nor private notes leave the RPC.
      section_sql:=$src$select w.id ord,jsonb_strip_nulls(jsonb_build_object('id',w.id::text,
        'label',case when $7='tasks' then 'ফলো-আপ #' else 'ইনকোয়ারি #' end||w.id,
        'status',w.status,'assignee',case when s.position is not null then 'রাউটিং কর্মী #'||s.position end,
        'detail',case when w.followup is not null then 'ফলো-আপ '||to_char(w.followup at time zone 'Asia/Dhaka','YYYY-MM-DD HH24:MI') end,
        'dueAt',w.followup,'canEdit',case when $7='tasks' then edit.allowed end,
        'version',case when edit.allowed then w.version::text end,'revision',case when edit.allowed then w.revision end)) item
        from lead_routing.marketplace_work_items w left join lead_routing.staff s on (s.agency,s.id)=(w.agency,w.staff)
        cross join lateral (select case when $7='tasks' and $6 and w.open and s.auth_user_id=auth.uid()
          then exists(select from lead_routing.marketplace_write_control where singleton and enabled)
            and lead_routing.marketplace_work_visible($1,'staff',w.id) else false end allowed) edit
        where w.agency=$1 and ($7<>'tasks' or (w.open and w.status<>'completed' and w.followup is not null))$src$;
    elsif section='audit' then
      section_sql:=$src$select x.ord,jsonb_build_object('id',x.id,'label',x.action,'status',x.outcome,'updatedAt',x.at) item from (
        select extract(epoch from h.occurred_at) ord,'grant-'||h.id id,h.action,h.outcome,h.occurred_at at
          from app_private.s11_audit h where h.agency_id=$1
        union all select extract(epoch from h.occurred_at),'agency-'||h.id,case h.state when 'active' then 'agency_access.activated' else 'agency_access.suspended' end,
          'allowed',h.occurred_at from app_private.s12_agency_history h where h.agency_id=$1
        union all select extract(epoch from h.created_at),'work-'||h.id,case when h.decision in
          ('inquiry_work_updated','inquiry_completed','followup_scheduled','followup_cleared','assigned','reassigned') then h.decision else 'routing.activity' end,
          'recorded',h.created_at from lead_routing.audit h where h.agency=$1) x$src$;
    else
      schema_name:=app_private.s13_business_schema(agency,case when section in ('finance','financeReport') then 'receipts'
        when section='leads' then 'leads' else 'processing' end);
      relation_name:=case when section in ('finance','financeReport') then 'money_receipts' when section='leads' then 'leads' else 'passport_list' end;
      if schema_name is null or not exists(select from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
        where n.nspname=schema_name and c.relname=relation_name and c.relkind in ('r','p') and c.relrowsecurity) then unavailable:=true;
      elsif section='financeReport' then
        -- Never expose individual receipts through a report grant. Invalid ledger decimals leave the total unknown.
        execute format($sum$select count(*),case when count(*) filter(where amount is null or amount::text !~ '^-?[0-9]{1,13}(\.[0-9]{1,2})?$')=0
          then coalesce(sum(amount),0)::numeric(34,2)::text end from %I.money_receipts where status='Approved'$sum$,schema_name)
          into total,amount_text;
        unavailable:=amount_text is null;
      elsif section='finance' then
        section_sql:=format($src$select r.id ord,jsonb_build_object('id',r.id::text,'label','রসিদ #'||r.id,
          'status',app_private.s13_status(r.status),'detail',case when r.amount::text ~ '^-?[0-9]{1,13}(\.[0-9]{1,2})?$' then 'রসিদে নথিভুক্ত '||r.amount::numeric(16,2)::text||' BDT' end,
          'updatedAt',r.created_at) item from %I.money_receipts r$src$,schema_name);
      elsif section='leads' then
        section_sql:=format($src$select r.id ord,jsonb_build_object('id',r.id::text,'label','লিড #'||r.id,
          'status',app_private.s13_status(r.status),'updatedAt',r.created_at) item from %I.leads r$src$,schema_name);
      else
        status_col:=case section when 'visa' then 'visa_status' when 'medical' then 'medical_status' when 'bmet' then 'bmet_status'
          when 'flight' then 'ticket_status' when 'iqama' then 'ksa_status' else 'status' end;
        extra_filter:=case when section='flight' then $filter$where r.flight_date is not null or lower(btrim(r.status))='flight confirmed'
            or coalesce(lower(btrim(r.ticket_status)),'') not in ('','pending','none')$filter$
          when section='iqama' then $filter$where nullif(btrim(r.iqama_no),'') is not null or r.in_work_date is not null or r.in_room_date is not null$filter$
          when section in ('visa','medical','bmet','iqama') then format('where nullif(btrim(r.%I),'''') is not null',status_col) else '' end;
        section_sql:=format($src$select r.id ord,jsonb_build_object('id',r.id::text,'label','রেকর্ড #'||r.id,'status',%s) item
          from %I.passport_list r %s$src$,case when section='documents' then
            'case when nullif(btrim(r.passport_scan),'''') is null then ''missing'' else ''recorded'' end'
          when section='flight' then $value$case when lower(btrim(r.status))='flight confirmed' then 'confirmed' when r.flight_date is not null then 'scheduled' else app_private.s13_status(r.ticket_status) end$value$
          when section='iqama' then $value$case when nullif(btrim(r.iqama_no),'') is not null then 'issued' else app_private.s13_status(r.ksa_status) end$value$
          else format('app_private.s13_status(r.%I)',status_col) end,schema_name,extra_filter);
      end if;
    end if;
    if section_sql is not null then
      execute 'with matched as not materialized (select ord,item from ('||section_sql||') source where
        ($2='''' or position(lower($2) in lower(item->>''label''))>0 or item->>''id''=$2) and
        ($3='''' or item->>''status''=$3 or ($7=''tasks'' and $3=''overdue'' and (item->>''dueAt'')::timestamptz<statement_timestamp()))),
        page as (select * from matched order by ord desc,item->>''id'' limit $5 offset $4)
        select (select count(*) from matched),coalesce((select jsonb_agg(item order by ord desc,item->>''id'') from page),''[]''),
          (select count(*) from matched where $7=''tasks'' and (item->>''dueAt'')::timestamptz<statement_timestamp()),
          (select count(*) from matched where $7=''finance'' and item->>''status''=''pending'')'
        into total,items,overdue,pending using agency,query_text,status_filter,page_offset,page_size,(not summary_only and keys ? 'staff.task.edit'),section;
    end if;
  exception when undefined_table or undefined_column or undefined_function or invalid_schema_name or insufficient_privilege then
    unavailable:=true;
  end;
    result_state:=case when unavailable then 'unavailable' when total=0 then 'empty' else 'available' end;
  end if;
  if result_state in ('unavailable','denied') then total:=null;items:=empty_rows;
  else data_value:=case when section='financeReport' then to_jsonb(amount_text) else to_jsonb(total) end; end if;
  metrics:=jsonb_build_array(app_private.s13_metric(section,label,data_value,result_state,case when section='financeReport' then 'BDT' end));
  if section in ('tasks','finance') then
    metrics:=metrics||jsonb_build_array(app_private.s13_metric(case when section='tasks' then 'overdue' else 'pending' end,
      case when section='tasks' then 'সময় পেরোনো ফলো-আপ' else 'অনুমোদনের অপেক্ষায় রসিদ' end,
      case when result_state in ('available','empty') then to_jsonb(case section when 'tasks' then overdue else pending end) end,
      case when result_state in ('available','empty') and coalesce(case section when 'tasks' then overdue else pending end,0)=0 then 'empty' else result_state end));
  end if;
  if section='financeReport' then
    due_state:=case when not (keys ? 'finance.report.view') then 'denied' else 'unavailable' end;
    if due_state<>'denied' and app_private.s13_business_schema(agency,'receipts') is not null then begin
      schema_name:=app_private.s13_business_schema(agency,'processing');
      if exists(select from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
        where n.nspname=schema_name and c.relname='passport_list' and c.relkind in ('r','p') and c.relrowsecurity) then
        execute format($sum$select count(*),case when count(*) filter(where amount is null or paid is null or due is null
          or amount::text !~ '^-?[0-9]{1,13}(\.[0-9]{1,2})?$' or paid::text !~ '^-?[0-9]{1,13}(\.[0-9]{1,2})?$'
          or due::text !~ '^-?[0-9]{1,13}(\.[0-9]{1,2})?$' or amount-paid<>due) = 0
          then coalesce(sum(greatest(due,0)),0)::numeric(34,2)::text end from %I.passport_list$sum$,schema_name) into due_count,due_amount;
        if due_amount is not null then due_state:=case when due_count=0 then 'empty' else 'available' end; end if;
      end if;
    exception when undefined_table or undefined_column or insufficient_privilege or invalid_schema_name then due_state:='unavailable'; end; end if;
    metrics:=metrics||jsonb_build_array(app_private.s13_metric('outstandingDue','যাচাইকৃত বকেয়া',to_jsonb(due_amount),due_state,'BDT'));
    if (result_state='empty' and due_state<>'empty') or (result_state='unavailable' and due_state in ('available','empty')) then
      result_state:='available'; -- Each metric retains its own evidence state for partial reports.
    end if;
  end if;
  return jsonb_build_object('agencyId',agency,'section',section,'asOf',statement_timestamp(),'state',result_state,'total',total,
    'rows',coalesce(items,empty_rows),'metrics',metrics,'hasMore',not summary_only and section<>'financeReport' and coalesce(total>page_offset+page_size,false));
end $$;

create function public.s13_central_section(p_agency text,p_section text,p_query text,p_status text,p_offset int,p_limit int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare keys jsonb:=app_private.s13_permissions(p_agency); part text; data jsonb; metrics jsonb:='[]';
begin
  if p_query is null or length(p_query)>80 or p_status is null or length(p_status)>40 or p_offset is null
    or p_offset not between 0 and 100000 or p_limit is null or p_limit not between 1 and 50 or p_section is null then
    raise exception using errcode='22023',message='INVALID_PAGE'; end if;
  if p_section='overview' then
    foreach part in array array['staff','tasks','leads','inquiries','passport','visa','medical','bmet','flight','iqama','documents','interviews','finance','financeReport','audit'] loop
      data:=app_private.s13_page(p_agency,part,'','',0,0,keys); metrics:=metrics||(data->'metrics');
    end loop;
    return jsonb_build_object('agencyId',p_agency,'section',p_section,'asOf',statement_timestamp(),'state','available',
      'total',null,'rows','[]'::jsonb,'metrics',metrics,'hasMore',false);
  end if;
  data:=app_private.s13_page(p_agency,p_section,btrim(p_query),btrim(p_status),p_offset,p_limit,keys);
  if data->>'state'='denied' then raise insufficient_privilege; end if;
  return data;
end $$;

-- This is a status-only adapter to the existing assigned-work mutation; never accept a replacement owner, note or date.
create function public.s13_central_task_status(p_agency text,p_id bigint,p_status text,p_expected text,p_version bigint,p_confirmed boolean)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare current_actor uuid:=app_private.s11_actor(); keys jsonb; work record;
begin
  if current_actor is null then raise exception using errcode='28000',message='AUTH_REQUIRED'; end if;
  keys:=app_private.s13_permissions(p_agency);
  if not (keys ?& array['staff.task.view','staff.task.edit']) then raise insufficient_privilege; end if;
  if p_confirmed is not true or p_id is null or p_id<=0 or p_version is null or p_version<1
    or p_status is null or p_status not in ('new','in_progress','waiting_customer','completed')
    or p_expected is null or p_expected !~ '^[0-9a-f]{64}$' then raise exception using errcode='22023',message='INVALID_TASK_CHANGE'; end if;
  perform pg_advisory_xact_lock(hashtextextended(current_actor::text,611));
  perform 1 from app_private.s11_role_grants where user_id=current_actor and role='central_admin' for share;
  perform 1 from app_private.s11_agency_grants where user_id=current_actor and role='central_admin' and agency_id=p_agency for share;
  perform app_private.s12_lock_agency(p_agency);
  keys:=app_private.s13_permissions(p_agency);
  if not (keys ?& array['staff.task.view','staff.task.edit']) then raise insufficient_privilege; end if;
  perform 1 from lead_routing.conversation c where c.id=p_id and c.agency=p_agency
    and lead_routing.marketplace_work_visible(p_agency,'staff',p_id) for update;
  if not found or lead_routing.marketplace_work_visible(p_agency,'staff',p_id) is not true then raise insufficient_privilege; end if;
  select w.note,w.followup,w.status,w.version into work from lead_routing.marketplace_work_items w
    join lead_routing.staff s on s.agency=w.agency and s.id=w.staff and s.auth_user_id=current_actor
    where w.agency=p_agency and w.id=p_id and w.open;
  if not found or (work.followup is null and not (work.status='completed' and p_status='completed' and exists(
      select from lead_routing.audit h where h.agency=p_agency and h.conversation=p_id and h.version=p_version
        and h.decision='followup_cleared' and h.actor=current_actor::text))) then raise insufficient_privilege; end if;
  perform public.app_marketplace_save_work(p_agency,p_id,p_status,work.followup,work.note,p_expected,p_version);
  return jsonb_build_object('ok',true,'agencyId',p_agency,'id',p_id::text,'status',p_status);
end $$;

revoke all on function app_private.s13_central_context(),app_private.s13_permissions(text),app_private.s13_business_schema(text,text),
  app_private.s13_status(text),app_private.s13_metric(text,text,jsonb,text,text),app_private.s13_page(text,text,text,text,int,int,jsonb),
  public.s13_central_agencies(),public.s13_central_section(text,text,text,text,int,int),public.s13_central_task_status(text,bigint,text,text,bigint,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.s13_central_agencies(),public.s13_central_section(text,text,text,text,int,int),
  public.s13_central_task_status(text,bigint,text,text,bigint,boolean) to authenticated;
notify pgrst,'reload schema';
commit;

-- Read-only native source proofs. Only the reviewed workflow functions can invoke these helpers.
begin;
set local lock_timeout='5s';

create function app_private.s18_source_permission(kind text) returns text language sql immutable set search_path='' as $$
 select case kind when 'inquiry' then 'inquiry.view' when 'lead' then 'lead.view' when 'passport' then 'passport.view'
   when 'medical' then 'medical.view' when 'visa' then 'visa.view' when 'bmet' then 'bmet.view' when 'flight' then 'flight.view'
   when 'iqama' then 'iqama.view' when 'document' then 'document.view' when 'interview' then 'passport.view'
   when 'finance' then 'finance.receipt.create' when 'receipt' then 'finance.receipt.view' end
$$;

-- Native AL management identity for a nominated subject. This never replaces or rewrites auth.uid().
create function app_private.s18_owner_aliases(org uuid,subject uuid) returns text[] language sql stable set search_path='' as $$
 select array(select distinct btrim(n.value) from unnest(array[s.name,s.username]) n(value)
   where nullif(btrim(n.value),'') is not null and not exists(select from public.staff_list x where x.id<>s.id
     and lower(btrim(n.value)) in (lower(btrim(x.name)),lower(btrim(x.username)))))
 from public.app_memberships m join public.staff_list s on s.id::text=m.legacy_id::text
 where m.organization_id=org and m.user_id=subject and m.active and m.verified_at is not null
   and m.portal='management' and m.legacy_table='staff_list' and 'portal.management'=any(m.permissions)
   and (select count(*) from public.app_memberships x where x.organization_id=org and x.user_id=subject and x.active)=1
   and (select count(*) from public.app_memberships x where x.organization_id=org and x.active
     and x.legacy_table='staff_list' and x.legacy_id::text=m.legacy_id::text)=1
   and not exists(select from app_private.employee_deletions d where d.company='alislah' and d.staff_id=s.id)
   and not exists(select from app_private.employee_transfers t where t.company='alislah' and t.staff_id=s.id)
$$;
-- A historical checker is revalidated while another user signs the command. Resolve only
-- an existing verifier/approver, against the original AL collector's reviewed identity predicates.
-- A new checking action still requires the actual subject's signed native collector call.
create function app_private.s18_native_checker(org uuid,subject uuid,locked boolean) returns boolean
language plpgsql volatile set search_path='' as $$
begin
 if not exists(select from pg_proc p where p.oid=to_regprocedure('app_private.workspace_actor()') and p.prosecdef
     and encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')='524b769e942bc61b59c03d283b306fc7c56d472ea5bbea329cb4680b11f00cbb')
   or not exists(select from pg_proc p where p.oid=to_regprocedure('receipt_accounts_private.actor(boolean)') and p.prosecdef
     and encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')='e4e57d6cdccc18e9d384590991e363c1d6ae073dc51bc4b044bbb45ebfc54f49')
   or not exists(select from pg_proc p where p.oid=to_regprocedure('public.app_receipt_accounts_create(uuid,uuid,jsonb)') and p.prosecdef
     and encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')='46a29af8cb15bbea7c7ef7aa2fa332f876f56b58b9e0378894ceefd2cafaf862') then return false;end if;
 if locked then
   perform from receipt_accounts_private.config c where c.organization_id=$1 and c.company='alislah' for share;
   perform from app_private.legacy_workspace_scope c where c.organization_id=$1 for share;
   perform from public.app_memberships m join public.staff_list s on s.id::text=m.legacy_id::text
    where m.organization_id=$1 and m.user_id=$2 for share of m,s;
 end if;
 return coalesce(cardinality(app_private.s18_owner_aliases($1,$2))>0,false)
   and exists(select from public.app_memberships m join public.staff_list s on s.id::text=m.legacy_id::text
     join public.app_organizations o on o.id=m.organization_id join app_private.legacy_workspace_scope ws on ws.organization_id=o.id
     join receipt_accounts_private.config c on c.organization_id=o.id and c.company='alislah' and c.enabled
     where m.organization_id=$1 and m.user_id=$2 and o.active and m.active and m.verified_at is not null and m.portal='management'
       and m.legacy_table='staff_list' and 'portal.management'=any(m.permissions) and s.role in ('Admin','HR') and nullif(btrim(s.username),'') is not null);
exception when undefined_function or undefined_table or undefined_column or invalid_schema_name then return false;
end $$;
create function app_private.s18_source(p_role text,p_agency text,p_kind text,p_id text,p_subject uuid,p_lock boolean default false)
returns jsonb language plpgsql volatile security invoker set search_path='' set timezone='UTC' as $$
declare keys text[]; native_id bigint; organization uuid; source_table text; raw jsonb; parent jsonb; row_stamp text; parent_stamp text;
  binding_stamp text; actor_owns boolean; assigned uuid; aliases text[]; state text; complete boolean:=false;
  material jsonb; object_name text; object_version text; c record; w record; receipt_owner uuid; parent_binding text; source_key text:=app_private.s18_source_permission(p_kind);
  admin boolean:=p_role in ('master_admin','central_admin','agency_admin');
begin
 if auth.uid() is null or p_subject is null or source_key is null or p_agency is null or p_id!~'^[1-9][0-9]{0,17}$' then return null;end if;
 native_id:=p_id::bigint;keys:=app_private.s18_effective(p_role,p_agency,p_subject);
 if keys is null or not (p_role='master_admin' or source_key=any(keys)
   or p_kind='finance' and (keys && array['finance.payment.verify','finance.payment.approve','finance.payment.reject'])) then return null;end if;
 if p_kind='interview' and p_role<>'master_admin' and not ('report.view'=any(keys)) then return null;end if;
 if p_kind='inquiry' then
   if p_lock then
     perform 1 from lead_routing.agency a where a.id=p_agency for share;
     perform 1 from lead_routing.staff s join lead_routing.conversation cv on (s.id,s.agency)=(cv.staff,cv.agency)
       where cv.id=native_id and cv.agency=p_agency for share of s;
     perform 1 from lead_routing.conversation t where t.id=native_id and t.agency=p_agency for share;
     perform 1 from lead_routing.marketplace_inquiry_work t where t.conversation=native_id and t.agency=p_agency for share;
     perform 1 from lead_routing.marketplace_followup t where t.conversation=native_id and t.agency=p_agency for share;
   end if;
   select t.id,t.agency,t.staff,t.version,t.closed_at into strict c from lead_routing.conversation t where t.id=native_id and t.agency=p_agency;
   select s.auth_user_id into strict assigned from lead_routing.staff s where (s.agency,s.id)=(c.agency,c.staff)
     and s.active and not s.suspended and s.membership_verified_until>statement_timestamp() and s.auth_user_id is not null;
   if not admin then
     if p_subject=assigned then
       if p_subject=auth.uid() then
         if not lead_routing.marketplace_work_visible(p_agency,'staff',native_id) then return null;end if;
       elsif not exists(select from lead_routing.agency a join lead_routing.staff s on s.agency=a.id
         where a.id=p_agency and a.approved and a.connection_verified_until>statement_timestamp()
           and s.id=c.staff and s.staff_role='Staff' and s.lead_permission
           and lead_routing.marketplace_member_role(p_agency,c.staff,p_subject)='staff') then return null;end if;
     elsif not (p_role='team_leader' and keys @> array['staff.view','staff.task.assign'] and p_subject=auth.uid() and assigned=any(coalesce(app_private.s17_team_subjects(p_agency),'{}'))) then return null;end if;
   end if;
   select t.status,t.revision,t.open,t.followup into strict w from lead_routing.marketplace_work_items t
     where t.id=native_id and (t.agency,t.staff,t.version)=(c.agency,c.staff,c.version);
   state:=case when not w.open then 'closed' when w.status in ('new','in_progress','waiting_customer','completed') then w.status else 'unknown' end;
   complete:=state in ('closed','completed');material:=jsonb_build_array(c.version,c.staff,w.revision,w.open,extract(epoch from w.followup),assigned);
 else
   organization:=app_private.s15_org(p_agency); if organization is null or not app_private.s15_table('app_record_ownership') then return null;end if;
   source_table:=case p_kind when 'lead' then 'leads' when 'interview' then 'interview_list' when 'receipt' then 'money_receipts' else 'passport_list' end;
   if not app_private.s15_table(source_table) then return null;end if;
   if p_lock then perform 1 from public.app_record_ownership o where o.table_name=source_table and o.record_id=p_id and o.organization_id=organization for share;end if;
   select o.assigned_user_id,o.xmin::text into strict assigned,binding_stamp from public.app_record_ownership o
     where o.table_name=source_table and o.record_id=p_id and o.organization_id=organization and o.verified_at is not null;
   if assigned is null or not app_private.s15_bound(organization,source_table,p_id,assigned) then return null;end if;
   if p_lock then
     perform from public.app_organizations ao where ao.id=organization and ao.active for share;
     if not found then return null;end if;
     perform from public.app_memberships m where m.organization_id=organization and m.user_id=assigned for share;
   end if;
   actor_owns:=p_subject=assigned;
   if not admin and not actor_owns then
     -- Designated finance reviewers see only the terms of a pre-existing agency request and its safe source state.
     -- Reviewer status never grants applicant access through other business endpoints.
     if p_kind='finance' and p_role='finance_staff' and keys && array['finance.payment.verify','finance.payment.approve','finance.payment.reject'] then
       if not ('workflow.approve'=any(keys)) or not exists(select from app_private.s18_tasks t
         where t.agency=p_agency and t.module='finance' and t.record_id=p_id and t.creator<>p_subject
         and ((p_subject=auth.uid() and t.status in ('awaiting_approval','verified')) or p_subject in (t.verified_by,t.decided_by))) then return null;end if;
       if p_subject=auth.uid() then
         if app_private.s15_collector(p_agency) is distinct from organization then return null;end if;
       elsif not app_private.s18_native_checker(organization,p_subject,p_lock) then return null;end if;
     elsif p_role<>'team_leader' or not (keys @> array['staff.view','staff.task.assign']) or p_subject<>auth.uid() or not (assigned=any(coalesce(app_private.s17_team_subjects(p_agency),'{}'))) then return null;end if;
   end if;
   execute format('select to_jsonb(r),r.xmin::text from public.%I r where r.id=$1%s',source_table,case when p_lock then ' for share' else '' end)
     into strict raw,row_stamp using native_id;
   aliases:=app_private.s18_owner_aliases(organization,assigned);
   if p_kind='receipt' then
     if coalesce(raw->>'passport_id','')!~'^[1-9][0-9]{0,17}$' then return null;end if;
     if p_lock then perform from public.app_record_ownership o where o.organization_id=organization and o.table_name='passport_list'
       and o.record_id=raw->>'passport_id' for share;end if;
     select o.assigned_user_id,o.xmin::text into strict receipt_owner,parent_binding from public.app_record_ownership o
       where o.organization_id=organization and o.table_name='passport_list' and o.record_id=raw->>'passport_id' and o.verified_at is not null;
     if assigned is distinct from receipt_owner or not app_private.s15_bound(organization,'passport_list',raw->>'passport_id',assigned) then return null;end if;
     execute 'select to_jsonb(p),p.xmin::text from public.passport_list p where p.id=$1'||case when p_lock then ' for share' else '' end
       into strict parent,parent_stamp using (raw->>'passport_id')::bigint;
     if not admin and (aliases is null or not coalesce(btrim(parent->>'staff')=any(aliases),false)) then return null;end if;
     state:=app_private.s13_status(raw->>'status');complete:=lower(btrim(raw->>'status'))='approved';
   elsif p_kind='lead' then
     if not app_private.s16_crm_read_ready() then return null;end if;
     if not admin then
       -- Native CRM ownership includes subject-dependent RLS; a task grant never substitutes for that proof.
       if p_subject<>auth.uid() or not actor_owns or not exists(select from app_private.s16_lead_rows(p_agency,native_id)) then return null;end if;
     end if;
     state:=app_private.s16_lead_status(raw->>'status');complete:=state in ('converted','closed');
   elsif p_kind='interview' then
     if not admin and not (
       (actor_owns and coalesce(btrim(raw->>'staff_ref')=any(aliases),false))
       or (p_role='team_leader' and p_subject=auth.uid() and keys @>array['staff.view','staff.task.assign']
         and exists(select from app_private.s15_team(p_agency,organization,app_private.s15_staff_aliases(p_agency)) m
           where m.subject=assigned and m.unique_name and m.label=btrim(raw->>'staff_ref')))
     ) then return null;end if;
     if not (raw ?& array['appointment_date','result']) or app_private.s14_appointment_date(btrim(raw->>'appointment_date')) is null then return null;end if;
     state:=case lower(btrim(coalesce(raw->>'result',''))) when '' then 'scheduled' when 'pending' then 'scheduled' when 'scheduled' then 'scheduled'
       when 'selected' then 'selected' when 'not selected' then 'not_selected' when 'not_selected' then 'not_selected' when 'rejected' then 'not_selected'
       when 'cancelled' then 'cancelled' when 'canceled' then 'cancelled' end;
     if state is null then return null;end if;complete:=state in ('selected','not_selected','cancelled');
   else
     if not admin and actor_owns and (aliases is null or not coalesce(btrim(raw->>'staff')=any(aliases),false)) then return null;end if;
     if p_role='team_leader' and not actor_owns and not exists(select from app_private.s15_team(p_agency,organization,app_private.s15_staff_aliases(p_agency)) m
       where m.subject=assigned and m.unique_name and m.label=btrim(raw->>'staff')) then return null;end if;
     if p_kind='finance' then
       if not(raw ?& array['amount','paid','due','referred_by','country']) or raw->>'referred_by' is not null or nullif(btrim(raw->>'country'),'') is null
         or not (coalesce(raw->>'amount','') ~ '^[0-9]{1,13}([.][0-9]{1,2})?$' and coalesce(raw->>'paid','') ~ '^[0-9]{1,13}([.][0-9]{1,2})?$'
         and coalesce(raw->>'due','') ~ '^[0-9]{1,13}([.][0-9]{1,2})?$') then return null;end if;
       if (raw->>'amount')::numeric<>(raw->>'paid')::numeric+(raw->>'due')::numeric then return null;end if;
       state:=case when (raw->>'due')::numeric>0.01 then 'payment_due' when (raw->>'due')::numeric=0 then 'settled' else 'one_cent_due' end;
     elsif p_kind='document' then
       if not raw?'passport_scan' then return null;end if;
       if nullif(btrim(raw->>'passport_scan'),'') is null then state:='missing';
       elsif p_subject=auth.uid() and p_role='operations_staff' and actor_owns then
         object_name:=app_private.s15_doc_binding(raw->>'passport_scan');if object_name is null then return null;end if;
         state:='access_authorized';
         if exists(select from pg_class t join pg_roles r on r.oid=t.relowner where t.oid=to_regclass('storage.objects')
           and t.relkind in ('r','p') and t.relrowsecurity and r.rolname in ('postgres','supabase_storage_admin')
           and not exists(select from unnest(array['id','bucket_id','name']) f where not exists(select from pg_attribute x
             where x.attrelid=t.oid and x.attname=f and not x.attisdropped))) then
           execute 'select o.id::text||''/''||o.xmin::text from storage.objects o where o.bucket_id=$1 and o.name=$2'||
             case when p_lock then ' for share' else '' end into object_version using 'tickets',object_name;
           state:=case when object_version is null then 'missing' else 'available' end;complete:=object_version is not null;
         end if;
       else return null;end if;
     else
       if not raw ? (case p_kind when 'passport' then 'status' when 'medical' then 'medical_status' when 'visa' then 'visa_status'
          when 'bmet' then 'bmet_status' when 'flight' then 'ticket_status' when 'iqama' then 'ksa_status' end) then return null;end if;
       state:=case p_kind when 'passport' then app_private.s13_status(raw->>'status') when 'medical' then app_private.s13_status(raw->>'medical_status')
         when 'visa' then app_private.s13_status(raw->>'visa_status') when 'bmet' then app_private.s13_status(raw->>'bmet_status')
         when 'flight' then case when lower(btrim(raw->>'status'))='flight confirmed' then 'confirmed' when nullif(raw->>'flight_date','') is not null then 'scheduled'
            else app_private.s13_status(raw->>'ticket_status') end
         when 'iqama' then case when nullif(btrim(raw->>'iqama_no'),'') is not null then 'issued' else app_private.s13_status(raw->>'ksa_status') end end;
       -- Observed native state may support a follow-up task. A status value alone cannot attest a final visa/medical/flight decision.
     end if;
   end if;
   material:=jsonb_build_array(organization,assigned,binding_stamp,row_stamp,parent_stamp,parent_binding,raw->>'status',state,
     case p_kind when 'finance' then jsonb_build_array(raw->'amount',raw->'paid',raw->'due',raw->'country',raw->'referred_by',raw->'staff')
       when 'receipt' then jsonb_build_array(raw->'passport_id',raw->'status',raw->'amount',parent->'staff')
       when 'interview' then jsonb_build_array(raw->'appointment_date',raw->'result')
       when 'lead' then jsonb_build_array(raw->'next_followup_date',raw->'assigned_to',raw->'status')
       when 'document' then jsonb_build_array(raw->'passport_scan',raw->'staff',object_version)
       else jsonb_build_array(raw->'staff',raw->'visa_status',raw->'medical_status',raw->'bmet_status',raw->'ticket_status',raw->'flight_date',raw->'ksa_status',raw->'iqama_no')
     end);
 end if;
 if state is null then return null;end if;
 return jsonb_build_object('kind',p_kind,'id',p_id,'agencyId',p_agency,'state',state,'completed',coalesce(complete,false),'ownerId',assigned,
   'revision',encode(sha256(convert_to(jsonb_build_array(p_agency,p_kind,p_id,material)::text,'UTF8')),'hex'));
exception when undefined_table or undefined_column or undefined_function or invalid_schema_name or no_data_found or too_many_rows or insufficient_privilege then return null;
end $$;

-- Only enumerate candidates from the selected agency's registry. Personal lists start from the
-- nominated owner; a verified team candidate must still pass the same source proof as a mutation.
create function app_private.s18_source_options(p_role text,p_agency text,p_actor uuid,p_module text,p_offset int,p_limit int)
returns jsonb language plpgsql volatile set search_path='' set plan_cache_mode='force_custom_plan' as $$
declare owners uuid[]; tbl text; organization uuid; rows_json jsonb; total_count int; keys text[]; unavailable jsonb; candidates_sql text; required_fields text[];
begin
 if p_actor is null or p_actor is distinct from app_private.s11_actor() then raise insufficient_privilege;end if;
 keys:=app_private.s18_keys(p_role,p_agency);
 if p_agency is null or not app_private.s18_domain(p_role,p_module,keys) then raise insufficient_privilege;end if;
 if p_offset is null or p_offset not between 0 and 100000 or p_limit is null or p_limit not between 1 and 100 then raise invalid_parameter_value;end if;
 unavailable:=jsonb_build_object('state','unavailable','rows','[]'::jsonb,'total',null,'hasMore',false);
 if app_private.s18_source_permission(p_module) is null then return unavailable;end if;
 if p_role not in ('master_admin','central_admin','agency_admin') then owners:=array[p_actor];
   if p_role='team_leader' and keys @>array['staff.view','staff.task.assign'] then owners:=owners||coalesce(app_private.s17_team_subjects(p_agency),'{}');end if;
 end if;
 if p_module='inquiry' then
   if to_regclass('lead_routing.marketplace_work_items') is null then return unavailable;end if;
   candidates_sql:='select c.id from lead_routing.conversation c join lead_routing.staff s on (s.agency,s.id)=(c.agency,c.staff)
     where c.agency=$2 and ($6 is null or s.auth_user_id=any($6))';
 else
   organization:=app_private.s15_org(p_agency);
   tbl:=case p_module when 'lead' then 'leads' when 'interview' then 'interview_list' when 'receipt' then 'money_receipts' else 'passport_list' end;
   if organization is null or not app_private.s15_table(tbl) or not app_private.s15_table('app_record_ownership') then return unavailable;end if;
   required_fields:=case p_module when 'interview' then array['appointment_date','result'] when 'lead' then array['assigned_to','next_followup_date','status']
     when 'finance' then array['amount','paid','due','referred_by','country','staff'] when 'receipt' then array['passport_id','status','amount']
     when 'document' then array['passport_scan','staff'] when 'passport' then array['status','staff'] when 'medical' then array['medical_status','staff']
     when 'visa' then array['visa_status','staff'] when 'bmet' then array['bmet_status','staff'] when 'flight' then array['ticket_status','flight_date','status','staff']
     when 'iqama' then array['ksa_status','iqama_no','staff'] end;
   if exists(select from unnest(required_fields) f where not exists(select from pg_attribute x where x.attrelid=to_regclass('public.'||tbl)
     and x.attname=f and not x.attisdropped)) then return unavailable;end if;
   candidates_sql:='select o.record_id::bigint id from public.app_record_ownership o where o.organization_id=$7 and o.table_name=$8
     and o.record_id~''^[1-9][0-9]{0,17}$'' and o.verified_at is not null and o.assigned_user_id is not null and ($6 is null or o.assigned_user_id=any($6))';
   if p_module='lead' and not app_private.s16_crm_read_ready() then return unavailable;end if;
 end if;
 execute 'with candidates as ('||candidates_sql||$query$), evidence as materialized (
   select c.id,app_private.s18_source($1,$2,$3,c.id::text,$4,false) item from candidates c
 ), valid as materialized (select * from evidence where item is not null and ($3<>'finance' or item->>'state'='payment_due')),
 page as (select * from valid order by id desc limit $5 offset $9)
 select (select count(*) from valid),coalesce(jsonb_agg(jsonb_build_object('id',p.id::text,'module',$3,'label',$3||' #'||p.id,
   'state',p.item->'state','revision',p.item->'revision') order by p.id desc),'[]'::jsonb) from page p$query$
 into total_count,rows_json using p_role,p_agency,p_module,p_actor,p_limit,owners,organization,tbl,p_offset;
 return jsonb_build_object('state',case when total_count=0 then 'empty' else 'available' end,'total',total_count,
   'hasMore',total_count>p_offset+p_limit,'rows',rows_json);
exception when undefined_table or undefined_column or undefined_function or invalid_schema_name then return unavailable;
end $$;
revoke all on function app_private.s18_source_permission(text),app_private.s18_owner_aliases(uuid,uuid),app_private.s18_native_checker(uuid,uuid,boolean),
 app_private.s18_source(text,text,text,text,uuid,boolean),app_private.s18_source_options(text,text,uuid,text,int,int) from public,anon,authenticated,service_role;
commit;

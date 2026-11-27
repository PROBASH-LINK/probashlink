-- Central: run with authorized read-only catalog access. Results contain schema, aggregates and hashes only.
begin read only;
set local statement_timeout = '15s';
-- metadata
select current_timestamp observed_at,n.nspname schema,c.relname name,c.relrowsecurity rls,c.relforcerowsecurity
  force_rls,(select count(*) from pg_policy pol where pol.polrelid=c.oid) policies,(select jsonb_object_agg(a.attname,format_type(a.atttypid,a.atttypmod)
  order by a.attnum) from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped)
  columns from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and ((n.nspname='public'
  and c.relname in ('interview_list','agent_list','app_memberships','app_record_ownership','app_organizations'))
  or (n.nspname='app_private' and c.relname ~ 'document|master|s11_.*grants')) order by 2,3;

-- storage
with b as (select id,public from storage.buckets where id=any(array['passport_docs','payment_proofs','agent_docs','remote_docs','receipts','tickets']))
  select current_timestamp observed_at,b.id,b.public,count(o.id) object_count,count(o.id) filter(where
  o.owner_id is not null) owner_set from b left join storage.objects o on b.id=o.bucket_id group
  by b.id,b.public order by b.id;

-- grants
select c.relname,x.role,jsonb_object_agg(cmd,has_table_privilege(x.role,c.oid,cmd)) acl from pg_class
  c join pg_namespace n on n.oid=c.relnamespace cross join (values('anon'),('authenticated'),('service_role'))
  x(role) cross join unnest(array['SELECT','INSERT','UPDATE','DELETE']) cmd where (n.nspname,c.relname)
  in (('public','agent_list'),('public','interview_list'),('storage','objects')) group by c.relname,x.role
  order by 1,2;

-- policies
select schemaname,tablename,policyname,permissive,roles,cmd,encode(sha256(convert_to(coalesce(qual,'')||':'||coalesce(with_check,''),'UTF8')),'hex')
  expression_sha256,array(select b from unnest(array['passport_docs','payment_proofs','agent_docs','remote_docs','receipts','tickets'])
  b where position(b in coalesce(qual,'')||' '||coalesce(with_check,''))>0) named_buckets from pg_policies
  where (schemaname,tablename) in (('storage','objects'),('public','interview_list'),('public','agent_list'))
  order by schemaname,tablename,policyname;

-- counts
select current_timestamp at time zone 'UTC' as observed_at_utc,(select count(*) from public.interview_list)
  interview_rows,(select count(*) from public.agent_list) agent_rows,(select count(*) from public.app_record_ownership
  where table_name='interview_list') interview_bindings,(select count(*) from public.app_record_ownership
  where table_name='agent_list') agent_bindings,(select count(*) from public.app_memberships where
  legacy_table='agent_list') agent_memberships;

-- catalog
select n.nspname schema,c.relname name,c.relkind type from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where c.relkind in ('r','v') and ((n.nspname not in ('pg_toast','pg_catalog','information_schema')
  and c.relname ~* '(legacy_doc|document_(binding|registry)|platform_master|original_master|remote_staff_list|staff_list)')
  or (n.nspname='app_private' and c.relname~'master|legacy|owner')) order by 1,2;

-- functionNames
select n.nspname schema,p.proname name,pg_get_function_identity_arguments(p.oid) signature, p.prosecdef
  definer,p.proconfig path from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname
  in ('public','app_private') and p.proname~'legacy_document|original_master|is_master|s11_master|document_access|storage_recovery')
  order by 1,2;

-- membership
select case when m.portal in ('management','agent','remote','staff','customer','admin','master','operations')
  then m.portal else 'other' end portal,case when m.legacy_table in ('agent_list','remote_staff_list','staff_list','ksa_branch_staff_list')
  then m.legacy_table else 'other' end legacy_source,count(*) mappings,count(*) filter(where m.active
  and m.verified_at is not null and m.verified_by is not null) verified_active,count(*) filter(where
  m.active and m.verified_at is not null and u.id is not null) auth_linked_active from public.app_memberships
  m left join auth.users u on u.id=m.user_id group by 1,2 order by 1,2;

-- registry
select c.relname, (select jsonb_object_agg(a.attname,format_type(a.atttypid,a.atttypmod)) from pg_attribute
  a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped) columns,c.relrowsecurity rls from
  pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='legacy_documents_private'
  and c.relkind='r' order by 1;

-- masters
select n.nspname schema,p.proname name,pg_get_function_identity_arguments(p.oid) signature from pg_proc
  p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','app_private') and p.proname
  ~ '(master_access|owner_scope|verified_owner|real_owner|master_authority|original_owner|legacy_scope)'
  order by 1,2;

-- states
select count(*) total, count(*) filter(where active and revoked_at is null and (expires_at is null
  or expires_at>now())) current_delegated_grants,count(distinct user_id) filter(where active and
  revoked_at is null and (expires_at is null or expires_at>now())) current_delegated_people from
  app_private.master_grants;

-- sourceRoles
select case lower(trim(coalesce(s.role,''))) when 'master' then 'master' when 'admin' then 'admin'
  when 'management' then 'management' when 'hr' then 'hr' when 'hr manager' then 'hr_manager' when
  'staff' then 'staff' when 'team leader' then 'team_leader' when 'operations' then 'operations'
  when 'accounts' then 'accounts' else 'other/unmapped' end source_role,count(*) active_auth_linked
  from public.app_memberships m join auth.users u on u.id=m.user_id join public.staff_list s on s.id::text=m.legacy_id::text
  where m.active and m.verified_at is not null and m.verified_by is not null and m.legacy_table='staff_list'
  group by 1 order by 1;

-- identities
with o as (select m.*,u.confirmed_at,u.banned_until,u.deleted_at,u.is_anonymous,ao.active org_active,s.role
  native_role,exists(select from app_private.employee_deletions d where d.company='alislah' and d.staff_id=s.id)
  departed,exists(select from app_private.employee_transfers t where t.company='alislah' and t.staff_id=s.id)
  transferred from public.app_memberships m join lead_routing.master_read_control c on c.organization_id=m.organization_id
  join public.app_organizations ao on ao.id=m.organization_id left join auth.users u on u.id=m.user_id
  left join public.staff_list s on s.id::text=m.legacy_id::text where m.active and m.legacy_table='staff_list'
  and m.legacy_id::text='7') select count(*) original_mapping_candidates,count(*) filter(where verified_at
  is not null and portal='management' and 'portal.management'=any(permissions) and org_active and
  native_role='Admin' and confirmed_at is not null and (banned_until is null or banned_until<=now())
  and deleted_at is null and is_anonymous=false and not departed and not transferred) eligible_original_candidates,to_regclass('app_private.s11_platform_masters')
  is not null s11_master_registry,to_regclass('app_private.s11_role_grants') is not null s11_role_registry,to_regclass('app_private.s11_agency_grants')
  is not null s11_agency_registry from o;

-- bound
with b as (select id from storage.buckets where id=any(array['passport_docs','payment_proofs','agent_docs','remote_docs','receipts','tickets']))
  select b.id bucket,count(x.object_name) bindings,count(x.object_name) filter(where x.source='historical')
  marked_historical,count(x.object_name) filter(where o.id is not null) bound_objects,count(x.object_name)
  filter(where x.record_type='interview' and not exists(select from public.interview_list i where
  i.id=x.record_id)) missing_interview_parents from b left join legacy_documents_private.bindings
  x on x.bucket=b.id left join storage.objects o on (o.bucket_id,o.name)=(x.bucket,x.object_name)
  group by b.id order by b.id;

-- kinds
select x.bucket,case when x.record_type in ('passport','passport_list','receipt','money_receipt','money_receipts','remote_staff','remote','agent','interview','staff','ticket')
  then x.record_type else 'other' end record_kind,case when x.company in ('alislah','thawabet','srp','mahmuda','ayman')
  then x.company else 'other' end company,count(*) bindings from legacy_documents_private.bindings
  x where x.bucket=any(array['passport_docs','payment_proofs','agent_docs','remote_docs','receipts','tickets'])
  group by 1,2,3 order by 1,2,3;

-- docRpc
select n.nspname schema,p.proname name,pg_get_function_identity_arguments(p.oid) args,has_function_privilege('authenticated',p.oid,'EXECUTE')
  auth_exec,has_function_privilege('anon',p.oid,'EXECUTE') anon_exec from pg_proc p join pg_namespace
  n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('app_withdrawal_proof_reserve','app_legacy_document_access','app_legacy_document_reserve','app_agent_passport_draft_reserve','app_agent_passport_draft_commit','app_agent_passport_draft_access','app_remote_staff_action','app_remote_staff_outcome')
  order by 2;

-- objectProof
with objects as (select o.id,o.bucket_id,count(x.object_name) binding_count,count(distinct(x.company,x.record_type,x.record_id))
  filter(where x.object_name is not null) subjects from storage.objects o left join legacy_documents_private.bindings
  x on(x.bucket,x.object_name)=(o.bucket_id,o.name) where o.bucket_id in ('passport_docs','payment_proofs','agent_docs','remote_docs','receipts','tickets')
  group by o.id,o.bucket_id) select b.id bucket,count(o.id) objects,count(o.id) filter(where subjects=0)
  unbound,count(o.id) filter(where subjects=1) single_subject,count(o.id) filter(where subjects>1)
  multiple_subjects from storage.buckets b left join objects o on o.bucket_id=b.id where b.id in
  ('passport_docs','payment_proofs','agent_docs','remote_docs','receipts','tickets') group by b.id
  order by b.id;

-- recordTypes
select x.bucket,x.record_type,count(*) n from legacy_documents_private.bindings x group by 1,2 order by 1,2;

-- constraints
select c.relname table_name,con.contype::text typ,array(select att.attname from unnest(con.conkey)
  k join pg_attribute att on att.attrelid=con.conrelid and att.attnum=k) fields from pg_constraint
  con join pg_class c on c.oid=con.conrelid where con.conrelid in ('public.agent_list'::regclass,'public.interview_list'::regclass)
  order by 1,2;

-- extra
select c.relname, (select count(*) from pg_policy where polrelid=c.oid) policies,has_table_privilege('authenticated',c.oid,'SELECT')
  auth_read,has_table_privilege('authenticated',c.oid,'INSERT') auth_insert,has_table_privilege('authenticated',c.oid,'UPDATE')
  auth_update,has_table_privilege('authenticated',c.oid,'DELETE') auth_delete, c.relrowsecurity rls
  from pg_class c join pg_namespace n on n.oid=c.relnamespace where (n.nspname,c.relname) in (('app_private','master_grants'),('app_private','master_grant_audit'),('legacy_documents_private','bindings'),('lead_routing','master_read_control'),('storage','objects'),('public','app_record_ownership'),('public','app_memberships'));

-- parents
with bindings as (select x.*,case x.record_type when 'passport' then 'passport_list' when 'interview'
  then 'interview_list' when 'receipt' then 'money_receipts' when 'remote-staff' then 'remote_staff_list'
  end parent_name from legacy_documents_private.bindings x where x.bucket in ('passport_docs','payment_proofs','agent_docs','remote_docs','receipts','tickets'))
  select x.bucket, count(*) bindings,count(*) filter(where native.present) parent_present,count(*)
  filter(where native.present and exists(select from public.app_record_ownership ow join lead_routing.master_read_control
  ctl on ctl.organization_id=ow.organization_id where ow.verified_at is not null and ow.table_name=x.parent_name
  and ow.record_id=x.record_id::text)) with_central_owner_mapping from bindings x cross join lateral
  (select case x.record_type when 'passport' then exists(select from public.passport_list p where
  p.id=x.record_id) when 'receipt' then exists(select from public.money_receipts p where p.id=x.record_id)
  when 'interview' then exists(select from public.interview_list p where p.id=x.record_id) when 'remote-staff'
  then exists(select from public.remote_staff_list p where p.id=x.record_id) else false end present)
  native group by x.bucket order by x.bucket;

-- remote
select count(*) native_remote_rows, (select count(*) from public.app_memberships m where m.active
  and m.verified_at is not null and m.verified_by is not null and m.legacy_table='remote_staff_list')
  verified_legacy_remote_memberships from public.remote_staff_list;

-- registryRoutines
select n.nspname schema,p.proname name,pg_get_function_identity_arguments(p.oid) args,encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')
  pg_definition_sha256 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='legacy_documents_private'
  or n.nspname='public' and p.proname in ('app_legacy_document_access','app_legacy_document_reserve')
  order by 1,2;
-- Supplemental current RPC catalog for the publicly invoked Security 01 contracts.
with wanted(name) as (
  values ('app_legacy_document_access'), ('app_legacy_document_reserve'),
         ('app_remote_staff_action'), ('app_remote_staff_claim_notification'),
         ('app_remote_staff_settle_notification'), ('app_withdrawal_proof_reserve'),
         ('app_agent_passport_draft_reserve'), ('app_agent_passport_draft_commit'),
         ('app_agent_passport_document_access'), ('app_master_access'),
         ('app_can_access_record'), ('app_employee_onboarding_status')
)
select wanted.name, pg_get_function_identity_arguments(p.oid) as arguments, p.oid is not null as installed,
       has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated,
       has_function_privilege('anon',p.oid,'EXECUTE') as anon,
       has_function_privilege('service_role',p.oid,'EXECUTE') as service_role,
       encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') as pg_definition_sha256
from wanted
left join pg_proc p on p.pronamespace='public'::regnamespace and p.proname=wanted.name
order by wanted.name;

-- Reviewed static references and optional live relation providers. Keep each CRUD decision separate.
with wanted(name) as (
  values
    ('app_private.employee_deletions'),
    ('app_private.employee_transfers'),
    ('app_private.legacy_workspace_scope'),
    ('app_private.master_grant_audit'),
    ('app_private.master_grants'),
    ('app_private.operations_work_audit'),
    ('app_private.s11_agency_grants'),
    ('app_private.s11_audit'),
    ('app_private.s11_platform_masters'),
    ('app_private.s11_role_grants'),
    ('app_private.s12_agency_access'),
    ('app_private.s12_agency_history'),
    ('app_private.s12_last_grant_write'),
    ('app_private.s13_central_sources'),
    ('app_private.s14_invitations'),
    ('app_private.s15_posted_requests'),
    ('app_private.s16_lead_intents'),
    ('app_private.s16_marketing_events'),
    ('app_private.s18_history'),
    ('app_private.s18_receipt_terms'),
    ('app_private.s18_tasks'),
    ('auth.sessions'),
    ('auth.users'),
    ('lead_routing.agency'),
    ('lead_routing.audit'),
    ('lead_routing.campaign_agency'),
    ('lead_routing.conversation'),
    ('lead_routing.event'),
    ('lead_routing.ingress_identity'),
    ('lead_routing.marketplace_ad_lead'),
    ('lead_routing.marketplace_consent'),
    ('lead_routing.marketplace_followup'),
    ('lead_routing.marketplace_handover'),
    ('lead_routing.marketplace_inquiry'),
    ('lead_routing.marketplace_inquiry_work'),
    ('lead_routing.marketplace_profile'),
    ('lead_routing.marketplace_registry_audit'),
    ('lead_routing.marketplace_sla_episode'),
    ('lead_routing.marketplace_sla_notice'),
    ('lead_routing.marketplace_work_items'),
    ('lead_routing.marketplace_write_control'),
    ('lead_routing.master_read_control'),
    ('lead_routing.message'),
    ('lead_routing.official_meta_event'),
    ('lead_routing.official_meta_interaction'),
    ('lead_routing.official_meta_interaction_action'),
    ('lead_routing.official_meta_reply'),
    ('lead_routing.official_meta_thread'),
    ('lead_routing.official_wa_template_attempt'),
    ('lead_routing.official_whatsapp_preference_event'),
    ('lead_routing.official_whatsapp_takeover'),
    ('lead_routing.peer_lane'),
    ('lead_routing.phase4_inquiry_facts'),
    ('lead_routing.phase4_staff_roster'),
    ('lead_routing.staff'),
    ('legacy_documents_private.bindings'),
    ('public.agent_list'),
    ('public.app_memberships'),
    ('public.app_organizations'),
    ('public.app_record_ownership'),
    ('public.interview_list'),
    ('public.leads'),
    ('public.money_receipts'),
    ('public.passport_list'),
    ('public.remote_staff_list'),
    ('public.staff_list'),
    ('receipt_accounts_private.accounts'),
    ('receipt_accounts_private.config'),
    ('receipt_accounts_private.receipt_create_requests'),
    ('storage.buckets'),
    ('storage.objects')
), roles(role_name) as (values ('anon'),('authenticated'),('service_role'))
select w.name, coalesce(c.relkind::text, 'missing') as kind,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced,
       case when c.oid is not null then (select count(*) from pg_policy p where p.polrelid=c.oid) end as policies,
       r.role_name,
       has_table_privilege(r.role_name,c.oid,'SELECT') as can_select,
       has_table_privilege(r.role_name,c.oid,'INSERT') as can_insert,
       has_table_privilege(r.role_name,c.oid,'UPDATE') as can_update,
       has_table_privilege(r.role_name,c.oid,'DELETE') as can_delete
from wanted w cross join roles r
left join pg_class c on c.oid=to_regclass(w.name) and c.relkind in ('r','v','p','m')
order by w.name, r.role_name;

-- Permission-key unions give group-level compatibility evidence without disclosing identities.
select case lower(s.role) when 'hr' then 'hr' when 'admin' then 'admin'
            when 'operations' then 'operations' when 'staff' then 'staff' else 'other' end as legacy_role,
       count(distinct m.user_id) as active_linked_people,
       array_agg(distinct case when key ~ '^[[:lower:]_]+([.][[:lower:]_*]+)+$' then key else 'unclassified' end) as native_keys
from public.app_memberships m
join public.staff_list s on m.legacy_table='staff_list' and m.legacy_id::text=s.id::text
join auth.users u on m.user_id=u.id
cross join lateral unnest(m.permissions) key
where m.active and m.verified_at is not null and m.verified_by is not null
group by 1 order by 1;

rollback;

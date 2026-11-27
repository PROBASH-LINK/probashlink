-- Read this one statement against the source and against an independently restored copy
-- at the same boundary. Do not include the observation time when comparing controls.
-- Reports only aggregate hashes, counts and catalog state. Requires full catalog visibility
-- and a role authorized to count the five native agency schemas, Auth and Storage metadata.
with agencies(agency,passports,receipts,staff,leads) as (
  values
    ('alislah',(select count(*) from public.passport_list),(select count(*) from public.money_receipts),
      (select count(*) from public.staff_list),(select count(*) from public.leads)),
    ('thawabet',(select count(*) from thawabet.passport_list),(select count(*) from thawabet.money_receipts),
      (select count(*) from thawabet.staff_list),(select count(*) from thawabet.leads)),
    ('srp',(select count(*) from srp.passport_list),(select count(*) from srp.money_receipts),
      (select count(*) from srp.staff_list),(select count(*) from srp.leads)),
    ('mahmuda',(select count(*) from mahmuda.passport_list),(select count(*) from mahmuda.money_receipts),
      (select count(*) from mahmuda.staff_list),(select count(*) from mahmuda.leads)),
    ('ayman',(select count(*) from ayman.passport_list),(select count(*) from ayman.money_receipts),
      (select count(*) from ayman.staff_list),(select count(*) from ayman.leads))
), buckets as (
  select b.id,b.public,count(o.id) object_count
  from storage.buckets b left join storage.objects o on o.bucket_id=b.id
  where b.id in ('passport_docs','payment_proofs','agent_docs','remote_docs','receipts','tickets')
  group by b.id,b.public
), schemas(name) as (
  values ('public'),('auth'),('storage'),('lead_routing'),('app_private'),('workflow_private'),
         ('receipt_accounts_private'),('supabase_migrations'),('srp'),('thawabet'),('mahmuda'),('ayman')
), rels as (
  select n.nspname,c.relname,c.relkind,c.relrowsecurity,c.relforcerowsecurity,c.relacl::text acl,
         pg_get_userbyid(c.relowner) owner_name
  from pg_class c join pg_namespace n on c.relnamespace=n.oid join schemas s on s.name=n.nspname
  where c.relkind in ('r','p','v','m','S')
), funcs as (
  select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) args,
         md5(pg_get_functiondef(p.oid)) definition_md5,p.proacl::text acl,pg_get_userbyid(p.proowner) owner_name
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace join schemas s on s.name=n.nspname
  where p.prokind in ('f','p')
), policies as (
  select p.schemaname,p.tablename,p.policyname,p.permissive,p.roles,p.cmd,p.qual,p.with_check
  from pg_policies p join schemas s on s.name=p.schemaname
), grouped(kind,items) as (
  select 'agency_record_counts',jsonb_agg(to_jsonb(a) order by agency) from agencies a union all
  select 'critical_identities',jsonb_build_array((select count(*) from auth.users),
      (select count(*) from public.app_memberships),(select count(*) from public.app_record_ownership)) union all
  select 'migration_history',jsonb_agg(m.version order by m.version) from supabase_migrations.schema_migrations m union all
  select 'storage_metadata',jsonb_agg(to_jsonb(b) order by id) from buckets b union all
  select 'relations_rls_owners_grants',jsonb_agg(to_jsonb(r) order by nspname,relname) from rels r union all
  select 'routine_definitions_owners_grants',jsonb_agg(to_jsonb(f) order by nspname,proname,args) from funcs f union all
  select 'policies',jsonb_agg(to_jsonb(p) order by schemaname,tablename,policyname) from policies p
)
select statement_timestamp() observed_at,current_setting('server_version') engine_version,
  (select count(*) from buckets) bucket_count,(select count(*) from agencies) agency_count,
  jsonb_object_agg(kind,encode(sha256(convert_to(items::text,'UTF8')),'hex')) checks
from grouped;

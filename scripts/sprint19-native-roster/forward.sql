-- Optional private display-name adapter for Sprint 13 and Sprint 14. Requires separate hosted approval.
begin;
set local search_path = pg_catalog;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $roster$
declare
  roster_source oid := to_regclass('lead_routing.recorded_report_staff_roster');
  roster_target oid := to_regclass('lead_routing.phase4_staff_roster');
  reviewed_marker constant text := 'probashlink:sprint19:native-roster:v1';
begin
  if current_user <> 'postgres' or current_setting('server_version_num')::int / 10000 <> 17 or not exists (
    select from pg_namespace n where n.nspname = 'lead_routing' and n.nspowner = 'postgres'::regrole
      and not has_schema_privilege('anon', n.oid, 'USAGE,CREATE')
      and not has_schema_privilege('authenticated', n.oid, 'USAGE,CREATE')
  ) then raise exception 'Private PG17 roster schema required' using errcode = '55000'; end if;

  if roster_source is null then raise exception 'Recorded roster missing' using errcode = '55000'; end if;
  lock table lead_routing.recorded_report_staff_roster in access share mode;
  if not exists (
    select from pg_class c where c.oid = roster_source and c.relkind = 'v' and c.relowner = 'postgres'::regrole
      and c.reloptions = array['security_invoker=true'] and md5(pg_get_viewdef(c.oid)) = 'da0fceeb8742df4559f1f80c06975c67'
      and not exists(select from aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where a.grantee <> c.relowner)
      and not exists(select from pg_attribute a where a.attrelid = c.oid and a.attacl is not null)
      and (select array_agg(a.attname::text || ':' || a.atttypid::regtype::text order by a.attnum)
           from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped)
          = array['agency:text','staff:text','staff_name:text']
  ) then raise exception 'Recorded roster definition, authority or columns changed' using errcode = '55000'; end if;

  if roster_target is null then
    create view lead_routing.phase4_staff_roster with (security_invoker=true) as
      select r.agency, r.staff, r.staff_name from lead_routing.recorded_report_staff_roster r;
    revoke all on lead_routing.phase4_staff_roster from public, anon, authenticated, service_role;
    comment on view lead_routing.phase4_staff_roster is 'probashlink:sprint19:native-roster:v1';
    roster_target := 'lead_routing.phase4_staff_roster'::regclass;
  elsif exists(select from pg_class where oid = roster_target and relkind = 'v') then
    lock table lead_routing.phase4_staff_roster in access share mode;
  end if;
  if not exists (
    select from pg_class c where c.oid = roster_target and c.relkind = 'v' and c.relowner = 'postgres'::regrole
      and c.reloptions = array['security_invoker=true'] and obj_description(c.oid, 'pg_class') = reviewed_marker
      and md5(pg_get_viewdef(c.oid)) = '5751fb20cf53eb833d8d8b223f9045a6'
      and not exists(select from aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where a.grantee <> c.relowner)
      and not exists(select from pg_attribute a where a.attrelid = c.oid and a.attacl is not null)
      and not exists(select from pg_rewrite r where r.ev_class = c.oid and r.rulename <> '_RETURN')
      and not exists(select from pg_trigger t where t.tgrelid = c.oid and not t.tgisinternal)
  ) then raise exception 'Roster target differs from the reviewed adapter' using errcode = '55000'; end if;
end $roster$;
commit;

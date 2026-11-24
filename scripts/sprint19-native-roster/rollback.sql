-- Remove this exact adapter. Its two known consumers retain their numeric-label fallback.
begin;
set local search_path = pg_catalog;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $roster$
declare
  roster_target oid := to_regclass('lead_routing.phase4_staff_roster');
begin
  if current_user <> 'postgres' or current_setting('server_version_num')::int / 10000 <> 17 then
    raise exception 'Trusted PG17 roster installer required' using errcode = '55000';
  end if;
  if roster_target is null then return; end if;
  if exists(select from pg_class where oid = roster_target and relkind = 'v') then
    lock table lead_routing.phase4_staff_roster in access share mode;
  end if;
  if not exists (
    select from pg_class c where c.oid = roster_target and c.relkind = 'v' and c.relowner = 'postgres'::regrole
      and c.reloptions = array['security_invoker=true'] and obj_description(c.oid, 'pg_class') = 'probashlink:sprint19:native-roster:v1'
      and md5(pg_get_viewdef(c.oid)) = '5751fb20cf53eb833d8d8b223f9045a6'
      and not exists(select from aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where a.grantee <> c.relowner)
      and not exists(select from pg_attribute a where a.attrelid = c.oid and a.attacl is not null)
      and not exists(select from pg_rewrite r where r.ev_class = c.oid and r.rulename <> '_RETURN')
      and not exists(select from pg_trigger t where t.tgrelid = c.oid and not t.tgisinternal)
  ) then raise exception 'Unreviewed roster target; rollback withheld' using errcode = '55000'; end if;

  -- PostgreSQL dependency tracking omits references embedded in PL/pgSQL and dynamic SQL.
  if exists (
    select from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.prokind in ('f','p') and lower(p.prosrc) like '%phase4\_staff\_roster%' escape '\'
      and not (n.nspname = 'app_private' and (p.proname, md5(p.prosrc)) in (
        ('s13_page', '1e8c1ab954223038d400ec66ced7db3c'), ('s14_member', 'b306231f614d8eb212ece04e439eb0ee')))
  ) then raise exception 'Restore unknown roster consumer first' using errcode = '55000'; end if;
  drop view lead_routing.phase4_staff_roster restrict;
end $roster$;
commit;

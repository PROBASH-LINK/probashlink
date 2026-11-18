-- First binding. Verify Dashboard name and project ref yuiwevtkskpnadgxshoz immediately before execution.
-- The three newly provisioned projects share a template system ID. Browser identity is mandatory.
-- No key, Auth user or business data is installed. The existing routing inbox registry pins future DDL.
begin;
set local lock_timeout='3s';
do $bind$
declare
  expected_company constant text := 'thawabet';
  expected_ref constant text := 'yuiwevtkskpnadgxshoz';
begin
  if current_database()<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7706653922824905954' then
    raise exception 'DESTINATION_PROJECT_MISMATCH';
  end if;
  if to_regnamespace('lead_inbox') is null then
    if to_regclass('thawabet.staff_list') is not null then raise exception 'DESTINATION_BASELINE_CHANGED'; end if;
    create schema lead_inbox;
    revoke all on schema lead_inbox from public,anon,authenticated,service_role;
    create table lead_inbox.installation (
 singleton boolean primary key default true check(singleton),
 agency text not null, project_ref text not null, unique(agency),
 check((agency,project_ref) in (
 ('alislah','qxuxaymcsrjpzjserwzd'),('srp','ubeopzisaiymwguqchvm'),
 ('thawabet','yuiwevtkskpnadgxshoz'),('mahmuda','pkvklrqjievifymscozs'),('ayman','xwrkcgiqbeksczvwqgux')))
);
    alter table lead_inbox.installation enable row level security;
    revoke all on lead_inbox.installation from public,anon,authenticated,service_role;
    insert into lead_inbox.installation(agency,project_ref) values (expected_company,expected_ref);
  elsif to_regclass('lead_inbox.installation') is null then
    raise exception 'DESTINATION_GUARD_RELATION_MISSING';
  end if;
  if not exists(select 1 from pg_class r join pg_namespace n on n.oid=r.relnamespace where n.nspname='lead_inbox' and r.relname='installation' and r.relkind='r' and r.relrowsecurity and pg_get_userbyid(r.relowner)=current_user) then
      raise exception 'DESTINATION_GUARD_RELATION_CHANGED';
    end if;
    if (select count(*) from lead_inbox.installation)<>1 or not exists(select 1 from lead_inbox.installation where singleton and agency=expected_company and project_ref=expected_ref) then
      raise exception 'DESTINATION_PROJECT_MISMATCH';
    end if;
  if exists(select 1 from unnest(array['anon','authenticated','service_role']) role_name
            where has_table_privilege(role_name,'lead_inbox.installation','INSERT,UPDATE,DELETE,TRUNCATE')) then
    raise exception 'UNEXPECTED_REGISTRY_WRITE_ACCESS';
  end if;
end;
$bind$;
commit;

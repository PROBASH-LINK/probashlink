-- Preserve the original notice ID and its closed episodes across newly approved SLA thresholds.
begin;
set local lock_timeout='3s';
set local search_path=pg_catalog,lead_routing;
-- Keep episode-aware reporting so previously closed and reopened notices remain correctly counted.
do $change$ declare definition text; begin
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.app_marketplace_operations_tick()')) is distinct from '9511ac36858d32c96be448717342cfa3'
 then raise exception 'Unexpected public.app_marketplace_operations_tick revision'; end if;
select pg_get_functiondef('public.app_marketplace_operations_tick()'::regprocedure) into definition;
 definition:=replace(definition,$old$with due as materialized(
  select d.*,marketplace_sla_revision(d.agency,d.kind,d.audience,statement_timestamp()) as rule_version
  from marketplace_due_internal_notices(null,null) d
 ),$old$,$new$with due as materialized(select * from marketplace_due_internal_notices(null,null)),$new$);
 definition:=replace(definition,$old$insert into marketplace_sla_notice as existing(conversation,owner_version,agency,staff,kind,audience,began_at,rule_version)
  select conversation,owner_version,agency,staff,kind,audience,began_at,rule_version from due
  on conflict(conversation,owner_version,agency,kind,audience,began_at) do update
    set closed_at=null,opened_at=statement_timestamp(),rule_version=excluded.rule_version
    where existing.closed_at is not null and excluded.rule_version>coalesce(existing.rule_version,
      marketplace_sla_revision(existing.agency,existing.kind,existing.audience,existing.opened_at))
  returning 1$old$,$new$insert into marketplace_sla_notice(conversation,owner_version,agency,staff,kind,audience,began_at)
  select conversation,owner_version,agency,staff,kind,audience,began_at from due on conflict do nothing returning 1$new$);
 execute definition;
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.app_marketplace_operations_tick()')) is distinct from 'e0ed7e60fe60f00e2d5a987643379574'
 then raise exception 'Unexpected public.app_marketplace_operations_tick revision'; end if;
end $change$;
commit;

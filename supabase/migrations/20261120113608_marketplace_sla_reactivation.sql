-- Preserve the original notice ID and its closed episodes across newly approved SLA thresholds.
begin;
set local lock_timeout='3s';
set local search_path=pg_catalog,lead_routing;
do $$ begin
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.app_marketplace_operations_tick()')) is distinct from 'e0ed7e60fe60f00e2d5a987643379574'
 then raise exception 'Unexpected public.app_marketplace_operations_tick revision'; end if;
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.app_master_marketplace_operations(uuid,text)')) is distinct from '830149dbb1f1b594556f6d8008c85ab7'
 then raise exception 'Unexpected public.app_master_marketplace_operations revision'; end if;
end $$;

alter table lead_routing.marketplace_sla_notice add column rule_version bigint;
create table lead_routing.marketplace_sla_episode (
 notice_id bigint not null references lead_routing.marketplace_sla_notice(id),
 rule_version bigint not null, opened_at timestamptz not null, closed_at timestamptz not null,
 primary key(notice_id,rule_version)
);
alter table lead_routing.marketplace_sla_episode enable row level security;
revoke all on lead_routing.marketplace_sla_episode from public,anon,authenticated,service_role;

-- One effective revision per audience. Editing the manager delay cannot reissue a Staff reminder.
create function lead_routing.marketplace_sla_revision(p_agency text,p_kind text,p_audience text,p_at timestamptz)
returns bigint language sql stable set search_path=pg_catalog,lead_routing as $$
 select case when p_kind='overdue_followup' and p_audience='staff' then 0 else
   coalesce((select max(changes.version) from (
     select h.version, v.minutes, lag(v.minutes) over(order by h.version) prior_minutes
     from marketplace_sla_history h
     cross join lateral (select case when p_audience='staff' then h.staff_minutes else h.manager_minutes end as minutes) v
     where h.agency=p_agency and h.kind=p_kind and h.changed_at<=p_at
   ) changes where changes.minutes is distinct from changes.prior_minutes),0) end
$$;
revoke all on function lead_routing.marketplace_sla_revision(text,text,text,timestamptz) from public,anon,authenticated,service_role;

create function lead_routing.marketplace_archive_sla_episode() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
 insert into marketplace_sla_episode(notice_id,rule_version,opened_at,closed_at)
 values(old.id,coalesce(old.rule_version,marketplace_sla_revision(old.agency,old.kind,old.audience,old.opened_at)),old.opened_at,old.closed_at);
 return new;
end $$;
revoke all on function lead_routing.marketplace_archive_sla_episode() from public,anon,authenticated,service_role;
create trigger marketplace_archive_sla_episode before update of closed_at on lead_routing.marketplace_sla_notice
 for each row when (old.closed_at is not null and new.closed_at is null) execute function lead_routing.marketplace_archive_sla_episode();

do $change$ declare definition text; begin
select pg_get_functiondef('public.app_marketplace_operations_tick()'::regprocedure) into definition;
 definition:=replace(definition,$old$with due as materialized(select * from marketplace_due_internal_notices(null,null)),$old$,$new$with due as materialized(
  select d.*,marketplace_sla_revision(d.agency,d.kind,d.audience,statement_timestamp()) as rule_version
  from marketplace_due_internal_notices(null,null) d
 ),$new$);
 definition:=replace(definition,$old$insert into marketplace_sla_notice(conversation,owner_version,agency,staff,kind,audience,began_at)
  select conversation,owner_version,agency,staff,kind,audience,began_at from due on conflict do nothing returning 1$old$,$new$insert into marketplace_sla_notice as existing(conversation,owner_version,agency,staff,kind,audience,began_at,rule_version)
  select conversation,owner_version,agency,staff,kind,audience,began_at,rule_version from due
  on conflict(conversation,owner_version,agency,kind,audience,began_at) do update
    set closed_at=null,opened_at=statement_timestamp(),rule_version=excluded.rule_version
    where existing.closed_at is not null and excluded.rule_version>coalesce(existing.rule_version,
      marketplace_sla_revision(existing.agency,existing.kind,existing.audience,existing.opened_at))
  returning 1$new$);
 execute definition;
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.app_marketplace_operations_tick()')) is distinct from '9511ac36858d32c96be448717342cfa3'
 then raise exception 'Unexpected public.app_marketplace_operations_tick revision'; end if;
select pg_get_functiondef('public.app_master_marketplace_operations(uuid,text)'::regprocedure) into definition;
 definition:=replace(definition,$old$from marketplace_sla_notice n where p_agency is null or p_agency=n.agency)) into result from conditions;$old$,$new$from (select n.agency,n.opened_at,n.closed_at from marketplace_sla_notice n
     union all select n.agency,e.opened_at,e.closed_at from marketplace_sla_episode e
       join marketplace_sla_notice n on n.id=e.notice_id) n
   where p_agency is null or p_agency=n.agency)) into result from conditions;$new$);
 execute definition;
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.app_master_marketplace_operations(uuid,text)')) is distinct from '2bf40cb4fa9f1893f8ab1a70c1047baf'
 then raise exception 'Unexpected public.app_master_marketplace_operations revision'; end if;
end $change$;
commit;

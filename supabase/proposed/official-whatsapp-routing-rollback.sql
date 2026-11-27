-- Operational rollback only. Preserve every accepted event and all Staff ownership history.
begin;
set local lock_timeout='4s';
do $rollback$
declare saved lead_routing.official_wa_release_baseline%rowtype; job bigint;
begin
  select * into strict saved from lead_routing.official_wa_release_baseline;
  if not pg_try_advisory_xact_lock(hashtextextended('official-wa-central-release',0))
    or saved.installed_allocator is distinct from md5(pg_get_functiondef('lead_routing.assign_pending(bigint,text)'::regprocedure))
    or md5(saved.allocator)<>'a26f4d58909dc5e510c536e108e1b1da' or md5(saved.receiver)<>'7267da3fffd74cf49c0143cbb54e0a11'
    or (select prosrc from pg_proc where oid='public.official_meta_accept(jsonb)'::regprocedure) is distinct from 'select lead_routing.official_wa_route_batch(events,null)'
    then raise exception 'Unexpected release state'; end if;
  select jobid into strict job from cron.job where jobname='official-wa-eligible-retry' and command='select lead_routing.retry_official_wa()';
  perform cron.unschedule(job);
  execute saved.allocator;
  execute saved.receiver;
  revoke execute on function public.official_meta_accept_routed(jsonb) from service_role;
end $rollback$;
commit;

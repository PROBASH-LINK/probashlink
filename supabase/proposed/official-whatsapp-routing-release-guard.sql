set local lock_timeout='4s';
set local statement_timeout='45s';
do $guard$
begin
  if not pg_try_advisory_xact_lock(hashtextextended('official-wa-central-release',0))
    or md5(pg_get_functiondef('lead_routing.assign_pending(bigint,text)'::regprocedure)) is distinct from 'a26f4d58909dc5e510c536e108e1b1da'
    or md5(pg_get_functiondef('public.official_meta_accept(jsonb)'::regprocedure)) is distinct from '7267da3fffd74cf49c0143cbb54e0a11'
    or to_regprocedure('public.official_meta_accept_routed(jsonb)') is not null
    then raise exception 'Central receiver or allocator changed; abort release'; end if;
end $guard$;
create table lead_routing.official_wa_release_baseline as select
  pg_get_functiondef('lead_routing.assign_pending(bigint,text)'::regprocedure) as allocator,
  pg_get_functiondef('public.official_meta_accept(jsonb)'::regprocedure) as receiver,
  null::text as installed_allocator;
alter table lead_routing.official_wa_release_baseline enable row level security;
revoke all on lead_routing.official_wa_release_baseline from public,anon,authenticated,service_role;

-- Pause Central attestations; stored data, reviewed evidence and other functions remain available.
begin;
do $guard$ begin
  if current_user<>'postgres' or (select system_identifier::text from pg_control_system())<>'7699971176371556995'
    or (select proowner::regrole::text from pg_proc where oid='public.app_thawabet_snapshot_ownership()'::regprocedure)
     <>'thawabet_ownership_attestor' then raise exception 'UNVERIFIED_ATTESTOR'; end if;
end $guard$;
grant thawabet_ownership_attestor to postgres;
revoke execute on function public.app_thawabet_snapshot_ownership() from public,anon,authenticated,service_role;
revoke thawabet_ownership_attestor from postgres;
commit;

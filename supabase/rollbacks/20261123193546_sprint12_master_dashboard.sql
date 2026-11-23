-- Review separately. Stop Sprint 12 writers and roll back the application first. Keep all grants
-- and audit rows. Restore the Sprint 11 entry point only when doing so cannot restore suspended access.
begin;
set local lock_timeout='5s';
lock table app_private.s12_agency_access in access exclusive mode;
do $$begin
  if exists(select from app_private.s12_agency_access where state='suspended') then
    raise exception 'SUSPENDED_AGENCIES_REQUIRE_EQUIVALENT_ENFORCEMENT'; end if;
end $$;
revoke all on function public.s12_master_agencies(text,int,int),public.s12_master_users(text,int,int),
  public.s12_master_user(uuid),public.s12_master_overview(),public.s12_master_activity(int,int),
  public.s12_set_agency_access(text,text,text,boolean),public.s12_set_user_grant(uuid,text,text,text,text[],timestamptz,text,boolean)
  from public,anon,authenticated,service_role;
drop trigger s12_touch_subject on app_private.s11_audit;
drop trigger s12_check_grant_agency on app_private.s11_agency_grants;
drop function public.s11_access_context();
alter function app_private.s11_access_context() set schema public;
grant execute on function public.s11_access_context() to authenticated;
notify pgrst,'reload schema';
commit;

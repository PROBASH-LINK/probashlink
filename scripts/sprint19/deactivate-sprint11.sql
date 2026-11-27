-- Final step of a separately approved structural downgrade. Keep all grants, identities and audit records.
begin;
set local search_path=pg_catalog;
set local lock_timeout='5s';
do $preflight$
begin
  if exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and p.proname~'^s1[2-8]_' and has_function_privilege('authenticated',p.oid,'EXECUTE')) then
     raise exception 'Higher Sprint entry points still active'; end if;
end $preflight$;
revoke execute on function public.s11_access_context(),
 public.s11_set_platform_master(uuid,text,timestamptz,boolean),
 public.s11_set_agency_grant(uuid,text,text,text,text[],timestamptz,boolean) from authenticated;
notify pgrst,'reload schema';
commit;

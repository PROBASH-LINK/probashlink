-- Reviewed target mahmuda pkvklrqjievifymscozs. Connection helpers only. Creates no accounts or grants to people.
begin read only;
do $guard$
begin
 if not exists(select 1 from lead_inbox.installation where singleton and agency='mahmuda' and project_ref='pkvklrqjievifymscozs') then raise exception 'WRONG_DESTINATION_PROJECT'; end if;
end;
$guard$;
select 'mahmuda' company,'pkvklrqjievifymscozs' project_ref, to_regclass('mahmuda.staff_list') is not null staff_table,
 to_regclass('mahmuda_private.memberships') is not null memberships,
 to_regprocedure('public.app_my_mahmuda_access()') is not null native_access,
 to_regprocedure('app_private.session_is_active()') is not null native_session_check,
 (select relrowsecurity from pg_class where oid=to_regclass('company_binding_private.member')) binding_rls,
 (select count(*) from company_binding_private.member where enabled) enabled_mappings,
 (select count(*) from company_binding_private.member where company<>'mahmuda' or project_ref<>'pkvklrqjievifymscozs') foreign_mappings;
select n.nspname,p.proname,md5(pg_get_functiondef(p.oid)) as fingerprint,p.prosecdef as security_definer,
 has_function_privilege('anon',p.oid,'execute') anon_execute,has_function_privilege('authenticated',p.oid,'execute') authenticated_execute,
 has_function_privilege('service_role',p.oid,'execute') service_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname='company_business_binding'
order by 1,2;
commit;

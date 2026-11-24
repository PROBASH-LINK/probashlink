-- Metadata only. Result contains no function bodies, account IDs or business rows.
select n.nspname as schema_name,p.proname as name,
 pg_get_function_identity_arguments(p.oid) as arguments,
 pg_get_function_result(p.oid) as result,
 p.prosecdef as security_definer,p.provolatile::text as volatility,
 coalesce((select v from unnest(p.proconfig) v where v like 'search_path=%'),'') as search_path,
 encode(sha256(convert_to(replace(pg_get_functiondef(p.oid),chr(13)||chr(10),chr(10)),'UTF8')),'hex') as definition_sha256,
 encode(sha256(convert_to(replace(p.prosrc,chr(13)||chr(10),chr(10)),'UTF8')),'hex') as body_sha256,
 has_function_privilege('anon',p.oid,'EXECUTE') as anon,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated,
 has_function_privilege('service_role',p.oid,'EXECUTE') as service_role,
 exists(select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee=0 and a.privilege_type='EXECUTE') as public_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prokind='f' and p.proname~'^s1[1-8]_'
order by p.proname,pg_get_function_identity_arguments(p.oid);

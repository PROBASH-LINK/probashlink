-- Run as an authorized catalog reader with search_path=pg_catalog. Returns three digests only.
-- Names, human/business records, role memberships and function bodies are excluded from the response.
with f as (
 select p.oid,n.nspname,p.proname
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname in ('public','app_private') and p.prokind='f' and p.proname~'^s1[1-8]_'
), c as (
 select c.oid,n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='app_private' and c.relkind in ('r','p') and c.relname~'^s1[1-8]_'
), objects(kind,identity,contract) as (
 select 'functions',format('%I.%I(%s)',f.nspname,f.proname,pg_get_function_identity_arguments(f.oid)),
 jsonb_build_array(encode(sha256(convert_to(replace(pg_get_functiondef(f.oid),chr(13)||chr(10),chr(10)),'UTF8')),'hex'),
   (select jsonb_agg(has_function_privilege(r,f.oid,'EXECUTE') order by r collate "C") from unnest(array['anon','authenticated','service_role']) r))
 from f
 union all
 select 'relations',c.nspname||'.'||c.relname,jsonb_build_array(c.relrowsecurity,c.relforcerowsecurity,
   (select jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull) order by a.attnum)
    from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
   (select jsonb_agg(jsonb_build_array(r,v,has_table_privilege(r,c.oid,v)) order by r collate "C",v collate "C")
    from unnest(array['anon','authenticated','service_role']) r cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) v),
   (select jsonb_agg(jsonb_build_array(p.polname,p.polcmd,p.polpermissive,pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid),
     (select jsonb_agg(case when grantee=0 then 'PUBLIC' else pg_get_userbyid(grantee) end order by case when grantee=0 then 'PUBLIC' else pg_get_userbyid(grantee) end collate "C") from unnest(p.polroles) grantee)) order by p.polname collate "C")
    from pg_policy p where p.polrelid=c.oid))
 from c
 union all
 select 'table_guards',c.nspname||'.'||c.relname||'.'||t.tgname,jsonb_build_array(t.tgenabled,pg_get_triggerdef(t.oid))
 from c join pg_trigger t on t.tgrelid=c.oid where not t.tgisinternal
)
select kind,count(*)::integer as objects,
 encode(sha256(convert_to(jsonb_agg(jsonb_build_array(identity,contract) order by identity collate "C")::text,'UTF8')),'hex') as sha256
from objects group by kind order by kind collate "C";

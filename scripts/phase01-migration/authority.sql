-- Run with search_path=pg_catalog; fingerprint only the phase's owned surface.
-- Includes direct ACL/grantors, column grants, indexes/constraints, triggers, enum labels and gateway attributes.
with namespaces as (
 select oid,nspname from pg_namespace where nspname in ('public','app_private','s16_marketing_gateway')
), rel as (
 select c.*,n.nspname from pg_class c join namespaces n on n.oid=c.relnamespace
 where c.relname~'^s1[1-8]_' and c.relkind in ('r','p','S','v','m')
), objects(kind,identity,item) as (
 select 'routine',n.nspname||'.'||p.proname||'('||oidvectortypes(p.proargtypes)||')',
 jsonb_build_array(pg_get_userbyid(p.proowner),p.prosecdef,p.proconfig,case when n.nspname='s16_marketing_gateway' then md5(pg_get_functiondef(p.oid)) end,
  (select jsonb_agg(jsonb_build_array(pg_get_userbyid(a.grantor),case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,a.privilege_type,a.is_grantable)
   order by pg_get_userbyid(a.grantor) collate "C",a.grantee=0,pg_get_userbyid(a.grantee) collate "C",a.privilege_type collate "C",a.is_grantable)
   from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a))
 from pg_proc p join namespaces n on n.oid=p.pronamespace where p.proname~'^s1[1-8]_' or n.nspname='s16_marketing_gateway'
 union all
 select 'relation',r.nspname||'.'||r.relname,jsonb_build_array(pg_get_userbyid(r.relowner),r.relkind,r.relrowsecurity,r.relforcerowsecurity,
 (select jsonb_agg(x::text order by x::text collate "C") from unnest(r.relacl) x),
 (select jsonb_agg(jsonb_build_array(a.attname,a.attidentity,a.attgenerated,a.attnotnull,
  pg_get_expr(d.adbin,d.adrelid),(select jsonb_agg(x::text order by x::text collate "C") from unnest(a.attacl) x)) order by a.attnum)
  from pg_attribute a left join pg_attrdef d on (d.adrelid,d.adnum)=(a.attrelid,a.attnum) where a.attrelid=r.oid and a.attnum>0 and not a.attisdropped))
 from rel r
 union all
 select 'constraint',r.nspname||'.'||r.relname||'.'||c.conname,to_jsonb(array[c.convalidated::text,pg_get_constraintdef(c.oid)])
 from pg_constraint c join rel r on r.oid=c.conrelid
 union all
 select 'index',r.nspname||'.'||i.relname,to_jsonb(array[ix.indisvalid::text,ix.indisready::text,pg_get_indexdef(i.oid)])
 from pg_index ix join rel r on r.oid=ix.indrelid join pg_class i on i.oid=ix.indexrelid
 union all
 select 'enum',n.nspname||'.'||t.typname,jsonb_build_array(pg_get_userbyid(t.typowner),
 (select jsonb_agg(e.enumlabel order by e.enumsortorder) from pg_enum e where e.enumtypid=t.oid),
 (select jsonb_agg(a::text order by a::text collate "C") from unnest(t.typacl) a))
 from pg_type t join namespaces n on n.oid=t.typnamespace where t.typname~'^s1[1-8]_' and t.typtype='e'
 union all
 select 'schema',n.nspname,jsonb_build_array(pg_get_userbyid(n.nspowner),(select jsonb_agg(a::text order by a::text collate "C") from unnest(n.nspacl) a)) from pg_namespace n where n.nspname='s16_marketing_gateway'
 union all
 select 'role',r.rolname,jsonb_build_array(r.rolsuper,r.rolinherit,r.rolcreaterole,r.rolcreatedb,r.rolcanlogin,r.rolreplication,r.rolbypassrls,
  (select jsonb_agg(jsonb_build_array(pg_get_userbyid(m.roleid),pg_get_userbyid(m.member),pg_get_userbyid(m.grantor),m.admin_option,m.inherit_option,m.set_option)
   order by pg_get_userbyid(m.roleid) collate "C",pg_get_userbyid(m.member) collate "C",pg_get_userbyid(m.grantor) collate "C") from pg_auth_members m where r.oid in (m.roleid,m.member)))
 from pg_roles r where r.rolname='s16_marketing_gateway'
)
select encode(sha256(convert_to(coalesce(jsonb_agg(jsonb_build_array(kind,identity,item) order by kind collate "C",identity collate "C")::text,'[]'),'UTF8')),'hex') as sha256 from objects;

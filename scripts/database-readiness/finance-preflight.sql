-- Read-only operator check for the previously approved, exact Central finance patch.
-- Independently pin both the package guard and the authority called by the finance reader.
with routines(name,oid,expected_before,expected_after,expected_body) as (
 values
 ('reader',to_regprocedure('public.master_company_finance_read(text,text,text)'),
   'b890a86aa5b379a295ddc81ddb6dd1fa','bdeb1fade177939a372adaba9150173c',null),
 ('package_authority',to_regprocedure('public.company_master_workspace_caller(text)'),
   'f121327b038fb0f96f0391663f279228',null,'0b7c8ac514b0d756e7973b9d4fc55ad2'),
 ('runtime_authority',to_regprocedure('finance_workspace_private.actor(text)'),
   'a07d7a202935581b7c5de951bbb7b638',null,'7ab3750fb25c7769b55e6505823dc913')
)
select r.name, case when p.oid is null then 'missing'
 when p.proowner<>'postgres'::regrole or not p.prosecdef or p.provolatile<>'s'
   or not coalesce('search_path=""'=any(p.proconfig),false) then 'authority_drift'
 when r.name='reader' and md5(p.proacl::text) is distinct from '06c8bd810f2d9a52a993cd903c13793a' then 'acl_drift'
 when r.expected_body is not null and md5(p.prosrc) is distinct from r.expected_body then 'body_drift'
 when md5(pg_get_functiondef(p.oid))=r.expected_before then 'matches_baseline'
 when md5(pg_get_functiondef(p.oid))=r.expected_after then 'matches_reviewed_result'
 else 'definition_drift' end as state,
 encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') as definition_sha256
from routines r left join pg_proc p on p.oid=r.oid order by r.name;

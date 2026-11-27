-- Use recorded assignment and first known reply only for the Sprint 16 response-time metric.
begin;
set local search_path = pg_catalog;
set local lock_timeout = '3s';
set local statement_timeout = '45s';

do $metric$
declare
  target oid := to_regprocedure('app_private.s16_summary(text,jsonb,boolean)');
  original text;
  revised text;
  before_md5 constant text := '3464f271e31448f88ae38e9053c56d57';
  after_md5 constant text := 'e9739a08235d855c6c675c218d03c170';
begin
  if current_user <> 'postgres' or current_setting('server_version_num')::integer / 10000 <> 17
    or not exists (
      select from pg_proc p where p.oid=target and p.proowner='postgres'::regrole
        and not exists (select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee<>p.proowner)
    ) then
    raise exception 'Unexpected Sprint 16 metric owner or privileges' using errcode='55000';
  end if;
  if to_regclass('lead_routing.phase4_inquiry_facts') is not null then
    raise exception 'Original inquiry facts now exist; review the active source' using errcode='55000';
  end if;
  if exists (
    select from (values
      ('lead_routing.marketplace_assignment_details','e3a3c20b42840349228efcd189b953e6'),
      ('lead_routing.recorded_report_facts','535650a4addc8e7743a29e00eea9d1f1'),
      ('lead_routing.recorded_report_human_replies','ea375374cfb3990c4885aa366bb9ba93')
    ) pin(name,expected_md5)
    where not exists (select from pg_class c where c.oid=to_regclass(pin.name) and c.relkind='v'
      and c.relowner='postgres'::regrole and c.reloptions=array['security_invoker=true']
      and md5(pg_get_viewdef(c.oid))=pin.expected_md5 and not exists (
        select from pg_attribute col cross join lateral aclexplode(col.attacl) a
        where col.attrelid=c.oid and a.grantee<>c.relowner) and not exists (
        select from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee<>c.relowner))
  ) then
    raise exception 'Unverified recorded inquiry clocks or source privileges' using errcode='55000';
  end if;
  if exists (select from lead_routing.conversation c
    left join lead_routing.recorded_report_facts f on (f.id,f.agency,f.staff)=(c.id,c.agency,c.staff)
    where c.staff is not null and c.agency in ('alislah','srp','thawabet','mahmuda','ayman')
    group by c.id having count(f.id)<>1) then
    raise exception 'Recorded source cannot account for every assignment' using errcode='55000';
  end if;
  original := pg_get_functiondef(target);
  if md5(original)=after_md5 then return; end if;
  revised := replace(original,'lead_routing.phase4_inquiry_facts','lead_routing.recorded_report_facts');
  if md5(original)<>before_md5 or md5(revised)<>after_md5 then
    raise exception 'Sprint 16 summary differs from reviewed definition' using errcode='55000';
  end if;
  execute revised;
  if md5(pg_get_functiondef(target))<>after_md5 then
    raise exception 'Failed to verify Sprint 16 metric change';
  end if;
end $metric$;
commit;

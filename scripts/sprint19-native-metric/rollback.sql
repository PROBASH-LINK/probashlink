-- Restore the original Sprint 16 metric source and stage fingerprints.
begin;
set local search_path = pg_catalog;
set local lock_timeout = '3s';
set local statement_timeout = '45s';

do $metric$
declare
  target oid := to_regprocedure('app_private.s16_summary(text,jsonb,boolean)');
  original text;
  revised text;
  before_md5 constant text := 'e9739a08235d855c6c675c218d03c170';
  after_md5 constant text := '3464f271e31448f88ae38e9053c56d57';
begin
  if current_user <> 'postgres' or current_setting('server_version_num')::integer / 10000 <> 17
    or not exists (
      select from pg_proc p where p.oid=target and p.proowner='postgres'::regrole
        and not exists (select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee<>p.proowner)
    ) then
    raise exception 'Unexpected Sprint 16 metric owner or privileges' using errcode='55000';
  end if;
  -- Restore the approved original even when its optional source is unavailable.
  original := pg_get_functiondef(target);
  if md5(original)=after_md5 then return; end if;
  revised := replace(original,'lead_routing.recorded_report_facts','lead_routing.phase4_inquiry_facts');
  if md5(original)<>before_md5 or md5(revised)<>after_md5 then
    raise exception 'Sprint 16 summary differs from reviewed definition' using errcode='55000';
  end if;
  execute revised;
  if md5(pg_get_functiondef(target))<>after_md5 then
    raise exception 'Failed to verify Sprint 16 metric change';
  end if;
end $metric$;
commit;

-- Restore/revert dependent Sprint readers and writers first. Their dynamic SQL is not always a catalog dependency.
begin;
set local search_path=pg_catalog;
set local lock_timeout='3s';
set local statement_timeout='45s';
do $rollback$
declare v oid:=to_regclass('lead_routing.marketplace_work_items');
  f oid:=to_regprocedure('public.app_marketplace_save_work(text,bigint,text,timestamptz,text,text,bigint)');
begin
  if current_user<>'postgres' or exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('app_private','public') and p.proname ~ '^s1[3-8]_') then
    raise exception 'Restore dependent Sprint definitions before removing the native work adapter' using errcode='55000';
  end if;
  if exists(select from pg_proc p where p.oid<>coalesce(f,0) and p.pronamespace <> pg_my_temp_schema() and p.prokind='f'
    and p.prosrc ~* '\m(marketplace_work_items|app_marketplace_save_work)\M') then
    raise exception 'Restore the dependent native work consumer first' using errcode='55000';
  end if;
  if not exists(select from pg_class c where c.oid=v and c.relkind='v' and c.relowner='postgres'::regrole
    and c.reloptions=array['security_invoker=true'] and obj_description(c.oid,'pg_class')='probashlink:sprint19:native-work:v1'
    and md5(pg_get_viewdef(c.oid))='3eb744bb4dd70ac35941508c674a1934'
    and not exists(select from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee<>c.relowner)
    and not exists(select from pg_attribute att cross join lateral aclexplode(att.attacl) a
        where att.attrelid=c.oid and att.attnum>0 and not att.attisdropped and a.grantee<>c.relowner))
    or not exists(select from pg_proc p where p.oid=f and p.proowner='postgres'::regrole
    and obj_description(p.oid,'pg_proc')='probashlink:sprint19:native-work:v1'
    and md5(pg_get_functiondef(p.oid))='fbe34f0a4923ae41b147268fbaf12a60'
    and not exists(select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee<>p.proowner)) then
    raise exception 'Native work identity, grant, definition or provenance differs' using errcode='55000';
  end if;
end $rollback$;
drop function public.app_marketplace_save_work(text,bigint,text,timestamptz,text,text,bigint) restrict;
drop view lead_routing.marketplace_work_items restrict;
commit;

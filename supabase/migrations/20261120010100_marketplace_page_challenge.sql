-- Central dependency: 20261120010000_marketplace_communication.
-- The existing /page GET independently checks the secret, challenge and Page token identity.
-- Recording a challenge never enables intake or adds a Meta subscription.
begin;
do $preflight$
declare implementation oid := to_regprocedure('public.app_marketplace_page_verify(text)');
begin
  if implementation is null or
     (select md5(regexp_replace(prosrc,'[[:space:]]+','','g')) from pg_proc where oid=implementation)
       not in ('75b9fa74335fbb1079edcc76c9f210b2','587ba6e2405cd1ca00a96f061d5a9c73') then
    raise exception 'Page challenge prerequisite has changed';
  end if;
  if has_function_privilege('anon',implementation,'execute')
     or has_function_privilege('authenticated',implementation,'execute')
     or not has_function_privilege('service_role',implementation,'execute') then
    raise exception 'Page challenge privileges have changed';
  end if;
end $preflight$;
create or replace function public.app_marketplace_page_verify(p_page text)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
  update marketplace_page set verified_at=now(), webhook_verified_at=now()
  where singleton and page_id='1444015505466912' and page_id=p_page;
  return found;
end $$;
-- CREATE OR REPLACE preserves the existing owner and service-only EXECUTE grants.
commit;

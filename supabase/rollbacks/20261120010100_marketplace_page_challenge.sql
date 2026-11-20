-- Revert this isolated challenge-only migration on the originally disabled Page.
-- This guard refuses to overwrite subsequent code or enrollment. With the original
-- pre-change snapshot, both verification timestamps were NULL. No other rows change.
begin;
do $rollback$
begin
  if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.app_marketplace_page_verify(text)'))
     is distinct from '047b2c298106c900146f9e35c2a10c38' then
    raise exception 'Challenge implementation has changed; inspect before rollback';
  end if;
  perform from lead_routing.marketplace_page where singleton and page_id='1444015505466912' and not enabled for update;
  if not found then raise exception 'Page state has changed; inspect before rollback'; end if;
end $rollback$;
CREATE OR REPLACE FUNCTION public.app_marketplace_page_verify(p_page text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'lead_routing'
AS $function$
begin
 update marketplace_page set verified_at=now(),webhook_verified_at=now() where page_id=p_page and enabled;
 return found;
end $function$;
update lead_routing.marketplace_page set verified_at=null,webhook_verified_at=null
where singleton and page_id='1444015505466912' and not enabled;
commit;

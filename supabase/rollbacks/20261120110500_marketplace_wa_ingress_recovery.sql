-- Restore the exact historical dispatcher and stop the new job; retain any recoverable messages.
begin;
set local lock_timeout='3s';
-- Wait for admissions that reached the existing dispatcher's FOR SHARE. A
-- caller that was already waiting can still finish through the passthrough below.
lock table lead_routing.ingress_control in exclusive mode;
do $pause$
declare f regprocedure:='public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)'::regprocedure;
 original text:='return public.app_marketplace_whatsapp(p_account,p_event,p_recipient,p_at,p_content);';
 replacement text:='return lead_routing.apply_or_hold_wa_message(p_account,p_event,p_recipient,p_at,p_content);';
 digest text;
begin
 -- A successful intake response may already have handed this queue ownership.
 -- Do not stop its only timer until all acknowledged work is resolved or reviewed.
 lock table lead_routing.marketplace_signed_event in share mode;
 if exists(select from lead_routing.marketplace_signed_event where next_at is not null) then
   raise exception 'WhatsApp recovery work is pending; keep the active route and retry rollback after resolution';
 end if;
 select md5(prosrc) into strict digest from pg_proc where oid=f;
 if digest='5c1817b78c2ef8c14e5a143699c79e8e' then execute replace(pg_get_functiondef(f),replacement,original);
 elsif digest<>'498a7b85172b6c1564bfce336eb4d8f2' then raise exception 'Unexpected WhatsApp dispatcher revision'; end if;
 if (select md5(prosrc) from pg_proc where oid=f)<>'498a7b85172b6c1564bfce336eb4d8f2' then raise exception 'Rollback revision mismatch'; end if;
 perform cron.unschedule(jobid) from cron.job where jobname='probashlink-wa-ingress-recovery' and username=current_user
   and database=current_database() and command='select lead_routing.process_due_wa_messages()';
end $pause$;
create or replace function lead_routing.apply_or_hold_wa_message(
 p_account text,p_event text,p_recipient text,p_at timestamptz,p_content jsonb)
returns text language sql set search_path=pg_catalog as $$
 select public.app_marketplace_whatsapp(p_account,p_event,p_recipient,p_at,p_content)
$$;
commit;

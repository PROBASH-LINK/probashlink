-- Final, read-only authorization for the official WhatsApp marketplace AI worker.
-- No historical writes, public grants or changes to existing receiver functions.
begin;
set local lock_timeout='3s';
create function public.app_official_whatsapp_ai_dispatch_allowed(p_id uuid,p_lease uuid,p_recipient text)
returns boolean language sql stable security definer set search_path='' as $function$
 select exists (
   select from lead_routing.marketplace_triage j
   join lead_routing.conversation c on c.id=j.conversation and c.account='1316430438228100' and c.closed_at is null
   join lead_routing.marketplace_inquiry i on i.conversation=c.id and i.channel='whatsapp'
   join lead_routing.marketplace_transport_attempt a on a.id=j.id and a.channel='whatsapp'
   cross join lateral lead_routing.marketplace_transport_target(c.id) destination
   where j.id=p_id and j.lease=p_lease and j.state='sending' and p_recipient ~ '^[0-9]{5,30}$'
     and (destination.channel,destination.recipient)=('whatsapp',p_recipient)
     and a.peer_hash=pg_catalog.sha256(pg_catalog.convert_to(p_recipient,'UTF8'))
     and a.provider_id is null and a.delivery is null
     and a.started_at between clock_timestamp()-interval '2 minutes' and clock_timestamp()
     and exists (select from lead_routing.marketplace_agent_control g where g.singleton and g.enabled)
     and not exists (select from lead_routing.marketplace_staff_reply r where r.conversation=c.id)
     and not exists (select from lead_routing.marketplace_triage newer where newer.conversation=c.id and newer.created_at>j.created_at)
 )
$function$;
revoke all on function public.app_official_whatsapp_ai_dispatch_allowed(uuid,uuid,text)
 from public,anon,authenticated,service_role;
grant execute on function public.app_official_whatsapp_ai_dispatch_allowed(uuid,uuid,text) to service_role;
do $audit$
begin
 if exists (select 1 from pg_proc p cross join lateral aclexplode(p.proacl) a
   where p.oid='public.app_official_whatsapp_ai_dispatch_allowed(uuid,uuid,text)'::regprocedure
   and a.privilege_type='EXECUTE' and a.grantee not in(p.proowner,'service_role'::regrole::oid)) then
   raise exception 'Unexpected grant on internal WhatsApp dispatch check';
 end if;
end $audit$;
commit;

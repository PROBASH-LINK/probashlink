-- Append inside the same transaction as official-whatsapp-automatic-routing.sql on Central.
-- The release operator pins the deployment target and original function definitions before installation.
do $activation$
declare e lead_routing.official_meta_event%rowtype;
begin
  if exists(select from cron.job where jobname='official-wa-eligible-retry') then
    raise exception 'Unexpected existing retry schedule'; end if;
  update lead_routing.agency set receiving=true where id='alislah' and not receiving and approved and connection_verified_until>now();
  if not found then raise exception 'AL ISLAH connection is not eligible'; end if;
  for e in select * from lead_routing.official_meta_event
    where id in (57,88,91,114) and channel='whatsapp' and account='1495328603655136' and kind='message'
      and thread is null and received_at>=now()-interval '24 hours'
      and lower(btrim(payload#>>'{text,body}'))='hello' and not (payload ?| array['context','referral'])
    order by id loop
    perform lead_routing.official_wa_route_batch(jsonb_build_array(jsonb_build_object(
      'channel',e.channel,'account',e.account,'peer',e.peer,'kind',e.kind,'key',e.event_key,'payload',e.payload)),e.id);
  end loop;
  perform cron.schedule('official-wa-eligible-retry','* * * * *','select lead_routing.retry_official_wa()');
  if has_function_privilege('authenticated','public.official_meta_accept(jsonb)','execute')
    or has_function_privilege('anon','public.official_meta_accept(jsonb)','execute')
    or not has_function_privilege('service_role','public.official_meta_accept(jsonb)','execute')
    or has_function_privilege('service_role','lead_routing.official_wa_route_batch(jsonb,bigint)','execute')
    then raise exception 'Receiver privilege postcheck failed'; end if;
end $activation$;

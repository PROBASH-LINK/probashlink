-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100. Reviewed against exact hosted definitions.
-- Read-only. Raises when the hosted definitions differ from the reviewed ones or the package is present.
begin read only;
do $check$
declare a record;
begin
  for a in select * from (values
    ('public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','8b3470fa13bd0d6ea6654efb673770f1'),
    ('lead_routing.assign_pending(bigint,text)','c15b13600b63893e35ef4b6a65770cba'),
    ('lead_routing.marketplace_operating_threads(text,bigint)','5426ed6b5893cb3cf5c10fd0de92321b'),
    ('public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','90a3208d4457f5894f5ff930cb23f5be'),
    ('lead_routing.apply_or_hold_wa_message(text,text,text,timestamptz,jsonb)','f52979a548877025d0dd75fa5fb2c90a'),
    ('lead_routing.process_due_wa_messages()','461b7f0fa36784e5343b7959c497f739'),
    ('lead_routing.persist_message(text,text,text,timestamptz,jsonb)','4225cd54036b7c98c734ae5c53fdd275'),
    ('lead_routing.marketplace_open_request(text,text,text,text,text,text,text,boolean)','b17f39bbfd34f093a83aac15704f0ec3'),
    ('lead_routing.marketplace_save(bigint,text,timestamptz,jsonb)','28a792d69f9cecc809fb58ff57c75053'),
    ('lead_routing.marketplace_stage_triage()','bb889d5af53bab9f34c4caa68c8a5089'),
    ('lead_routing.journal_owner()','77e4d28620cc623b87ef2def54be3822'),
    ('lead_routing.notify_communication_inbox()','8b8ff18dbe1cab247b433b41342a5b3a'),
    ('lead_routing.official_whatsapp_preference()','bb7cd95262515e119e48ed2488f944e6'),
    ('lead_routing.mahmuda_legacy_preference(text)','8d83bfcac6579bc11757922c38025cad'),
    ('lead_routing.marketplace_directory_staff()','6152b755ae5aa707e163de74b357f0cc'),
    ('lead_routing.marketplace_receiving_directory_staff()','3cddc09a8a2415d7b862a3ce81db968d'),
    ('lead_routing.mahmuda_chats_owned(text,boolean,bigint)','63086990f2eeff6677dafa44ba93e45c'),
    ('lead_routing.reply_inbox_routes(bigint)','33fb2c0f773082118b7b9d9beee5f23c'),
    ('lead_routing.marketplace_transport_target(bigint)','17df985e37013a44859c4f6495c6fc83'),
    ('lead_routing.marketplace_operating_conditions(text,bigint)','ea52925157fa50fd746d23745727ded2'),
    ('lead_routing.marketplace_due_internal_notices(text,bigint)','06bbe7594e70350ee630e186755bf953'),
    ('lead_routing.marketplace_handoff_words(text)','d80e4dd1cdfbba27e079424be685630d'),
    ('lead_routing.marketplace_open(text,text,text,text,text,text,text)','ee88aacff23873b1dffac8a42f1a89d7'),
    ('lead_routing.marketplace_complete_context(bigint,text,text,text,text)','61a48dc522fee127c3e4f93e5a9ade6b'),
    ('lead_routing.marketplace_route_new_handover()','5bfbd23b39be0bcf3a4e8ce3b6dfe260'),
    ('lead_routing.marketplace_localize_initial_reply()','bc4a5f5b9c68305f5dd99e8b16fcbd13'),
    ('lead_routing.marketplace_handoff_agencies(text)','84cad992d942a7ea5e8338d4fbfe4f28'),
    ('lead_routing.refresh_marketplace_directory(boolean)','fc0ff183678f4acd0a9844f5a2cc354b'),
    ('lead_routing.current_staff_can_receive(text,text,uuid)','f65974b033eeb2bbeff99ebebbc956b1'),
    ('lead_routing.assign_campaign_pending(bigint,text)','9f90226105306c2dc8475b7055365ff7'),
    ('lead_routing.require_marketplace_master(uuid)','17b645f3a6a8aea670249d9237bae584'),
    ('lead_routing.require_marketplace_writes()','fcda106eb6ea6ddf946022b2cc59d061')
  ) v(signature,digest) loop
    if md5(pg_get_functiondef(to_regprocedure(a.signature))) is distinct from a.digest then
      raise exception 'Unexpected function revision: %',a.signature;
    end if;
  end loop;
end $check$;
do $pre$
begin
  -- Ledgers kept by an earlier removal may remain. Any installed routine or schedule means the package is present.
  -- After 05-rollback.sql, run 07-remove.sql before installing again.
  if exists(select from pg_proc p where p.pronamespace='lead_routing'::regnamespace and p.proname like 'central_default_%')
    or to_regprocedure('public.app_central_default_monitor(uuid)') is not null
    or exists(select from pg_proc p where p.pronamespace='public'::regnamespace and p.proname='app_central_default_override')
    then raise exception 'Package already present'; end if;
  if not exists(select from lead_routing.ingress_control where account='1316430438228100' and new_peer_lane='central')
    or not exists(select from ai_private.channels where channel='whatsapp' and account_id='1316430438228100' and enabled
      and verified_at is not null and webhook_verified_at is not null)
    then raise exception 'Central WhatsApp binding or ingress unavailable'; end if;
  if not exists(select from lead_routing.agency a join lead_routing.marketplace_profile p on p.agency=a.id and p.published
      where a.id='mahmuda' and a.approved)
    then raise exception 'Default agency is not an approved published agency'; end if;
  if has_function_privilege('anon','public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','execute')
    or has_function_privilege('authenticated','public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','execute')
    then raise exception 'Unexpected public ingress permissions'; end if;
  if exists(select from cron.job where jobname='probashlink-central-default-recovery')
    then raise exception 'Recovery schedule already present'; end if;
end $pre$;
commit;

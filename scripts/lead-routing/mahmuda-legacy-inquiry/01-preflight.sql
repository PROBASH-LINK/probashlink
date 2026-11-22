-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100. Reviewed against exact hosted definitions.
begin read only;
do $check$
declare a record;
begin
  for a in select * from (values
    ('public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','332a0b646457fdce970b52871137abc4'),
    ('lead_routing.marketplace_transport_target(bigint)','ec9ecfdab03e65741fcb6504f9ed3197'),
    ('public.app_routing_begin_reply(bigint,uuid,bigint,uuid,text,text)','343ba79f935309da7407747b6686197b'),
    ('public.app_marketplace_verified_reply(text,bigint,bigint,uuid,uuid)','87fd38c44e77f5e91fa6d1ae8f857df8'),
    ('public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)','09ffedee532f05ea60dd3792282815f3'),
    ('public.app_routing_legacy_send_allowed(text)','2f6f6bf9007bf363b7e8cc6070ef2990'),
    ('public.app_official_whatsapp_take_over(text,bigint)','b856737f59a5a701618e620b5cd21155'),
    ('lead_routing.wa_cloud_project_receipt()','29d42f24ff9069287dcc4d2d9a83de84'),
    ('public.app_wa_cloud_receipt(text,text,text,uuid,text,timestamptz,integer)','abcf95ea0da9f75a369ee91797bd89fb'),
    ('lead_routing.wa_cloud_delivery_rows(bigint,text,timestamptz)','0fdcaf674629f4878b02f0e5cf6d9919'),
    ('lead_routing.marketplace_open_request(text,text,text,text,text,text,text,boolean)','b17f39bbfd34f093a83aac15704f0ec3'),
    ('lead_routing.assign_pending(bigint,text)','c15b13600b63893e35ef4b6a65770cba'),
    ('lead_routing.marketplace_save(bigint,text,timestamptz,jsonb)','28a792d69f9cecc809fb58ff57c75053'),
    ('lead_routing.official_whatsapp_preference()','bb7cd95262515e119e48ed2488f944e6'),
    ('public.app_marketplace_prepare_inbox_reply(text,bigint,bigint,uuid,text,boolean)','a1f78cca49f99dfab9d0ae3855597de6'),
    ('public.app_marketplace_staff_scope(text,bigint,bigint)','d43512a06b49d41454b9ff2796b17d79'),
    ('public.app_marketplace_inbox_detail(text,text,bigint,timestamptz,text,bigint)','d5a292dd1ee95be07f7453ffadfc0f1f'),
    ('lead_routing.reply_inbox_routes(bigint)','33fb2c0f773082118b7b9d9beee5f23c'),
    ('public.app_routing_finish_reply(uuid,text)','c7d97e430c685310d5ce09bbf257110b')
  ) v(signature,digest) loop
    if md5(pg_get_functiondef(to_regprocedure(a.signature))) is distinct from a.digest then
      raise exception 'Unexpected function revision: %',a.signature;
    end if;
  end loop;
end $check$;
do $pre$
begin
  if to_regclass('lead_routing.mahmuda_legacy_inquiry') is not null then raise exception 'Package already present'; end if;
  if not exists(select from lead_routing.ingress_control where account='1316430438228100' and new_peer_lane='central')
    or not exists(select from ai_private.channels where channel='whatsapp' and account_id='1316430438228100' and enabled
      and verified_at is not null and webhook_verified_at is not null)
    then raise exception 'Central WhatsApp binding or ingress unavailable'; end if;
  if has_function_privilege('anon','public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','execute')
    or has_function_privilege('authenticated','public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','execute')
    or not has_function_privilege('service_role','public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','execute')
    then raise exception 'Unexpected public ingress permissions'; end if;
end $pre$;
commit;

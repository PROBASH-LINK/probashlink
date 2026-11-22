-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100. Reviewed against exact hosted definitions.
begin read only;
do $check$
declare a record;
begin
  for a in select * from (values
    ('public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','90a3208d4457f5894f5ff930cb23f5be'),
    ('lead_routing.marketplace_transport_target(bigint)','17df985e37013a44859c4f6495c6fc83'),
    ('public.app_routing_begin_reply(bigint,uuid,bigint,uuid,text,text)','c130c8ca2a96155c5f4166e62625959b'),
    ('public.app_marketplace_verified_reply(text,bigint,bigint,uuid,uuid)','526f811621c1bb1f6f5711890c316df9'),
    ('public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)','aaddeb96265ce537c4fe912ecec56688'),
    ('public.app_routing_legacy_send_allowed(text)','b06de23c663fa87fed2a04fd173f3729'),
    ('public.app_official_whatsapp_take_over(text,bigint)','c436abf7dd7954e728dc25f18dbef941'),
    ('lead_routing.wa_cloud_project_receipt()','1bad5dbd1e4729f64b45ca227be23705'),
    ('public.app_wa_cloud_receipt(text,text,text,uuid,text,timestamptz,integer)','4bec48ed70b2d7dd80fab7f74278025d'),
    ('lead_routing.wa_cloud_delivery_rows(bigint,text,timestamptz)','1f65e9ea3bde67b131f38650f39cb322')
  ) v(signature,digest) loop
    if md5(pg_get_functiondef(to_regprocedure(a.signature))) is distinct from a.digest then
      raise exception 'Unexpected function revision: %',a.signature;
    end if;
  end loop;
end $check$;
do $post$
declare x regprocedure; who text; h record;
begin
  if not exists(select from pg_class where oid='lead_routing.mahmuda_legacy_inquiry'::regclass and relrowsecurity) then raise exception 'Missing RLS'; end if;
  for h in select * from (values
    ('lead_routing.mahmuda_legacy_enabled()','36788f88936cdaeac7d5e519c67d3b33'),
    ('lead_routing.mahmuda_legacy_origin(bigint)','be2bb9da35892350d55251d9655ee347'),
    ('lead_routing.mahmuda_legacy_route(bigint)','5c68cd319a07a6e81b57279423a29230'),
    ('lead_routing.mahmuda_legacy_preference(text)','f417d25e1666a6d9537fdeadc35e2920'),
    ('lead_routing.mahmuda_legacy_prior_stop(text,text,text)','edcb625b3ceb84d56d59af700c5b021e'),
    ('lead_routing.mahmuda_legacy_inbound(text,text,text,text,timestamptz,jsonb,boolean)','014dbd2be066d1ac0ea61779ae444828')
  ) v(signature,digest) loop
    if not exists(select from pg_proc p where p.oid=to_regprocedure(h.signature) and not p.prosecdef and md5(p.prosrc)=h.digest) then
      raise exception 'Unexpected private function revision: %',h.signature;
    end if;
  end loop;
  if lead_routing.mahmuda_legacy_enabled() is not true then raise exception 'New Inquiry routing is suspended'; end if;
  foreach who in array array['anon','authenticated','service_role'] loop
    if has_table_privilege(who,'lead_routing.mahmuda_legacy_inquiry','SELECT,INSERT,UPDATE,DELETE')
      then raise exception 'Unexpected private routing table grant: %',who; end if;
    for x in select p.oid::regprocedure from pg_proc p where p.pronamespace='lead_routing'::regnamespace and p.proname like 'mahmuda_legacy_%' loop
      if has_function_privilege(who,x,'EXECUTE') then raise exception 'Unexpected private function grant: %, %',who,x; end if;
    end loop;
  end loop;
end $post$;
commit;

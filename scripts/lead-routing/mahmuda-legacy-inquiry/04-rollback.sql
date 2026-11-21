-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100. Reviewed against exact hosted definitions.
begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(hashtextextended('lead_routing/mahmuda_legacy_release',0));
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
-- If any inquiry has been admitted, retain inbound references, opt-out and matched receipts.
-- Freeze new inquiries and both preparation/dispatch paths. No ledger or customer evidence is deleted.
do $rollback$
declare source text;
begin
  lock table lead_routing.mahmuda_legacy_inquiry in access exclusive mode;
  if exists(select from lead_routing.mahmuda_legacy_inquiry) then
    execute 'create or replace function lead_routing.mahmuda_legacy_enabled() returns boolean language sql stable set search_path=pg_catalog as ''select false''';
    raise notice 'Admissions and sends disabled; existing Inquiry and receipt evidence preserved.';
    return;
  end if;
  source:=pg_get_functiondef('public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)'::regprocedure);
  source:=replace(source,$old$if held->>'reason' in ('historical_identity_review','mahmuda_reference_review') and held is distinct from jsonb_build_object('reason',held->>'reason'$old$,$new$if held->>'reason'='historical_identity_review' and held is distinct from jsonb_build_object('reason','historical_identity_review'$new$);
  source:=replace(source,$old$  if lead_routing.mahmuda_legacy_inbound(p_account,p_event,peer,p_recipient,p_at,p_content,requested='central') then return 'central'; end if;
  insert into ingress_identity values(p_account,p_event,peer)$old$,$new$  insert into ingress_identity values(p_account,p_event,peer)$new$);
  if md5(source)<>'332a0b646457fdce970b52871137abc4' then raise exception 'Unexpected replacement: app_marketplace_wa_dispatch'; end if;
  execute source;
  source:=pg_get_functiondef('lead_routing.marketplace_transport_target(bigint)'::regprocedure);
  source:=replace(source,$old$(wa.lane='central' or (wa.lane='legacy' and lead_routing.mahmuda_legacy_route(c.id)))$old$,$new$wa.lane='central'$new$);
  if md5(source)<>'ec9ecfdab03e65741fcb6504f9ed3197' then raise exception 'Unexpected replacement: marketplace_transport_target'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_routing_begin_reply(bigint,uuid,bigint,uuid,text,text)'::regprocedure);
  source:=replace(source,$old$if lead_routing.mahmuda_legacy_origin(p_id) and not exists(select from marketplace_transport_target(p_id) d
   where (d.channel,d.recipient)=('whatsapp',recipient_id)) then raise exception 'Reply not available'; end if;
 if p_smoke_recipient is not null$old$,$new$if p_smoke_recipient is not null$new$);
  source:=replace(source,$old$(l.lane='central' or (l.lane='legacy' and lead_routing.mahmuda_legacy_route(c.id)))$old$,$new$l.lane='central'$new$);
  if md5(source)<>'343ba79f935309da7407747b6686197b' then raise exception 'Unexpected replacement: app_routing_begin_reply'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_marketplace_verified_reply(text,bigint,bigint,uuid,uuid)'::regprocedure);
  source:=replace(source,$old$   and not exists(select from mahmuda_legacy_inquiry b where b.conversation=p_id and b.stopped_through>=r.created_at)
   and exists(select from marketplace_write_control$old$,$new$   and exists(select from marketplace_write_control$new$);
  source:=replace(source,$old$(l.lane='central' or (l.lane='legacy' and lead_routing.mahmuda_legacy_route(c.id)))$old$,$new$l.lane='central'$new$);
  if md5(source)<>'87fd38c44e77f5e91fa6d1ae8f857df8' then raise exception 'Unexpected replacement: app_marketplace_verified_reply'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)'::regprocedure);
  source:=replace(source,$old$and not exists(select from mahmuda_legacy_inquiry b where b.conversation=r.conversation and b.stopped_through>=r.created_at)
      and case p_route$old$,$new$and case p_route$new$);
  if md5(source)<>'09ffedee532f05ea60dd3792282815f3' then raise exception 'Unexpected replacement: app_marketplace_staff_can_dispatch'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_routing_legacy_send_allowed(text)'::regprocedure);
  source:=replace(source,$old$ and recipient=p_recipient and lane='central')
 and not exists(select from lead_routing.peer_lane l join lead_routing.conversation c using(account,peer_key)
   join lead_routing.mahmuda_legacy_inquiry b on b.conversation=c.id
   join lead_routing.marketplace_consent s using(account,peer_key)
   where l.account='1316430438228100' and l.recipient=p_recipient and l.lane='legacy' and s.opted_out)$old$,$new$ and recipient=p_recipient and lane='central')$new$);
  if md5(source)<>'2f6f6bf9007bf363b7e8cc6070ef2990' then raise exception 'Unexpected replacement: app_routing_legacy_send_allowed'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_official_whatsapp_take_over(text,bigint)'::regprocedure);
  source:=replace(source,$old$(l.account,l.peer_key)=(c.account,c.peer_key) and (l.lane='central' or (l.lane='legacy' and lead_routing.mahmuda_legacy_route(c.id)))$old$,$new$(l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central')$new$);
  if md5(source)<>'b856737f59a5a701618e620b5cd21155' then raise exception 'Unexpected replacement: app_official_whatsapp_take_over'; end if;
  execute source;
  source:=pg_get_functiondef('lead_routing.wa_cloud_project_receipt()'::regprocedure);
  source:=replace(source,$old$(l.lane='central' or (l.lane='legacy' and lead_routing.mahmuda_legacy_origin(c.id)))$old$,$new$l.lane='central'$new$);
  if md5(source)<>'29d42f24ff9069287dcc4d2d9a83de84' then raise exception 'Unexpected replacement: wa_cloud_project_receipt'; end if;
  execute source;
  source:=pg_get_functiondef('public.app_wa_cloud_receipt(text,text,text,uuid,text,timestamptz,integer)'::regprocedure);
  source:=replace(source,$old$(l.lane='central' or (l.lane='legacy' and lead_routing.mahmuda_legacy_origin(c.id)))$old$,$new$l.lane='central'$new$);
  if md5(source)<>'abcf95ea0da9f75a369ee91797bd89fb' then raise exception 'Unexpected replacement: app_wa_cloud_receipt'; end if;
  execute source;
  source:=pg_get_functiondef('lead_routing.wa_cloud_delivery_rows(bigint,text,timestamptz)'::regprocedure);
  source:=replace(source,$old$(l.lane='central' or (l.lane='legacy' and (p_agency is null or p_agency='mahmuda') and lead_routing.mahmuda_legacy_origin(c.id)))$old$,$new$l.lane='central'$new$);
  if md5(source)<>'0fdcaf674629f4878b02f0e5cf6d9919' then raise exception 'Unexpected replacement: wa_cloud_delivery_rows'; end if;
  execute source;
  drop function lead_routing.mahmuda_legacy_inbound(text,text,text,text,timestamptz,jsonb,boolean);
  drop function lead_routing.mahmuda_legacy_prior_stop(text,text,text);
  drop function lead_routing.mahmuda_legacy_route(bigint);
  drop function lead_routing.mahmuda_legacy_origin(bigint);
  drop function lead_routing.mahmuda_legacy_preference(text);
  drop function lead_routing.mahmuda_legacy_enabled();
  drop table lead_routing.mahmuda_legacy_inquiry;
end $rollback$;
commit;

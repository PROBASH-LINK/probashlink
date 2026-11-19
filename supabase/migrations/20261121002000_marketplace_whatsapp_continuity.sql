-- Protect historical and ambiguous WhatsApp identities before opting new peers into marketplace routing.
begin;
create function lead_routing.marketplace_historical_wa(p_account text,p_peer text) returns text
language sql stable set search_path=pg_catalog as $$
 with history as (
   select c.id,c.phone_number,c.last_customer_account_id,
     exists(select from ai_private.delivery_jobs j where j.account_id=p_account and j.channel='whatsapp' and j.peer=p_peer and j.conversation_id=c.id) as bound_job
   from public.whatsapp_conversations c where c.phone_number ~ '^\+?[0-9][0-9( )-]*$' and
    regexp_replace(c.phone_number,'[^0-9]','','g') in (p_peer,'00'||p_peer,case when p_peer ~ '^8801[0-9]{9}$' then substring(p_peer from 3) end)
 ), jobs as (select j.conversation_id from ai_private.delivery_jobs j where j.account_id=p_account and j.channel='whatsapp' and j.peer=p_peer)
 select case
   when exists(select from jobs j where not exists(select from history h where h.id=j.conversation_id)) or (select count(*) from history)>1 then 'review'
   when exists(select from history where (last_customer_account_id=p_account or bound_job) and phone_number in (p_peer,'+'||p_peer)) then 'legacy'
   when exists(select from history) then 'review'
   else 'new' end
$$;
revoke all on function lead_routing.marketplace_historical_wa(text,text) from public,anon,authenticated,service_role;
create function public.app_marketplace_wa_dispatch(p_account text,p_event text,p_recipient text,p_at timestamptz,p_content jsonb,p_proof text default null)
returns text language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare requested text; existing text; history text; peer text; choice text; saved boolean; held jsonb; original_peer text;
begin
 if p_account is distinct from '1316430438228100' or p_recipient is null or p_recipient !~ '^[0-9]{5,30}$' or coalesce(length(p_event),0) not between 1 and 500
   or p_at is null or jsonb_typeof(p_content) is distinct from 'object' or (p_proof is not null and p_proof !~ '^(|[a-f0-9]{64})$') then raise exception 'Invalid bound ingress' using errcode='22023';end if;
 select new_peer_lane into strict requested from ingress_control where account=p_account for share;
 peer:=encode(sha256(convert_to(p_recipient,'UTF8')),'hex');
 -- Concurrent deliveries for one peer must choose the same lane before either legacy or central processing begins.
 perform pg_advisory_xact_lock(hashtextextended(p_account||':'||peer,1));
 select envelope into held from marketplace_identity_hold where (business,account,provider_event,kind)=('1388377416316756',p_account,p_event,'message');
 if found then
  if held->>'reason'='historical_identity_review' and held is distinct from jsonb_build_object('reason','historical_identity_review','peer_key',peer,'at',p_at,'content',p_content) then
   raise exception 'Held provider identity changed' using errcode='23505'; end if;
  return 'central';
 end if;
 select lane into existing from peer_lane where (account,peer_key,recipient)=(p_account,peer,p_recipient);
 if existing is null and requested='central' then
   history:=marketplace_historical_wa(p_account,p_recipient);
   if history='review' then
    saved:=public.app_marketplace_identity_hold('1388377416316756',p_account,p_event,'message',jsonb_build_object('reason','historical_identity_review','peer_key',peer,'at',p_at,'content',p_content));
    if saved is not true then raise exception 'Review queue unavailable'; end if;return 'central';
   end if;
 end if;
 choice:=coalesce(existing,case when history='legacy' then 'legacy' else requested end);
 insert into peer_lane values(p_account,peer,p_recipient,choice) on conflict do nothing;
 select lane into strict choice from peer_lane where (account,peer_key,recipient)=(p_account,peer,p_recipient);
 -- A one-time proof never falls back into a legacy chat transcript.
 if p_proof is not null then perform public.app_marketplace_connect_whatsapp(p_account,p_event,p_recipient,p_at,p_proof);return 'central'; end if;
 if choice='legacy' then
  if exists(select from marketplace_contact_event where account=p_account and event_id=p_event) then raise exception 'Conflicting contact event' using errcode='23505';end if;
  insert into ingress_identity values(p_account,p_event,peer) on conflict do nothing;
  select peer_key into strict original_peer from ingress_identity where account=p_account and provider_event=p_event;
  if original_peer<>peer then raise exception 'Conflicting provider identity' using errcode='23505';end if;
  return 'legacy';
 end if;
 return public.app_marketplace_whatsapp(p_account,p_event,p_recipient,p_at,p_content);
end $$;
revoke all on function public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text) to service_role;
commit;

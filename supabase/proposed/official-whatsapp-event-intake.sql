-- REVIEW CANDIDATE ONLY. Do not apply to Central without separate owner approval.
-- Reuse the existing central routing ledger (its account constraint is legacy-only).
-- Provider identity stays canonical in official_meta_event/thread. Namespace the
-- ledger peer/event so an official sender can never impersonate a legacy sender.
-- No receiver, table, RLS, legacy function, receiving or assignment changes.
begin;
create function public.app_master_official_whatsapp_intake(p_org uuid,p_event bigint,p_evidence text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  packet lead_routing.official_meta_event%rowtype;
  target lead_routing.conversation%rowtype;
  prior lead_routing.official_meta_triage_audit%rowtype;
  selected bigint; thread_id uuid; candidates integer;
  ledger_peer text; ledger_event text; note text:=btrim(coalesce(p_evidence,''));
  response_state text;
begin
  -- Identical verified Master/session gate to app_master_meta_bind, not a caller role/email.
  if auth.uid() is null or p_org is null or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2')
    or app_private.session_is_active() is not true or app_private.master_identity(auth.uid(),p_org) is not true
    or not exists(select 1 from lead_routing.master_read_control where organization_id=p_org)
  then raise exception 'MASTER_TRIAGE_DENIED' using errcode='42501'; end if;
  if p_event is null or p_event<1 or length(note) not between 5 and 500 then
    raise exception 'INVALID_TRIAGE' using errcode='22023'; end if;
  perform lead_routing.require_marketplace_writes();
  select * into packet from lead_routing.official_meta_event where id=p_event
    and channel='whatsapp' and account='1495328603655136' and kind='message';
  if not found then raise exception 'EVENT_SCOPE_MISMATCH' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(packet.account||':'||packet.peer,73));
  select * into strict packet from lead_routing.official_meta_event where id=p_event for update;
  -- Recheck scope after taking the row lock; the first read was not locked.
  if packet.channel<>'whatsapp' or packet.account<>'1495328603655136' or packet.kind<>'message' then
    raise exception 'EVENT_SCOPE_MISMATCH' using errcode='22023'; end if;
  -- Only signature-verified durable input is usable; no request-supplied phone, body,
  -- account, catalogue facts, organization or staff can enter this contract.
  if packet.payload->>'from' is distinct from packet.peer or packet.payload->>'id' is distinct from packet.event_key
    or packet.payload->>'type' is distinct from 'text'
    or jsonb_typeof(packet.payload#>'{text,body}') is distinct from 'string'
    or coalesce(length(btrim(packet.payload#>>'{text,body}')),0) not between 1 and 4000
    or coalesce(packet.payload->>'timestamp','') !~ '^[0-9]{1,12}$'
    or to_timestamp((packet.payload->>'timestamp')::double precision)>clock_timestamp()+interval '5 minutes'
  then raise exception 'VERIFIED_EVENT_REQUIRED' using errcode='22023'; end if;
  ledger_peer:='official-wa:'||packet.account||':'||encode(sha256(convert_to(packet.peer,'UTF8')),'hex');
  ledger_event:='official-wa:'||packet.account||':'||packet.id::text;
  select * into prior from lead_routing.official_meta_triage_audit where event_id=packet.id;
  if found then
    if prior.thread is null or prior.thread is distinct from packet.thread then
      raise exception 'EVENT_ALREADY_RESOLVED' using errcode='55000'; end if;
    select c.* into target from lead_routing.official_meta_thread t
      join lead_routing.conversation c on c.id=t.inquiry
      where t.id=prior.thread and (t.channel,t.account,t.peer)=(packet.channel,packet.account,packet.peer);
    if not found then raise exception 'EVENT_ALREADY_RESOLVED' using errcode='55000'; end if;
    return jsonb_build_object('kind','intake','id',packet.id::text,'inquiry',target.id::text,'thread',prior.thread::text,
      'state',case when target.kind='clarification' then 'context_required' else 'bound' end);
  end if;
  -- Receiver auto-binding is already authoritative even without a triage audit.
  -- Never reinterpret an old event against a newer/open inquiry or overwrite its
  -- historical thread when its original inquiry has since closed.
  if packet.thread is not null then
    raise exception 'EVENT_ALREADY_RESOLVED' using errcode='55000'; end if;
  select count(*),min(c.id) into candidates,selected from lead_routing.official_meta_thread t
    join lead_routing.conversation c on c.id=t.inquiry
    where (t.channel,t.account,t.peer)=(packet.channel,packet.account,packet.peer) and c.closed_at is null;
  if candidates>1 then raise exception 'CHOOSE_INQUIRY' using errcode='55000'; end if;
  if candidates=0 then
    -- Existing legacy/contact identities require the existing reviewed match/bind
    -- workflow. Never create a second customer just because transport IDs differ.
    if exists(select 1 from lead_routing.peer_lane p where p.recipient=packet.peer) then
      raise exception 'EXISTING_IDENTITY_REVIEW_REQUIRED' using errcode='55000'; end if;
    -- Country/work/ad/agency are unknown until verified customer context exists.
    -- This existing helper creates/reuses clarification without assign_pending.
    selected:=lead_routing.marketplace_open('whatsapp',ledger_peer,ledger_event,null,null,null,null);
    perform lead_routing.marketplace_save(selected,ledger_event,
      to_timestamp((packet.payload->>'timestamp')::double precision),
      jsonb_build_object('type','text','text',packet.payload#>>'{text,body}'));
  end if;
  select * into strict target from lead_routing.conversation where id=selected and closed_at is null for share;
  if target.kind='inquiry' and target.agency is not null and target.staff is not null then
    thread_id:=public.official_meta_resolve_triage(packet.id,packet.account,packet.peer,target.id,
      target.agency,target.staff,target.version,auth.uid(),note);
    response_state:='bound';
  elsif target.kind='clarification' and target.pending_reason='inquiry_context_required'
    and target.account='1316430438228100' and target.peer_key=ledger_peer
    and target.agency is null and target.staff is null then
    -- Pending Central intake is not approval, assignment, consent or staff access.
    -- The existing assigned-only binding contract remains unchanged for everyone else.
    insert into lead_routing.official_meta_thread(channel,account,peer,inquiry)
      values(packet.channel,packet.account,packet.peer,target.id)
      on conflict(channel,account,peer,inquiry) do nothing;
    select id into strict thread_id from lead_routing.official_meta_thread
      where (channel,account,peer,inquiry)=(packet.channel,packet.account,packet.peer,target.id);
    update lead_routing.official_meta_event set thread=thread_id where id=packet.id;
    insert into lead_routing.official_meta_triage_audit(event_id,thread,operator_id,evidence)
      values(packet.id,thread_id,auth.uid(),note);
    response_state:='context_required';
  else raise exception 'INQUIRY_STATE_CHANGED' using errcode='55000'; end if;
  return jsonb_build_object('kind','intake','id',packet.id::text,'inquiry',target.id::text,
    'thread',thread_id::text,'state',response_state);
end $$;
revoke all on function public.app_master_official_whatsapp_intake(uuid,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.app_master_official_whatsapp_intake(uuid,bigint,text) to authenticated;
commit;

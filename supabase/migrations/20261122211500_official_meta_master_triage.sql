-- Master-facing triage for official Meta records that are not bound to an inquiry.
-- Unbound WhatsApp/Messenger messages and Page comments/calls are invisible to
-- agency staff until an operator maps them to a verified inquiry. These wrappers
-- expose that step to the verified Master identity of the organization with the
-- same gate as app_master_routing_overview. The existing service functions keep
-- their own rules (scope checks, advisory locks, audit rows); the wrappers only
-- add the Master gate and read the target inquiry's agency, staff and version
-- under lock so the caller never supplies routing facts by hand.
begin;

create function public.app_master_meta_triage(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare messages jsonb; interactions jsonb; inquiries jsonb;
begin
  if auth.uid() is null or p_org is null or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2')
    or app_private.session_is_active() is not true or app_private.master_identity(auth.uid(),p_org) is not true
    or not exists(select 1 from lead_routing.master_read_control where organization_id=p_org)
  then raise exception 'MASTER_TRIAGE_DENIED' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(m) order by m.received_at desc),'[]'::jsonb) into messages
    from public.official_meta_triage(0) m;
  interactions:=coalesce(public.official_meta_interaction_triage(),'[]'::jsonb);
  select coalesce(jsonb_agg(to_jsonb(q) order by q.id::bigint desc),'[]'::jsonb) into inquiries from (
    select c.id::text id,c.version::text version,c.agency,c.staff,c.topic,
      (select string_agg(t.channel||' '||t.peer,', ' order by t.channel,t.peer)
         from lead_routing.official_meta_thread t where t.inquiry=c.id) peers
    from lead_routing.conversation c
    where c.kind='inquiry' and c.closed_at is null and c.agency is not null and c.staff is not null
    order by c.id desc limit 200) q;
  return jsonb_build_object('asOf',clock_timestamp(),'messages',messages,'interactions',interactions,'inquiries',inquiries);
end $$;

create function public.app_master_meta_bind(p_org uuid,p_kind text,p_id text,p_inquiry bigint,p_version bigint,p_evidence text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  target lead_routing.conversation%rowtype;
  packet lead_routing.official_meta_event%rowtype;
  thread uuid;
  evidence text:=btrim(coalesce(p_evidence,''));
begin
  if auth.uid() is null or p_org is null or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2')
    or app_private.session_is_active() is not true or app_private.master_identity(auth.uid(),p_org) is not true
    or not exists(select 1 from lead_routing.master_read_control where organization_id=p_org)
  then raise exception 'MASTER_TRIAGE_DENIED' using errcode='42501'; end if;
  if p_kind not in ('message','dismiss','comment','call') or p_id is null or length(p_id)>500
    or length(evidence)<1 or length(evidence)>500
  then raise exception 'INVALID_TRIAGE' using errcode='22023'; end if;
  if p_kind in ('message','dismiss') then
    if p_id !~ '^[1-9][0-9]{0,18}$' then raise exception 'INVALID_TRIAGE' using errcode='22023'; end if;
    select * into packet from lead_routing.official_meta_event where id=p_id::bigint and kind='message';
    if not found then raise exception 'EVENT_SCOPE_MISMATCH' using errcode='22023'; end if;
  end if;
  if p_kind='dismiss' then
    -- Audit-only decision: the message stays out of every inbox and never returns to triage.
    perform public.official_meta_resolve_triage(packet.id,packet.account,packet.peer,null,null,null,null,auth.uid(),evidence);
    return jsonb_build_object('kind','dismiss','id',p_id,'state','dismissed');
  end if;
  if p_inquiry is null or p_version is null then raise exception 'INVALID_TRIAGE' using errcode='22023'; end if;
  select * into target from lead_routing.conversation c
    where c.id=p_inquiry and c.kind='inquiry' and c.closed_at is null and c.agency is not null and c.staff is not null
    for share;
  if not found or target.version<>p_version then raise exception 'INQUIRY_STATE_CHANGED' using errcode='55000'; end if;
  if p_kind='message' then
    thread:=public.official_meta_resolve_triage(packet.id,packet.account,packet.peer,target.id,target.agency,target.staff,
      target.version,auth.uid(),evidence);
    return jsonb_build_object('kind','message','id',p_id,'inquiry',target.id::text,'thread',thread::text,'state','bound');
  end if;
  if not public.official_meta_bind_interaction(p_kind,p_id,target.id,target.version) then
    raise exception 'INTERACTION_STATE_CHANGED' using errcode='55000';
  end if;
  return jsonb_build_object('kind',p_kind,'id',p_id,'inquiry',target.id::text,'state','bound');
end $$;

revoke all on function public.app_master_meta_triage(uuid),
  public.app_master_meta_bind(uuid,text,text,bigint,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.app_master_meta_triage(uuid),
  public.app_master_meta_bind(uuid,text,text,bigint,bigint,text) to authenticated;
commit;

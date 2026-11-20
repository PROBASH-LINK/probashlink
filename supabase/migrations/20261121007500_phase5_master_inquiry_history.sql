begin;

-- Use the same final delivery labels in Staff, Agency and Master history.
-- A definite dispatch error has no Meta receipt timestamp. A later signed
-- receipt takes precedence automatically through the underlying message ledger.
alter view lead_routing.marketplace_message_rows rename to phase5_recorded_messages;
create view lead_routing.marketplace_message_rows with (security_invoker=true) as
select h.conversation,h.provider_event,h.occurred_at,h.body,h.kind,h.direction,
  case when h.delivery_status in ('sending','review') then
    case when problem.code like 'META_ERROR_%' then 'provider_rejected'
         when problem.code is not null then 'dispatch_unavailable'
         when exhausted.processing_exhausted then 'assistant_processing_failed'
         else h.delivery_status end
    else h.delivery_status end as delivery_status,
  h.delivery_at,h.source,h.channel,h.agency
from lead_routing.phase5_recorded_messages h
left join lateral (
  select case when h.direction='outbound' and h.delivery_status in ('sending','review')
    then split_part(h.provider_event,':',2)::uuid end as request_id
) key on true
left join lead_routing.send_attempt wa on (wa.request_id,wa.conversation)=(key.request_id,h.conversation) and h.channel='whatsapp'
left join lead_routing.marketplace_transport_attempt outbound on outbound.id=key.request_id and outbound.channel=h.channel
left join lateral (select coalesce(wa.dispatch_problem,outbound.dispatch_problem) as code) problem on true
left join lead_routing.marketplace_triage exhausted on (exhausted.id,exhausted.conversation)=(key.request_id,h.conversation) and h.source='ai';
revoke all on lead_routing.marketplace_message_rows from public,anon,authenticated,service_role;

-- Present a single inquiry's business events. No message text, provider IDs,
-- customer contact details, staff notes or authentication identifiers leave this view.
create view lead_routing.phase5_timeline_rows with (security_invoker=true) as
select h.conversation,'message:'||h.provider_event as entry_key,h.occurred_at,
  h.direction as kind,h.channel,h.source,h.delivery_status,h.delivery_at,
  null::text as agency,null::text as staff,m.inquiry_received_at as recorded_at
from lead_routing.marketplace_message_rows h
left join lead_routing.message m on h.direction='inbound'
  and (m.account,m.provider_event)=('1316430438228100',h.provider_event)
union all
select a.conversation,'journal:'||a.id,a.created_at,a.decision,null,null,null,null,
  coalesce(ap.display_name,a.agency),coalesce(sd.config->>'name',a.staff),null
from lead_routing.audit a
left join lead_routing.marketplace_profile ap on ap.agency=a.agency
left join lead_routing.staff_identity_duty_setup sd on (sd.agency,sd.id)=(a.agency,a.staff)
where a.decision in ('assign','human_assistance_requested','staff_took_over')
union all
-- Native reservations predating the marketplace draft table still have their own evidence.
select w.conversation,'native:'||w.request_id,w.started,'outbound','whatsapp','staff',
  coalesce(w.delivery,case when w.state in ('sending','review') then
    case when w.dispatch_problem like 'META_ERROR_%' then 'provider_rejected'
      when w.dispatch_problem is not null then 'dispatch_unavailable' end end,w.state),w.receipt_at,null,null,null
from lead_routing.send_attempt w
where not exists(select from lead_routing.marketplace_staff_reply r where r.request_id=w.request_id);

revoke all on lead_routing.phase5_timeline_rows from public,anon,authenticated,service_role;

create function public.app_master_inquiry_timeline(p_org uuid,p_id bigint,
  p_before_time timestamptz default null,p_before_event text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare owner_summary jsonb; history jsonb;
begin
  perform lead_routing.require_marketplace_master(p_org);
  if (p_before_time is null)<>(p_before_event is null) or
    (p_before_event is not null and p_before_event !~ '^msg:[a-f0-9]{64}$') then
    raise exception 'INVALID_CURSOR' using errcode='22023';
  end if;
  select jsonb_build_object('customer',ident.customer_id,'agency',coalesce(ap.display_name,c.agency),'staff',coalesce(d.staff_name,c.staff),
    'assignedAt',d.assigned_at,'takenAt',h.taken_at,'receivedAt',d.received_at)
  into owner_summary from lead_routing.conversation c
  join lead_routing.marketplace_assignment_details d on d.id=c.id
  left join lead_routing.marketplace_profile ap on ap.agency=c.agency
  left join lead_routing.marketplace_handover h on h.conversation=c.id
  left join lead_routing.phase5_inquiry_identity ident on ident.conversation=c.id
  where c.account='1316430438228100' and c.id=p_id;
  if not found then raise exception 'INQUIRY_UNAVAILABLE' using errcode='P0002'; end if;

  with rows as materialized (
    select 'msg:'||encode(sha256(convert_to(r.entry_key,'UTF8')),'hex') as id,
      r.occurred_at as at,r.kind,r.source,r.channel,r.agency,r.staff,r.delivery_status as status,r.delivery_at as receipt_at,r.recorded_at
    from lead_routing.phase5_timeline_rows r where r.conversation=p_id
  ), batch as materialized (
    select r.* from rows r where p_before_time is null or (r.at,r.id)<(p_before_time,p_before_event)
    order by r.at desc,r.id desc limit 51
  ), page as (select * from batch order by at desc,id desc limit 50)
  select jsonb_build_object('owner',owner_summary,
    'latestReply',(select to_jsonb(r) from rows r where r.kind='outbound' order by r.at desc,r.id desc limit 1),
    'items',coalesce((select jsonb_agg(to_jsonb(p) order by p.at desc,p.id desc) from page p),'[]'::jsonb),
    'next',case when (select count(*) from batch)>50 then
       (select jsonb_build_object('beforeTime',p.at,'beforeEvent',p.id) from page p order by p.at,p.id limit 1) end
  ) into history;
  return history;
end $$;
revoke all on function public.app_master_inquiry_timeline(uuid,bigint,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.app_master_inquiry_timeline(uuid,bigint,timestamptz,text) to authenticated;
commit;

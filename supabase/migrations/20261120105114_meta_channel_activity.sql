-- Aggregate the official channels for the existing Master monitor. No message bodies or identifiers leave Central.
begin;
set local lock_timeout = '3s';

create function public.app_master_meta_channel_activity(p_org uuid, p_agency text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  since_at timestamptz := statement_timestamp() - interval '30 days';
  activity jsonb;
  recovery jsonb;
  agent_review jsonb;
begin
  perform lead_routing.require_marketplace_master(p_org);
  if p_agency is not null and not exists (select from lead_routing.agency where id = p_agency) then
    raise exception 'UNKNOWN_AGENCY' using errcode = '22023';
  end if;

  with channels(channel) as (values ('messenger'), ('whatsapp')),
  inquiries as (
    select c.id, i.channel from lead_routing.conversation c
    join lead_routing.marketplace_inquiry i on i.conversation = c.id
    where c.account = '1316430438228100' and (p_agency is null or c.agency = p_agency)
      and ((i.channel='messenger' and exists (select from lead_routing.marketplace_page_peer p
              where p.peer_key=c.peer_key and p.page_id='1444015505466912'))
        or (i.channel='whatsapp' and exists (select from lead_routing.peer_lane l
              where (l.account,l.peer_key)=(c.account,c.peer_key) and l.lane='central')))
  ), incoming as (
    select i.channel, count(*) received, count(*) filter (where m.status = 'failed') failed
    from inquiries i join lead_routing.event e on e.conversation = i.id
    join lead_routing.message m using (account,provider_event)
    where m.occurred_at >= since_at group by i.channel
  ), sends as (
    select 'whatsapp' as channel, h.source, h.status
    from lead_routing.wa_cloud_delivery_rows(null,p_agency,since_at) h
    union all
    select 'messenger', case when ai.id is not null then 'assistant' else 'staff' end,
      coalesce(t.delivery, case when t.provider_id is not null then 'accepted' end, ai.state, ps.state)
    from lead_routing.marketplace_transport_attempt t
    left join lead_routing.marketplace_triage ai on ai.id = t.id
    left join lead_routing.marketplace_page_send ps on ps.request_id = t.id
    left join lead_routing.marketplace_staff_reply r on r.request_id = ps.request_id
    join inquiries i on i.id = coalesce(ai.conversation,r.conversation) and i.channel = 'messenger'
    where t.channel = 'messenger' and t.started_at >= since_at
  ), exhausted as (
    select i.channel, count(*) n from lead_routing.marketplace_triage t join inquiries i on i.id=t.conversation
    where t.state='review' and to_jsonb(t)->>'processing_exhausted'='true' group by i.channel
  ), outgoing as (
    select channel, count(*) attempts,
      count(*) filter (where source='assistant' and status in ('accepted','sent','delivered','read')) ai_with_provider_evidence,
      count(*) filter (where status='failed') failed,
      count(*) filter (where status='review') uncertain
    from sends group by channel
  )
  select jsonb_object_agg(c.channel, jsonb_build_object(
    'incoming',coalesce(i.received,0), 'incomingFailed',coalesce(i.failed,0),
    'outgoingAttempts',coalesce(o.attempts,0), 'aiWithProviderEvidence',coalesce(o.ai_with_provider_evidence,0),
    'failed',coalesce(o.failed,0), 'uncertain',coalesce(o.uncertain,0)
  )), case when exists(select from pg_attribute where attrelid='lead_routing.marketplace_triage'::regclass
      and attname='processing_exhausted' and not attisdropped)
    then (select coalesce(jsonb_object_agg(channel,n),'{}'::jsonb) from exhausted) end
    into activity,agent_review from channels c left join incoming i using(channel) left join outgoing o using(channel);

  -- Events awaiting processing have no reliable agency owner yet. Never assign a portfolio-wide count to an agency.
  if p_agency is null and to_regclass('lead_routing.marketplace_signed_event') is not null then
    execute $recovery$
      select jsonb_object_agg(channel, jsonb_build_object(
        'lastReceived',last_received,'pending',pending,'failed',failed,'conflicts',conflicts
      )) from (
        select c.channel, max(e.received_at) last_received,
          count(*) filter (where e.next_at is not null and e.conflict_at is null) pending,
          count(*) filter (where e.failed_at is not null) failed,
          count(*) filter (where e.conflict_at is not null) conflicts
        from (values ('messenger'), ('whatsapp')) c(channel)
        left join lead_routing.marketplace_signed_event e on e.channel=c.channel
        group by c.channel
      ) q
    $recovery$ into recovery;
  end if;
  return jsonb_build_object('agentReview',agent_review,'asOf',statement_timestamp(),'channels',activity,'recovery',recovery,
    'whatsappSenderConfigured',
      exists(select from public.ai_settings where key='wa_phone_id' and value='1316430438228100')
      and exists(select from public.ai_settings where key='wa_token' and nullif(btrim(value),'') is not null));
end $$;

revoke all on function public.app_master_meta_channel_activity(uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.app_master_meta_channel_activity(uuid,text) to authenticated;
commit;

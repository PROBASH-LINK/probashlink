-- Transaction-scoped source preflight. Run inside BEGIN; end with ROLLBACK for inspection.
-- Keep peers and legacy identifiers inside the authoritative DB. Expose only grouped counts.
create or replace temporary view routing_source_conversations as
  select id,phone_number,last_customer_account_id,assigned_staff,lead_id
  from public.whatsapp_conversations;

create or replace temporary view routing_bound_inbound_jobs as
  select distinct j.conversation_id,j.peer
  from ai_private.delivery_jobs j
  where j.channel='whatsapp' and j.account_id='1316430438228100' and j.incoming_id is not null;

create or replace temporary view routing_legacy_bindings as
  select distinct c.id,c.phone_number as peer from routing_source_conversations c
  where c.phone_number ~ '^[0-9]{5,30}$' and
    (c.last_customer_account_id='1316430438228100' or
      exists(select 1 from routing_bound_inbound_jobs j where j.conversation_id=c.id and j.peer=c.phone_number));

create or replace temporary view routing_legacy_exceptions as
 select 'bound_job_missing_conversation' as reason,count(*) n from routing_bound_inbound_jobs j
  left join routing_source_conversations c on c.id=j.conversation_id where c.id is null
 union all
 select 'bound_job_peer_mismatch',count(*) from routing_bound_inbound_jobs j
  join routing_source_conversations c on c.id=j.conversation_id
  where j.peer is distinct from c.phone_number or j.peer is null or j.peer !~ '^[0-9]{5,30}$'
 union all
 select 'bound_conversation_invalid_peer',count(*) from routing_source_conversations c
  where c.last_customer_account_id='1316430438228100' and (c.phone_number is null or c.phone_number !~ '^[0-9]{5,30}$')
 union all
 select 'unattributed_phone_conversation',count(*) from routing_source_conversations c
  where nullif(c.last_customer_account_id,'') is null and c.phone_number ~ '^[+0-9() -]+$'
    and not exists(select 1 from routing_legacy_bindings b where b.id=c.id)
 union all
 select 'same_peer_multiple_conversations',count(*) from
  (select peer from routing_legacy_bindings group by peer having count(*)>1) dup
 union all
 select 'existing_lane_conflict',count(*) from routing_legacy_bindings b join lead_routing.peer_lane l
 on l.account='1316430438228100' and (l.recipient=b.peer or l.peer_key=encode(sha256(convert_to(b.peer,'UTF8')),'hex'))
 where l.lane<>'legacy' or l.recipient<>b.peer or l.peer_key<>encode(sha256(convert_to(b.peer,'UTF8')),'hex');

select reason,n from routing_legacy_exceptions where n>0 order by reason;
select count(*) as existing_exact_bindings from routing_legacy_bindings;

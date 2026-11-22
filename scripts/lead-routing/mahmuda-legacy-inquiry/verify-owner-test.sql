-- Central Studio, read only. Use a fresh, unique marker on the owner's consented test.
-- Set the time interval around the inbound. Set the UUID only for the one Staff reply.
-- This query returns counts and timestamps, with no message bodies or customer identifiers.
with input(marker, since_at, until_at, reply_id) as (
  values (null::text, now() - interval '1 hour', now(), null::uuid)
), test as (
  select * from input where marker ~ '^MG-[A-Z0-9-]{6,40}$'
    and until_at > since_at and until_at <= since_at + interval '2 hours'
), inbound as (
  select m.account, m.provider_event, m.occurred_at, e.conversation, c.agency, c.staff, c.version
  from test t join lead_routing.message m on m.account = '1316430438228100'
    and m.occurred_at between t.since_at and t.until_at
    and strpos(m.content->>'text', t.marker) > 0
  join lead_routing.event e using (account, provider_event)
  join lead_routing.conversation c on c.id = e.conversation and c.account = m.account
  join lead_routing.marketplace_inquiry i on i.conversation = c.id and i.channel = 'whatsapp'
), legacy as (
  select m.id from test t join public.whatsapp_messages m on m.sender_type = 'customer'
    and m.created_at between t.since_at and t.until_at and strpos(m.content, t.marker) > 0
  join public.whatsapp_conversations c on c.id = m.conversation_id
  where exists (select from ai_private.delivery_jobs j where j.incoming_id = m.id
    and j.conversation_id = c.id and j.channel = 'whatsapp' and j.account_id = '1316430438228100')
), reply as (
  select a.state, a.graph_accepted_at, a.delivery, a.receipt_at
  from test t join lead_routing.send_attempt a on a.request_id = t.reply_id
  join lead_routing.marketplace_staff_reply r on r.request_id = a.request_id
    and (r.conversation,r.subject,r.version) = (a.conversation,a.subject,a.owner_version)
  where (select count(*) from inbound) = 1 and exists (
    select from inbound i where (i.conversation,i.agency,i.staff,i.version) =
      (r.conversation,r.agency,r.staff,r.version) and i.agency = 'mahmuda'
  )
)
select (select count(*) from inbound) as routed_messages,
  (select count(distinct conversation) from inbound) as inquiries,
  (select count(*) from inbound where agency = 'mahmuda' and staff is not null) as assigned_to_mahmuda,
  (select count(*) from inbound where agency is not null and agency <> 'mahmuda') as other_agency,
  (select count(*) from legacy) as legacy_copies,
  (select min(occurred_at) from inbound) as inbound_at,
  (select state from reply) as reply_state,
  (select graph_accepted_at from reply) as accepted_at,
  (select delivery from reply) as provider_receipt,
  (select receipt_at from reply) as receipt_at
from test;

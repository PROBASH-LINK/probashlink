-- Destination operator preflight after independent owner attestations, before activation.
-- Compare the resulting digest with Central. Never register a digest just because Central returned it.
begin transaction isolation level repeatable read read only;
select thawabet_inbox_copy.assert_private();
with batch as (select b.id from thawabet_inbox_copy.checkpoint c join thawabet_inbox_copy.batch b on b.id=c.batch_id
  where c.singleton and b.complete and b.id='01ac7e93-dce4-4fc0-86ff-a1726c5e254a' and b.source_as_of='2026-11-19T11:28:13.567768Z'),
rows as materialized (select r.* from thawabet_inbox_copy.record r join batch b on b.id=r.batch_id),
staff as (
  select r.record_id id,r.payload->>'username' username,encode(sha256(convert_to(o.subject::text,'UTF8')),'hex') subject_hash
  from rows r left join thawabet_snapshot.owner_identity o on o.batch_id=r.batch_id and o.staff_id::text=r.record_id
    and o.historical_username=r.payload->>'username' and o.valid_until>statement_timestamp()
  where r.kind='staff_refs'
), edges(kind,id,v) as (
  select 'L',record_id,jsonb_build_array(payload->>'assigned_to') from rows where kind='leads'
  union all select 'C',record_id,case when thawabet_snapshot.held_chat(record_id) then jsonb_build_array('WITHHELD'::text) else jsonb_build_array(payload->>'assigned_staff',payload->>'lead_id',payload->>'assignment_issue') end from rows where kind='conversations'
  union all select 'M',record_id,jsonb_build_array(payload->>'conversation_id') from rows where kind='messages'
  union all select 'H',record_id,jsonb_build_array(payload->>'lead_id',payload->>'staff_username',payload->>'actor_id') from rows where kind='lead_call_logs'
  union all select 'S',s.id,jsonb_build_array(s.username,s.subject_hash) from staff s where
    exists(select from rows r where r.kind in ('leads','conversations','lead_call_logs') and (r.kind<>'conversations' or not thawabet_snapshot.held_chat(r.record_id)) and
      (case r.kind when 'leads' then r.payload->>'assigned_to' when 'conversations' then r.payload->>'assigned_staff' else r.payload->>'staff_username' end) collate "C"=s.username collate "C")
    or exists(select from rows h where h.kind='lead_call_logs' and encode(sha256(convert_to(h.payload->>'actor_id','UTF8')),'hex')=s.subject_hash)
)
select encode(sha256(convert_to(string_agg(jsonb_build_array(kind,id,v)::text,E'\n' order by kind collate "C",id collate "C"),'UTF8')),'hex') as reviewed_sha256
from edges;
rollback;

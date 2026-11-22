-- Owner-only aggregate reconciliation. Run at the candidate's frozen snapshot
-- after staging independently reviewed owner proofs. No names, subjects or customer
-- records leave this result. Zero proofs means zero classifications are verified.
begin transaction isolation level repeatable read read only;
set local statement_timeout='60s';
select thawabet_inbox_copy.assert_private();
with candidate as (
  select b.id,b.source_as_of,b.complete,r.prepared_at,
    r.enabled_until>statement_timestamp() as serving
  from thawabet_inbox_copy.batch b left join thawabet_snapshot.release r on r.batch_id=b.id
  where b.id='01ac7e93-dce4-4fc0-86ff-a1726c5e254a' and b.id=(select batch_id from thawabet_inbox_copy.checkpoint where singleton)
), physical as (
  select payload->>'username' collate "C" as username,count(*) as reference_count,min(record_id) as reference_id
  from thawabet_inbox_copy.record where kind='staff_refs' and batch_id=(select id from candidate)
  group by payload->>'username' collate "C"
), source_rows as materialized (
  select r.kind,r.record_id,r.payload->>'lead_id' as lead_id,r.payload->>'assignment_issue' as issue,
    case r.kind when 'leads' then r.payload->>'assigned_to' else r.payload->>'assigned_staff' end collate "C" as original_owner
  from thawabet_inbox_copy.record r where r.batch_id=(select id from candidate) and r.kind in ('leads','conversations')
), classified as materialized (
  select s.*,o.subject,
    case when coalesce(btrim(s.original_owner),'')='' then 'unassigned'
      when p.reference_count is distinct from 1 then 'missing_or_ambiguous_physical_reference'
      when o.subject is null then 'verified_active_identity_evidence_missing'
      else 'verified_owner' end as classification
  from source_rows s left join physical p on p.username=s.original_owner
  left join thawabet_snapshot.owner_identity o on o.batch_id=(select id from candidate) and o.staff_id::text=p.reference_id
    and o.historical_username=s.original_owner and o.valid_until>statement_timestamp()
), reviewed as (
  select c.kind,case when c.classification<>'verified_owner' then c.classification
    when c.kind='conversations' and thawabet_snapshot.held_chat(c.record_id) then 'reviewed_drift_hold'
    when c.kind='conversations' and nullif(btrim(c.issue),'') is not null then 'recorded_assignment_issue'
    when c.kind='conversations' and c.lead_id is not null
      and (l.classification is distinct from 'verified_owner' or c.subject is distinct from l.subject) then 'linked_lead_owner_conflict_or_unverified'
    else 'eligible_for_historical_projection' end as reason
  from classified c left join classified l on c.kind='conversations' and l.kind='leads' and l.record_id=c.lead_id
), counts as (
  select kind,reason,count(*) as rows from reviewed group by kind,reason
)
select jsonb_build_object('batch_id',c.id,'source_as_of',c.source_as_of,'checkpoint_complete',c.complete,
  'prepared_at',c.prepared_at,'enabled',coalesce(c.serving,false),
  'held_chat_subtrees',(select count(*) from source_rows where kind='conversations' and thawabet_snapshot.held_chat(record_id)),
  'owner_proofs',(select count(*) from thawabet_snapshot.owner_identity o where o.batch_id=c.id and o.valid_until>statement_timestamp()),
  'ownership_groups',coalesce((select jsonb_agg(to_jsonb(x) order by kind,reason) from counts x),'[]'),
  'projected',coalesce((select jsonb_object_agg(kind,n) from (select kind,count(*) as n from thawabet_snapshot.item where batch_id=c.id group by kind)i),'{}'),
  'stage_matches_sealed_manifest',thawabet_inbox_copy.measured_manifest(c.id)=(select manifest from thawabet_inbox_copy.batch where id=c.id))
  as restricted_owner_review from candidate c;
rollback;

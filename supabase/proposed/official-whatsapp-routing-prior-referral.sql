-- An unresolved, recent referral can predate the receiver's quality ledger.
-- Continue the existing review hold on plain follow-ups without changing any previous assignment.
begin;
set local lock_timeout='4s';
do $patch$
declare
  original text := pg_get_functiondef('lead_routing.official_wa_route_batch(jsonb,bigint)'::regprocedure);
  needle text := 'select from official_meta_event prior join official_wa_quality q on q.event_id=prior.id';
  history text := 'and prior.thread is null and q.reason in (''conflicting_attribution'',''unverified_ad_route'')';
begin
  if (length(original)-length(replace(original,needle,'')))/length(needle)<>1
    or (length(original)-length(replace(original,history,'')))/length(history)<>1 then
    raise exception 'Unexpected official receiver referral guard'; end if;
  execute replace(replace(original,needle,replace(needle,' join official_wa_quality',' left join official_wa_quality')),history,
    $history$and prior.thread is null and (q.reason in ('conflicting_attribution','unverified_ad_route')
       or (q.event_id is null and lead.id is null and prior.id<msg.id and prior.kind='message'
         and prior.payload ? 'referral' and prior.received_at>=msg.received_at-interval '24 hours'))$history$);
end $patch$;
commit;

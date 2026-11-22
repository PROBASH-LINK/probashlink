-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100. Optional and separately approved.
-- Lets the scheduled recovery adopt unspecified first contacts that were already held before activation,
-- back to the instant below. Read the "holds" preview of verify-live.sql first: each adoptable customer
-- becomes one MAHMUDA inquiry with one Staff owner on the next recovery run. Nothing is sent to a customer by this.
begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(hashtextextended('lead_routing/central_default_release',0));
do $adopt$
declare since constant timestamptz:=timestamptz '2026-11-21 00:00:00+00';
begin
  if since>clock_timestamp() or since<clock_timestamp()-interval '14 days' then raise exception 'Unreviewed adoption window'; end if;
  update lead_routing.central_default_route set adopt_holds_since=since,changed_at=clock_timestamp()
    where account='1316430438228100' and enabled and adopt_holds_since>since;
  if not found then raise exception 'Default route is not active or the window is already open'; end if;
  insert into lead_routing.central_default_log(action,outcome,detail,actor)
    values('adopt_window','opened',jsonb_build_object('since',since),current_user);
end $adopt$;
select r.enabled,r.adopt_holds_since from lead_routing.central_default_route r where r.account='1316430438228100';
commit;

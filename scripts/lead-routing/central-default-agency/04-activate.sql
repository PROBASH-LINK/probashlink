-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100.
-- Turns the default route on after 02-install.sql and 03-postcheck.sql. Pause again at any time with:
--   update lead_routing.central_default_route set enabled=false,changed_at=clock_timestamp() where account='1316430438228100';
-- Holds recorded before the first activation stay in review. 06-adopt-earlier-holds.sql releases them separately.
-- Activating again after a pause keeps the first window, so a first contact held during the pause is still adopted.
-- After 05-rollback.sql the next activation opens a new window. The window limits only the scheduled sweep: a customer
-- held earlier who writes again is served at once.
begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(hashtextextended('lead_routing/central_default_release',0));
do $activate$
declare receiving integer;
begin
  if to_regprocedure('lead_routing.central_default_target(text,text,text,jsonb,text[])') is null
    or position('central_default_target' in pg_get_functiondef('public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)'::regprocedure))=0
    or position('central_default_claim' in pg_get_functiondef('lead_routing.assign_pending(bigint,text)'::regprocedure))=0
    then raise exception 'Package is not installed'; end if;
  if not exists(select from lead_routing.central_default_route where account='1316430438228100' and agency='mahmuda')
    then raise exception 'Default route row missing'; end if;
  if not exists(select from lead_routing.marketplace_write_control where singleton and enabled)
    or not exists(select from lead_routing.ingress_control where account='1316430438228100' and new_peer_lane='central' and not allocation_paused)
    or not exists(select from ai_private.channels where channel='whatsapp' and account_id='1316430438228100' and enabled
      and verified_at is not null and webhook_verified_at is not null)
    then raise exception 'Central WhatsApp intake or allocation is paused'; end if;
  if not exists(select from lead_routing.agency a join lead_routing.marketplace_profile p on p.agency=a.id and p.published
      where a.id='mahmuda' and a.approved and a.receiving and a.connection_verified_until>now())
    then raise exception 'Default agency is not receiving'; end if;
  select count(*) into receiving from lead_routing.marketplace_receiving_directory_staff() s where s.agency='mahmuda';
  if receiving<1 then raise exception 'Default agency has no receiving Staff'; end if;
  if not exists(select from lead_routing.marketplace_sla_policy where agency='mahmuda' and kind='no_eligible_staff' and manager_minutes is not null)
    then raise notice 'No supervisor alert rule: set an SLA rule for MAHMUDA, kind no_eligible_staff, in the Master SLA Rules.'; end if;
  update lead_routing.central_default_route set enabled=true,changed_at=clock_timestamp(),
      adopt_holds_since=case when exists(select from lead_routing.central_default_log a where a.action='activate'
          and not exists(select from lead_routing.central_default_log r where r.action in ('rollback','remove') and r.id>a.id))
        then adopt_holds_since else clock_timestamp() end
    where account='1316430438228100' and not enabled;
  if found then
    insert into lead_routing.central_default_log(action,outcome,detail,actor)
      values('activate','enabled',jsonb_build_object('agency','mahmuda','receivingStaff',receiving),current_user);
  end if;
end $activate$;
select r.agency,r.enabled,lead_routing.central_default_agency(r.account) as effective_agency,r.unmapped_ads,r.adopt_holds_since,
  (select count(*) from lead_routing.marketplace_receiving_directory_staff() s where s.agency=r.agency) as receiving_staff
from lead_routing.central_default_route r where r.account='1316430438228100';
commit;

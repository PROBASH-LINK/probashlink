-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100.
-- Final clean-up after 05-rollback.sql. Run it a few minutes later, once no message that started before the
-- rollback can still be in progress. Drops the private helper functions. The ledgers are dropped only when no
-- inquiry assigned through the default route exists; otherwise they stay as the record of those assignments.
begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(hashtextextended('lead_routing/central_default_release',0));
do $remove$
declare a record; kept integer;
begin
  for a in select * from (values
    ('public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','8b3470fa13bd0d6ea6654efb673770f1'),
    ('lead_routing.assign_pending(bigint,text)','c15b13600b63893e35ef4b6a65770cba'),
    ('lead_routing.marketplace_operating_threads(text,bigint)','5426ed6b5893cb3cf5c10fd0de92321b')
  ) v(signature,digest) loop
    if md5(pg_get_functiondef(to_regprocedure(a.signature))) is distinct from a.digest then
      raise exception 'Run 05-rollback.sql first: %',a.signature;
    end if;
  end loop;
  if exists(select from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'app_central_default_%')
    or exists(select from cron.job where jobname='probashlink-central-default-recovery')
    or exists(select from lead_routing.central_default_route where enabled)
    or exists(select from lead_routing.central_default_inquiry d join lead_routing.conversation c on c.id=d.conversation where c.staff is null and c.closed_at is null)
    then raise exception 'Run 05-rollback.sql first'; end if;
  -- Same order as intake: nothing can be between the hosted intake and a helper while this lock is held.
  insert into lead_routing.cursor(account) values('1316430438228100') on conflict do nothing;
  perform from lead_routing.cursor where account='1316430438228100' for update;

  drop function if exists lead_routing.central_default_recover(integer);
  drop function if exists lead_routing.central_default_trace(text);
  drop function if exists lead_routing.central_default_inbox_ready(bigint);
  drop function if exists lead_routing.central_default_claim(bigint,text);
  drop function if exists lead_routing.central_default_saved(bigint,text);
  drop function if exists lead_routing.central_default_target(text,text,text,jsonb,text[]);
  drop function if exists lead_routing.central_default_open(text,text,text,text,text,text);
  drop function if exists lead_routing.central_default_allocate(bigint,text,text);
  drop function if exists lead_routing.central_default_absorb(bigint,text,text,text);
  drop function if exists lead_routing.central_default_merge(bigint,bigint,text);
  drop function if exists lead_routing.central_default_adopt(bigint,text,text,text);
  drop function if exists lead_routing.central_default_adoptable(bigint,boolean,boolean);
  drop function if exists lead_routing.central_default_hold(bigint);
  drop function if exists lead_routing.central_default_supersede(bigint,text);
  drop function if exists lead_routing.central_default_names_hold_other(bigint,text);
  drop function if exists lead_routing.central_default_references_other(bigint,text);
  drop function if exists lead_routing.central_default_own_reference(bigint,text,text);
  drop function if exists lead_routing.central_default_campaign(jsonb);
  drop function if exists lead_routing.central_default_plain(jsonb,boolean,text);
  drop function if exists lead_routing.central_default_names_other(text,text);
  drop function if exists lead_routing.central_default_named(text);
  drop function if exists lead_routing.central_default_agency(text);
  if exists(select from pg_proc p where p.pronamespace='lead_routing'::regnamespace and p.proname like 'central_default_%')
    then raise exception 'Unreviewed helper function remains'; end if;

  select count(*) into kept from lead_routing.central_default_inquiry;
  if kept=0 then
    drop table lead_routing.central_default_log;
    drop table lead_routing.central_default_recovery;
    drop table lead_routing.central_default_inquiry;
    drop table lead_routing.central_default_route;
    raise notice 'Helper functions and empty ledgers removed.';
  else
    insert into lead_routing.central_default_log(action,outcome,detail,actor)
      values('remove','helpers_removed',jsonb_build_object('ownedClaimsKept',kept),current_user);
    raise notice 'Helper functions removed. % owned claim(s) and the history ledger are preserved.',kept;
  end if;
end $remove$;
commit;

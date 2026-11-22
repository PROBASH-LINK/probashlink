-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100. Reviewed against exact hosted definitions.
-- Read-only. Valid after 02-install.sql and again after 04-activate.sql.
begin read only;
do $post$
declare x regprocedure; who text; t text; h record;
begin
  for h in select * from (values
    ('public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','PIN_APP_MARKETPLACE_WHATSAPP'),
    ('lead_routing.assign_pending(bigint,text)','PIN_ASSIGN_PENDING'),
    ('lead_routing.marketplace_operating_threads(text,bigint)','PIN_OPERATING_THREADS'),
    ('public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','90a3208d4457f5894f5ff930cb23f5be'),
    ('lead_routing.apply_or_hold_wa_message(text,text,text,timestamptz,jsonb)','f52979a548877025d0dd75fa5fb2c90a'),
    ('lead_routing.persist_message(text,text,text,timestamptz,jsonb)','4225cd54036b7c98c734ae5c53fdd275'),
    ('lead_routing.marketplace_open_request(text,text,text,text,text,text,text,boolean)','b17f39bbfd34f093a83aac15704f0ec3'),
    ('lead_routing.marketplace_save(bigint,text,timestamptz,jsonb)','28a792d69f9cecc809fb58ff57c75053'),
    ('lead_routing.mahmuda_chats_owned(text,boolean,bigint)','63086990f2eeff6677dafa44ba93e45c'),
    ('lead_routing.reply_inbox_routes(bigint)','33fb2c0f773082118b7b9d9beee5f23c'),
    ('lead_routing.marketplace_transport_target(bigint)','17df985e37013a44859c4f6495c6fc83')
  ) v(signature,digest) loop
    if md5(pg_get_functiondef(to_regprocedure(h.signature))) is distinct from h.digest then
      raise exception 'Unexpected function revision: %',h.signature;
    end if;
  end loop;
  for h in select * from (values
@@PRIVATE_PINS@@
  ) v(signature,digest) loop
    if not exists(select from pg_proc p where p.oid=to_regprocedure(h.signature) and not p.prosecdef and md5(p.prosrc)=h.digest) then
      raise exception 'Unexpected private function revision: %',h.signature;
    end if;
  end loop;
  for h in select * from (values
@@PUBLIC_PINS@@
  ) v(signature,digest) loop
    if not exists(select from pg_proc p where p.oid=to_regprocedure(h.signature) and p.prosecdef and md5(p.prosrc)=h.digest) then
      raise exception 'Unexpected Master function revision: %',h.signature;
    end if;
    if has_function_privilege('anon',h.signature,'EXECUTE') or has_function_privilege('service_role',h.signature,'EXECUTE')
      or not has_function_privilege('authenticated',h.signature,'EXECUTE') then
      raise exception 'Unexpected Master function grant: %',h.signature;
    end if;
  end loop;
@@LEDGER_CHECKS@@
  if 1<>(select count(*) from lead_routing.central_default_route where account='1316430438228100' and agency='mahmuda')
    then raise exception 'Default route row missing'; end if;
  if 1<>(select count(*) from cron.job where jobname='probashlink-central-default-recovery' and schedule='* * * * *'
      and command='select lead_routing.central_default_recover()' and active) then raise exception 'Recovery schedule missing'; end if;
  -- Every claimed inquiry still has exactly the default agency or no owner yet. Nothing was moved between agencies.
  if exists(select from lead_routing.central_default_inquiry d join lead_routing.conversation c on c.id=d.conversation
      where c.agency is distinct from d.agency and c.agency is not null) then raise exception 'Claimed inquiry owned by another agency'; end if;
end $post$;
select r.agency,r.enabled,lead_routing.central_default_agency(r.account) as effective_agency,r.unmapped_ads,r.adopt_holds_since,
  (select count(*) from lead_routing.marketplace_receiving_directory_staff() s where s.agency=r.agency) as receiving_staff,
  (select count(*) from lead_routing.central_default_inquiry) as claimed_inquiries
from lead_routing.central_default_route r where r.account='1316430438228100';
commit;

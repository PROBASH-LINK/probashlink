-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100. Reviewed against exact hosted definitions.
-- Read-only. Valid after 02-install.sql and again after 04-activate.sql.
begin read only;
do $post$
declare x regprocedure; who text; t text; h record;
begin
  for h in select * from (values
    ('public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','e406f5d3bb4f82d146adb1c8d5dd5a94'),
    ('lead_routing.assign_pending(bigint,text)','a26f4d58909dc5e510c536e108e1b1da'),
    ('lead_routing.marketplace_operating_threads(text,bigint)','41097f8307def28c07bc3fa8c1ed7266'),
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
    ('lead_routing.central_default_agency(text)','1d94ffbfec6bbb263d79f491f7e07ca9'),
    ('lead_routing.central_default_named(text)','c7f0282c800836a917538cbe6fa627f5'),
    ('lead_routing.central_default_names_other(text,text)','0ba08bf9eb8d9b618382b2f1ae642893'),
    ('lead_routing.central_default_plain(jsonb,boolean,text)','93df4853f8b1ab051cf49ed61788cb83'),
    ('lead_routing.central_default_campaign(jsonb)','5345b3eddd999047f08e829bc03bc9da'),
    ('lead_routing.central_default_own_reference(bigint,text,text)','e17bac8ebb289f87fd7918dbb12a6d7e'),
    ('lead_routing.central_default_references_other(bigint,text)','a303b8ef8623a59f4a5f78a31c4e7267'),
    ('lead_routing.central_default_names_hold_other(bigint,text)','3b645b0d334b0af2e984c279a44ceb0b'),
    ('lead_routing.central_default_supersede(bigint,text)','90acd3ffc82cfcc3b0ae47aaa7be1bd7'),
    ('lead_routing.central_default_hold(bigint)','d93eb01d7f0d795fa097ef5914090a47'),
    ('lead_routing.central_default_adoptable(bigint,boolean,boolean)','d5d6b4340f9d883817e14fa0868db9a4'),
    ('lead_routing.central_default_adopt(bigint,text,text,text)','3d38cd69c9312cd4d7eebd72a6236f5e'),
    ('lead_routing.central_default_merge(bigint,bigint,text)','634a3bb899715fd51d60bdc3424f2b94'),
    ('lead_routing.central_default_absorb(bigint,text,text,text)','0fc8cc11e0ac1d7646ca4b5b7d701f9f'),
    ('lead_routing.central_default_allocate(bigint,text,text)','690f997d0caf8f961525c27d79098b93'),
    ('lead_routing.central_default_open(text,text,text,text,text,text)','92fcfc70ba6d664bfd90e7c0b53398b2'),
    ('lead_routing.central_default_target(text,text,text,jsonb,text[])','3f35192e61f7ba5a31dd6a3e366f929e'),
    ('lead_routing.central_default_saved(bigint,text)','ec289cf5d1c1755ce2e8118ad837b89f'),
    ('lead_routing.central_default_claim(bigint,text)','37a05dab8d91bb74410716cc65d05302'),
    ('lead_routing.central_default_inbox_ready(bigint)','a4a2740a229466fddf6c07773cb9d83b'),
    ('lead_routing.central_default_trace(text)','2911a361622c3293f1dc8368355dc7d0'),
    ('lead_routing.central_default_recover(integer)','4985871db7fd62e27a4f4604d01f641f')
  ) v(signature,digest) loop
    if not exists(select from pg_proc p where p.oid=to_regprocedure(h.signature) and not p.prosecdef and md5(p.prosrc)=h.digest) then
      raise exception 'Unexpected private function revision: %',h.signature;
    end if;
  end loop;
  for h in select * from (values
    ('public.app_central_default_monitor(uuid)','066bf4d9c5bc4f07be382a749cf877cf'),
    ('public.app_central_default_override(uuid,uuid,text,bigint,bigint,text,text)','3d673537fc1f6cbfae06009ffc04b334')
  ) v(signature,digest) loop
    if not exists(select from pg_proc p where p.oid=to_regprocedure(h.signature) and p.prosecdef and md5(p.prosrc)=h.digest) then
      raise exception 'Unexpected Master function revision: %',h.signature;
    end if;
    if has_function_privilege('anon',h.signature,'EXECUTE') or has_function_privilege('service_role',h.signature,'EXECUTE')
      or not has_function_privilege('authenticated',h.signature,'EXECUTE') then
      raise exception 'Unexpected Master function grant: %',h.signature;
    end if;
  end loop;
  -- The four ledgers have exactly the reviewed columns, whether created now or kept by an earlier removal.
  for h in select * from (values
    ('central_default_route','account,agency,enabled,unmapped_ads,adopt_holds_since,changed_at'),
    ('central_default_inquiry','conversation,agency,source,claimed_at'),
    ('central_default_recovery','conversation,attempts,errors,state,first_at,last_at,next_at,last_error'),
    ('central_default_log','id,at,request_id,conversation,action,outcome,detail,actor')
  ) v(signature,digest) loop
    if (select string_agg(a.attname::text,',' order by a.attnum) from pg_attribute a
        where a.attrelid=('lead_routing.'||h.signature)::regclass and a.attnum>0 and not a.attisdropped) is distinct from h.digest then
      raise exception 'Unexpected ledger columns: %',h.signature;
    end if;
  end loop;
  foreach t in array array['central_default_route','central_default_inquiry','central_default_recovery','central_default_log'] loop
    if not exists(select from pg_class where oid=('lead_routing.'||t)::regclass and relrowsecurity) then raise exception 'Missing RLS: %',t; end if;
    foreach who in array array['anon','authenticated','service_role'] loop
      if has_table_privilege(who,'lead_routing.'||t,'SELECT,INSERT,UPDATE,DELETE') then
        raise exception 'Unexpected private routing table grant: %, %',who,t; end if;
    end loop;
  end loop;
  foreach who in array array['anon','authenticated','service_role'] loop
    for x in select p.oid::regprocedure from pg_proc p where p.pronamespace='lead_routing'::regnamespace and p.proname like 'central_default_%' loop
      if has_function_privilege(who,x,'EXECUTE') then raise exception 'Unexpected private function grant: %, %',who,x; end if;
    end loop;
  end loop;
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

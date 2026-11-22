-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100. Reviewed against exact hosted definitions.
-- Turns the default route off for good. The three hosted definitions return to their exact prior revision, every
-- inquiry that already has a Staff owner keeps that owner, and every waiting claim returns to what the hosted intake
-- would have recorded. No message, event, opt-out, receipt or ownership row is deleted.
-- The private helper functions and the ledgers stay, so a message that is being processed at this moment still
-- finishes. Remove them later with 07-remove.sql. To only pause, use the statement in 04-activate.sql.
begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(hashtextextended('lead_routing/central_default_release',0));
do $check$
declare a record;
begin
  for a in select * from (values
    ('public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','e406f5d3bb4f82d146adb1c8d5dd5a94'),
    ('lead_routing.assign_pending(bigint,text)','a26f4d58909dc5e510c536e108e1b1da'),
    ('lead_routing.marketplace_operating_threads(text,bigint)','41097f8307def28c07bc3fa8c1ed7266')
  ) v(signature,digest) loop
    if md5(pg_get_functiondef(to_regprocedure(a.signature))) is distinct from a.digest then
      raise exception 'Unexpected function revision: %',a.signature;
    end if;
  end loop;
end $check$;
do $rollback$
declare
  source text; item record; context lead_routing.marketplace_inquiry%rowtype; acct constant text:='1316430438228100';
  released integer:=0; held integer:=0; kept integer; waiting bigint[]:='{}'; allocate boolean; code text;
begin
  -- A recovery run that is under way finishes first; later runs return busy until the schedule is gone.
  perform pg_advisory_xact_lock(hashtextextended('lead_routing.central_default_recover',0));
  -- Same order as intake, allocation, recovery and review.
  insert into lead_routing.cursor(account) values(acct) on conflict do nothing;
  perform from lead_routing.cursor where account=acct for update;
  lock table lead_routing.central_default_inquiry in access exclusive mode;
  update lead_routing.central_default_route set enabled=false,changed_at=clock_timestamp() where account=acct;
  perform cron.unschedule(j.jobid) from cron.job j where j.jobname='probashlink-central-default-recovery';

  source:=pg_get_functiondef('public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)'::regprocedure);
  source:=replace(source,$old$    target:=lead_routing.central_default_target(p_account,peer,p_event,p_content,slot);
    if target is not null then null;
    elsif slot is not null then
      begin$old$,$new$    if slot is not null then
      begin$new$);
  source:=replace(source,$old$  else perform lead_routing.marketplace_save(target,p_event,p_at,p_content);
    perform lead_routing.central_default_saved(target,p_event); end if;$old$,$new$  else perform lead_routing.marketplace_save(target,p_event,p_at,p_content); end if;$new$);
  if md5(source)<>'8b3470fa13bd0d6ea6654efb673770f1' then raise exception 'Unexpected replacement: app_marketplace_whatsapp'; end if;
  execute source;

  source:=pg_get_functiondef('lead_routing.assign_pending(bigint,text)'::regprocedure);
  source:=replace(source,$old$picked record; reason text; fallback text;$old$,$new$picked record; reason text;$new$);
  source:=replace(source,$old$  -- A Central WhatsApp inquiry with no customer-selected agency belongs to the configured default agency.
  if inquiry.preferred_agency is null and context.channel='whatsapp' and context.requested_agency is null then
    fallback:=lead_routing.central_default_claim(p_id,p_account);
  end if;
  perform lead_routing.refresh_marketplace_directory(false);$old$,$new$  perform lead_routing.refresh_marketplace_directory(false);$new$);
  source:=replace(source,$old$        and (inquiry.preferred_agency is null or a.id=inquiry.preferred_agency) and (fallback is null or a.id=fallback)
        and (fallback is not null or exists (select from public_offers offer where offer.agency=a.id$old$,$new$        and (inquiry.preferred_agency is null or a.id=inquiry.preferred_agency)
        and exists (select from public_offers offer where offer.agency=a.id$new$);
  source:=replace(source,$old$            and (context.work is null or offer.work=context.work)))))
        and s.staff_role='Staff'$old$,$new$            and (context.work is null or offer.work=context.work))))
        and s.staff_role='Staff'$new$);
  source:=replace(source,$old$      if inquiry.preferred_agency is null and fallback is null then update lead_routing.cursor set last_agency=picked.agency$old$,$new$      if inquiry.preferred_agency is null then update lead_routing.cursor set last_agency=picked.agency$new$);
  if md5(source)<>'c15b13600b63893e35ef4b6a65770cba' then raise exception 'Unexpected replacement: assign_pending'; end if;
  execute source;

  source:=pg_get_functiondef('lead_routing.marketplace_operating_threads(text,bigint)'::regprocedure);
  source:=replace(source,$old$coalesce(c.agency,c.preferred_agency,i.requested_agency,(select d.agency from lead_routing.central_default_inquiry d where d.conversation=c.id))$old$,$new$coalesce(c.agency,c.preferred_agency,i.requested_agency)$new$);
  if md5(source)<>'5426ed6b5893cb3cf5c10fd0de92321b' then raise exception 'Unexpected replacement: marketplace_operating_threads'; end if;
  execute source;

  -- A waiting claim has no Staff owner. Each one returns to the state the hosted intake gives the same customer:
  --   a catalogue selection          -> the hosted catalogue inquiry, allocated by the hosted rules
  --   a request the assistant passed to a person -> the hosted human-assistance inquiry, allocated by the hosted rules
  --   anything else, or an opted-out customer    -> the reviewed first-contact hold
  -- An inquiry the package only claimed is handed back to the hosted allocator unchanged.
  for item in select c.* from lead_routing.central_default_inquiry d
      join lead_routing.conversation c on c.id=d.conversation where c.staff is null and c.closed_at is null order by c.id for update of c loop
    allocate:=true;
    if item.campaign='central-default' then
      select * into strict context from lead_routing.marketplace_inquiry where conversation=item.id;
      if exists(select from lead_routing.marketplace_consent x where (x.account,x.peer_key)=(item.account,item.peer_key) and x.opted_out) then
        allocate:=false;
      elsif context.country is not null and context.work is not null
        and not exists(select from lead_routing.conversation o where (o.account,o.peer_key)=(item.account,item.peer_key) and o.id<>item.id
          and o.kind='inquiry' and o.closed_at is null and o.inquiry_key=encode(sha256(convert_to(jsonb_build_array('marketplace',
            jsonb_build_array(context.country,context.work,context.service)::text,context.requested_agency)::text,'UTF8')),'hex')) then
        update lead_routing.conversation set campaign='marketplace',pending_reason=null,
          topic=jsonb_build_array(context.country,context.work,context.service)::text,
          inquiry_key=encode(sha256(convert_to(jsonb_build_array('marketplace',
            jsonb_build_array(context.country,context.work,context.service)::text,context.requested_agency)::text,'UTF8')),'hex')
          where id=item.id;
      elsif exists(select from lead_routing.marketplace_triage t join lead_routing.message m on (m.account,m.provider_event)=(item.account,t.provider_event)
          where t.conversation=item.id and t.disposition='handover' and m.content->>'type'='text' and not m.content ? 'routing')
        and not lead_routing.central_default_names_hold_other(item.id,(select agency from lead_routing.central_default_route where account=acct)) then
        update lead_routing.conversation set campaign='marketplace-human',topic='Customer requested staff assistance',
          inquiry_key=encode(sha256(convert_to('human:'||item.id::text,'UTF8')),'hex'),pending_reason='human_context_review_required'
          where id=item.id;
        insert into lead_routing.audit(conversation,version,decision,actor)
          values(item.id,item.version,'customer_requested_human_routing','marketplace_intake');
      else
        allocate:=false;
      end if;
      if not allocate then
        update lead_routing.marketplace_inquiry set requested_agency=null where conversation=item.id and country is null and work is null;
        update lead_routing.conversation set kind='clarification',campaign=null,topic=null,inquiry_key=null,preferred_agency=null,
          pending_reason='inquiry_context_required' where id=item.id;
        update lead_routing.message m set status='pending' from lead_routing.event e where e.conversation=item.id
          and (m.account,m.provider_event)=(e.account,e.provider_event) and m.status='applied' and m.next_attempt='infinity';
        held:=held+1;
      end if;
    end if;
    insert into lead_routing.audit(conversation,version,decision,actor)
      values(item.id,item.version,'central_default_released',current_user);
    delete from lead_routing.central_default_recovery where conversation=item.id;
    delete from lead_routing.central_default_inquiry where conversation=item.id;
    if allocate then
      -- The restored hosted allocator. A fault leaves the inquiry waiting; it never undoes the removal.
      begin
        perform lead_routing.assign_pending(item.id,acct);
      exception when others then
        get stacked diagnostics code=returned_sqlstate;
        raise notice 'Inquiry % could not be allocated now (%).',item.id,code;
      end;
      if exists(select from lead_routing.conversation c where c.id=item.id and c.staff is null) then waiting:=waiting||item.id; end if;
    end if;
    released:=released+1;
  end loop;

  drop function if exists public.app_central_default_override(uuid,uuid,text,bigint,bigint,text,text);
  drop function if exists public.app_central_default_monitor(uuid);

  select count(*) into kept from lead_routing.central_default_inquiry;
  insert into lead_routing.central_default_log(action,outcome,detail,actor)
    values('rollback','removed',jsonb_build_object('released',released,'returnedToReview',held,
      'stillWaiting',to_jsonb(waiting),'ownedClaimsKept',kept),current_user);
  raise notice 'Default route removed. Released % waiting claim(s): % returned to review, % still waiting for the hosted allocator %. % owned claim(s) keep their Staff owner.',
    released,held,cardinality(waiting),waiting,kept;
end $rollback$;
do $check$
declare a record;
begin
  for a in select * from (values
    ('public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','8b3470fa13bd0d6ea6654efb673770f1'),
    ('lead_routing.assign_pending(bigint,text)','c15b13600b63893e35ef4b6a65770cba'),
    ('lead_routing.marketplace_operating_threads(text,bigint)','5426ed6b5893cb3cf5c10fd0de92321b')
  ) v(signature,digest) loop
    if md5(pg_get_functiondef(to_regprocedure(a.signature))) is distinct from a.digest then
      raise exception 'Unexpected function revision: %',a.signature;
    end if;
  end loop;
  if exists(select from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'app_central_default_%')
    or exists(select from cron.job where jobname='probashlink-central-default-recovery')
    or lead_routing.central_default_agency('1316430438228100') is not null
    or exists(select from lead_routing.central_default_inquiry d join lead_routing.conversation c on c.id=d.conversation
      where c.staff is null and c.closed_at is null)
    then raise exception 'Default route was not removed'; end if;
end $check$;
commit;

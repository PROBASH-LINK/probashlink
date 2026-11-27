-- Local review candidate. No ad IDs, company grants, receiving switches or outbound changes.
begin;
create table lead_routing.official_wa_ad_route (
  ad_id text primary key check (ad_id ~ '^[0-9]{1,32}$'),
  campaign_id text not null check(campaign_id ~ '^[0-9]{1,32}$'),
  service text not null references lead_routing.marketplace_service(id),
  agency text references lead_routing.agency(id),
  enabled boolean not null default false
);
create table lead_routing.official_wa_quality (
  event_id bigint primary key references lead_routing.official_meta_event(id),
  ad_id text references lead_routing.official_wa_ad_route(ad_id),
  campaign_id text,
  inquiry bigint references lead_routing.conversation(id),
  classification text not null check (classification in ('Qualified','Needs Qualification','Incomplete','Suspected Spam')),
  reason text not null,
  duplicate_deliveries bigint not null default 0
);
alter table lead_routing.official_wa_ad_route enable row level security;
alter table lead_routing.official_wa_quality enable row level security;
revoke all on lead_routing.official_wa_ad_route,lead_routing.official_wa_quality from public,anon,authenticated,service_role;
create index official_wa_peer_arrival on lead_routing.official_meta_event(account,peer,received_at desc)
  where channel='whatsapp' and kind='message';
create table lead_routing.official_wa_general (
  inquiry bigint primary key references lead_routing.conversation(id),
  first_event bigint unique not null references lead_routing.official_meta_event(id)
);
alter table lead_routing.official_wa_general enable row level security;
revoke all on lead_routing.official_wa_general from public,anon,authenticated,service_role;
create table lead_routing.official_wa_wait (
  inquiry bigint primary key references lead_routing.conversation(id),
  due timestamptz not null default now()
);
alter table lead_routing.official_wa_wait enable row level security;
revoke all on lead_routing.official_wa_wait from public,anon,authenticated,service_role;
create index official_wa_wait_due on lead_routing.official_wa_wait(due,inquiry);
-- Keep the existing Phase 2 function, including any reviewed local coverage policy.
-- Only freshly verified, unscoped official inquiries expand coverage to the registry.
do $install$
declare original text:=pg_get_functiondef('lead_routing.assign_pending(bigint,text)'::regprocedure);
  patched text; anchor text:='if inquiry.preferred_agency is null and context.channel=''whatsapp'' and context.requested_agency is null then';
begin
 if md5(original)='a26f4d58909dc5e510c536e108e1b1da' then
   patched:=replace(original,anchor,$sql$if inquiry.preferred_agency is null and context.channel='whatsapp' and context.requested_agency is null
     and not exists(select from official_wa_quality q join official_meta_event e on e.id=q.event_id
       where e.channel='whatsapp' and e.account='1495328603655136' and e.kind='message'
         and inquiry.origin_event='official-wa:'||e.account||':'||e.id::text
         and inquiry.peer_key='official-wa:'||e.account||':'||encode(sha256(convert_to(e.peer,'UTF8')),'hex')) then$sql$);
   if patched=original then raise exception 'Unknown default-agency predicate'; end if;
   original:=patched;
   patched:=replace(original,'and (fallback is not null or exists (select from public_offers offer',
     'and (exists(select from official_wa_general g where g.inquiry=p_id) or fallback is not null or exists (select from public_offers offer');
   if patched=original then raise exception 'Unknown offer predicate'; end if;
   execute patched;
 elsif to_regprocedure('lead_routing.marketplace_covered_agencies(bigint)') is not null and position('marketplace_covered_agencies' in original)>0 then
 alter function lead_routing.marketplace_covered_agencies(bigint) rename to covered_agencies_before_official_wa;
 execute $create$create function lead_routing.marketplace_covered_agencies(p_id bigint) returns setof text
language sql stable set search_path='' as $$
  select * from lead_routing.covered_agencies_before_official_wa(p_id)
  union
  select a.id from lead_routing.agency a where a.approved and exists(
    select from lead_routing.official_wa_general g where g.inquiry=p_id)
$$ $create$;
revoke all on function lead_routing.marketplace_covered_agencies(bigint) from public,anon,authenticated,service_role;
 else raise exception 'Unrecognized Central allocator'; end if;
end $install$;

alter function public.official_meta_accept(jsonb) rename to official_meta_store_verified;
revoke all on function public.official_meta_store_verified(jsonb) from public,anon,authenticated,service_role;
create function lead_routing.official_wa_route_batch(events jsonb,recovery_id bigint) returns void
language plpgsql security definer set search_path=pg_catalog,lead_routing as $f$
declare
  item jsonb; msg official_meta_event%rowtype; mapping official_wa_ad_route%rowtype;
  offer published_services%rowtype; lead conversation%rowtype;
  ad text; body text; label text; why text; peer_key_value text; event_ref text; thread_id uuid;
  fresh boolean; has_referral boolean; repeated integer; recent_count integer; open_threads integer; routed_id bigint;
begin
  if jsonb_typeof(events) is distinct from 'array' or jsonb_array_length(events)>10000 then
    raise exception 'INVALID_BATCH' using errcode='22023';
  end if;
  for item in select value from jsonb_array_elements(events) loop
    if (item->>'channel',item->>'account',item->>'kind') is distinct from ('whatsapp','1495328603655136','message') then
      perform public.official_meta_store_verified(jsonb_build_array(item)); continue;
    end if;
    perform pg_advisory_xact_lock(hashtextextended((item->>'account')||':'||(item->>'peer'),73));
    select not exists(select from official_meta_event where channel='whatsapp' and account=item->>'account'
      and kind='message' and event_key=item->>'key') into fresh;
    perform public.official_meta_store_verified(jsonb_build_array(item));
    select * into strict msg from official_meta_event where channel='whatsapp' and account=item->>'account'
      and kind='message' and event_key=item->>'key' for update;
    if msg.peer is distinct from item->>'peer' or msg.payload is distinct from item->'payload' then continue; end if;
    if not fresh and recovery_id is not null then
      if msg.id<>recovery_id or msg.thread is not null or msg.received_at<now()-interval '24 hours'
        or exists(select from official_wa_quality where event_id=msg.id)
        or exists(select from official_meta_triage_audit where event_id=msg.id)
        or exists(select from official_meta_thread t where (t.channel,t.account,t.peer)=(msg.channel,msg.account,msg.peer))
        or exists(select from official_meta_event earlier
          where (earlier.channel,earlier.account,earlier.peer)=(msg.channel,msg.account,msg.peer)
            and earlier.kind='message' and earlier.id<msg.id and earlier.payload ?| array['referral','context'])
        or exists(select from official_meta_event later where (later.channel,later.account,later.peer)=(msg.channel,msg.account,msg.peer)
            and later.id>msg.id and later.kind='message')
        then continue; end if;
      fresh:=true;
    end if;
    if not fresh then
      update official_wa_quality set duplicate_deliveries=duplicate_deliveries+1 where event_id=msg.id;
      continue; -- never reallocate an old event or reinterpret a historical hold
    end if;
    insert into official_wa_quality(event_id,classification,reason) values(msg.id,'Needs Qualification','routing');
    has_referral:=msg.payload ? 'referral';
    ad:=case when msg.payload#>>'{referral,source_type}'='ad' then msg.payload#>>'{referral,source_id}' end;
    select * into mapping from official_wa_ad_route where ad_id=ad and enabled for share;
    select * into offer from published_services where id=mapping.service;
    select c.* into lead from official_meta_thread t join conversation c on c.id=t.inquiry where t.id=msg.thread;
    routed_id:=null; label:='Needs Qualification'; why:='context_required';
    body:=case when msg.payload->>'type'='text' then nullif(btrim(msg.payload#>>'{text,body}'),'') end;
    peer_key_value:='official-wa:'||msg.account||':'||encode(sha256(convert_to(msg.peer,'UTF8')),'hex');
    event_ref:='official-wa:'||msg.account||':'||msg.id;
    select count(*),count(*) filter(where body is not null and recent.payload#>>'{text,body}'=body)
    into recent_count,repeated from (select prior.payload from official_meta_event prior where
      prior.channel='whatsapp' and prior.kind='message' and prior.account=msg.account and prior.peer=msg.peer
      and prior.received_at>=msg.received_at-interval '1 minute' and prior.id<msg.id
      order by prior.received_at desc limit 30) recent;
    select count(*) into open_threads from official_meta_thread t join conversation c on c.id=t.inquiry
      where (t.channel,t.account,t.peer)=(msg.channel,msg.account,msg.peer) and c.closed_at is null;
    if msg.payload->>'from' is distinct from msg.peer or msg.payload->>'id' is distinct from msg.event_key
      or coalesce(msg.payload->>'timestamp','') !~ '^[0-9]{1,11}$' then
      label:='Incomplete'; why:='identity_or_timestamp';
    elsif to_timestamp((msg.payload->>'timestamp')::double precision)>msg.received_at+interval '5 minutes' then
      label:='Incomplete'; why:='future_timestamp';
    elsif exists(select from official_meta_event p where p.channel=msg.channel and p.account=msg.account and p.peer=msg.peer
      and p.kind='message' and lower(btrim(p.payload#>>'{text,body}',' .!?।')) in
      ('stop','unsubscribe','do not contact me','বন্ধ','বন্ধ করুন','মেসেজ দেবেন না','মেসেজ বন্ধ করুন','please stop',
       'please stop messaging me','stop messaging me','stop sending me messages','please stop sending me messages',
       'do not message me','please do not contact me','please unsubscribe me','মেসেজ দিবেন না','আমাকে মেসেজ দেবেন না','আমাকে মেসেজ দিবেন না')) then
      why:='contact_preference';
      if not has_referral or lower(btrim(body,' .!?।')) in ('stop','unsubscribe','বন্ধ','বন্ধ করুন','do not contact me','মেসেজ দেবেন না') then
        routed_id:=lead.id;
      end if;
    elsif has_referral and (offer.id is null or (mapping.agency is not null and
      not exists(select from public_offers where id=offer.id and agency=mapping.agency))) then
      why:='unverified_ad_route';
    elsif has_referral and lead.id is not null and (lead.preferred_agency is distinct from mapping.agency or
      (mapping.agency is not null and lead.agency is distinct from mapping.agency) or
      not exists(select from marketplace_inquiry i where i.conversation=lead.id and i.service=offer.id)) then
      why:='conflicting_attribution';
    elsif not has_referral and msg.payload#>>'{context,id}' is null and exists(
      select from official_meta_event prior join official_wa_quality q on q.event_id=prior.id
      where (prior.channel,prior.account,prior.peer)=(msg.channel,msg.account,msg.peer)
        and prior.thread is null and q.reason in ('conflicting_attribution','unverified_ad_route')
        and not exists(select from official_meta_triage_audit a where a.event_id=prior.id)) then
      why:='unresolved_campaign_history';
    elsif lead.id is not null and not has_referral then
      -- Existing conversations retain human takeover, attachments and STOP visibility.
      routed_id:=lead.id; why:='existing_conversation';
      if repeated>=5 or recent_count>=30 then label:='Suspected Spam'; why:='message_burst'; end if;
    elsif repeated>=5 or recent_count>=30 then
      label:='Suspected Spam'; why:='message_burst';
    elsif (body is null and not coalesce(
        (msg.payload->>'type' in ('image','audio','video','document','sticker') and
          nullif(msg.payload->(msg.payload->>'type')->>'id','') is not null)
        or (msg.payload->>'type'='location' and jsonb_typeof(msg.payload#>'{location,latitude}')='number'
          and jsonb_typeof(msg.payload#>'{location,longitude}')='number')
        or (msg.payload->>'type'='contacts' and jsonb_typeof(msg.payload->'contacts')='array' and msg.payload->'contacts'<>'[]'::jsonb), false))
      or length(body)>4000 then
      label:='Incomplete'; why:='media_or_text_review';
    elsif msg.payload ? 'context' and msg.thread is null then
      why:='unresolved_reply_reference';
    elsif open_threads>1 or (open_threads>0 and lead.id is null and exists(select from official_meta_thread t
      join conversation c on c.id=t.inquiry where (t.channel,t.account,t.peer)=(msg.channel,msg.account,msg.peer)
      and c.closed_at is null and c.peer_key<>peer_key_value)) or
      (lead.id is null and exists(select from peer_lane where recipient=msg.peer)) then
      why:='identity_review';
    elsif (select enabled from marketplace_write_control where singleton for share) is not true
      or not exists(select from ingress_control where account='1316430438228100' and new_peer_lane='central') then
      why:='intake_paused'; routed_id:=lead.id;
    else
      perform require_marketplace_writes();
      -- An unanswered follow-up on a waiting dedicated inquiry must not become a new central lead.
      if not has_referral and open_threads=1 and lead.id is null then
        select c.* into lead from official_meta_thread t join conversation c on c.id=t.inquiry
          where (t.channel,t.account,t.peer)=(msg.channel,msg.account,msg.peer) and c.closed_at is null
            and c.peer_key=peer_key_value and c.staff is null;
      end if;
      if not has_referral and lead.id is null then
        insert into lead_routing.cursor(account) values('1316430438228100') on conflict do nothing;
        insert into conversation(account,peer_key,kind,campaign,topic,inquiry_key,origin_event)
          values('1316430438228100',peer_key_value,'inquiry','marketplace','WhatsApp inquiry','official-wa-general',event_ref)
          returning id into routed_id;
        insert into marketplace_inquiry(conversation,channel) values(routed_id,'whatsapp');
        insert into official_wa_general values(routed_id,msg.id);
        perform assign_pending(routed_id,'1316430438228100');
      else
        routed_id:=coalesce(lead.id,marketplace_open('whatsapp',peer_key_value,event_ref,offer.country,offer.work,offer.id,mapping.agency));
      end if;
      select * into strict lead from conversation where id=routed_id;
      if lead.kind='inquiry' and offer.id is not null then
        why:='verified_ad_context';
        if exists(select from intake_choice where enabled and not consent_only and ad_id=ad and campaign=offer.campaign
          and topic in (offer.id,offer.work) and preferred_agency is not distinct from mapping.agency and customer_text=body) then
          label:='Qualified'; why:='verified_customer_choice';
        end if;
      end if;
      if body is null then label:='Incomplete'; why:='media_needs_qualification'; end if;
      perform marketplace_save(routed_id,event_ref,to_timestamp((msg.payload->>'timestamp')::double precision),
        jsonb_strip_nulls(jsonb_build_object('type',msg.payload->>'type','text',body)));
      insert into official_meta_thread(channel,account,peer,inquiry) values(msg.channel,msg.account,msg.peer,routed_id)
        on conflict(channel,account,peer,inquiry) do nothing;
      select id into strict thread_id from official_meta_thread where (channel,account,peer,inquiry)=(msg.channel,msg.account,msg.peer,routed_id);
      update official_meta_event set thread=thread_id where id=msg.id;
      if lead.agency is not null and lead.staff is not null then
        insert into public.official_meta_revision(inquiry,agency) values(lead.id,lead.agency)
          on conflict(inquiry) do update set revision=gen_random_uuid(),agency=excluded.agency;
      end if;
    end if;
    -- Quarantine only this event. Existing customer ownership and history stay intact.
    if (routed_id is null or label='Suspected Spam') and msg.thread is not null then
      update official_meta_event set thread=null where id=msg.id;
    end if;
    update official_wa_quality set ad_id=mapping.ad_id,campaign_id=case when why<>'contact_preference' then mapping.campaign_id end,
      inquiry=routed_id,classification=label,reason=why where event_id=msg.id;
    insert into official_wa_wait(inquiry) select id from conversation where id=routed_id and kind='inquiry'
      and closed_at is null and staff is null on conflict do nothing;
  end loop;
end $f$;
revoke all on function lead_routing.official_wa_route_batch(jsonb,bigint) from public,anon,authenticated,service_role;
create function public.official_meta_accept_routed(events jsonb) returns void
language sql security definer set search_path='' as $$select lead_routing.official_wa_route_batch(events,null)$$;
create function public.official_meta_accept(events jsonb) returns void
language sql security definer set search_path='' as $$select lead_routing.official_wa_route_batch(events,null)$$;
revoke all on function public.official_meta_accept(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.official_meta_accept(jsonb) to service_role;
create function lead_routing.retry_official_wa() returns void
language plpgsql set search_path=pg_catalog,lead_routing as $retry$
declare item record; acct constant text:='1316430438228100';
begin
  if not exists(select from official_wa_wait where due<=now()) then return; end if;
  if (select enabled from marketplace_write_control where singleton for share) is not true then return; end if;
  if not exists(select from ingress_control where account=acct and new_peer_lane='central' and not allocation_paused) then return; end if;
  perform from lead_routing.cursor where account=acct for update skip locked;
  if not found then return; end if;
  for item in select w.inquiry,c.closed_at,c.staff,c.peer_key from official_wa_wait w
    join conversation c on c.id=w.inquiry where w.due<=now() and c.account=acct
    order by w.due,w.inquiry limit 8 for update of w skip locked loop
    if item.closed_at is null and item.staff is null and not exists(select from marketplace_consent m
      where m.account=acct and m.peer_key=item.peer_key and m.opted_out)
      and not exists(select from official_meta_thread t join official_meta_event e
      on (e.channel,e.account,e.peer)=(t.channel,t.account,t.peer) join official_wa_quality q on q.event_id=e.id
      where t.inquiry=item.inquiry and q.reason='contact_preference') then
      perform assign_pending(item.inquiry,acct);
    end if;
    if exists(select from conversation where id=item.inquiry and closed_at is null and staff is null) then
      update official_wa_wait set due=clock_timestamp()+interval '1 minute' where inquiry=item.inquiry;
    else delete from official_wa_wait where inquiry=item.inquiry; end if;
  end loop;
end $retry$;
revoke all on function lead_routing.retry_official_wa() from public,anon,authenticated,service_role;
revoke all on function public.official_meta_accept_routed(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.official_meta_accept_routed(jsonb) to service_role;
create function public.app_master_wa_campaign_quality(p_org uuid,p_agency text default null) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,lead_routing as $f$
begin
  perform require_marketplace_master(p_org);
  if p_agency is not null and not exists(select from agency where id=p_agency) then
    raise exception 'UNKNOWN_AGENCY' using errcode='22023';
  end if;
  return (with totals as (
    select q.campaign_id as campaign, count(distinct q.inquiry) as leads,
      count(distinct q.inquiry) filter(where classification='Qualified') as qualified,
      count(*) as events, sum(duplicate_deliveries) as duplicates,
      count(*) filter(where classification='Suspected Spam') as suspected
    from official_wa_quality q left join conversation c on c.id=q.inquiry
    where q.campaign_id is not null and (p_agency is null or c.agency=p_agency)
    group by q.campaign_id
  ) select coalesce(jsonb_agg(to_jsonb(t) order by campaign),'[]'::jsonb) from totals t);
end $f$;
revoke all on function public.app_master_wa_campaign_quality(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_master_wa_campaign_quality(uuid,text) to authenticated;
commit;

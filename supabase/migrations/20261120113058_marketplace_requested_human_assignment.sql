-- Newly requested human assistance uses the existing official Central allocator.
begin;
set local lock_timeout='3s';
set local search_path=pg_catalog,lead_routing;

create function lead_routing.marketplace_handoff_words(raw text) returns text
language sql immutable strict set search_path=pg_catalog as $$
 select ' '||btrim(regexp_replace(lower(normalize(raw,NFKC)),'[^a-z0-9ঀ-৿]+',' ','g'))||' '
$$;

create function lead_routing.marketplace_handoff_agencies(raw text) returns text[]
language sql immutable strict set search_path=pg_catalog,lead_routing as $$
 select array_agg(distinct a.id order by a.id) from (values
   ('alislah',array['al islah','আল ইসলাহ','rl 1628']),
   ('thawabet',array['thawabet','থাওয়াবেত','থাওয়াবেত','থাওয়াবেট','rl 1439']),
   ('srp',array['srp','এসআরপি','এস আর পি','rl 33']),
   ('mahmuda',array['mahmuda','mahmuda global','মাহমুদা','মাহমুদা গ্লোবাল']),
   ('ayman',array['fly ayman','ফ্লাই আয়মান','ফ্লাই আইমান'])) a(id,aliases)
 cross join lateral unnest(a.aliases) term
 where position(marketplace_handoff_words(term) in lead_routing.marketplace_handoff_words(raw))>0;
$$;

create function lead_routing.marketplace_route_new_handover() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare c conversation%rowtype; i marketplace_inquiry%rowtype; raw text; words text; names text[]; chosen text;
 countries text[]; kinds text[]; requested_country text; requested_work text; prior marketplace_triage%rowtype;
 prior_words text; prior_names text[]; source_at timestamptz;
begin
 if tg_op='UPDATE' and old.disposition='handover' then return null; end if;
 select * into i from marketplace_inquiry where conversation=new.conversation and channel in ('website','whatsapp');
 if not found then return null; end if;
 perform from lead_routing.cursor where account='1316430438228100' for update;
 select * into c from conversation where id=new.conversation and account='1316430438228100' and closed_at is null and staff is null for update;
 if not found or c.kind<>'clarification' or c.pending_reason is distinct from 'inquiry_context_required'
   or not exists(select from marketplace_write_control where singleton and enabled)
   or exists(select from marketplace_consent x where (x.account,x.peer_key)=(c.account,c.peer_key) and x.opted_out)
   or exists(select from marketplace_staff_reply where conversation=c.id)
   or exists(select from official_whatsapp_takeover where conversation=c.id)
   or exists(select from marketplace_triage t where t.conversation=c.id and t.id<>new.id and t.disposition='handover')
   or (i.channel='whatsapp' and not exists(select from peer_lane l where (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central'))) then return null; end if;
 select m.content->>'text',m.occurred_at into raw,source_at from event e join message m using(account,provider_event)
  where e.conversation=c.id and (e.account,e.provider_event)=(c.account,new.provider_event) and m.content->>'type'='text';
 if raw is null or btrim(raw) ~* '^(PL-|CONNECT WHATSAPP$|STOP$|START$)' then return null; end if;
 words:=marketplace_handoff_words(raw);
 names:=marketplace_handoff_agencies(raw);
 select * into prior from marketplace_triage t where t.conversation=c.id and t.id<>new.id and t.created_at<=new.created_at
   and (t.intake_country is not null or t.intake_work is not null or t.intake_agency is not null) order by t.created_at desc,t.id desc limit 1;
 -- Two messages can arrive before the worker ever leases the first one. Recover the customer's
 -- most recent agency reference from this same thread, including ambiguous or unlisted names.
 select m.content->>'text',a.ids into prior_words,prior_names from event e join message m using(account,provider_event)
 cross join lateral (select marketplace_handoff_agencies(m.content->>'text') ids) a
 where e.conversation=c.id and (e.account,m.content->>'type')=(c.account,'text') and e.provider_event<>new.provider_event
   and m.occurred_at<=source_at and (cardinality(a.ids)>0 or m.content->>'text' ~* '(\m(agency|international)\M|এজেন্সি|ইন্টারন্যাশনাল)')
 order by m.occurred_at desc,m.provider_event desc limit 1;
 if cardinality(prior_names)>1 or (prior_names[1] is not null and names[1] is not null and prior_names[1]<>names[1])
   or (prior_names[1] is not null and i.requested_agency is not null and prior_names[1]<>i.requested_agency)
   or (prior.intake_agency is not null and names[1] is not null and prior.intake_agency<>names[1])
   or (names is null and prior_words is not null and (
       (prior_names is null and prior_words !~* '(\m(any agency|no preference)\M|যেকোনো এজেন্সি|যেকোন এজেন্সি)')
       or prior_words ~* '(\m(not|except|instead|either|versus|switch|change)\M|don.t want|চাই না|বাদে|বদল|পরিবর্তন|অন্য এজেন্সি|নয়|নয়)'))
 then return null; end if;
 -- Preserve unclear, conflicting and withdrawn preferences for customer confirmation.
 if cardinality(names)>1 or (names[1] is not null and i.requested_agency is not null and names[1]<>i.requested_agency)
   or (names[1] is not null and new.intake_agency is not null and names[1]<>new.intake_agency)
   or raw ~* '(\m(not|except|instead|either|versus|switch|change)\M|don.t want|চাই না|বাদে|বদল|পরিবর্তন|অন্য এজেন্সি|নয়|নয়)'
   or (names is null and i.requested_agency is null and new.intake_agency is null and prior.intake_agency is null and prior_names is null
       and raw ~* '(\m(agency|international)\M|এজেন্সি|ইন্টারন্যাশনাল)'
       and raw !~* '(\m(any agency|no preference)\M|যেকোনো এজেন্সি|যেকোন এজেন্সি)') then return null; end if;
 chosen:=coalesce(i.requested_agency,new.intake_agency,prior.intake_agency,names[1],prior_names[1]);
 if chosen is not null and not exists(select from marketplace_profile p where p.agency=chosen and p.published) then return null; end if;
 select array_agg(distinct s.country) filter(where position(marketplace_handoff_words(s.country) in words)>0 or
         (s.country='malaysia' and raw ~ 'মাল[য়য়]+েশি') or (s.country='saudi-arabia' and raw ~* '(\m(saudi|ksa)\M|সৌদি)')
         or (s.country='qatar' and raw ~ 'কাতার') or (s.country='uae' and raw ~ 'আমিরাত|দুবাই')),
        array_agg(distinct s.work) filter(where position(marketplace_handoff_words(s.work) in words)>0 or
         position(marketplace_handoff_words(s.title_en) in words)>0 or position(marketplace_handoff_words(s.title_bn) in words)>0 or
         (s.work like '%-worker' and position(marketplace_handoff_words(regexp_replace(s.work,'-worker$','')) in words)>0)
         or (s.work='factory-worker' and raw ~ 'কারখানা|ফ্যাক্টরি'))
 into countries,kinds from public_offers s;
 if cardinality(countries)>1 or cardinality(kinds)>1 then return null; end if;
 requested_country:=coalesce(i.country,new.intake_country,prior.intake_country,countries[1]);
 requested_work:=coalesce(i.work,new.intake_work,prior.intake_work,kinds[1]);
 if (countries[1] is not null and countries[1]<>requested_country) or (kinds[1] is not null and kinds[1]<>requested_work) then return null; end if;
 update marketplace_inquiry set requested_agency=chosen,country=requested_country,work=requested_work where conversation=c.id;
 update conversation set kind='inquiry',campaign='marketplace-human',topic='Customer requested staff assistance',
    inquiry_key=encode(sha256(convert_to('human:'||c.id::text,'UTF8')),'hex'),preferred_agency=chosen,pending_reason='human_context_review_required'
 where id=c.id;
 update message m set status='applied',next_attempt='infinity' from event e where e.conversation=c.id
   and (m.account,m.provider_event)=(e.account,e.provider_event) and m.status='pending' and m.next_attempt='infinity';
 insert into audit(conversation,version,decision,actor) values(c.id,c.version,'customer_requested_human_routing','marketplace_intake');
 perform assign_pending(c.id,c.account);
 return null;
end $$;
revoke all on function lead_routing.marketplace_handoff_words(text),lead_routing.marketplace_handoff_agencies(text),lead_routing.marketplace_route_new_handover()
 from public,anon,authenticated,service_role;
create trigger marketplace_route_new_handover after insert or update of disposition on lead_routing.marketplace_triage
 for each row when (new.disposition='handover' and new.state in ('queued','working','published')) execute function lead_routing.marketplace_route_new_handover();

do $patch$ declare f regprocedure:=to_regprocedure('lead_routing.assign_pending(bigint,text)');
begin
 if (select md5(prosrc) from pg_proc where oid=f) is distinct from '953842bd951b2db91d2a2f5fe9520b8a' then raise exception 'Unexpected lead_routing.assign_pending revision'; end if;
 execute replace(pg_get_functiondef(f),$old$and offer.country=context.country and offer.work=context.work
          and (context.service is null or offer.id=context.service)$old$,$new$and (context.service is null or offer.id=context.service)
          and ((offer.country=context.country and offer.work=context.work) or
           (inquiry.campaign='marketplace-human' and context.channel in ('website','whatsapp')
            and a.id in ('alislah','thawabet','srp','mahmuda','ayman')
            and exists(select from lead_routing.audit mark where mark.conversation=p_id and mark.decision='customer_requested_human_routing')
            and exists(select from lead_routing.marketplace_service topic where topic.id=offer.id and topic.opportunity_type='information')
            and (context.country is null or offer.country=context.country)
            and (context.work is null or offer.work=context.work)))$new$);
 if (select md5(prosrc) from pg_proc where oid=f) is distinct from '590139922ab4b6af1604bb15ae49fed9' then raise exception 'Unverified lead_routing.assign_pending change'; end if;
end $patch$;
do $patch$ declare f regprocedure:=to_regprocedure('public.app_marketplace_web_inquiry(text,uuid,text,text,text,text,text,uuid,boolean,boolean)');
begin
 if (select md5(prosrc) from pg_proc where oid=f) is distinct from 'b236fb25b46b5ed5369c1a5d22ebf951' then raise exception 'Unexpected public.app_marketplace_web_inquiry revision'; end if;
 execute replace(pg_get_functiondef(f),$old$select * into strict ctx from marketplace_inquiry where conversation=target and channel='website';$old$,$new$select * into strict ctx from marketplace_inquiry where conversation=target and channel='website';
      -- Reuse the scope of the authenticated parent receipt on an ordinary follow-up.
      if c.campaign='marketplace-human' and not p_change_preference
         and exists(select from audit mark where mark.conversation=target and mark.decision='customer_requested_human_routing') then
        p_country:=coalesce(p_country,ctx.country); p_work:=coalesce(p_work,ctx.work);
        p_service:=coalesce(p_service,ctx.service); p_agency:=coalesce(p_agency,c.preferred_agency);
      end if;$new$);
 if (select md5(prosrc) from pg_proc where oid=f) is distinct from 'a95510d00c08f6fa373273371aa864bb' then raise exception 'Unverified public.app_marketplace_web_inquiry change'; end if;
end $patch$;
commit;

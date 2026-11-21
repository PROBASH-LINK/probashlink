-- Phase 6. Existing WA/website intake only; the original final transport gate and Page worker stay in place.
begin;
set local lock_timeout='3s';
set local search_path=pg_catalog,lead_routing;
do $$
begin
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.app_marketplace_agent_begin(uuid,uuid,text,text,text)'))
      is distinct from '9e23898ef271bd477e8238d2119b1474'
    or (select md5(prosrc) from pg_proc where oid=to_regprocedure('lead_routing.marketplace_complete_context(bigint,text,text,text,text)'))
      is distinct from '3b9e728f0228a965d5ced6e8649ef2e2' then
   raise exception 'Unrecognized Central decision/allocator revision' using errcode='55000';
 end if;
end $$;

-- Carry only validated catalog codes in a conversation's existing durable jobs.
-- Keep partial information separate from a customer's explicit website form selection.
alter table lead_routing.marketplace_triage add column if not exists intake_country text,
 add column if not exists intake_work text, add column if not exists intake_agency text;
create function lead_routing.marketplace_localize_initial_reply() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare source text; channel_id text; owner_staff text;
begin
 select m.content->>'text',i.channel,c.staff into source,channel_id,owner_staff
 from event e join message m using(account,provider_event) join marketplace_inquiry i using(conversation)
 join conversation c on c.id=i.conversation
 where c.id=new.conversation and e.provider_event=new.provider_event and c.account='1316430438228100';
 if channel_id not in ('website','whatsapp') or source is null then return new; end if;
 if source ~* '(\m(salary|wages?|fees?|costs?|prices?|visas?|guarantee[[:alpha:]]*|vacanc(y|ies)|hiring|licen[cs][[:alpha:]]*|approvals?|timelines?|processing time|how (long|soon|much))\M|বেতন|মজুরি|খরচ|টাকা|ভিসা|লাইসেন্স|শূন্যপদ|কত[[:space:]]*(দিন|মাস|সময়|সময়))' then
   new.disposition:='handover';
 end if;
 if new.disposition='handover' then
   new.reply:=case when source ~ '[ঀ-৿]' then 'আমি এই তথ্য নিশ্চিত করতে পারছি না। আপনার অনুরোধটি স্টাফের পর্যালোচনার জন্য রাখা হয়েছে।'
     else 'I cannot confirm those details. Your request has been recorded for staff review.' end;
 elsif source !~ '[ঀ-৿]' then
   new.reply:=case when new.disposition='clarification' then 'Which country and type of work interest you? You can also name a preferred agency.'
     when owner_staff is null then 'Your inquiry has been recorded and is waiting for an eligible staff member.'
     else 'Your inquiry has been assigned to staff. You can ask further questions here.' end;
 end if;
 return new;
end $$;
revoke all on function lead_routing.marketplace_localize_initial_reply() from public,anon,authenticated,service_role;
create trigger marketplace_localize_initial_reply before insert on lead_routing.marketplace_triage
 for each row execute function lead_routing.marketplace_localize_initial_reply();

create function public.app_marketplace_agent_decide(p_id uuid,p_lease uuid,p_choice text,p_service text,p_agency text,
 p_language text,p_country text,p_work text,p_requested_agency text,p_reason text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare j marketplace_triage%rowtype; c conversation%rowtype; i marketplace_inquiry%rowtype;
 previous marketplace_triage%rowtype; target record; country_id text; work_id text; agency_id text;
 src text; lang text; labels text; msg text; decision text; conflict boolean; matches integer; selected_id text;
begin
 select * into j from marketplace_triage where id=p_id and lease=p_lease and state='working';
 if not found then return null; end if;
 select * into i from marketplace_inquiry where conversation=j.conversation;
 if i.channel not in ('website','whatsapp') or not exists(select from conversation where id=j.conversation and account='1316430438228100') then
   return public.app_marketplace_agent_begin(p_id,p_lease,'clarification',null,null);
 end if;
 -- Keep the same order as native intake. Recheck the lease and current owner before mutating context.
 perform from lead_routing.cursor where account='1316430438228100' for update;
 select * into strict c from conversation where id=j.conversation for update;
 select * into j from marketplace_triage where id=p_id and lease=p_lease and state='working' and lease_until>clock_timestamp() for update;
 if not found then return null; end if;
 select * into strict i from marketplace_inquiry where conversation=c.id;
 if c.closed_at is not null or not exists(select from marketplace_agent_control where singleton and enabled)
   or not exists(select from marketplace_write_control where singleton and enabled)
   or exists(select from marketplace_consent where (account,peer_key)=(c.account,c.peer_key) and opted_out)
   or exists(select from marketplace_staff_reply where conversation=c.id)
   or exists(select from official_whatsapp_takeover where conversation=c.id)
   or exists(select from marketplace_triage t where t.conversation=c.id and t.id<>j.id and (t.created_at>j.created_at or t.disposition='handover'))
   or (i.channel='whatsapp' and not exists(select from marketplace_transport_target(c.id) where channel='whatsapp')) then
   update marketplace_triage set state='suppressed',lease_until=null where id=p_id;
   return null;
 end if;
 select m.content->>'text' into src from event e join message m using(account,provider_event)
 where e.conversation=c.id and (e.account,e.provider_event)=(c.account,j.provider_event);
 lang:=case when src ~ '[ঀ-৿]' then 'bn' else 'en' end;
 decision:=j.disposition; msg:=j.reply;
 select * into previous from marketplace_triage t where t.conversation=c.id and t.id<>p_id and
   t.state in ('published','accepted') and (t.intake_country is not null or t.intake_work is not null or t.intake_agency is not null)
 order by t.created_at desc,t.id limit 1;
 country_id:=coalesce(i.country,previous.intake_country);work_id:=coalesce(i.work,previous.intake_work);
 agency_id:=coalesce(i.requested_agency,c.preferred_agency,previous.intake_agency);
 conflict:=coalesce(p_reason='conflicting_preference',false) or (country_id is not null and p_country is not null and country_id<>p_country)
   or (work_id is not null and p_work is not null and work_id<>p_work) or (agency_id is not null and p_requested_agency is not null and agency_id<>p_requested_agency);
 if not conflict then
   if exists(select from public_offers where country=p_country) then country_id:=coalesce(country_id,p_country); end if;
   if exists(select from public_offers where work=p_work) then work_id:=coalesce(work_id,p_work); end if;
   if exists(select from marketplace_profile where agency=p_requested_agency and published) then agency_id:=coalesce(agency_id,p_requested_agency);
   elsif p_requested_agency is not null then conflict:=true; end if;
 end if;
 if decision='clarification' then
   if conflict or p_choice='handover' then decision:='handover';
   elsif p_choice in ('catalogue_jobs','catalogue_countries') then
     select string_agg(label,', ' order by label) into labels from (select distinct
       case when p_choice='catalogue_jobs' then left(case when lang='bn' then s.title_bn else s.title_en end,100)
       when lang='bn' and s.country='saudi-arabia' then 'সৌদি আরব' when lang='bn' and s.country='malaysia' then 'মালয়েশিয়া'
       when lang='bn' and s.country='qatar' then 'কাতার' when lang='bn' and s.country='uae' then 'সংযুক্ত আরব আমিরাত'
       else initcap(replace(s.country,'-',' ')) end as label from public_offers s where
       (country_id is null or s.country=country_id) and (work_id is null or s.work=work_id)
       and (agency_id is null or s.agency=agency_id) order by label limit 6) v;
     if labels is null then decision:='handover'; else decision:='acknowledged';
       msg:=case when lang='bn' then 'প্রকাশিত তথ্যতালিকায় রয়েছে ' else 'Our published information directory includes ' end||labels||
         case when lang='bn' then '। বর্তমান শূন্যপদ স্টাফের কাছে নিশ্চিত করতে পারেন।' else '. Staff can check current vacancies.' end;
     end if;
   elsif country_id is not null and work_id is not null then
     select count(distinct s.id),min(s.id) into matches,selected_id from public_offers s
       where s.country=country_id and s.work=work_id and (agency_id is null or s.agency=agency_id);
     if matches<>1 then decision:='handover';
     else
       select * into strict target from public_offers s where s.id=selected_id and (agency_id is null or s.agency=agency_id) limit 1;
       if i.channel='whatsapp' and p_choice='service' and p_service=selected_id and p_country=country_id and p_work=work_id
         and c.kind='clarification' and c.pending_reason='inquiry_context_required' and c.staff is null then
         begin
           perform marketplace_complete_context(c.id,country_id,work_id,selected_id,agency_id);
           select * into strict c from conversation where id=c.id;
           decision:='acknowledged';msg:=case when c.staff is null then case when lang='bn' then 'আপনার আগ্রহ নথিভুক্ত হয়েছে। যোগ্য স্টাফের অপেক্ষায় আছে।' else 'Your interest was recorded and is waiting for eligible staff.' end
             else case when lang='bn' then 'আপনার আগ্রহ নথিভুক্ত হয়েছে এবং স্টাফ বরাদ্দ হয়েছে।' else 'Your interest was recorded and assigned to staff.' end end;
         exception when invalid_parameter_value or unique_violation then decision:='handover'; end;
       else
         msg:=case when lang='bn' then 'আপনি কি '||target.title_bn||' বিষয়ে তথ্য চান?' else 'Would you like information about '||target.title_en||'?' end||
           case when i.channel='website' then case when lang='bn' then ' ফর্মে দেশ, কাজ ও পছন্দের এজেন্সি নিশ্চিত করুন।' else ' Confirm the country, work and your agency preference in the form.' end
           else case when lang='bn' then ' নিশ্চিত করতে এই লাইনটি পাঠান।' else ' To confirm, send this line.' end||chr(10)||'PL-INQUIRY '||country_id||' '||work_id||' '||selected_id||' '||coalesce(agency_id,'-') end;
       end if;
     end if;
   elsif previous.id is not null and p_country is null and p_work is null and p_requested_agency is null then decision:='handover';
   elsif country_id is not null then msg:=case when lang='bn' then 'কী ধরনের কাজে আপনি আগ্রহী?' else 'What type of work interests you?' end;
   elsif work_id is not null then msg:=case when lang='bn' then 'আপনি কোন দেশে কাজের তথ্য চান?' else 'Which country would you like information about?' end;
   elsif exists(select from marketplace_triage t where t.conversation=c.id and t.id<>p_id and t.disposition='clarification' and t.state in ('published','accepted')) then decision:='handover';
   end if;
 end if;
 if decision='handover' then
   msg:=case when lang='bn' then 'আমি এই তথ্য নিশ্চিত করতে পারছি না। আপনার অনুরোধটি স্টাফের পর্যালোচনার জন্য রাখা হয়েছে।'
     else 'I cannot confirm those details. Your request has been recorded for staff review.' end;
 end if;
 update marketplace_triage set intake_country=country_id,intake_work=work_id,intake_agency=agency_id,
   disposition=decision,reply=msg where id=p_id;
 return public.app_marketplace_agent_begin(p_id,p_lease,'clarification',null,null);
end $$;
revoke all on function public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text) to service_role;
commit;

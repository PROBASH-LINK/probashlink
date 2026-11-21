-- Downstream of the signed channel/peer and duplicate-event checks.
begin;
set local search_path = pg_catalog, lead_routing;

create table lead_routing.marketplace_topic_choice (
  question bigint primary key references conversation,
  options bigint[] not null,
  selected bigint references conversation,
  selected_event text,
  check ((selected is null) = (selected_event is null))
);
create table lead_routing.marketplace_fallback_consent (
  account text not null references ingress_control,
  provider_event text not null,
  conversation bigint not null references conversation,
  actor text not null,
  peer_key text not null,
  previous_agency text not null references agency,
  next_agency text references agency,
  occurred_at timestamptz not null,
  primary key (account,provider_event)
);
alter table marketplace_topic_choice enable row level security;
alter table marketplace_fallback_consent enable row level security;
revoke all on marketplace_topic_choice, marketplace_fallback_consent from public, anon, authenticated, service_role;

-- Identity is the signed channel peer, or the website session that owns the receipt.
-- A WhatsApp link authorizes access to the specific linked conversation only.
create function lead_routing.marketplace_peer_threads(p_account text,p_peer text,p_channel text)
returns table(id bigint,country text,work text,service text,preferred_agency text,kind text)
language sql stable set search_path=pg_catalog,lead_routing as $$
  select c.id,i.country,i.work,i.service,c.preferred_agency,c.kind
  from conversation c join marketplace_inquiry i on i.conversation=c.id
  where c.account=p_account and c.closed_at is null
    and (c.kind='inquiry' or c.kind='clarification' and c.pending_reason='inquiry_context_required')
    and ((i.channel=p_channel and c.peer_key=p_peer)
      or (p_channel='whatsapp' and exists(select from marketplace_contact_link l
        where (l.account,l.wa_peer,l.conversation)=(p_account,p_peer,c.id))))
    and not exists(select from marketplace_consent x where x.account=p_account and x.opted_out
      and x.peer_key in (c.peer_key,p_peer))
$$;

-- The caller has already authenticated the source and acquired the ingress cursor.
-- Keep the original inquiry key and requested agency, including when another open
-- inquiry already has the customer's newly consented preference.
create function lead_routing.marketplace_consent_to_fallback(p_id bigint,p_actor text,p_peer text,p_event text,
  p_at timestamptz,p_previous text,p_next text) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare c conversation%rowtype; channel_name text;
begin
  perform require_marketplace_writes();
  perform from lead_routing.cursor where account='1316430438228100' for update;
  channel_name:=case p_actor when 'website_customer' then 'website' when 'whatsapp_customer' then 'whatsapp'
    when 'messenger_customer' then 'messenger' end;
  if channel_name is null or nullif(p_event,'') is null or p_at is null then
    raise exception 'Customer consent required' using errcode='22023'; end if;
  select owner.* into c from conversation owner
    join marketplace_peer_threads('1316430438228100',p_peer,channel_name) mine on mine.id=owner.id
    where owner.id=p_id for update of owner;
  if not found or c.kind<>'inquiry' or c.staff is not null or c.preferred_agency is null
     or c.pending_reason is distinct from 'preferred_agency_unavailable_consent_required'
     or c.preferred_agency is distinct from p_previous or p_next is not distinct from p_previous
     or (p_next is not null and not exists(select from marketplace_profile where agency=p_next and published))
    then raise exception 'Preference already resolved' using errcode='55000'; end if;
  insert into marketplace_fallback_consent values(c.account,p_event,c.id,p_actor,p_peer,p_previous,p_next,p_at);
  insert into audit(conversation,version,agency,decision,actor)
    values(c.id,c.version,c.preferred_agency,'customer_consented_preference_change',p_actor);
  update conversation set preferred_agency=p_next where id=c.id;
  perform assign_pending(c.id,c.account);
end $$;

create function lead_routing.marketplace_choice_prompt(p_question bigint,p_page integer,p_bn boolean)
returns text language sql stable set search_path=pg_catalog,lead_routing as $$
  select case when p_bn then 'আপনার বার্তাটি কোন অনুসন্ধানের জন্য? বিষয়টির পাশে দেওয়া PL-REPLY লাইনটি পাঠান।'
              else 'Which inquiry is this message about? Send the PL-REPLY line beside your topic.' end ||chr(10)||
    coalesce((select string_agg(
      left(concat_ws(' · ',i.country,coalesce(case when p_bn then s.title_bn else s.title_en end,i.work),
        coalesce(a.display_name,requested.display_name)),140)
      ||chr(10)||'PL-REPLY '||q.question||' '||item.id,chr(10) order by item.n)
      from unnest(q.options) with ordinality item(id,n)
      join conversation c on c.id=item.id and c.closed_at is null
      join marketplace_inquiry i on i.conversation=c.id left join marketplace_service s on s.id=i.service
      left join marketplace_profile a on a.agency=c.agency left join marketplace_profile requested on requested.agency=i.requested_agency
      where item.n between (p_page-1)*8+1 and p_page*8),
      case when p_bn then 'এই তালিকার অনুসন্ধানগুলো বন্ধ হয়েছে।' else 'The inquiries on this page have closed.' end)
    ||case when cardinality(q.options)>p_page*8 then chr(10)||
      case when p_bn then 'আরও বিষয় দেখতে পাঠান ' else 'For more topics send ' end||'PL-MORE '||q.question||' '||(p_page+1) else '' end
    ||chr(10)||case when p_bn then 'নতুন অনুসন্ধান হলে নিচের কোডের পরে দেশ ও কাজের নাম লিখে পাঠান। '
      else 'For a new inquiry send the country and work after ' end||'PL-NEW '||q.question||' '
  from marketplace_topic_choice q where q.question=p_question
$$;

-- The held message belongs only to Central until the same customer selects an
-- offered, still-open Lead. Each question identifies one held message.
create function lead_routing.marketplace_ask_topic(p_account text,p_peer text,p_channel text,p_event text,
  p_at timestamptz,p_content jsonb,p_options bigint[]) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare question_id bigint;
begin
  insert into conversation(account,peer_key,kind,pending_reason,origin_event)
    values(p_account,p_peer,'clarification','customer_topic_choice_required',p_event) returning id into question_id;
  insert into audit(conversation,version,decision,actor)
    values(question_id,0,'customer_topic_choice_required',p_channel||'_customer');
  -- Stage the neutral prompt ourselves. This message must never start AI handover or allocation.
  perform marketplace_save(question_id,p_event,p_at,p_content);
  insert into marketplace_inquiry(conversation,channel) values(question_id,p_channel);
  insert into marketplace_topic_choice(question,options) values(question_id,p_options);
  insert into marketplace_triage(conversation,provider_event,disposition,reply,state)
    values(question_id,p_event,'acknowledged',marketplace_choice_prompt(question_id,1,p_content->>'text' ~ '[ঀ-৿]'),'queued');
end $$;

-- Only the held customer event is released to staff. Choice menus and other
-- unrelated pending messages are never copied into the target inbox.
create function lead_routing.marketplace_finish_topic_choice(p_question bigint,p_target bigint,p_event text,p_actor text)
returns void language plpgsql set search_path=pg_catalog,lead_routing as $$
declare held conversation%rowtype;
begin
  select * into strict held from conversation where id=p_question and kind='clarification' and closed_at is null for update;
  update marketplace_topic_choice set selected=p_target,selected_event=p_event
    where question=p_question and selected is null;
  if not found then raise exception 'Topic choice already resolved' using errcode='55000'; end if;
  update event set conversation=p_target where account=held.account and provider_event=held.origin_event and conversation=held.id;
  update message set status=case when (select kind from conversation where id=p_target)='inquiry' then 'applied' else 'pending' end,
    next_attempt='infinity' where account=held.account and provider_event=held.origin_event;
  update conversation set closed_at=now() where id=held.id;
  update marketplace_triage set state='suppressed',lease_until=null where conversation=held.id and state in ('queued','working');
  insert into audit(conversation,version,decision,actor)
    select id,version,'customer_selected_inquiry',p_actor from conversation where id=p_target;
end $$;

-- Use an event that was explicitly bound to this customer, whether native or
-- previously linked with the one-time WhatsApp proof. Never widen the link.
create function lead_routing.marketplace_save_customer_message(p_id bigint,p_account text,p_peer text,
  p_channel text,p_event text,p_at timestamptz,p_content jsonb) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  if p_channel='whatsapp' then
    update marketplace_contact_link set last_inbound=greatest(last_inbound,p_at)
      where (account,wa_peer,conversation)=(p_account,p_peer,p_id);
  end if;
  perform marketplace_save(p_id,p_event,p_at,p_content);
end $$;

-- The same public country/work vocabulary as the intake assistant. Names are
-- evidence of interest only; the published catalog supplies the actual IDs.
create function lead_routing.marketplace_topic_words(p_text text)
returns text language sql immutable strict set search_path=pg_catalog as $$
 select ' '||regexp_replace(lower(normalize(p_text,NFKC)), '[[:space:][:punct:]।]+',' ','g')||' '
$$;

create function lead_routing.marketplace_named_topics(p_text text)
returns table(dimension text, term text) language sql stable set search_path=pg_catalog,lead_routing as $$
 with aliases(dimension,term,names) as (
   values
     ('country','saudi-arabia',array['Saudi Arabia','Saudi','KSA','সৌদি আরব','সৌদি','সৌদিতে','সৌদি আরবে']),
     ('country','malaysia',array['Malaysia','মালয়েশিয়া','মালয়েশিয়ায়','মালয়েশিয়াতে']),
     ('country','qatar',array['Qatar','কাতার','কাতারে']),
     ('country','uae',array['UAE','United Arab Emirates','আমিরাত','দুবাই']),
     ('work','factory-worker',array['factory','কারখানা','কারখানায়','ফ্যাক্টরি','ফ্যাক্টরিতে']),
     ('work','petrol-pump',array['petrol pump','petrol station','পেট্রোল পাম্প']),
     ('work','plantation-worker',array['plantation','বাগানের কাজ','প্ল্যান্টেশন']),
     ('work','service-sector',array['service sector','সেবা খাত']),
     ('work','super-shop',array['super shop','supermarket','সুপার শপ','সুপারশপ']),
     ('work','residential-hotel',array['residential hotel','আবাসিক হোটেল']),
     ('work','coffee-shop-worker',array['coffee shop','কফি শপ']),
     ('work','food-delivery-bike',array['bike delivery','bike rider','ফুড ডেলিভারি বাইক','বাইকে ডেলিভারি']),
     ('work','food-delivery-car',array['car delivery','food delivery car','গাড়িতে ডেলিভারি']),
     ('work','indoor-cleaner',array['indoor cleaner','ইনডোর ক্লিনার']),
     ('work','restaurant-worker',array['restaurant','restaurant worker','রেস্টুরেন্ট','রেস্তোরাঁ']),
     ('work','warehouse-worker',array['warehouse','ওয়্যারহাউস','গুদাম','গুদামে']),
     ('agency','alislah',array['al islah','al-islah','আল ইসলাহ','আল-ইসলাহ']),
     ('agency','srp',array['SRP','এসআরপি','এস আর পি']),
     ('agency','thawabet',array['Thawabet','থাওয়াবেত','থাওয়াবেট','থাওয়াবেত']),
     ('agency','mahmuda',array['Mahmuda Global','মাহমুদা গ্লোবাল','মাহমুদা']),
     ('agency','ayman',array['Fly Ayman','ফ্লাই আয়মান','ফ্লাই আইমান'])
 ), vocabulary as (
   select 'country'::text dimension,s.country term,array[s.country] names from published_services s
   union select 'work',s.work,array[s.work,s.title_bn,s.title_en] from published_services s
   union select 'agency',p.agency,array[p.agency,p.display_name] from marketplace_profile p where p.published
 ), terms as (
   select v.dimension,v.term,unnest(v.names||coalesce(a.names,'{}')) as name
   from vocabulary v left join aliases a using(dimension,term)
 )
 select distinct t.dimension,t.term from terms t
 where strpos(marketplace_topic_words(p_text),' '||btrim(marketplace_topic_words(t.name))||' ')>0
$$;

-- Called only after channel identity, historical bindings and duplicate payload
-- consistency have been established under the existing account cursor lock.
create function lead_routing.marketplace_route_customer_message(p_account text,p_peer text,p_channel text,
 p_event text,p_at timestamptz,p_content jsonb) returns boolean
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare
  inbound text:=btrim(p_content->>'text'); plain boolean:=p_content->>'type'='text'
    and not (p_content ? 'routing' or p_content ? 'contextual');
  threads bigint[]; matching bigint[]; selected_id bigint; chosen record; question conversation%rowtype;
  args text[]; marker text[]; countries text[]; works text[]; agencies text[]; country_id text; work_id text;
  service_id text; agency_id text; new_question bigint; reference_id text; page_num integer; separate boolean; uncertain boolean; explicit_topic boolean;
begin
  if lower(inbound) in ('stop','unsubscribe','বন্ধ','start','subscribe','আবার চালু','connect whatsapp')
    or p_content ? 'routing' and (p_content->'routing' ? 'source' or p_content->'routing'->>'uncertain'='true')
    or exists(select from intake_choice where enabled and ad_id='' and md5(customer_text)=md5(inbound) and customer_text=inbound)
    or exists(select from marketplace_consent where (account,peer_key)=(p_account,p_peer) and opted_out) then return false; end if;
  select array_agg(t.id order by t.id desc) into threads from marketplace_peer_threads(p_account,p_peer,p_channel) t;

  if plain then
    args:=regexp_match(inbound,'^PL-(REPLY|MORE) ([1-9][0-9]{0,17}) ([1-9][0-9]{0,17})$');
    if args is not null then
      select c.* into question from conversation c join marketplace_inquiry i on i.conversation=c.id
        join marketplace_topic_choice q on q.question=c.id
        where (c.account,c.peer_key,i.channel,c.id)=(p_account,p_peer,p_channel,args[2]::bigint)
          and c.closed_at is null and q.selected is null for update of c;
      if found and args[1]='MORE' and args[3]::bigint<=214748364 then
        page_num:=args[3]::integer;
        if exists(select from marketplace_topic_choice q where q.question=question.id and (page_num-1)*8<cardinality(q.options)) then
          perform marketplace_save(question.id,p_event,p_at,p_content);
          insert into marketplace_triage(conversation,provider_event,disposition,reply,state)
           values(question.id,p_event,'acknowledged',marketplace_choice_prompt(question.id,page_num,
             exists(select from message m where (m.account,m.provider_event)=(p_account,question.origin_event)
               and m.content->>'text' ~ '[ঀ-৿]')),'queued')
           on conflict(conversation,provider_event) do update set disposition='acknowledged',reply=excluded.reply;
          return true;
        end if;
      elsif found and args[1]='REPLY' and args[3]::bigint=any(threads) then
        selected_id:=args[3]::bigint;
        if exists(select from marketplace_topic_choice q where q.question=question.id and selected_id=any(q.options)) then
          perform marketplace_finish_topic_choice(question.id,selected_id,p_event,p_channel||'_customer');
          perform marketplace_save_customer_message(selected_id,p_account,p_peer,p_channel,p_event,p_at,p_content);
          return true;
        end if;
      end if;
    end if;
    args:=regexp_match(inbound,'^PL-ALLOW ([1-9][0-9]{0,17}) ([a-z0-9][a-z0-9_-]{0,79})$');
    if args is not null and args[1]::bigint=any(threads) then
      selected_id:=args[1]::bigint;
      if exists(select from conversation c where c.id=selected_id and c.staff is null and c.preferred_agency=args[2]
        and c.pending_reason='preferred_agency_unavailable_consent_required') then
        perform marketplace_consent_to_fallback(selected_id,p_channel||'_customer',p_peer,p_event,p_at,args[2],null);
      end if;
      -- A delayed reply to a superseded offer never changes the current owner.
      perform marketplace_save_customer_message(selected_id,p_account,p_peer,p_channel,p_event,p_at,p_content);
      return true;
    end if;
  end if;

  if plain then
    args:=regexp_match(inbound,'^PL-NEW ([1-9][0-9]{0,17})[[:space:]]+(.+)$');
    if args is not null then
      select c.id into new_question from conversation c join marketplace_topic_choice q on q.question=c.id
        join marketplace_inquiry i on i.conversation=c.id
        where (c.account,c.peer_key,i.channel,c.id)=(p_account,p_peer,p_channel,args[1]::bigint)
          and c.closed_at is null and q.selected is null for update of c;
      if found then inbound:=btrim(args[2]); end if;
    end if;
  end if;
  if threads is null and new_question is null then return false; end if;
  if inbound ~* '^PL-(ALLOW|REPLY|MORE|NEW)([[:space:]]|$)' then
    perform marketplace_ask_topic(p_account,p_peer,p_channel,p_event,p_at,p_content,threads);
    return true;
  end if;
  if not plain then
    reference_id:=p_content->'routing'->>'replyTo';
    if p_channel='whatsapp' and reference_id is not null then
      select case when count(*)=1 then min(t.id) end into selected_id from unnest(threads) t(id)
        where exists(select from event e where (e.account,e.conversation,e.provider_event)=(p_account,t.id,reference_id))
           or exists(select from send_attempt a where a.conversation=t.id and a.provider_id=reference_id)
           or exists(select from marketplace_triage j join marketplace_transport_attempt a on a.id=j.id
             where j.conversation=t.id and a.channel='whatsapp' and a.provider_id=reference_id)
           or exists(select from marketplace_contact_staff_reply r join marketplace_transport_attempt a on a.id=r.request_id
             where r.conversation=t.id and a.channel='whatsapp' and a.provider_id=reference_id);
      if selected_id is not null then
        perform marketplace_save_customer_message(selected_id,p_account,p_peer,p_channel,p_event,p_at,p_content);
      else perform marketplace_ask_topic(p_account,p_peer,p_channel,p_event,p_at,p_content,threads); end if;
      return true;
    end if;
    if p_content ? 'routing' then return false; end if;
    if cardinality(threads)>1 then
      perform marketplace_ask_topic(p_account,p_peer,p_channel,p_event,p_at,p_content,threads);
      return true;
    end if;
    if not (p_content ? 'contextual') and p_content->>'type' in ('attachment','image','document','video','audio','voice')
       and not exists(select from conversation c where (c.account,c.peer_key)=(p_account,p_peer) and c.closed_at is null
         and c.pending_reason is distinct from 'customer_contact_preference' and c.id<>threads[1]
         and not exists(select from marketplace_topic_choice q where q.question=c.id)) then
      perform marketplace_save_customer_message(threads[1],p_account,p_peer,p_channel,p_event,p_at,p_content);
      return true;
    end if;
    return false;
  end if;
  if inbound ~ '^Inquiry #[1-9][0-9]{0,17}([[:space:]]|$)' then
    selected_id:=substring(inbound from '^Inquiry #([1-9][0-9]{0,17})')::bigint;
    if selected_id=any(threads) then
      perform marketplace_save_customer_message(selected_id,p_account,p_peer,p_channel,p_event,p_at,p_content);
    else perform marketplace_ask_topic(p_account,p_peer,p_channel,p_event,p_at,p_content,threads); end if;
    return true;
  end if;

  if regexp_count(inbound,'PL-INQUIRY ')=1 then
    marker:=regexp_match(inbound,'(?:^|\n)PL-INQUIRY ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9_-]{1,80}) ([a-z0-9_-]{1,80})$');
  end if;
  if marker is not null then
    country_id:=marker[1]; work_id:=marker[2]; service_id:=nullif(marker[3],'-'); agency_id:=nullif(marker[4],'-');
    if not exists(select from published_services where country=country_id and work=work_id and (service_id is null or id=service_id))
      or (agency_id is not null and not exists(select from marketplace_profile where agency=agency_id and published)) then return false; end if;
  elsif inbound ~* '(PL-INQUIRY|PROBASH LINK|Preferred agency:|পছন্দের এজেন্সি:)' then return false;
  else
    select array_agg(term) filter(where dimension='country'),array_agg(term) filter(where dimension='work'),
      array_agg(term) filter(where dimension='agency') into countries,works,agencies from marketplace_named_topics(inbound);
    country_id:=countries[1]; work_id:=works[1]; agency_id:=agencies[1];
    uncertain:=coalesce(cardinality(countries)>1,false) or coalesce(cardinality(works)>1,false) or coalesce(cardinality(agencies)>1,false)
      or ((country_id is not null or work_id is not null or agency_id is not null)
        and inbound ~* '(\m(not|except|instead|versus|either)\M|চাই না|বাদে|নয়|নয়)')
      or (agency_id is null and inbound ~* '(agency|international|এজেন্সি|এজেন্সী|ইন্টারন্যাশনাল)'
        and inbound !~* '(any agency|no preference|যেকোনো এজেন্সি|যেকোন এজেন্সি)');
  end if;
  separate:=new_question is not null or marker is null and inbound ~* '(\m(new|separate) (inquiry|enquiry|request|topic)\M|(new|different|another) (country|job|work category)|নতুন (অনুসন্ধান|ইনকোয়ারি|ইনকোয়ারি|বিষয়|বিষয়)|(অন্য|আলাদা|নতুন) (দেশ|কাজ))';
  explicit_topic:=country_id is not null or work_id is not null;
  if uncertain and new_question is not null then
    selected_id:=marketplace_open_request(p_channel,p_peer,p_event,null,null,null,null,true);
    perform marketplace_finish_topic_choice(new_question,selected_id,p_event,p_channel||'_customer');
    perform marketplace_save_customer_message(selected_id,p_account,p_peer,p_channel,p_event,p_at,p_content);
    return true;
  elsif uncertain then
    perform marketplace_ask_topic(p_account,p_peer,p_channel,p_event,p_at,p_content,threads);
    return true;
  end if;
  if explicit_topic and not separate then
    select array_agg(t.id order by t.id desc) into matching from marketplace_peer_threads(p_account,p_peer,p_channel) t
     where t.kind='inquiry' and (country_id is null or t.country=country_id) and (work_id is null or t.work=work_id)
       and (service_id is null or t.service is null or t.service=service_id)
       and (agency_id is null or t.preferred_agency=agency_id or exists(select from conversation c join marketplace_inquiry i on i.conversation=c.id
         where c.id=t.id and agency_id in (c.agency,i.requested_agency)));
    if cardinality(matching)=1 then selected_id:=matching[1];
    elsif cardinality(matching)>1 then
      perform marketplace_ask_topic(p_account,p_peer,p_channel,p_event,p_at,p_content,matching);
      return true;
    end if;
    -- Complete a single incomplete question with compatible customer evidence,
    -- even when this peer has other, unrelated open Leads.
    if selected_id is null then
      select array_agg(t.id) into matching from marketplace_peer_threads(p_account,p_peer,p_channel) t
        join marketplace_inquiry i on i.conversation=t.id where t.kind='clarification'
        and (country_id is null or t.country is null or t.country=country_id)
        and (work_id is null or t.work is null or t.work=work_id)
        and (agency_id is null or i.requested_agency is null or i.requested_agency=agency_id);
      if cardinality(matching)=1 then
        select * into chosen from marketplace_inquiry where conversation=matching[1];
        country_id:=coalesce(country_id,chosen.country); work_id:=coalesce(work_id,chosen.work);
        agency_id:=coalesce(agency_id,chosen.requested_agency);
        if country_id is not null and work_id is not null and exists(select from published_services where country=country_id and work=work_id) then
          select case when count(*)=1 then min(id) end into service_id from published_services
            where country=country_id and work=work_id and (service_id is null or id=service_id);
          begin
            perform marketplace_complete_context(chosen.conversation,country_id,work_id,service_id,agency_id);
            selected_id:=chosen.conversation;
          exception when unique_violation then
            perform marketplace_ask_topic(p_account,p_peer,p_channel,p_event,p_at,p_content,threads);
            return true;
          end;
        else
          update marketplace_inquiry set country=country_id,work=work_id,requested_agency=agency_id where conversation=chosen.conversation;
          selected_id:=chosen.conversation;
        end if;
      elsif cardinality(matching)>1 then
        perform marketplace_ask_topic(p_account,p_peer,p_channel,p_event,p_at,p_content,matching);
        return true;
      end if;
    end if;
  end if;
  if selected_id is null and (explicit_topic or separate) then
    if country_id is not null and work_id is not null and service_id is null then
      select case when count(*)=1 then min(id) end into service_id from published_services where country=country_id and work=work_id;
    end if;
    selected_id:=marketplace_open_request(p_channel,p_peer,p_event,country_id,work_id,service_id,agency_id,coalesce(separate,false));
  elsif selected_id is null and cardinality(threads)>1 then
    perform marketplace_ask_topic(p_account,p_peer,p_channel,p_event,p_at,p_content,threads);
    return true;
  elsif selected_id is null then
    -- Preserve pre-existing contextual review for peers with non-marketplace,
    -- historical or inconsistent records.
    if exists(select from conversation c where (c.account,c.peer_key)=(p_account,p_peer) and c.closed_at is null
        and c.pending_reason is distinct from 'customer_contact_preference'
        and not c.id=any(threads) and not exists(select from marketplace_topic_choice q where q.question=c.id))
      then return false; end if;
    selected_id:=threads[1];
  end if;
  if new_question is not null then
    perform marketplace_finish_topic_choice(new_question,selected_id,p_event,p_channel||'_customer');
  end if;
  perform marketplace_save_customer_message(selected_id,p_account,p_peer,p_channel,p_event,p_at,p_content);
  return true;
end $$;

-- Signed WhatsApp ingress calls this hook after lane, event, sender and payload
-- checks. All contact proof/legacy behavior is delegated to its existing path.
alter function marketplace_save_linked_whatsapp(text,text,text,timestamptz,jsonb) rename to marketplace_save_preexisting_link;
create function lead_routing.marketplace_save_linked_whatsapp(p_account text,p_peer text,p_event text,p_at timestamptz,p_content jsonb)
returns boolean language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  if exists(select from marketplace_contact_event where (account,event_id)=(p_account,p_event)) then
    raise exception 'Conflicting provider event' using errcode='23505'; end if;
  if marketplace_route_customer_message(p_account,p_peer,'whatsapp',p_event,p_at,p_content) then return true; end if;
  return marketplace_save_preexisting_link(p_account,p_peer,p_event,p_at,p_content);
end $$;

-- Preserve the established Page receipt, signature adapter and historical-peer lane.
create or replace function public.app_marketplace_messenger(p_page text,p_peer text,p_event text,p_at timestamptz,p_content jsonb) returns text
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare account_id constant text:='1316430438228100'; identity_key text; ev text; prior record; target bigint; slot text[]; inbound text:=p_content->>'text'; n integer;
begin
 perform lead_routing.require_marketplace_writes();
 if not exists(select from marketplace_page where page_id=p_page and enabled and verified_at is not null and webhook_verified_at is not null for share)
  then raise exception 'Official Page unavailable' using errcode='55000'; end if;
 if p_peer is null or p_peer !~ '^[0-9]{5,30}$' or coalesce(length(p_event),0) not between 1 and 500 or p_at is null
   or p_at<timestamp with time zone '2000-01-01' or p_at>clock_timestamp()+interval '5 minutes' or jsonb_typeof(p_content) is distinct from 'object'
   or coalesce(length(btrim(inbound)),0) not between 1 and 4000 or (p_content->>'type') not in ('text','attachment','postback')
   or not p_content ? 'type' or octet_length(p_content::text)>16384 then raise exception 'Invalid Messenger event' using errcode='22023'; end if;
 identity_key:='fb:'||encode(sha256(convert_to(jsonb_build_array(p_page,p_peer)::text,'UTF8')),'hex');
 ev:='fb:'||encode(sha256(convert_to(jsonb_build_array(p_page,p_event)::text,'UTF8')),'hex');
 insert into lead_routing.cursor(account) values(account_id) on conflict do nothing;
 perform from lead_routing.cursor where account=account_id for update;
 select c.peer_key,m.content,m.occurred_at into prior from event e join message m using(account,provider_event) join conversation c on c.id=e.conversation
  where e.account=account_id and e.provider_event=ev;
 if found then
   if (prior.peer_key,prior.content,prior.occurred_at) is distinct from (identity_key,p_content,p_at) then raise exception 'Conflicting Page event' using errcode='23505'; end if;
   return 'central';
 end if;
 -- The existing agency AI delivery ledger is authoritative for a historical Page peer.
 if exists(select from ai_private.delivery_jobs j where j.account_id=p_page and j.peer=p_peer and j.channel in ('facebook_1','facebook_2')) then return 'legacy'; end if;
 insert into marketplace_page_peer values(identity_key,p_page,p_peer) on conflict do nothing;
 if marketplace_route_customer_message(account_id,identity_key,'messenger',ev,p_at,p_content) then return 'central'; end if;
 if lower(btrim(inbound)) in ('stop','unsubscribe','বন্ধ','start','subscribe','আবার চালু') then
   insert into marketplace_consent values(account_id,identity_key,lower(btrim(inbound)) in ('stop','unsubscribe','বন্ধ'),p_at,ev)
   on conflict(account,peer_key) do update set opted_out=excluded.opted_out,occurred_at=excluded.occurred_at,event_id=excluded.event_id
    where marketplace_consent.occurred_at<excluded.occurred_at or (marketplace_consent.occurred_at=excluded.occurred_at and excluded.opted_out);
   insert into conversation(account,peer_key,kind,pending_reason,origin_event) values(account_id,identity_key,'clarification','customer_contact_preference',ev) returning id into target;
 elsif p_content->>'type'='text' and not p_content ? 'contextual' and regexp_count(inbound,'PL-INQUIRY ')=1 then
   slot:=regexp_match(inbound,'(?:^|\n)PL-INQUIRY ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9_-]{1,80}) ([a-z0-9_-]{1,80})$');
   if slot is not null then begin
     target:=marketplace_open('messenger',identity_key,ev,slot[1],slot[2],nullif(slot[3],'-'),nullif(slot[4],'-'));
   exception when invalid_parameter_value then target:=null; end; end if;
 elsif p_content->>'type'='text' and not p_content ? 'contextual' and inbound !~* 'PL-INQUIRY' then
   select count(*),min(c.id) into n,target from conversation c join marketplace_inquiry i on i.conversation=c.id
   where c.peer_key=identity_key and c.closed_at is null and i.channel='messenger' and c.kind='inquiry';
   if n<>1 or exists(select from conversation c where c.peer_key=identity_key and c.closed_at is null and c.kind='clarification' and c.pending_reason<>'customer_contact_preference') then target:=null; end if;
 end if;
 if target is null then target:=marketplace_open('messenger',identity_key,ev,null,null,null,null); end if;
 perform marketplace_save(target,ev,p_at,p_content);
 return 'central';
end $$;

-- A consent offer is addressed to one verified customer and one Lead. This
-- instruction is also applied when Phase 1 completes the topic asynchronously.
create function lead_routing.marketplace_offer_fallback() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare c conversation%rowtype; bn boolean; reason text; explanation text; agency_name text;
begin
  if new.disposition='clarification' or new.state not in ('queued','working','published') then return new; end if;
  select owner.* into c from conversation owner join marketplace_inquiry i on i.conversation=owner.id
    where owner.id=new.conversation and i.channel in ('whatsapp','messenger') and owner.closed_at is null
      and owner.staff is null and owner.preferred_agency is not null and owner.pending_reason='preferred_agency_unavailable_consent_required';
  if not found then return new; end if;
  select m.content->>'text' ~ '[ঀ-৿]' into bn from message m where (m.account,m.provider_event)=(c.account,new.provider_event);
  select display_name into agency_name from marketplace_profile where agency=c.preferred_agency;
  reason:=marketplace_wait_detail(c.id);
  explanation:=case
    when reason='topic_not_covered' then case when bn then 'এই বিষয়ে অনুসন্ধান গ্রহণ করছে না।' else 'does not cover this topic.' end
    when reason in ('agency_not_receiving','agency_connection_expired') then case when bn then 'এখন অনুসন্ধান গ্রহণ করতে পারছে না।' else 'cannot receive inquiries right now.' end
    when reason='staff_capacity_full' then case when bn then 'এর স্টাফের নতুন Lead নেওয়ার ধারণক্ষমতা পূর্ণ।' else 'has no staff capacity left for a new lead.' end
    when reason in ('staff_on_leave','staff_off_duty') then case when bn then 'এর কোনো যোগ্য স্টাফ এখন ডিউটিতে নেই।' else 'has no eligible staff on duty.' end
    else case when bn then 'এর কোনো অনুমোদিত স্টাফ এখন এই অনুসন্ধান নিতে পারছেন না।' else 'has no authorized staff currently available for this inquiry.' end end;
  new.reply:=coalesce(agency_name,c.preferred_agency)||' '||explanation||' '||
    case when bn then 'আপনার অনুসন্ধানটি অপেক্ষায় আছে। অন্য যোগ্য এজেন্সিতে দিতে সম্মত হলে নিচের লাইনটি পাঠান।'
      else 'Your inquiry is waiting. To authorize another eligible agency, send the following line.' end
    ||chr(10)||'PL-ALLOW '||c.id||' '||c.preferred_agency;
  return new;
end $$;
create trigger marketplace_offer_fallback before insert or update of reply on marketplace_triage
 for each row execute function marketplace_offer_fallback();

-- A choice menu is deterministic routing data. Keep the existing transport lease,
-- opt-out, provider binding and contact-window checks, without AI classifying
-- the held message into an unrelated Lead or handover before the customer chooses.
alter function public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text) set schema lead_routing;
alter function lead_routing.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text) rename to marketplace_decide_intake;
create function public.app_marketplace_agent_decide(p_id uuid,p_lease uuid,p_choice text,p_service text,p_agency text,
  p_language text,p_country text,p_work text,p_requested_agency text,p_reason text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare question_id bigint;
begin
  select q.question into question_id from marketplace_triage t join marketplace_topic_choice q on q.question=t.conversation
    where t.id=p_id and t.lease=p_lease and t.state='working' and t.lease_until>clock_timestamp();
  if found then
    perform from lead_routing.cursor where account='1316430438228100' for update;
    if exists(select from marketplace_topic_choice q join conversation c on c.id=q.question
       where q.question=question_id and q.selected is null and c.closed_at is null) then
      return marketplace_begin_transport(p_id,p_lease,'clarification',null,null);
    end if;
    update marketplace_triage set state='suppressed',lease_until=null where id=p_id and state='working' and lease=p_lease;
    return null;
  end if;
  return marketplace_decide_intake(p_id,p_lease,p_choice,p_service,p_agency,p_language,p_country,p_work,p_requested_agency,p_reason);
end $$;
revoke all on function lead_routing.marketplace_peer_threads(text,text,text),
 lead_routing.marketplace_consent_to_fallback(bigint,text,text,text,timestamptz,text,text),
 lead_routing.marketplace_choice_prompt(bigint,integer,boolean),
 lead_routing.marketplace_ask_topic(text,text,text,text,timestamptz,jsonb,bigint[]),
 lead_routing.marketplace_finish_topic_choice(bigint,bigint,text,text),
 lead_routing.marketplace_save_customer_message(bigint,text,text,text,text,timestamptz,jsonb),
 lead_routing.marketplace_topic_words(text),lead_routing.marketplace_named_topics(text),
 lead_routing.marketplace_route_customer_message(text,text,text,text,timestamptz,jsonb),
 lead_routing.marketplace_save_linked_whatsapp(text,text,text,timestamptz,jsonb),
 lead_routing.marketplace_save_preexisting_link(text,text,text,timestamptz,jsonb),
 lead_routing.marketplace_offer_fallback(),
 lead_routing.marketplace_decide_intake(uuid,uuid,text,text,text,text,text,text,text,text),
 public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text)
 from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text) to service_role;

commit;

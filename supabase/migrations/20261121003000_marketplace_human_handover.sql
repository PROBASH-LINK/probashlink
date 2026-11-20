-- Central communication only. Historical conversations are not backfilled.
begin;
alter table lead_routing.marketplace_triage add column dispatch_prepared_at timestamptz,
  add column dispatch_authorized_at timestamptz;
create index marketplace_triage_prepared on lead_routing.marketplace_triage(dispatch_prepared_at)
  where state='sending' and dispatch_prepared_at is not null;
create function lead_routing.marketplace_catalog_question(p_text text) returns text
language sql immutable set search_path='' as $$
 select case
   when p_text ~* '(which|what|list( of)?)[[:space:]]+(destination[[:space:]]+)?countr(y|ies)\M|(কোন কোন|কী কী|কি কি|কোনসব)[[:space:]]*দেশ|দেশ(ের|গুলোর)?[[:space:]]*তালিকা' then 'catalogue_countries'
   when p_text ~* '(which|what|list( of)?)[[:space:]]+((types?|kinds?)[[:space:]]+of[[:space:]]+)?(jobs?|work|categories|roles|trades)\M|(কী কী|কি কি|কোন কোন|কী ধরনের|কি ধরনের)[[:space:]]*(কাজ|চাকরি)|(কাজ|চাকরি)(ের|র)?[[:space:]]*তালিকা' then 'catalogue_jobs'
 end
$$;
create function lead_routing.marketplace_contact_command(p_conversation bigint,p_event text) returns boolean
language sql stable set search_path=pg_catalog,lead_routing as $$
 select exists(select from marketplace_inquiry i join event e using(conversation)
   join message m using(account,provider_event) where i.conversation=p_conversation and i.channel='messenger'
   and e.provider_event=p_event and m.content->>'type'='text' and m.content->>'text'='CONNECT WHATSAPP'
   and not m.content ? 'contextual')
$$;
create table lead_routing.marketplace_handover (
  conversation bigint primary key references lead_routing.marketplace_inquiry(conversation),
  state text not null check(state in ('awaiting_staff','staff_active')),
  reason text not null check(reason in ('customer_request','missing_information','conflicting_preference','unavailable_match','staff_takeover')),
  language text not null check(language in ('bn','en')),
  source_event text,
  summary text not null check(length(summary)<=400),
  requested_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  taken_by uuid, taken_at timestamptz,
  check((state='staff_active')=(taken_by is not null)),
  check((taken_by is null)=(taken_at is null))
);
create index marketplace_handover_queue on lead_routing.marketplace_handover(conversation desc) where state='awaiting_staff';
alter table lead_routing.marketplace_handover enable row level security;
revoke all on lead_routing.marketplace_handover from public,anon,authenticated,service_role;

create function lead_routing.marketplace_customer_excerpt(p_text text) returns text
language sql immutable set search_path='' as $$
 select left(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p_text,''),
   'PL-CONNECT[[:space:]]+[^[:space:]]+|https?://[^[:space:]]+|[^[:space:]@]+@[^[:space:]@]+','[…]','gi'),
   '[+0-9০-৯][0-9০-৯ ().-]{5,}[0-9০-৯]|[a-zA-Z]{1,3}[0-9]{5,}','[…]','g'),
   '[[:cntrl:]]',' ','g'),'[[:space:]]+',' ','g')),320)
$$;
create function lead_routing.marketplace_record_handover(p_id bigint,p_event text,p_reason text,p_language text,
  p_route boolean,p_actor uuid default null) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare c conversation%rowtype; i marketplace_inquiry%rowtype; excerpt text; new_state text; changed boolean;
begin
 select * into i from marketplace_inquiry where conversation=p_id;
 if not found then return; end if;
 if p_route then
   perform from lead_routing.cursor where account='1316430438228100' for update;
   select * into c from conversation where id=p_id and closed_at is null for update;
 else select * into c from conversation where id=p_id and closed_at is null for share; end if;
 if not found then return; end if;
 select marketplace_customer_excerpt(m.content->>'text') into excerpt from event e join message m using(account,provider_event)
   where e.conversation=c.id and (p_event is null or e.provider_event=p_event) and m.content->>'type'<>'reaction'
   order by m.occurred_at desc,e.provider_event desc limit 1;
 new_state:=case when p_actor is null then 'awaiting_staff' else 'staff_active' end;
 insert into marketplace_handover(conversation,state,reason,language,source_event,summary,taken_by,taken_at)
 values(c.id,new_state,p_reason,p_language,p_event,coalesce(excerpt,''),p_actor,case when p_actor is not null then now() end)
 on conflict(conversation) do update set state=excluded.state,
   reason=case when excluded.state='staff_active' then marketplace_handover.reason else excluded.reason end,
   language=excluded.language,summary=coalesce(nullif(excluded.summary,''),marketplace_handover.summary),
   source_event=coalesce(excluded.source_event,marketplace_handover.source_event),
   updated_at=now(),taken_by=coalesce(marketplace_handover.taken_by,excluded.taken_by),
   taken_at=coalesce(marketplace_handover.taken_at,excluded.taken_at)
 where marketplace_handover.state<>'staff_active' and (marketplace_handover.state is distinct from excluded.state
   or marketplace_handover.reason is distinct from excluded.reason or marketplace_handover.source_event is distinct from excluded.source_event);
 changed:=found;
 if changed then
   insert into audit(conversation,version,agency,staff,decision,actor) values(c.id,c.version,c.agency,c.staff,
     case when p_actor is null then 'human_assistance_requested' else 'staff_took_over' end,coalesce(p_actor::text,'marketplace_intake'));
 end if;
 update marketplace_triage set state='suppressed',lease_until=null where conversation=c.id and
   (state in ('queued','working') or (state='sending' and dispatch_prepared_at is not null and dispatch_authorized_at is null))
   and (p_actor is not null or provider_event is distinct from p_event)
   and not marketplace_contact_command(c.id,provider_event);
 if p_actor is null and c.staff is null and p_reason<>'conflicting_preference' then
   if c.kind='clarification' and c.pending_reason='inquiry_context_required' then
     update conversation set kind='inquiry',campaign='marketplace-human',topic='human information request',
       inquiry_key=encode(sha256(convert_to('human:'||c.id::text,'UTF8')),'hex'),preferred_agency=i.requested_agency,
       pending_reason='human_context_review_required' where id=c.id;
     -- These central-only intake messages are visible on the same inquiry after assignment.
     update message m set status='applied' from event e where e.conversation=c.id and (m.account,m.provider_event)=(e.account,e.provider_event)
       and m.status='pending' and m.next_attempt='infinity';
   elsif c.kind<>'inquiry' then return; end if;
   if not p_route then return; end if;
   if (i.country is null or i.work is null) and i.requested_agency is null and c.staff is null then
     update conversation set pending_reason='human_context_review_required' where id=c.id;
     return;
   end if;
   perform lead_routing.assign_pending(c.id,c.account);
 end if;
end $$;

create or replace function lead_routing.assign_pending(p_id bigint,p_account text) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare context marketplace_inquiry%rowtype; inquiry conversation%rowtype; previous integer; picked record; reason text;
begin
  select * into context from marketplace_inquiry where conversation=p_id;
  if not found then perform lead_routing.assign_campaign_pending(p_id,p_account); return; end if;
  perform 1 from lead_routing.cursor where account=p_account for update;
  if not found then raise exception 'Routing cursor unavailable'; end if;
  select * into strict inquiry from conversation where id=p_id and account=p_account and closed_at is null for update;
  if inquiry.staff is not null or inquiry.kind<>'inquiry' then return; end if;
  if exists(select from marketplace_handover h where h.conversation=p_id and h.reason='conflicting_preference') then
    update conversation set pending_reason='confirm_new_inquiry_or_change_of_preference' where id=p_id;
    return;
  end if;
  perform lead_routing.refresh_marketplace_directory(false);
  if exists (select from ingress_control where account=p_account and not allocation_paused) then
    select a.position into previous from lead_routing.cursor cur join agency a on a.id=cur.last_agency where cur.account=p_account;
    select a.id as agency,s.id as staff into picked from agency a
      join staff s on s.agency=a.id left join staff prior on (prior.agency,prior.id)=(a.id,a.last_staff)
      where a.approved and a.receiving and a.connection_verified_until>now()
        and (inquiry.preferred_agency is null or a.id=inquiry.preferred_agency)
        and exists (select from public_offers offer join marketplace_service service on service.id=offer.id
          where offer.agency=a.id and (context.service is null or offer.id=context.service) and
            ((offer.country=context.country and offer.work=context.work) or
             (inquiry.campaign='marketplace-human' and service.opportunity_type='information'
              and (context.country is null or offer.country=context.country) and (context.work is null or offer.work=context.work)
              and exists(select from marketplace_handover h where h.conversation=inquiry.id and h.state='awaiting_staff'
                and h.reason<>'conflicting_preference'))))
        and s.staff_role='Staff' and s.active and not s.suspended and not s.on_leave and s.available and s.effective_ads and s.lead_permission
        and s.membership_verified_until>now() and (s.duty_until>now() or
          (s.central_directory_member and s.availability_source='live_crm' and a.id in ('alislah','srp','thawabet','mahmuda','ayman')))
        and (s.allocation_policy_until is null or s.allocation_policy_until>now())
        and (s.working_window is null or s.working_window @> now())
        and (s.max_open_inquiries is null or s.max_open_inquiries>(select count(*) from conversation c
          where c.closed_at is null and (c.agency,c.staff)=(a.id,s.id)))
        and case when a.id in ('alislah','thawabet','srp','mahmuda','ayman')
          then lead_routing.current_staff_can_receive(a.id,s.id,s.auth_user_id)
            and exists(select from ai_private.customer_chat_eligible(a.id) eligible where eligible->>'id'=s.id)
          else lead_routing.marketplace_member_role(a.id,s.id,s.auth_user_id)='staff' end
      order by coalesce(a.position<=previous,false),a.position,coalesce(s.position<=prior.position,false),s.position
      limit 1 for update of a,s;
    if found then
      update conversation set agency=picked.agency,staff=picked.staff,pending_reason=null where id=p_id;
      update agency set last_staff=picked.staff where id=picked.agency;
      if inquiry.preferred_agency is null then update lead_routing.cursor set last_agency=picked.agency where account=p_account; end if;
      return;
    end if;
    reason:=case when inquiry.preferred_agency is null then 'no_eligible_campaign_staff' else 'preferred_agency_unavailable_consent_required' end;
  else reason:='allocation_paused'; end if;
  update conversation set pending_reason=reason where id=p_id and pending_reason is distinct from reason;
  if found then insert into audit(conversation,version,decision,actor) values(p_id,inquiry.version,reason,current_user); end if;
end $$;

create or replace function lead_routing.marketplace_stage_triage() returns trigger
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare thread record; kind text; scripted text; human boolean; contact boolean; lang text; enabled boolean;
begin
 select c.*,i.channel into thread from event e join conversation c on c.id=e.conversation join marketplace_inquiry i on i.conversation=c.id
 where e.account=new.account and e.provider_event=new.provider_event;
 if not found or thread.closed_at is not null or new.occurred_at<clock_timestamp()-interval '24 hours'
   or (thread.channel='website' and new.provider_event not like 'web:%') or (thread.channel='messenger' and new.provider_event not like 'fb:%')
   or exists(select from marketplace_consent where account=thread.account and peer_key=thread.peer_key and opted_out) then return new; end if;
 lang:=case when coalesce(new.content->>'text','') ~ '[ঀ-৿]' then 'bn' else 'en' end;
 contact:=thread.channel='messenger' and new.content->>'type'='text' and new.content->>'text'='CONNECT WHATSAPP' and not new.content ? 'contextual';
 if not contact and exists(select from marketplace_handover where conversation=thread.id) then
   update marketplace_handover set summary=coalesce(nullif(marketplace_customer_excerpt(new.content->>'text'),''),summary),
     source_event=new.provider_event,updated_at=now() where conversation=thread.id and new.occurred_at>=updated_at;
   if found then
     update marketplace_triage set state='suppressed',lease_until=null where conversation=thread.id
       and (state in ('queued','working') or (state='sending' and dispatch_prepared_at is not null and dispatch_authorized_at is null))
       and provider_event<>new.provider_event;
   end if;
   return new;
 end if;
 if not contact and (exists(select from marketplace_staff_reply where conversation=thread.id)
   or exists(select from marketplace_contact_staff_reply where conversation=thread.id)
   or exists(select from marketplace_triage where conversation=thread.id and disposition='handover')) then return new; end if;
 select a.enabled into enabled from marketplace_agent_control a where singleton;
 human:=new.content->>'type'<>'text' or coalesce(new.content->>'text','') ~*
   '(\m(human|operator|representative|complaint|staff|refund|salary|visa|fees)\M|মানুষের (সঙ্গে|সাথে)|কর্মকর্তা|স্টাফ|প্রতিনিধি|অভিযোগ|বেতন|পাসপোর্ট|ভিসা|এজেন্টের)';
 if human or (not coalesce(enabled,false) and thread.staff is null) then
   perform marketplace_record_handover(thread.id,new.provider_event,case when human then 'customer_request' else 'missing_information' end,lang,false);
 end if;
 if not coalesce(enabled,false) then return new; end if;
 if contact then kind:='acknowledged';scripted:=case when lang='bn' then 'আপনার WhatsApp সংযোগের অনুরোধ পেয়েছি।' else 'We received your WhatsApp connection request.' end;
 elsif human then kind:='handover';scripted:=case when lang='bn' then 'আপনার প্রশ্নটি স্টাফের সহায়তার জন্য রাখা হয়েছে।' else 'Your question has been queued for staff assistance.' end;
 elsif marketplace_catalog_question(new.content->>'text') is not null then
   kind:='clarification';scripted:=case when lang='bn' then 'আপনার প্রশ্নটি পেয়েছি।' else 'We received your question.' end;
 elsif thread.kind='clarification' then kind:='clarification';scripted:=case when lang='bn' then
   'PROBASH LINK-এ স্বাগতম। কোন দেশ ও কী ধরনের কাজে আগ্রহী? এজেন্সির পছন্দ থাকলে তার নামও জানাতে পারেন।'
   else 'Welcome to PROBASH LINK. Which country and type of work interest you? You may also name a preferred agency.' end;
 elsif exists(select from marketplace_triage where conversation=thread.id) then return new;
 else kind:='acknowledged';scripted:=case when thread.staff is null then case when lang='bn' then
   'আপনার ইনকোয়ারি পেয়েছি। স্টাফ বরাদ্দের অপেক্ষায় আছে।' else 'We received your inquiry. It is waiting for an available staff member.' end
   else case when lang='bn' then 'আপনার ইনকোয়ারি দায়িত্বপ্রাপ্ত স্টাফের কাছে পৌঁছেছে।' else 'Your inquiry has been assigned to a staff member.' end end;
 end if;
 insert into marketplace_triage(conversation,provider_event,disposition,reply,state)
 values(thread.id,new.provider_event,kind,scripted,case when thread.channel='website' and kind='acknowledged' then 'published' else 'queued' end);
 return new;
end $$;

create or replace function public.app_marketplace_agent_claim() returns jsonb
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare job marketplace_triage%rowtype; incoming text; catalog jsonb; i marketplace_inquiry%rowtype; connect_command boolean;
begin
 -- An abandoned reservation predating this protocol has unknown send status.
 -- Only newly marked reservations can be suppressed as definitely unsent.
 with expired as (
   select t.id from marketplace_triage t where t.state='sending'
     and t.dispatch_prepared_at<clock_timestamp()-interval '2 minutes'
     order by t.dispatch_prepared_at limit 16 for update skip locked
 )
 update marketplace_triage t set state=case when t.dispatch_authorized_at is null and
   not exists(select from marketplace_transport_attempt a where a.id=t.id and
     (a.provider_id is not null or a.delivery is not null)) then 'suppressed' else 'review' end,
   lease_until=null from expired where expired.id=t.id;
 if not exists(select from marketplace_agent_control where singleton and enabled)
   or not exists(select from marketplace_write_control where singleton and enabled) then return null; end if;
 select t.* into job from marketplace_triage t where t.state='queued' or (t.state='working' and t.lease_until<clock_timestamp())
 order by t.created_at,t.id for update of t skip locked limit 1;
 if not found then return null; end if;
 select * into strict i from marketplace_inquiry where conversation=job.conversation;
 select m.content->>'text' into incoming from message m join event e using(account,provider_event)
 where m.provider_event=job.provider_event and e.conversation=job.conversation;
 connect_command:=marketplace_contact_command(job.conversation,job.provider_event);
 if not connect_command and (exists(select from marketplace_handover h where h.conversation=job.conversation
      and (h.state='staff_active' or h.source_event is distinct from job.provider_event))
   or exists(select from marketplace_staff_reply where conversation=job.conversation)
   or exists(select from marketplace_contact_staff_reply where conversation=job.conversation))
   or exists(select from marketplace_triage where conversation=job.conversation and created_at>job.created_at)
   or exists(select from conversation c where c.id=job.conversation and (c.closed_at is not null or exists(
      select from marketplace_consent x where (x.account,x.peer_key)=(c.account,c.peer_key) and x.opted_out))) then
   update marketplace_triage set state='suppressed' where id=job.id;
   return jsonb_build_object('suppressed',true);
 end if;
 update marketplace_triage set state='working',lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '2 minutes'
 where id=job.id returning * into job;
 select coalesce(jsonb_agg(item order by item->>'service',item->>'agency'),'[]'::jsonb) into catalog from (
   select jsonb_build_object('service',s.id,'country',s.country,'work',s.work,'bn',s.title_bn,'en',s.title_en,
     'agency',s.agency,'name',p.display_name,'opportunityType',d.opportunity_type) item
     from public_offers s join marketplace_profile p on p.agency=s.agency join marketplace_service d on d.id=s.id
     order by s.id,s.agency limit 500
 ) catalogue_rows;
 return jsonb_build_object('id',job.id,'lease',job.lease,'disposition',job.disposition,
   'text',case when not connect_command then left(incoming,2000) end,'offers',catalog,'country',i.country,'work',i.work,
   'requestedAgency',i.requested_agency,'clarifications',(select count(*) from marketplace_triage t where t.conversation=job.conversation
     and t.id<>job.id and t.disposition='clarification' and t.state in('published','accepted','sending')));
end $$;

-- Keep the established source-specific send gate, unique delivery intent and
-- Messenger link challenge. New or old workers enter through the guarded RPCs.
alter function public.app_marketplace_agent_begin(uuid,uuid,text,text,text) set schema lead_routing;
alter function lead_routing.app_marketplace_agent_begin(uuid,uuid,text,text,text) rename to marketplace_begin_transport;
revoke all on function lead_routing.marketplace_begin_transport(uuid,uuid,text,text,text) from public,anon,authenticated,service_role;

create function lead_routing.marketplace_prepare_dispatch(p_id uuid,p_lease uuid) returns jsonb
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare packet jsonb;
begin
 packet:=marketplace_begin_transport(p_id,p_lease,'clarification',null,null);
 if packet is not null then
   update marketplace_triage set dispatch_prepared_at=clock_timestamp()
   where id=p_id and lease=p_lease and state='sending';
 end if;
 return packet;
end $$;

create or replace function public.app_marketplace_agent_decide(p_id uuid,p_lease uuid,p_choice text,p_service text,p_agency text,
  p_language text,p_country text,p_work text,p_requested_agency text,p_reason text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare job marketplace_triage%rowtype; c conversation%rowtype; i marketplace_inquiry%rowtype; selected record;
  msg text; decision text; lang text; reason text; explicit_agency text; source_text text; connect_command boolean; labels text;
begin
 if not exists(select from marketplace_agent_control where singleton and enabled)
   or not exists(select from marketplace_write_control where singleton and enabled) then return null; end if;
 select * into job from marketplace_triage where id=p_id and lease=p_lease and state='working';
 if not found then return null; end if;
 perform from lead_routing.cursor where account='1316430438228100' for update;
 select * into c from conversation where id=job.conversation for update;
 select * into job from marketplace_triage where id=p_id and lease=p_lease and state='working' and lease_until>clock_timestamp() for update;
 if not found then return null; end if;
 select * into strict i from marketplace_inquiry where conversation=c.id;
 select m.content->>'text' into source_text from event e join message m using(account,provider_event)
 where e.conversation=c.id and e.provider_event=job.provider_event;
 connect_command:=marketplace_contact_command(job.conversation,job.provider_event);
 if c.closed_at is not null or exists(select from marketplace_consent where (account,peer_key)=(c.account,c.peer_key) and opted_out)
   or exists(select from marketplace_triage newer where newer.conversation=c.id and newer.created_at>job.created_at)
   or (not connect_command and (exists(select from marketplace_handover h where h.conversation=c.id
      and (h.state='staff_active' or h.source_event is distinct from job.provider_event))
      or exists(select from marketplace_staff_reply r where r.conversation=c.id)
      or exists(select from marketplace_contact_staff_reply r where r.conversation=c.id))) then
   update marketplace_triage set state='suppressed',lease_until=null where id=p_id;
   return null;
 end if;
 if connect_command then return marketplace_prepare_dispatch(p_id,p_lease); end if;
 lang:=case when p_language in ('bn','en') then p_language when source_text ~ '[ঀ-৿]' then 'bn' else 'en' end;
 reason:=case when p_reason in ('customer_request','missing_information','conflicting_preference','unavailable_match') then p_reason else 'missing_information' end;
 decision:=job.disposition; msg:=job.reply;
 explicit_agency:=coalesce(i.requested_agency,p_requested_agency);
 if (i.country is not null and p_country is not null and i.country<>p_country)
   or (i.work is not null and p_work is not null and i.work<>p_work)
   or (i.requested_agency is not null and p_requested_agency is not null and i.requested_agency<>p_requested_agency)
   or (p_requested_agency is not null and not exists(select from marketplace_profile p where p.agency=p_requested_agency and p.published)) then
   reason:='conflicting_preference';
 end if;
 if reason<>'conflicting_preference' and ((c.kind='clarification' and c.pending_reason='inquiry_context_required')
    or (c.kind='inquiry' and c.campaign='marketplace-human' and c.staff is null)) then
   -- Save only vocabulary witnessed by the classifier or a pre-existing verified selection.
   update marketplace_inquiry set country=coalesce(i.country,case when exists(select from published_services where country=p_country) then p_country end),
     work=coalesce(i.work,case when exists(select from published_services where work=p_work) then p_work end),
     requested_agency=explicit_agency where conversation=c.id returning * into i;
   if c.campaign='marketplace-human' and c.preferred_agency is null and explicit_agency is not null then
     update conversation set preferred_agency=explicit_agency where id=c.id and staff is null;
   end if;
 end if;
 if decision='handover' or p_choice='handover' or reason='conflicting_preference' then decision:='handover';
 elsif decision='clarification' and p_choice=marketplace_catalog_question(source_text) then
   select string_agg(label,', ' order by label) into labels from (
     select distinct case when p_choice='catalogue_jobs' then
       left(nullif(btrim(case when lang='bn' then s.title_bn else s.title_en end),''),110)
       when lang='bn' then case s.country when 'saudi-arabia' then 'সৌদি আরব' when 'malaysia' then 'মালয়েশিয়া'
         when 'qatar' then 'কাতার' when 'uae' then 'সংযুক্ত আরব আমিরাত' else initcap(replace(s.country,'-',' ')) end
       else case s.country when 'uae' then 'UAE' else initcap(replace(s.country,'-',' ')) end end as label
     from public_offers s where (coalesce(i.country,p_country) is null or s.country=coalesce(i.country,p_country))
       and (coalesce(i.work,p_work) is null or s.work=coalesce(i.work,p_work))
       and (coalesce(explicit_agency,c.agency) is null or s.agency=coalesce(explicit_agency,c.agency))
     order by label nulls last limit 6
   ) catalogue;
   if labels is null then decision:='handover';reason:='unavailable_match';
   else
     decision:='acknowledged';
     msg:=case when p_choice='catalogue_countries' then case when lang='bn' then 'প্রকাশিত তালিকায় যেসব দেশের তথ্য পাওয়া যায় তার মধ্যে রয়েছে '
       else 'Countries in our current information catalogue include ' end
       else case when lang='bn' then 'প্রকাশিত তালিকায় যেসব কাজের বিষয়ে তথ্য পাওয়া যায় তার মধ্যে রয়েছে '
       else 'Published work information topics include ' end end || labels || case when lang='bn' then '।' else '.' end;
   end if;
 elsif decision='clarification' and p_choice in ('service','suggestion') then
   select s.* into selected from public_offers s where s.id=p_service and (explicit_agency is null or s.agency=explicit_agency)
     and (i.country is null or s.country=i.country) and (i.work is null or s.work=i.work) limit 1;
   if not found then decision:='handover';reason:='unavailable_match';
   elsif p_choice='service' and c.kind='clarification' and c.pending_reason='inquiry_context_required'
     and (selected.country,selected.work) is not distinct from (i.country,i.work) then
     begin
       perform marketplace_complete_context(c.id,selected.country,selected.work,selected.id,explicit_agency);
       select * into c from conversation where id=c.id;
       decision:='acknowledged';
       msg:=case when c.staff is null then case when lang='bn' then 'আপনার আগ্রহ নথিভুক্ত হয়েছে। উপযুক্ত স্টাফের অপেক্ষায় আছে।'
         else 'Your interest has been recorded. We are waiting for an eligible staff member.' end
         else case when lang='bn' then 'আপনার আগ্রহ নথিভুক্ত হয়েছে এবং দায়িত্বপ্রাপ্ত স্টাফের কাছে পৌঁছেছে।'
         else 'Your interest has been recorded and assigned to a staff member.' end end;
     exception when unique_violation or invalid_parameter_value then decision:='handover';reason:='conflicting_preference'; end;
   else
     msg:=case when lang='bn' then 'আপনি কি '||selected.title_bn||' বিষয়ে তথ্য চান?'
       else 'Would you like information about '||selected.title_en||'?' end ||
       case when i.channel='website' then case when lang='bn' then ' ওয়েবসাইটে দেশ ও কাজ বেছে নিয়ে নিশ্চিত করুন।'
         else ' Confirm your country and work category in the website form.' end
         else case when lang='bn' then ' নিশ্চিত করতে নিচের লাইনটি পাঠান।' else ' To confirm, send the following line.' end ||
           chr(10)||'PL-INQUIRY '||selected.country||' '||selected.work||' '||selected.id||' '||coalesce(explicit_agency,'-') end;
   end if;
 elsif decision='clarification' then
   msg:=case when i.country is not null and i.work is null then case when lang='bn' then 'কী ধরনের কাজে আপনি আগ্রহী?' else 'What type of work interests you?' end
    when i.country is null and i.work is not null then case when lang='bn' then 'আপনি কোন দেশে কাজের তথ্য চান?' else 'Which country would you like information about?' end
    else job.reply end;
 end if;
 if decision='handover' then
   perform marketplace_record_handover(c.id,job.provider_event,reason,lang,true);
   msg:=case when lang='bn' then 'আমি এই তথ্য নিশ্চিত করতে পারছি না। আপনার প্রশ্নটি স্টাফের সহায়তার জন্য রাখা হয়েছে।'
     else 'I cannot confirm those details. Your question has been queued for staff assistance.' end;
 end if;
 update marketplace_triage set disposition=decision,reply=msg where id=job.id;
 return marketplace_prepare_dispatch(p_id,p_lease);
end $$;
create function public.app_marketplace_agent_begin(p_id uuid,p_lease uuid,p_choice text,p_service text,p_agency text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
 -- Old workers cannot reauthorize an external send. Keep their social lease
 -- recoverable by a current worker instead of releasing an unguarded packet.
 if not exists(select from marketplace_triage t join marketplace_inquiry i using(conversation)
   where t.id=p_id and t.lease=p_lease and i.channel='website') then return null; end if;
 return public.app_marketplace_agent_decide(p_id,p_lease,case when p_choice='service' then 'suggestion' else p_choice end,
   p_service,p_agency,null,null,null,null,case when p_choice='handover' then 'customer_request' else 'missing_information' end);
end $$;

-- This RPC grants one dispatch of an already reserved intent. An error after
-- commit is uncertain, so the worker must never attempt another Graph call.
create function public.app_marketplace_agent_authorize_dispatch(p_id uuid,p_lease uuid,p_channel text,p_recipient text)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare job marketplace_triage%rowtype; c conversation%rowtype; attempt marketplace_transport_attempt%rowtype;
  source_at timestamptz; commanded boolean;
begin
 select * into c from conversation where id=(select conversation from marketplace_triage where id=p_id and lease=p_lease) for update;
 if not found then return false; end if;
 select * into job from marketplace_triage where id=p_id and lease=p_lease and state='sending'
   and dispatch_prepared_at is not null and dispatch_authorized_at is null for update;
 if not found then return false; end if;
 select * into attempt from marketplace_transport_attempt where id=p_id;
 if not found or attempt.provider_id is not null or attempt.delivery is not null then
   update marketplace_triage set state='review' where id=p_id; return false;
 end if;
 select m.occurred_at into source_at from event e join message m using(account,provider_event)
   where e.conversation=c.id and e.provider_event=job.provider_event;
 commanded:=marketplace_contact_command(c.id,job.provider_event);
 if c.closed_at is not null or source_at is null or job.dispatch_prepared_at<clock_timestamp()-interval '2 minutes'
   or attempt.channel is distinct from p_channel or attempt.peer_hash is distinct from sha256(convert_to(p_recipient,'UTF8'))
   or not exists(select from marketplace_agent_control where singleton and enabled)
   or not exists(select from marketplace_transport_target(c.id) d where (d.channel,d.recipient)=(p_channel,p_recipient))
   or exists(select from marketplace_triage t where t.conversation=c.id and t.created_at>job.created_at)
   or exists(select from event e join message m using(account,provider_event)
      where e.conversation=c.id and e.provider_event<>job.provider_event and m.occurred_at>source_at
        and m.content->>'type' not in ('reaction','status'))
   or (not commanded and (exists(select from marketplace_handover h where h.conversation=c.id
        and (h.state='staff_active' or h.source_event is distinct from job.provider_event))
      or exists(select from marketplace_staff_reply where conversation=c.id)
      or exists(select from marketplace_contact_staff_reply where conversation=c.id))) then
   update marketplace_triage set state='suppressed',lease_until=null where id=p_id;
   return false;
 end if;
 update marketplace_triage set dispatch_authorized_at=clock_timestamp() where id=p_id;
 return true;
end $$;

create or replace function public.app_marketplace_agent_finish(p_id uuid,p_lease uuid,p_provider text)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare job marketplace_triage%rowtype; result_state text;
begin
 select * into job from marketplace_triage where id=p_id and lease=p_lease
   and (state='sending' or (state='review' and dispatch_authorized_at is not null and p_provider is not null)) for update;
 if not found then return false; end if;
 if job.dispatch_prepared_at is not null and job.dispatch_authorized_at is null then
   result_state:=case when p_provider is null and not exists(select from marketplace_transport_attempt where id=p_id
     and (provider_id is not null or delivery is not null)) then 'suppressed' else 'review' end;
   update marketplace_triage set state=result_state where id=p_id;
 else
   p_provider:=marketplace_transport_finish(p_id,p_provider);
   update marketplace_triage set state=case when p_provider is null then 'review' else 'accepted' end,
     provider_id=p_provider where id=p_id;
 end if;
 return true;
end $$;

create function lead_routing.marketplace_handover_summary(p_id bigint) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('state',coalesce(h.state,'ai'),'reason',h.reason,'language',h.language,
   'channel',i.channel,'country',i.country,'work',i.work,'requestedAgency',i.requested_agency,
   'summary',h.summary,'updatedAt',h.updated_at)
 from lead_routing.marketplace_inquiry i left join lead_routing.marketplace_handover h on h.conversation=i.conversation
 where i.conversation=p_id
$$;

create function public.app_marketplace_handover_detail(p_agency text,p_id bigint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if p_agency is null or p_id is null or not exists(select from lead_routing.conversation c where c.id=p_id and c.agency=p_agency
   and c.closed_at is null and (lead_routing.agency_inbox_supervisor(p_agency) or exists(
     select from public.app_marketplace_staff_scope(p_agency,p_id,null) scope where scope.id=c.id::text))) then
   raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
 return lead_routing.marketplace_handover_summary(p_id);
end $$;

create function public.app_marketplace_take_over(p_agency text,p_id bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare current_language text;
begin
 perform lead_routing.require_marketplace_writes();
 perform from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation=c.id where c.id=p_id
   and c.agency=p_agency and c.closed_at is null and exists(select from public.app_marketplace_staff_scope(p_agency,p_id,null) s
     where s.id=c.id::text and s.staff=c.staff) for share of c;
 if not found then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501'; end if;
 select case when m.content->>'text' ~ '[ঀ-৿]' then 'bn' else 'en' end into current_language
   from lead_routing.event e join lead_routing.message m using(account,provider_event)
   where e.conversation=p_id order by m.occurred_at desc,m.provider_event desc limit 1;
 perform lead_routing.marketplace_record_handover(p_id,null,'staff_takeover',coalesce(current_language,'bn'),false,auth.uid());
 return lead_routing.marketplace_handover_summary(p_id);
end $$;

create function lead_routing.marketplace_staff_intervention() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare lang text;
begin
 if not exists(select from marketplace_inquiry where conversation=new.conversation) then return new; end if;
 select case when m.content->>'text' ~ '[ঀ-৿]' then 'bn' else 'en' end into lang from event e join message m using(account,provider_event)
   where e.conversation=new.conversation order by m.occurred_at desc,m.provider_event desc limit 1;
 perform marketplace_record_handover(new.conversation,null,'staff_takeover',coalesce(lang,'bn'),false,new.subject);
 return new;
end $$;
create trigger marketplace_record_staff_intervention after insert on lead_routing.marketplace_staff_reply
 for each row execute function lead_routing.marketplace_staff_intervention();
create trigger marketplace_record_linked_intervention after insert on lead_routing.marketplace_contact_staff_reply
 for each row execute function lead_routing.marketplace_staff_intervention();

create function public.app_master_handover_queue(p_org uuid,p_agency text default null,p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform lead_routing.require_marketplace_master(p_org);
 with recent as materialized (
   select c.id,c.agency,c.staff,c.kind,lead_routing.marketplace_handover_summary(c.id) as summary,
     c.kind='inquiry' and c.staff is null and c.agency is null and h.reason<>'conflicting_preference' as retryable
   from lead_routing.marketplace_handover h join lead_routing.conversation c on c.id=h.conversation
   where c.closed_at is null and c.account='1316430438228100' and (p_agency is null or c.agency=p_agency)
     and (p_before is null or c.id<p_before) order by c.id desc limit 26
 ), page as(select * from recent order by id desc limit 25)
 select jsonb_build_object('items',coalesce(jsonb_agg(summary||jsonb_build_object('id',id::text,'agency',agency,
   'staff',staff,'retryable',retryable) order by id desc),'[]'::jsonb),
   'next',case when (select count(*) from recent)>25 then min(id)::text end,
   'counts',(select jsonb_build_object('awaiting_staff',count(*) filter(where h.state='awaiting_staff'),
       'staff_active',count(*) filter(where h.state='staff_active'))
     from lead_routing.marketplace_handover h join lead_routing.conversation c on c.id=h.conversation
     where c.closed_at is null and c.account='1316430438228100' and (p_agency is null or c.agency=p_agency)))
   into result from page;
 return result;
end $$;

-- Include durable human control in existing supervisor totals and staff draft state.
alter function public.app_master_communication(uuid,text) set schema lead_routing;
alter function lead_routing.app_master_communication(uuid,text) rename to communication_before_handover;
revoke all on function lead_routing.communication_before_handover(uuid,text) from public,anon,authenticated,service_role;
create function public.app_master_communication(p_org uuid,p_agency text default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; waiting bigint; taken bigint;
begin
 result:=lead_routing.communication_before_handover(p_org,p_agency);
 select count(*) filter(where h.state='awaiting_staff'),count(*) filter(where h.state='staff_active') into waiting,taken
 from lead_routing.marketplace_handover h join lead_routing.conversation c on c.id=h.conversation
 where c.closed_at is null and (p_agency is null or c.agency=p_agency);
 -- Existing unadopted handoffs continue contributing to their historic metric.
 select waiting+count(*) into waiting from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation=c.id
   cross join lateral (select disposition from lead_routing.marketplace_triage t where t.conversation=c.id
     order by t.created_at desc,t.provider_event desc limit 1) recent
   where c.closed_at is null and (p_agency is null or c.agency=p_agency) and recent.disposition='handover'
     and not exists(select from lead_routing.marketplace_handover h where h.conversation=c.id)
     and not exists(select from lead_routing.communication_replies r where r.conversation=c.id and r.kind in('staff_reply','linked_whatsapp_reply'));
 return jsonb_set(jsonb_set(result,'{totals,handover}',to_jsonb(waiting)),'{totals,staffActive}',to_jsonb(taken));
end $$;

alter function public.app_marketplace_ai_context(text,bigint) set schema lead_routing;
alter function lead_routing.app_marketplace_ai_context(text,bigint) rename to assistant_context_before_handover;
revoke all on function lead_routing.assistant_context_before_handover(text,bigint) from public,anon,authenticated,service_role;
create function public.app_marketplace_ai_context(p_agency text,p_id bigint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 result:=lead_routing.assistant_context_before_handover(p_agency,p_id);
 if result is not null and exists(select from lead_routing.marketplace_handover h where h.conversation=p_id) then
   return jsonb_set(result,'{state}','"handoff"'::jsonb); end if;
 return result;
end $$;

revoke all on function lead_routing.marketplace_customer_excerpt(text),
 lead_routing.marketplace_catalog_question(text),lead_routing.marketplace_contact_command(bigint,text),
 lead_routing.marketplace_prepare_dispatch(uuid,uuid),public.app_marketplace_agent_authorize_dispatch(uuid,uuid,text,text),
 lead_routing.marketplace_record_handover(bigint,text,text,text,boolean,uuid),
 lead_routing.marketplace_handover_summary(bigint),lead_routing.marketplace_staff_intervention(),
 public.app_marketplace_handover_detail(text,bigint),public.app_marketplace_take_over(text,bigint),
 public.app_master_handover_queue(uuid,text,bigint),public.app_master_communication(uuid,text),
 public.app_marketplace_ai_context(text,bigint),public.app_marketplace_agent_begin(uuid,uuid,text,text,text),
 public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_handover_detail(text,bigint),public.app_marketplace_take_over(text,bigint),
 public.app_master_handover_queue(uuid,text,bigint),public.app_master_communication(uuid,text),public.app_marketplace_ai_context(text,bigint) to authenticated;
grant execute on function public.app_marketplace_agent_begin(uuid,uuid,text,text,text),public.app_marketplace_agent_authorize_dispatch(uuid,uuid,text,text),
 public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text) to service_role;
commit;

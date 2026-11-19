-- Central only. Install once with the existing routing authority. Does not change ingress lanes.
begin;
set local search_path = pg_catalog, lead_routing;
-- Separate new allocation from intake so a pause can journal new events without moving ownership.
alter table lead_routing.ingress_control add column allocation_paused boolean not null default false;
-- An intake is a reviewed, exact customer choice for a specific offer/campaign.
-- No campaigns, preferences, member mappings or agency receiving switches are seeded.
create table lead_routing.campaign_agency (
  campaign text not null check (length(campaign) between 1 and 200),
  agency text not null references agency(id),
  enabled boolean not null default false,
  primary key (campaign,agency)
);
create table lead_routing.intake_choice (
  id uuid primary key default gen_random_uuid(),
  campaign text not null check (length(campaign) between 1 and 200),
  topic text not null check (length(topic) between 1 and 200),
  ad_id text not null default '' check (length(ad_id)<=500),
  customer_text text not null check (length(customer_text) between 1 and 4000),
  preferred_agency text references agency(id),
  consent_only boolean not null default false,
  enabled boolean not null default false
);
-- md5 is only an index accelerator. Lookup additionally requires byte-exact text.
create unique index intake_one_active_choice on intake_choice(ad_id,md5(customer_text)) where enabled;
alter table campaign_agency enable row level security;
alter table intake_choice enable row level security;
revoke all on campaign_agency,intake_choice from public,anon,authenticated,service_role;

alter table staff add column max_open_inquiries integer check (max_open_inquiries>=0),
                  add column working_window tstzrange;
alter table conversation add column kind text not null default 'legacy'
    check (kind in ('legacy','inquiry','clarification')),
  add column inquiry_key text, add column campaign text, add column topic text, add column origin_event text,
  add column preferred_agency text references agency(id),
  add column pending_reason text,
  add constraint valid_inquiry check (
    (kind='legacy' and inquiry_key is null and campaign is null and preferred_agency is null) or
    (kind='clarification' and staff is null and inquiry_key is null and campaign is null and preferred_agency is null) or
    (kind='inquiry' and inquiry_key is not null and campaign is not null and topic is not null)
  );
create unique index one_open_legacy_peer on conversation(account,peer_key)
  where closed_at is null and kind='legacy';
drop index lead_routing.one_open_conversation;
create unique index one_open_inquiry on conversation(account,peer_key,inquiry_key)
  where kind='inquiry' and closed_at is null;
-- Explicit customer-consented aliases refer back to the same inquiry after review.
create table lead_routing.inquiry_alias (
  account text not null, peer_key text not null, inquiry_key text not null,
  conversation bigint not null references lead_routing.conversation(id),
  primary key(account,peer_key,inquiry_key)
);
alter table inquiry_alias enable row level security;
revoke all on inquiry_alias from public,anon,authenticated,service_role;
create index open_staff_load on conversation(agency,staff) where closed_at is null and staff is not null;

-- Uncontextualized callers cannot silently revert to the former peer-wide writer.
create or replace function lead_routing.ingest(p_account text,p_event text,p_peer text) returns bigint
language plpgsql set search_path=pg_catalog as $$
begin raise exception 'Normalized inquiry context required'; end $$;

create or replace function lead_routing.assign_pending(p_id bigint,p_account text) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare c conversation%rowtype; previous_agency integer; picked record; reason text;
begin
  perform 1 from lead_routing.cursor where account=p_account for update;
  if not found then raise exception 'Missing routing cursor'; end if;
  select * into strict c from conversation where id=p_id and account=p_account and closed_at is null for update;
  if c.kind<>'inquiry' or c.staff is not null then return; end if;
  if not exists(select from ingress_control where account=p_account and not allocation_paused) then
    update conversation set pending_reason='allocation_paused' where id=c.id and pending_reason is null;
    if found then
      insert into audit(conversation,version,decision,actor) values(c.id,c.version,'allocation_paused',current_user);
    end if;
    return;
  end if;
  select a.position into previous_agency from agency a join lead_routing.cursor r on r.last_agency=a.id
    where r.account=p_account;
  select a.id as agency, p.id as staff into picked
    from campaign_agency allowed join agency a on a.id=allowed.agency
    join eligible_staff p on p.agency=a.id join staff policy on (policy.agency,policy.id)=(p.agency,p.id)
    left join staff prior on (prior.agency,prior.id)=(a.id,a.last_staff)
    where allowed.campaign=c.campaign and allowed.enabled and a.approved and a.receiving
      and a.connection_verified_until>now() and (c.preferred_agency is null or a.id=c.preferred_agency)
      and (policy.working_window is null or policy.working_window @> now())
      and (policy.max_open_inquiries is null or policy.max_open_inquiries>(
        select count(*) from conversation owned where owned.closed_at is null and (owned.agency,owned.staff)=(a.id,p.id)))
    order by coalesce(a.position<=previous_agency,false), a.position,
             coalesce(p.position<=prior.position,false), p.position limit 1 for update of a,policy;
  if found then
    update conversation set agency=picked.agency,staff=picked.staff,pending_reason=null where id=c.id;
    update agency set last_staff=picked.staff where id=picked.agency;
    if c.preferred_agency is null then
      update lead_routing.cursor set last_agency=picked.agency where account=p_account;
    end if;
  else
    reason := case when c.preferred_agency is not null then 'preferred_agency_unavailable_consent_required'
                   else 'no_eligible_campaign_staff' end;
    update conversation set pending_reason=reason where id=c.id and pending_reason is distinct from reason;
    if found then insert into audit(conversation,version,decision,actor) values(c.id,c.version,reason,current_user); end if;
  end if;
end $$;

-- The channel adapter only supplies provider context after the signature and binding checks.
-- Neither a typed agency/lead ID, a phone number, nor the last open chat is an authority.
create or replace function lead_routing.persist_message(
  p_account text,p_event text,p_peer text,p_at timestamptz,p_content jsonb
) returns bigint language plpgsql set search_path=pg_catalog,lead_routing as $$
declare
  existing message%rowtype; old_peer text; cid bigint; quoted bigint; choice intake_choice%rowtype;
  ctx jsonb:=p_content->'routing'; reference text:=ctx->>'replyTo'; source_id text:=coalesce(ctx->>'source','');
  typed_id text; ik text; reason text:='inquiry_context_required'; known boolean:=false;
begin
  if p_account is distinct from '1316430438228100' or coalesce(length(p_event),0) not between 1 and 500
    or nullif(p_peer,'') is null or p_at is null or jsonb_typeof(p_content) is distinct from 'object'
    or jsonb_typeof(p_content->'text') is distinct from 'string' or length(p_content->>'text') not between 1 and 4000
    or octet_length(p_content::text)>16384 then raise exception 'Invalid normalized message'; end if;
  insert into lead_routing.cursor(account) values(p_account) on conflict do nothing;
  perform 1 from lead_routing.cursor where account=p_account for update;
  select c.id,c.peer_key into cid,old_peer from event e join conversation c on c.id=e.conversation
    where e.account=p_account and e.provider_event=p_event;
  if found then
    select * into strict existing from message where account=p_account and provider_event=p_event;
    if old_peer<>p_peer or existing.occurred_at<>p_at or
      (existing.content is distinct from p_content and not
       (not existing.content ? 'routing' and existing.content=p_content-'routing' and
        exists(select from conversation c where c.id=cid and c.kind='legacy')))
      then raise exception 'Conflicting provider event'; end if;
    return cid;
  end if;
  if coalesce(ctx->>'uncertain','false')='false' then
    if p_content->>'type'='text' then
      select * into choice from intake_choice where enabled and ad_id=source_id
        and md5(customer_text)=md5(p_content->>'text') and customer_text=p_content->>'text';
      known:=found;
    end if;
    if known then
      -- A stable campaign/topic/preference identifies the same open inquiry on a retry or follow-up.
      -- An ad click is attribution, not customer consent to open or transfer a lead.
      ik:=encode(sha256(convert_to(jsonb_build_array(choice.campaign,choice.topic,choice.preferred_agency)::text,'UTF8')),'hex');
    end if;
    -- The sender can also explicitly start their text with the Inquiry reference shown in replies.
    -- Never use a free-form occurrence of a number or a typed reference from a different peer.
    if p_content->>'type'='text' then
      typed_id := substring(p_content->>'text' from '^Inquiry #([1-9][0-9]{0,17})(?:[[:space:]]|$)');
    end if;
    if known and choice.consent_only then
      reason:='customer_consent_review_required';
    elsif reference is not null then
      select case when count(*)=1 then min(c.id) end into quoted from conversation c where c.account=p_account and c.peer_key=p_peer
        and c.closed_at is null and c.kind<>'clarification'
        and (exists(select from event e where e.account=p_account and e.provider_event=reference and e.conversation=c.id)
          or exists(select from send_attempt r where r.conversation=c.id and r.provider_id=reference))
        and (not known or (c.preferred_agency is not distinct from choice.preferred_agency and (c.inquiry_key=ik or exists(
          select from inquiry_alias x where (x.account,x.peer_key,x.conversation,x.inquiry_key)=(p_account,p_peer,c.id,ik)))));
      if quoted is not null and (typed_id is null or quoted::text=typed_id) and (source_id='' or known) and (known or p_content->>'text' !~* '(PROBASH LINK|Preferred agency:|পছন্দের এজেন্সি:)') then cid:=quoted; else reason:='unconfirmed_reply_context'; end if;
    elsif typed_id is not null and source_id='' and not known then
      select c.id into cid from conversation c where c.id=typed_id::bigint and c.account=p_account
        and c.peer_key=p_peer and c.kind='inquiry' and c.closed_at is null;
      if cid is null then reason:='unconfirmed_inquiry_reference'; end if;
    elsif known then
      select c.id into cid from conversation c where c.account=p_account and c.peer_key=p_peer and c.kind='inquiry'
        and c.closed_at is null and c.preferred_agency is not distinct from choice.preferred_agency
        and (c.inquiry_key=ik or exists(select from inquiry_alias x
          where (x.account,x.peer_key,x.conversation,x.inquiry_key)=(p_account,p_peer,c.id,ik)));
      if cid is null and exists(select from conversation c where c.account=p_account and c.peer_key=p_peer
          and c.closed_at is null and c.kind='inquiry' and c.topic=choice.topic) then
        reason:='confirm_new_inquiry_or_change_of_preference';
      elsif cid is null then
        insert into conversation(account,peer_key,kind,inquiry_key,campaign,topic,preferred_agency,origin_event)
          values(p_account,p_peer,'inquiry',ik,choice.campaign,choice.topic,choice.preferred_agency,p_event) returning id into cid;
        perform lead_routing.assign_pending(cid,p_account);
      end if;
    elsif source_id<>'' then reason:='unconfirmed_campaign_or_preference';
    end if;
  end if;
  if cid is null then
    insert into conversation(account,peer_key,kind,pending_reason,origin_event)
      values(p_account,p_peer,'clarification',reason,p_event) returning id into cid;
    insert into audit(conversation,version,decision,actor) values(cid,0,reason,current_user);
  end if;
  insert into event(account,provider_event,conversation) values(p_account,p_event,cid);
  insert into message(account,provider_event,occurred_at,content) values(p_account,p_event,p_at,p_content);
  return cid;
end $$;
-- Preserve the existing Master API/table contract. Clarifications have no staff, so the worker cannot claim them.
create or replace view lead_routing.delivery_status as
select c.id,c.agency,c.staff,c.version,count(m.provider_event) as received,
  count(*) filter(where m.status='applied') as applied,count(*) filter(where m.status in ('pending','leased')) as pending,
  count(*) filter(where m.status='failed') as failed,
  case when c.staff is null then coalesce(c.pending_reason,'unassigned')
       when bool_or(m.status='failed') then 'delivery_failed'
       when bool_or(m.status in ('pending','leased')) then 'delivery_pending' else 'assigned' end as state
from conversation c left join event e on e.conversation=c.id left join message m on (m.account,m.provider_event)=(e.account,e.provider_event)
group by c.id;
commit;

begin;

-- Record the business transition after a successful insert/update. A reopened
-- case keeps its earlier completion date; a later note edit supplies no date.
create function lead_routing.phase4_log_completion() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.status='completed' then
    delete from lead_routing.marketplace_followup f
      where (f.conversation,f.agency,f.staff)=(new.conversation,new.agency,new.staff)
        and exists(select from lead_routing.conversation c
          where (c.id,c.version,c.agency,c.staff)=(new.conversation,new.version,new.agency,new.staff));
    if found then
      insert into lead_routing.audit(conversation,version,agency,staff,decision,actor)
        values(new.conversation,new.version,new.agency,new.staff,'followup_cleared',new.changed_by::text);
    end if;
    if tg_op='UPDATE' then
      if old.status='completed' then return new; end if;
    end if;
    insert into lead_routing.audit(conversation,version,agency,staff,decision,actor,created_at)
      values(new.conversation,new.version,new.agency,new.staff,'inquiry_completed',new.changed_by::text,statement_timestamp());
  end if;
  return new;
end $$;
revoke all on function lead_routing.phase4_log_completion() from public,anon,authenticated,service_role;
create trigger phase4_log_completion after insert or update of status
  on lead_routing.marketplace_inquiry_work for each row execute function lead_routing.phase4_log_completion();

-- Both Staff write paths lock the conversation before touching the due date.
-- Guard the canonical date table so the older date-only RPC cannot schedule
-- work on an assignment that Staff already completed.
create function lead_routing.phase4_guard_active_followup() returns trigger
language plpgsql set search_path='' as $$
begin
  if exists (
    select from lead_routing.conversation c join lead_routing.marketplace_inquiry_work w
      on (w.conversation,w.version,w.agency,w.staff)=(c.id,c.version,c.agency,c.staff)
    where (c.id,c.agency,c.staff)=(new.conversation,new.agency,new.staff) and w.status='completed'
  ) then raise exception 'COMPLETED_FOLLOWUP' using errcode='40001'; end if;
  return new;
end $$;
revoke all on function lead_routing.phase4_guard_active_followup() from public,anon,authenticated,service_role;
create trigger phase4_guard_active_followup before insert or update on lead_routing.marketplace_followup
  for each row execute function lead_routing.phase4_guard_active_followup();

-- Retire dates left by earlier Staff completions on the current assignment.
-- The journal records when the date was cleared, without inventing a historic completion time.
with cleared as (
  delete from lead_routing.marketplace_followup f
  using lead_routing.conversation c, lead_routing.marketplace_inquiry_work w
  where (f.conversation,f.agency,f.staff)=(c.id,c.agency,c.staff)
    and (w.conversation,w.version,w.agency,w.staff)=(c.id,c.version,c.agency,c.staff)
    and w.status='completed'
  returning f.conversation,c.version,f.agency,f.staff
)
insert into lead_routing.audit(conversation,version,agency,staff,decision,actor)
  select conversation,version,agency,staff,'followup_cleared','phase4_migration' from cleared;

-- Let a date-filtered inquiry report find that inquiry's messages, rather
-- than reading the payloads of every central conversation for each row.
create index phase4_event_conversation on lead_routing.event(conversation, account, provider_event);
create index phase4_triage_latest on lead_routing.marketplace_triage(conversation, created_at desc, provider_event desc);
create index phase4_completion_journal on lead_routing.audit(conversation, created_at)
  where decision='inquiry_completed';
create index phase4_handover_journal on lead_routing.audit(conversation, created_at)
  where decision='human_assistance_requested';

-- Keep the observed Graph acknowledgement separate from Meta's signed sent
-- event. A reservation, delivery, read or generic "known by" time is never
-- substituted for either clock. All columns remain nullable for older sends.
alter table lead_routing.send_attempt add column graph_accepted_at timestamptz, add column meta_sent_at timestamptz,
  add column had_positive_send boolean not null default false;
alter table lead_routing.marketplace_transport_attempt add column graph_accepted_at timestamptz, add column meta_sent_at timestamptz,
  add column had_positive_send boolean not null default false;

create function lead_routing.phase4_keep_sent_clock() returns trigger
language plpgsql set search_path='' as $$
begin
  -- A historical acknowledged MID with no exact timestamp remains known
  -- after a later failure. A failure-only MID cannot establish this flag.
  if old.provider_id is not null and old.delivery is distinct from 'failed' then
    new.had_positive_send:=true;
  end if;
  if old.delivery='sent' then new.meta_sent_at:=least(new.meta_sent_at,old.receipt_at); end if;
  if new.delivery='sent' then new.meta_sent_at:=least(new.meta_sent_at,new.receipt_at); end if;
  return new;
end $$;
create trigger phase4_keep_native_sent before update of delivery,receipt_at on lead_routing.send_attempt
  for each row execute function lead_routing.phase4_keep_sent_clock();
create trigger phase4_keep_marketplace_sent before update of delivery,receipt_at on lead_routing.marketplace_transport_attempt
  for each row execute function lead_routing.phase4_keep_sent_clock();

-- Match a signed sent event to the exact provider ID and its bound peer. This
-- also retains a late sent event when the monotonic status is already read.
create function lead_routing.phase4_save_sent_clock(p_channel text,p_peer bytea,p_provider text,p_at timestamptz)
returns void language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  update marketplace_transport_attempt a set meta_sent_at=least(a.meta_sent_at,p_at)
  where (a.channel,a.peer_hash,a.provider_id)=(p_channel,p_peer,p_provider)
    and (a.meta_sent_at is null or a.meta_sent_at>p_at);
  if p_channel='whatsapp' then
    update send_attempt a set meta_sent_at=least(a.meta_sent_at,p_at)
    from conversation c join peer_lane l using(account,peer_key)
    where a.conversation=c.id and c.account='1316430438228100' and l.lane='central'
      and sha256(convert_to(l.recipient,'UTF8'))=p_peer and a.provider_id=p_provider
      and (a.meta_sent_at is null or a.meta_sent_at>p_at);
  end if;
end $$;

-- A sent callback may arrive before the Graph response, with no correlation
-- key. The existing finishers delete its pending row only after recording the
-- matching provider ID. Expiry cleanup does not supply evidence.
create function lead_routing.phase4_resolved_sent_clock() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  perform phase4_save_sent_clock(old.channel,old.peer_hash,old.provider,old.first_at);
  return old;
end $$;
create trigger phase4_resolved_sent_clock after delete on lead_routing.marketplace_pending_receipt
  for each row when (old.status='sent' and old.provider<>'' and old.retain_until>now())
  execute function lead_routing.phase4_resolved_sent_clock();

alter function public.app_marketplace_transport_receipt(text,text,text,uuid,text,text,timestamptz) set schema lead_routing;
alter function lead_routing.app_marketplace_transport_receipt(text,text,text,uuid,text,text,timestamptz) rename to phase1_transport_receipt;
create function public.app_marketplace_transport_receipt(p_channel text,p_account text,p_peer text,p_key uuid,p_provider text,p_status text,p_at timestamptz)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare matched boolean;
begin
  matched:=phase1_transport_receipt(p_channel,p_account,p_peer,p_key,p_provider,p_status,p_at);
  if matched and p_status='sent' then
    perform phase4_save_sent_clock(p_channel,sha256(convert_to(p_peer,'UTF8')),p_provider,p_at);
  end if;
  return matched;
end $$;
alter function public.app_routing_reply_receipt(text,text,text,uuid,text,timestamptz) set schema lead_routing;
alter function lead_routing.app_routing_reply_receipt(text,text,text,uuid,text,timestamptz) rename to phase1_routed_receipt;
create function public.app_routing_reply_receipt(p_account text,p_recipient text,p_provider text,p_key uuid,p_status text,p_at timestamptz)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare matched boolean;
begin
  matched:=phase1_routed_receipt(p_account,p_recipient,p_provider,p_key,p_status,p_at);
  if matched and p_status='sent' then
    perform phase4_save_sent_clock('whatsapp',sha256(convert_to(p_recipient,'UTF8')),p_provider,p_at);
  end if;
  return matched;
end $$;

-- Only the provider-facing worker supplies the instant at which it received a
-- successful, recipient-checked Graph response. Reconciliation never calls
-- this wrapper with a guessed acceptance time. Preserve Phase 1 idempotency.
create function public.app_phase4_finish_staff_reply(p_route text,p_key uuid,p_provider text,p_accepted_at timestamptz)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare saved boolean;
begin
  case p_route
    when 'whatsapp' then saved:=public.app_routing_finish_reply(p_key,p_provider);
    when 'messenger' then saved:=public.app_marketplace_page_reply_finish(p_key,p_provider);
    when 'linked_whatsapp' then saved:=public.app_marketplace_contact_reply_finish(p_key,p_provider);
    else raise exception 'Unknown staff reply channel' using errcode='22023';
  end case;
  if saved and p_provider is not null then
    if not isfinite(p_accepted_at) or p_accepted_at>clock_timestamp()+interval '5 minutes' then p_accepted_at:=null; end if;
    if p_route='whatsapp' then
      update send_attempt set had_positive_send=true,
        graph_accepted_at=least(graph_accepted_at,case when p_accepted_at>=started then p_accepted_at end)
      where request_id=p_key and provider_id=p_provider;
    else
      update marketplace_transport_attempt set had_positive_send=true,
        graph_accepted_at=least(graph_accepted_at,case when p_accepted_at>=started_at then p_accepted_at end)
      where id=p_key and provider_id=p_provider and channel=case when p_route='messenger' then 'messenger' else 'whatsapp' end;
    end if;
  end if;
  return saved;
end $$;
revoke all on function lead_routing.phase4_keep_sent_clock(),lead_routing.phase4_resolved_sent_clock(),
   lead_routing.phase4_save_sent_clock(text,bytea,text,timestamptz),
   lead_routing.phase1_transport_receipt(text,text,text,uuid,text,text,timestamptz),
   lead_routing.phase1_routed_receipt(text,text,text,uuid,text,timestamptz),
   public.app_marketplace_transport_receipt(text,text,text,uuid,text,text,timestamptz),
   public.app_routing_reply_receipt(text,text,text,uuid,text,timestamptz),
   public.app_phase4_finish_staff_reply(text,uuid,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_transport_receipt(text,text,text,uuid,text,text,timestamptz),
   public.app_routing_reply_receipt(text,text,text,uuid,text,timestamptz),
   public.app_phase4_finish_staff_reply(text,uuid,text,timestamptz) to service_role;

-- One row per confirmed human reply. not_before and known_by bound historical
-- uncertainty only. Neither bound is displayed or averaged as a reply time.
create view lead_routing.phase4_human_replies with (security_invoker=true) as
select r.conversation, r.agency, r.staff, r.version, r.created_at as replied_at,
       r.created_at as not_before, r.created_at as known_by,true as answers_customer
from lead_routing.marketplace_staff_reply r
join lead_routing.marketplace_inquiry i on i.conversation=r.conversation and i.channel='website'
union all
select c.id,c.agency,c.staff,w.owner_version,
       coalesce(w.meta_sent_at,case when w.delivery='sent' then w.receipt_at end,w.graph_accepted_at),
       w.started,least(w.graph_accepted_at,w.receipt_at),w.delivery is distinct from 'failed'
from lead_routing.send_attempt w join lead_routing.conversation c on (c.id,c.version)=(w.conversation,w.owner_version)
left join lead_routing.marketplace_inquiry i on i.conversation=c.id
where w.state='accepted' and w.provider_id is not null
  and (w.delivery is distinct from 'failed' or w.had_positive_send or w.meta_sent_at is not null)
  and (i.channel='whatsapp' or i.conversation is null)
union all
select r.conversation,r.agency,r.staff,r.version,
       coalesce(t.meta_sent_at,case when t.delivery='sent' then t.receipt_at end,t.graph_accepted_at),
       t.started_at,least(t.known_by,t.graph_accepted_at,t.receipt_at),t.delivery is distinct from 'failed'
from lead_routing.marketplace_staff_reply r
join lead_routing.marketplace_inquiry i on i.conversation=r.conversation and i.channel='messenger'
join lead_routing.marketplace_page_send p on p.request_id=r.request_id
join lead_routing.marketplace_transport_attempt t on t.id=p.request_id and t.channel='messenger'
where t.provider_id is not null
  and (t.delivery is distinct from 'failed' or t.had_positive_send or t.meta_sent_at is not null)
union all
select r.conversation,r.agency,r.staff,r.version,
       coalesce(t.meta_sent_at,case when t.delivery='sent' then t.receipt_at end,t.graph_accepted_at),
       t.started_at,least(t.known_by,t.graph_accepted_at,t.receipt_at),t.delivery is distinct from 'failed'
from lead_routing.marketplace_contact_staff_reply r
join lead_routing.marketplace_transport_attempt t on t.id=r.request_id and t.channel='whatsapp'
where r.state<>'draft' and t.provider_id is not null
  and (t.delivery is distinct from 'failed' or t.had_positive_send or t.meta_sent_at is not null);

-- Retain an inactive owner while they still have assigned work. Directory Staff
-- awaiting a routing mapping can also be shown with their own ID and no load.
create view lead_routing.phase4_staff_roster with (security_invoker=true) as
with members as (
  select d.agency,d.staff from lead_routing.marketplace_directory_staff() d
  union
  select s.agency,s.id from lead_routing.staff s
  where s.staff_role='Staff' and (s.active or exists (select from lead_routing.conversation c
    where (c.agency,c.staff)=(s.agency,s.id) and c.closed_at is null))
)
select m.agency,m.staff,r.config->>'name' as staff_name
from members m left join lead_routing.staff_identity_duty_setup r on (r.agency,r.id)=(m.agency,m.staff);

-- A distinct row represents a business inquiry or an actual inquiry awaiting
-- its initial context. Channel opt-outs, identity holds, subject-selection menus
-- and requests to clarify whether a second inquiry exists are not new leads.
create view lead_routing.phase4_inquiry_facts with (security_invoker=true) as
select c.id, i.created_at, d.assigned_at, inbound.last_customer_at,
       replies.first_staff_reply_at,replies.last_staff_reply_at,replies.has_staff_reply,
       replies.has_staff_reply and replies.first_staff_reply_at is null as first_reply_time_unknown,
       coalesce(human_request.requested_at,
         case when h.state='awaiting_staff' then h.requested_at end,
         case when recent.disposition='handover' then recent.created_at end) as handover_at,
       h.taken_at, case when w.open and w.status<>'completed' then w.followup end as followup_at, c.closed_at,
       completion.times as completion_times,
       coalesce(w.staff_completed,false) as is_completed,
       coalesce(w.staff_completed and completion.times is null,false) as completion_time_missing,
       coalesce(w.open,c.closed_at is null) as is_open, w.status as work_status,
       coalesce(w.open,false) and coalesce(not opted.opted_out,true) as can_await_staff_reply,
       coalesce(taker_name.config->>'name',taker.id) as taken_by_label,
       coalesce(w.channel,i.channel) as channel, i.requested_agency as preferred_agency,
       case when c.kind='clarification' then i.requested_agency else c.preferred_agency end as routing_preference,
       w.agency, w.staff, d.staff_name,
       nullif(concat_ws(' · ',
         case when wa_peer.recipient is not null then 'WhatsApp …'||right(wa_peer.recipient,4) end,
         'Customer '||profile.customer_id::text),'') as customer_label,
       i.country, i.work, i.service, coalesce(d.topic_bn,d.topic) as topic,
       case when c.staff is null and c.closed_at is null then
         coalesce(lead_routing.marketplace_wait_detail(c.id),c.pending_reason) end as wait_reason,
       case when not coalesce(w.open,c.closed_at is null) then null
            when h.state is not null then h.state
            when recent.disposition='handover' and not replies.has_staff_reply then 'awaiting_staff'
            when agent.enabled and recent.state in ('queued','working','sending','accepted','published')
              and recent.disposition<>'handover' and not replies.has_staff_reply then 'ai'
            else 'untracked' end as handover_state,
       staff_wait.since is not null as awaiting_reply, staff_wait.since as reply_wait_since,
       i.conversation is not null and c.staff is null and c.closed_at is null as is_pending,
       i.conversation is not null and not exists(select from lead_routing.marketplace_transfer t
         where t.successor=c.id and t.state='approved') as is_new_inquiry
from lead_routing.conversation c
left join lead_routing.marketplace_inquiry i on c.id=i.conversation
left join lead_routing.marketplace_work_items w on w.id=c.id
join lead_routing.marketplace_assignment_details d on d.id=c.id
left join lead_routing.marketplace_customer_identity profile on (profile.account,profile.peer_key)=(c.account,c.peer_key)
left join lead_routing.peer_lane wa_peer on (wa_peer.account,wa_peer.peer_key)=(c.account,c.peer_key)
  and coalesce(w.channel,i.channel)='whatsapp' and wa_peer.lane='central'
left join lead_routing.marketplace_handover h on h.conversation=c.id
left join lead_routing.staff taker on (taker.agency,taker.auth_user_id)=(c.agency,h.taken_by)
left join lead_routing.staff_identity_duty_setup taker_name on (taker_name.agency,taker_name.id)=(taker.agency,taker.id)
left join lead_routing.marketplace_agent_control agent on agent.singleton
left join lead_routing.marketplace_consent opted on (opted.account,opted.peer_key)=(c.account,c.peer_key)
left join lateral (
  select array_agg(a.created_at order by a.created_at) as times,max(a.created_at) as last_completed_at
  from lead_routing.audit a where a.conversation=c.id and a.decision='inquiry_completed'
    and (a.version,a.agency,a.staff)=(w.version,w.agency,w.staff)
) completion on true
left join lateral (
  select count(*)>0 as has_staff_reply, count(*) filter(where r.answers_customer)>0 as has_customer_answer,
         case when count(*)=count(r.replied_at) or min(r.replied_at) <
           min(r.not_before) filter(where r.replied_at is null)-interval '1 second'
           then min(r.replied_at) end as first_staff_reply_at,
         case when count(*)=count(r.replied_at) or max(r.replied_at)>=
           max(r.known_by) filter(where r.replied_at is null)
           and count(*) filter(where r.replied_at is null and r.known_by is null)=0
           then max(r.replied_at) end as last_staff_reply_at,
         case when count(*) filter(where r.answers_customer and r.replied_at is null and r.known_by is null)=0
           then max(coalesce(r.replied_at,r.known_by)) filter(where r.answers_customer) end as latest_possible_reply
  from lead_routing.phase4_human_replies r
  where (r.conversation,r.agency,r.staff,r.version)=(c.id,c.agency,c.staff,c.version)
) replies on true
left join lateral (
  select max(m.occurred_at) as last_customer_at,
         min(m.occurred_at) filter(where (not replies.has_customer_answer or m.occurred_at>replies.latest_possible_reply)
           and (not coalesce(w.staff_completed,false) or m.occurred_at>completion.last_completed_at)) as unanswered_since
  from lead_routing.event e join lead_routing.message m using(account,provider_event)
  where e.conversation=c.id and coalesce(m.content->>'type','') not in ('reaction','status')
    and coalesce(m.content->>'text','') !~* '^(CONNECT WHATSAPP|PL-(ALLOW|REPLY|MORE|CONNECT)([[:space:]].*)?)$'
    and not exists(select from lead_routing.marketplace_fallback_consent fc
      where (fc.account,fc.provider_event)=(e.account,e.provider_event) and coalesce(m.content->>'text','') in
        ('এই অনুসন্ধান অন্য যোগ্য এজেন্সিকে দেওয়ার অনুমতি দিচ্ছি।','I consent to another eligible agency receiving this inquiry.'))
) inbound on true
left join lateral (
  select t.state,t.disposition,t.created_at from lead_routing.marketplace_triage t
  where t.conversation=c.id and t.state<>'suppressed'
    and not lead_routing.marketplace_contact_command(t.conversation,t.provider_event)
  order by t.created_at desc,t.provider_event desc limit 1
) recent on true
left join lateral (
  select min(a.created_at) as requested_at from lead_routing.audit a
  where a.conversation=c.id and a.decision='human_assistance_requested'
) human_request on true
left join lateral (
  select case
    when w.open and inbound.unanswered_since is not null then greatest(d.assigned_at,inbound.unanswered_since)
    when c.staff is null and (h.state='awaiting_staff' or (h.state is null and recent.disposition='handover'))
      then coalesce(h.requested_at,human_request.requested_at,recent.created_at,inbound.unanswered_since)
  end as since
  where c.closed_at is null and not coalesce(opted.opted_out,false)
) staff_wait on true
where c.account='1316430438228100' and
  (w.id is not null or (i.conversation is not null and
    (c.kind='inquiry' or (c.kind='clarification' and c.pending_reason='inquiry_context_required'))));

revoke all on lead_routing.phase4_human_replies,lead_routing.phase4_staff_roster,
  lead_routing.phase4_inquiry_facts
  from public,anon,authenticated,service_role;
commit;

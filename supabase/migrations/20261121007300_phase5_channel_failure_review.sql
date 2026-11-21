begin;
set local search_path=pg_catalog,lead_routing;

-- Retain the actual transition time for newly uncertain sends. Older rows use
-- the known reservation time. A later receipt independently supplies its clock.
alter table marketplace_page_send add column review_at timestamptz;
alter table marketplace_contact_staff_reply add column review_at timestamptz;
alter table marketplace_triage add column if not exists review_at timestamptz;
alter table send_attempt add column review_at timestamptz;
create function lead_routing.marketplace_note_send_review() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.state='review' and old.state<>'review' then new.review_at:=clock_timestamp(); end if;
 return new;
end $$;
create trigger marketplace_page_review_at before update of state on marketplace_page_send
 for each row execute function marketplace_note_send_review();
create trigger marketplace_linked_review_at before update of state on marketplace_contact_staff_reply
 for each row execute function marketplace_note_send_review();
create trigger marketplace_ai_review_at before update of state on marketplace_triage
 for each row execute function marketplace_note_send_review();
create trigger marketplace_native_review_at before update of state on send_attempt
 for each row execute function marketplace_note_send_review();

create function lead_routing.marketplace_apply_pending_error() returns trigger
language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
 update marketplace_transport_attempt a set provider_error_code=old.provider_error_code
   where (a.channel,a.peer_hash,a.provider_id,a.delivery)=(old.channel,old.peer_hash,old.provider,'failed');
 if old.channel='whatsapp' then
   update send_attempt a set provider_error_code=old.provider_error_code from conversation c join peer_lane l using(account,peer_key)
     where a.conversation=c.id and c.account='1316430438228100' and l.lane='central' and sha256(convert_to(l.recipient,'UTF8'))=old.peer_hash
       and (a.provider_id,a.delivery)=(old.provider,'failed');
 end if;
 return old;
end $$;
create trigger marketplace_resolved_failure_code after delete on marketplace_pending_receipt
 for each row when (old.status='failed' and old.provider_error_code is not null and old.retain_until>now())
 execute function marketplace_apply_pending_error();

-- A peer-bound signed receipt (including a failed delivery) establishes that
-- the provider processed this submission. Keep that separate from delivery.
-- Never manufacture a Graph acceptance timestamp or re-open a send reservation.
create function lead_routing.marketplace_reconcile_send_ledgers() returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
 with evidence as (
   select j.id,t.provider_id from marketplace_triage j join marketplace_transport_attempt t on t.id=j.id
   where j.state in('review','sending') and t.provider_id is not null and t.delivery is not null
    and (j.state='review' or t.started_at<clock_timestamp()-interval '2 minutes')
   order by t.started_at,j.id limit 64 for update of j skip locked
 ) update marketplace_triage j set state='accepted',provider_id=e.provider_id,lease_until=null
   from evidence e where j.id=e.id;
 with evidence as (
   select j.request_id,t.provider_id from marketplace_page_send j join marketplace_transport_attempt t on t.id=j.request_id
   where j.state in('review','sending') and t.channel='messenger' and t.provider_id is not null and t.delivery is not null
    and (j.state='review' or t.started_at<clock_timestamp()-interval '2 minutes')
   order by t.started_at,j.request_id limit 64 for update of j skip locked
 ) update marketplace_page_send j set state='accepted',provider_id=e.provider_id from evidence e where j.request_id=e.request_id;
 with evidence as (
   select j.request_id,t.provider_id from marketplace_contact_staff_reply j join marketplace_transport_attempt t on t.id=j.request_id
   where j.state in('review','sending') and t.channel='whatsapp' and t.provider_id is not null and t.delivery is not null
    and (j.state='review' or t.started_at<clock_timestamp()-interval '2 minutes')
   order by t.started_at,j.request_id limit 64 for update of j skip locked
 ) update marketplace_contact_staff_reply j set state='accepted',provider_id=e.provider_id from evidence e where j.request_id=e.request_id;
end $$;
create function public.app_marketplace_retry_signed_events() returns integer
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare processed integer;
begin
 processed:=marketplace_process_due_events();
 perform marketplace_reconcile_send_ledgers();
 return processed;
end $$;
revoke all on function public.app_marketplace_retry_signed_events() from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_retry_signed_events() to service_role;

-- Topic-selection prompts use the same one-time preparation and final consent gate as other AI replies.
create or replace function public.app_marketplace_agent_decide(p_id uuid,p_lease uuid,p_choice text,p_service text,p_agency text,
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
      return marketplace_prepare_dispatch(p_id,p_lease);
    end if;
    update marketplace_triage set state='suppressed',lease_until=null where id=p_id and state='working' and lease=p_lease;
    return null;
  end if;
  return marketplace_decide_intake(p_id,p_lease,p_choice,p_service,p_agency,p_language,p_country,p_work,p_requested_agency,p_reason);
end $$;

-- Back off pre-dispatch AI work after an abandoned lease. A lease lost after
-- authorization stays with the existing uncertain-send protocol.
alter table marketplace_triage add column if not exists processing_attempts integer not null default 0;
alter table marketplace_triage add column if not exists processing_exhausted boolean not null default false;
create or replace function lead_routing.marketplace_agent_retry_budget() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.processing_attempts>=5 then
   new.state:='review'; new.processing_exhausted:=true; new.review_at:=clock_timestamp();
   new.lease_until:=null;
 else
   new.processing_attempts:=old.processing_attempts+1;
   new.lease_until:=clock_timestamp()+case new.processing_attempts
     when 1 then interval '2 minutes' when 2 then interval '5 minutes'
     when 3 then interval '15 minutes' else interval '1 hour' end;
 end if;
 return new;
end $$;
create or replace trigger marketplace_agent_retry_budget before update of lease on marketplace_triage
 for each row when (new.state='working' and new.lease is distinct from old.lease)
 execute function marketplace_agent_retry_budget();

alter table marketplace_transport_attempt add column dispatch_problem text;
alter table send_attempt add column dispatch_problem text;
create function public.app_marketplace_unsent_problem(p_key uuid,p_code text) returns void
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
 if p_code is null or (p_code not in ('PAGE_UNAVAILABLE','WA_UNAVAILABLE','RECIPIENT_UNVERIFIED',
      'STAFF_DISPATCH_DENIED','SENDER_CONFIGURATION_UNAVAILABLE') and p_code !~ '^META_ERROR_[0-9]{1,10}$') then return; end if;
 update marketplace_transport_attempt set dispatch_problem=p_code
   where id=p_key and provider_id is null and delivery is null;
 update send_attempt set dispatch_problem=p_code
   where request_id=p_key and provider_id is null and delivery is null;
end $$;

-- Check signed but unprocessed channel preferences too. If the intake writes
-- are paused, its saved STOP still fences queued AI dispatch for that recipient.
create index marketplace_signed_preference_peer on marketplace_signed_event
 (channel,(coalesce(args->>'p_peer',args->>'p_recipient'))) where kind='message' and result is null;
alter function public.app_marketplace_agent_authorize_dispatch(uuid,uuid,text,text) set schema lead_routing;
alter function lead_routing.app_marketplace_agent_authorize_dispatch(uuid,uuid,text,text) rename to marketplace_authorize_prepared_dispatch;
create function public.app_marketplace_agent_authorize_dispatch(p_id uuid,p_lease uuid,p_channel text,p_recipient text)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare preference record; target record;
begin
 select c.account,c.peer_key into target from marketplace_triage j join conversation c on c.id=j.conversation where j.id=p_id and j.lease=p_lease;
 if not found then return false; end if;
 perform from lead_routing.cursor where account=target.account for update;
 perform pg_advisory_xact_lock_shared(phase5_contact_lock_key(target.account,target.peer_key));
 select phase5_contact_command(e.args->'p_content'->>'text') as stop,(e.args->>'p_at')::timestamptz as event_at
 into preference from marketplace_signed_event e where e.kind='message' and e.result is null
   and e.conflict_at is null and e.channel=p_channel and coalesce(e.args->>'p_peer',e.args->>'p_recipient')=p_recipient
   and e.args->'p_content'->>'type'='text' and phase5_contact_command(e.args->'p_content'->>'text') is not null
 order by (e.args->>'p_at')::timestamptz desc,phase5_contact_command(e.args->'p_content'->>'text') desc limit 1;
 if preference.stop is true and not exists(select from marketplace_triage j join conversation c on c.id=j.conversation
    join marketplace_consent x using(account,peer_key)
    where j.id=p_id and not x.opted_out and x.occurred_at>preference.event_at) then
   update marketplace_triage set state='suppressed',lease_until=null where id=p_id and lease=p_lease
     and state='sending' and dispatch_authorized_at is null;
   return false;
 end if;
 return marketplace_authorize_prepared_dispatch(p_id,p_lease,p_channel,p_recipient);
end $$;
revoke all on function marketplace_agent_retry_budget(),marketplace_authorize_prepared_dispatch(uuid,uuid,text,text),
 public.app_marketplace_agent_authorize_dispatch(uuid,uuid,text,text),public.app_marketplace_unsent_problem(uuid,text)
 from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_agent_authorize_dispatch(uuid,uuid,text,text),public.app_marketplace_unsent_problem(uuid,text) to service_role;

-- A stable alert key per event/reservation lets dashboard refreshes reuse the
-- issue. Terminal send failures clear from the queue on stronger receipt evidence.
create view lead_routing.marketplace_channel_failures with (security_invoker=true) as
with outbound as (
 select 'whatsapp'::text channel,md5('native:'||r.request_id::text)::uuid as request_id,r.conversation,r.state,r.provider_id,r.delivery,r.started,r.review_at,r.receipt_at,r.provider_error_code,r.dispatch_problem
 from send_attempt r join conversation c on c.id=r.conversation join peer_lane l using(account,peer_key)
 where c.account='1316430438228100' and l.lane='central'
 union all
 select t.channel,md5('transport:'||t.id::text)::uuid,x.conversation,x.state,t.provider_id,t.delivery,t.started_at,x.review_at,t.receipt_at,t.provider_error_code,t.dispatch_problem
 from marketplace_transport_attempt t join lateral (
   select j.conversation,j.state,j.review_at from marketplace_triage j where j.id=t.id
   union all select r.conversation,s.state,s.review_at from marketplace_page_send s join marketplace_staff_reply r using(request_id)
     where s.request_id=t.id and t.channel='messenger'
   union all select r.conversation,r.state,r.review_at from marketplace_contact_staff_reply r where r.request_id=t.id and r.state<>'draft' and t.channel='whatsapp'
 ) x on true
)
select 'event:'||encode(e.event_key,'hex') issue_key,e.channel,null::text conversation,
 case when e.conflict_at is not null then 'incoming_conflict' else 'incoming_processing_failed' end reason,
 coalesce(e.conflict_at,e.failed_at) occurred_at,e.total_attempts attempts,null::text receipt_status,
 case when e.conflict_at is null then e.diagnostic end diagnostic_code
from marketplace_signed_event e where e.failed_at is not null or e.conflict_at is not null
union all
select 'send:'||o.request_id,o.channel,o.conversation::text,
 case when o.delivery='failed' then 'provider_failed' when o.dispatch_problem like 'META\_ERROR\_%' then 'provider_rejected' when o.dispatch_problem is not null then 'dispatch_unavailable' else 'acceptance_unknown' end,
 case when o.delivery='failed' then coalesce(o.receipt_at,o.started)
      when o.state='sending' and o.dispatch_problem is null then o.started+interval '2 minutes' else coalesce(o.review_at,o.started) end,
 1,o.delivery,case when o.delivery='failed' then o.provider_error_code else o.dispatch_problem end
from outbound o where o.delivery='failed' or (o.delivery is null and o.provider_id is null and
 (o.dispatch_problem is not null or o.state='review' or (o.state='sending' and o.started<=clock_timestamp()-interval '2 minutes')))
union all
select 'agent:'||j.id,i.channel,j.conversation::text,'assistant_processing_failed',j.review_at,j.processing_attempts,null::text,'PROCESSING_LEASE_EXHAUSTED'
 from marketplace_triage j join marketplace_inquiry i on i.conversation=j.conversation
 where j.processing_exhausted and j.state='review';

create function public.app_master_marketplace_channel_failures(p_org uuid,p_before_time timestamptz default null,p_before_key text default null)
returns table(issue_key text,channel text,conversation text,reason text,occurred_at timestamptz,attempts integer,receipt_status text,diagnostic_code text)
language plpgsql stable security definer set search_path='' as $$
begin
 perform lead_routing.require_marketplace_master(p_org);
 if (p_before_time is null)<>(p_before_key is null) or p_before_key !~ '^(event:[a-f0-9]{64}|(agent|send):[a-f0-9-]{36})$' then
   raise exception 'Invalid review cursor' using errcode='22023';
 end if;
 return query select f.issue_key,f.channel,f.conversation,f.reason,f.occurred_at,f.attempts,f.receipt_status,f.diagnostic_code
   from lead_routing.marketplace_channel_failures f
   where p_before_time is null or (f.occurred_at,f.issue_key)<(p_before_time,p_before_key)
   order by f.occurred_at desc,f.issue_key desc limit 50;
end $$;

create function public.app_master_marketplace_retry_event(p_org uuid,p_issue_key text) returns boolean
language plpgsql security definer set search_path='' as $$
declare item lead_routing.marketplace_signed_event%rowtype;
begin
 perform lead_routing.require_marketplace_master(p_org);
 perform lead_routing.require_marketplace_writes();
 if p_issue_key is null or p_issue_key !~ '^event:[a-f0-9]{64}$' then return false; end if;
 select * into item from lead_routing.marketplace_signed_event where event_key=decode(substr(p_issue_key,7),'hex') for update;
 if not found or item.conflict_at is not null or item.result is not null or item.diagnostic='WA_CONTEXT_CHANGED' then return false; end if;
 if item.channel='messenger' and (item.diagnostic='PAGE_ENROLLMENT_CHANGED' or not lead_routing.marketplace_page_event_current(
     (item.args->>'p_at')::timestamptz,item.received_at)) then return false; end if;
 if item.failed_at is null then return true; end if;
 update lead_routing.marketplace_signed_event set attempts=0,failed_at=null,next_at=clock_timestamp()
   where event_key=item.event_key;
 return true;
end $$;
revoke all on marketplace_channel_failures from public,anon,authenticated,service_role;
revoke all on function marketplace_note_send_review(),marketplace_apply_pending_error(),marketplace_reconcile_send_ledgers(),
 public.app_master_marketplace_channel_failures(uuid,timestamptz,text),public.app_master_marketplace_retry_event(uuid,text)
 from public,anon,authenticated,service_role;
grant execute on function public.app_master_marketplace_channel_failures(uuid,timestamptz,text),public.app_master_marketplace_retry_event(uuid,text) to authenticated;
commit;

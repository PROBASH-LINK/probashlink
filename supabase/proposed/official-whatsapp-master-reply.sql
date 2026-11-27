-- Local review candidate; requires explicit hosted SQL deployment approval.
-- Reuses the official sender queue, audit trigger, window and Meta dispatch unchanged.
-- No Staff permission, existing queue item, organization setting or receiver is changed.
begin;
do $guard$
begin
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.official_meta_claim_reply()'))
   is distinct from '6f68a17d0b86878da402a6a28a26e872' then
  raise exception 'MASTER_REPLY_CLAIM_BASELINE_CHANGED';
 end if;
end $guard$;

-- Provenance only, not another queue. One approved clarification per thread.
create table lead_routing.official_meta_master_reply (
 request_id uuid primary key references lead_routing.official_meta_reply(request_id),
 organization_id uuid not null references public.app_organizations(id),
 subject uuid not null, session_id uuid not null,
 thread uuid not null references lead_routing.official_meta_thread(id),
 purpose text not null check(purpose='country_job_clarification'),
 created_at timestamptz not null default clock_timestamp(),
 unique(thread,purpose)
);
alter table lead_routing.official_meta_master_reply enable row level security;
revoke all on lead_routing.official_meta_master_reply from public,anon,authenticated,service_role;

-- Called only by trusted queue/claim routines. Re-evaluate the original user/session,
-- not the worker JWT. A new assignment, logout, revoked Master or closed window fails closed.
create function lead_routing.official_meta_master_reply_authorized(p_key uuid) returns boolean
language sql volatile set search_path='' as $$
 select exists(
  select 1 from lead_routing.official_meta_master_reply a
  join lead_routing.official_meta_reply r on r.request_id=a.request_id and r.subject=a.subject and r.thread=a.thread
  join lead_routing.official_meta_thread t on t.id=r.thread
  join lead_routing.conversation c on c.id=t.inquiry and c.version=r.ownership_version
  join auth.sessions s on s.id=a.session_id and s.user_id=a.subject
  join auth.users u on u.id=a.subject
  join public.app_organizations o on o.id=a.organization_id and o.active
  where a.request_id=p_key and a.purpose='country_job_clarification'
   and t.channel='whatsapp' and t.account='1495328603655136'
   and c.closed_at is null and c.kind='clarification' and c.pending_reason='inquiry_context_required'
   and c.agency is null and c.staff is null and r.kind='text' and r.catalog_id is null
   and (s.not_after is null or s.not_after>clock_timestamp())
   and app_private.employee_session_ready(a.subject,a.session_id) is true
   and u.confirmed_at is not null and u.is_anonymous is not true and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=clock_timestamp())
   and app_private.master_identity(a.subject,a.organization_id) is true
   and exists(select 1 from lead_routing.master_read_control m where m.organization_id=a.organization_id)
   and exists(select 1 from lead_routing.official_meta_event e where e.thread=t.id and e.kind='message'
    and (e.channel,e.account,e.peer)=(t.channel,t.account,t.peer)
    and e.payload->>'from'=t.peer and e.payload->>'id'=e.event_key)
   and lead_routing.official_meta_reply_window(t.id)
 );
$$;
revoke all on function lead_routing.official_meta_master_reply_authorized(uuid) from public,anon,authenticated,service_role;

create function public.app_master_official_whatsapp_reply(p_org uuid,p_inquiry bigint,p_thread uuid,p_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 target lead_routing.conversation%rowtype; transport lead_routing.official_meta_thread%rowtype;
 existing lead_routing.official_meta_reply%rowtype; session_ref uuid;
 approved_body constant text:='আসসালামু আলাইকুম। PROBASH LINK-এ যোগাযোগ করার জন্য ধন্যবাদ। আপনি কোন দেশে যেতে চান এবং কোন ধরনের চাকরি করতে আগ্রহী? অনুগ্রহ করে দেশ ও পছন্দের কাজের নাম লিখে জানান।';
begin
 if auth.uid() is null or p_org is null or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2')
  or app_private.session_is_active() is not true or app_private.master_identity(auth.uid(),p_org) is not true
  or not exists(select 1 from lead_routing.master_read_control where organization_id=p_org)
 then raise exception 'MASTER_REPLY_DENIED' using errcode='42501'; end if;
 if p_inquiry is null or p_inquiry<1 or p_thread is null or p_key is null
  or coalesce(auth.jwt()->>'session_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
 then raise exception 'INVALID_MASTER_REPLY' using errcode='22023'; end if;
 session_ref:=(auth.jwt()->>'session_id')::uuid;
 perform lead_routing.require_marketplace_writes();
 select * into transport from lead_routing.official_meta_thread where id=p_thread and inquiry=p_inquiry
  and channel='whatsapp' and account='1495328603655136';
 if not found then raise exception 'MASTER_REPLY_THREAD_MISMATCH' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(transport.account||':'||transport.peer,73));
 select * into target from lead_routing.conversation where id=p_inquiry for share;
 if not found or target.closed_at is not null or target.kind<>'clarification'
  or target.pending_reason is distinct from 'inquiry_context_required' or target.agency is not null or target.staff is not null
 then raise exception 'MASTER_REPLY_STATE_CHANGED' using errcode='55000'; end if;
 -- Durable receiver identity, not a caller-provided recipient.
 if not exists(select 1 from lead_routing.official_meta_event e where e.thread=transport.id and e.kind='message'
  and (e.channel,e.account,e.peer)=(transport.channel,transport.account,transport.peer)
  and e.payload->>'from'=transport.peer and e.payload->>'id'=e.event_key)
 then raise exception 'MASTER_REPLY_IDENTITY_REQUIRED' using errcode='42501'; end if;
 select * into existing from lead_routing.official_meta_reply where request_id=p_key;
 if found then
  if existing.thread<>p_thread or existing.subject<>auth.uid() or existing.body<>approved_body
   or not exists(select 1 from lead_routing.official_meta_master_reply a where a.request_id=p_key
    and a.organization_id=p_org and a.subject=auth.uid() and a.thread=p_thread and a.session_id=session_ref)
  then raise exception 'MASTER_REPLY_REQUEST_CONFLICT' using errcode='23505'; end if;
  -- Replay returns the existing attempt; never requeue accepted/uncertain/failed sends.
  return jsonb_build_object('requestId',p_key::text,'inquiry',p_inquiry::text,'thread',p_thread::text,
   'state',existing.status,'providerId',existing.provider_id);
 end if;
 if exists(select 1 from lead_routing.official_meta_master_reply where thread=p_thread and purpose='country_job_clarification')
 then raise exception 'MASTER_REPLY_ALREADY_EXISTS' using errcode='23505'; end if;
 if not lead_routing.official_meta_reply_window(p_thread)
 then raise exception 'REPLY_WINDOW_CLOSED' using errcode='22023'; end if;
 insert into lead_routing.official_meta_reply(request_id,thread,subject,ownership_version,body)
  values(p_key,p_thread,auth.uid(),target.version,approved_body);
 insert into lead_routing.official_meta_master_reply(request_id,organization_id,subject,session_id,thread,purpose)
  values(p_key,p_org,auth.uid(),session_ref,p_thread,'country_job_clarification');
 if not lead_routing.official_meta_master_reply_authorized(p_key)
 then raise exception 'MASTER_REPLY_DENIED' using errcode='42501'; end if;
 return jsonb_build_object('requestId',p_key::text,'inquiry',p_inquiry::text,'thread',p_thread::text,'state','queued','providerId',null);
end $$;
revoke all on function public.app_master_official_whatsapp_reply(uuid,bigint,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_master_official_whatsapp_reply(uuid,bigint,uuid,uuid) to authenticated;

-- Preserve the reviewed Staff/media claim body exactly except this provenance branch.
-- Existing worker token, Meta sender, catalog checks and receipt reconciliation remain unchanged.
do $patch$
declare signature regprocedure:=to_regprocedure('public.official_meta_claim_reply()');
 old text:=$old$if not exists(select from lead_routing.owner_scope(target.inquiry,job.subject) o
    where o.owner_version=job.ownership_version
      and lead_routing.marketplace_member_role(o.agency_id,o.staff_id,job.subject)='staff')$old$;
 replacement text:=$new$if (case when exists(select 1 from lead_routing.official_meta_master_reply a where a.request_id=job.request_id)
    then not lead_routing.official_meta_master_reply_authorized(job.request_id)
    else not exists(select from lead_routing.owner_scope(target.inquiry,job.subject) o
    where o.owner_version=job.ownership_version
      and lead_routing.marketplace_member_role(o.agency_id,o.staff_id,job.subject)='staff') end)$new$;
 definition text:=pg_get_functiondef(signature);
begin
 if position(old in definition)=0 then raise exception 'MASTER_REPLY_CLAIM_PATCH_MISMATCH'; end if;
 execute replace(definition,old,replacement);
end $patch$;
commit;
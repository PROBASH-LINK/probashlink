-- Official WhatsApp and website Staff workflow. Keep business history in the existing audit journal.
begin;
set local lock_timeout='3s';
do $$ begin
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.app_official_whatsapp_take_over(text,bigint)'))
    is distinct from 'a96cd44f6371bd3dddd9e772c183815c' then raise exception 'Unexpected WhatsApp takeover revision'; end if;
end $$;

-- The count distinguishes distinct same-second Meta events from a provider redelivery.
alter table lead_routing.audit add column if not exists communication_event_count bigint;

create function lead_routing.marketplace_communication_facts(p_id bigint)
returns table(state text,channel text,agency text,staff text,version bigint,requested_at timestamptz,
 accepted_at timestamptz,resolved_at timestamptz,country text,work text,preference text,
 disposition text,event_revision text)
language sql stable set search_path=pg_catalog,lead_routing as $$
 select case when c.closed_at is not null or (action.resolved is not null and
               coalesce(incoming.occurred_at,'-infinity'::timestamptz)<=action.resolved and not (
                 coalesce(incoming.occurred_at,'-infinity'::timestamptz)>=date_trunc('second',action.resolved)
                 and incoming.total>action.event_count)) then 'resolved'
             when acceptance.since is not null then 'staff_active'
             when requested.since is not null or old_owner.held then
                case when c.staff is null then 'handover_requested' else 'waiting_for_staff' end
             else 'ai_active' end,
   i.channel,c.agency,c.staff,c.version,requested.since,acceptance.since,
   coalesce(c.closed_at,action.resolved),i.country,i.work,i.requested_agency,latest.disposition,
   encode(sha256(convert_to(jsonb_build_array(c.version,incoming.provider_event,incoming.occurred_at,incoming.total,action.resolved)::text,'UTF8')),'hex')
 from conversation c join marketplace_inquiry i on i.conversation=c.id
 left join official_whatsapp_takeover t on i.channel='whatsapp' and t.conversation=c.id
 left join lateral (select min(a.created_at) filter(where a.decision='website_staff_takeover') taken,
       max(a.created_at) filter(where a.decision='communication_resolved') resolved,
       (array_agg(a.communication_event_count order by a.created_at desc,a.id desc) filter(where a.decision='communication_resolved'))[1] event_count
   from audit a where a.conversation=c.id and (a.version,a.agency,a.staff)=(c.version,c.agency,c.staff)) action on true
 left join lateral (select min(r.created_at) first_reply from marketplace_staff_reply r where i.channel='website'
       and (r.conversation,r.version,r.agency,r.staff)=(c.id,c.version,c.agency,c.staff)) replied on true
 cross join lateral (select case when i.channel='whatsapp' and (t.owner_version,t.agency,t.staff)=(c.version,c.agency,c.staff)
       then t.taken_at when i.channel='website' then least(action.taken,replied.first_reply) end since) acceptance
 cross join lateral (select t.conversation is not null or exists(select from audit a where a.conversation=c.id
       and a.decision='website_staff_takeover') or exists(select from marketplace_staff_reply r where i.channel='website'
       and r.conversation=c.id) held) old_owner
 left join lateral (select min(q.created_at) since from marketplace_triage q where q.conversation=c.id
       and q.disposition='handover') requested on true
 left join lateral (select q.disposition from marketplace_triage q where q.conversation=c.id
       order by q.created_at desc,q.id desc limit 1) latest on true
 left join lateral (select m.provider_event,m.occurred_at,count(*) over(partition by date_trunc('second',m.occurred_at)) total from event e join message m using(account,provider_event)
       where e.conversation=c.id and m.content->>'type' not in ('reaction','status')
       order by m.occurred_at desc,m.provider_event desc limit 1) incoming on true
 where c.id=p_id and c.account='1316430438228100' and i.channel in ('website','whatsapp')
$$;

create function lead_routing.marketplace_communication_state(p_id bigint) returns text
language sql stable set search_path='' as $$
 select state from lead_routing.marketplace_communication_facts(p_id)
$$;

create function public.app_marketplace_communication_detail(p_agency text,p_id bigint) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,lead_routing as $$
declare detail record;
begin
 if auth.uid() is null or (not coalesce(agency_inbox_supervisor(p_agency),false) and not exists(
    select from public.app_marketplace_staff_scope(p_agency,p_id,null) s where s.id=p_id::text))
 then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
 select * into detail from marketplace_communication_facts(p_id) where agency=p_agency;
 if not found then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
 return to_jsonb(detail) || jsonb_build_object('version',detail.version::text);
end $$;

-- A website answer is published atomically by updating its triage row. Serialize that last write with
-- takeover. NOWAIT makes a competing worker retry instead of reversing the conversation/job lock order.
create function lead_routing.marketplace_web_staff_guard() returns trigger
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
 if not exists(select from marketplace_inquiry i where i.conversation=new.conversation and i.channel='website')
 then return new; end if;
 perform from conversation where id=new.conversation for share nowait;
 if exists(select from audit where conversation=new.conversation and decision='website_staff_takeover') or
    exists(select from marketplace_staff_reply where conversation=new.conversation) then
     new.state:='suppressed';new.lease:=null;new.lease_until:=null;
 end if;
 return new;
end $$;
create trigger marketplace_web_staff_guard before insert or update of state on lead_routing.marketplace_triage
 for each row when (new.state in ('queued','working','published')) execute function lead_routing.marketplace_web_staff_guard();

create function public.app_marketplace_communication_action(p_agency text,p_id bigint,p_version bigint,p_revision text,p_action text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare owner record; detail record; resolved_time timestamptz;
begin
 perform require_marketplace_writes();
 if auth.uid() is null or not exists(select from public.app_marketplace_staff_scope(p_agency,p_id,null) s where s.id=p_id::text)
 then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501'; end if;
 select c.agency,c.staff,c.version into owner from conversation c
   where c.id=p_id and c.account='1316430438228100' and c.agency=p_agency and c.closed_at is null for update;
 if not found or not exists(select from public.app_marketplace_staff_scope(p_agency,p_id,null) s
    where(s.id,s.agency,s.staff,s.version)=(p_id::text,owner.agency,owner.staff,owner.version::text))
 then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501'; end if;
 select * into detail from marketplace_communication_facts(p_id);
 if not found or p_version is distinct from owner.version or p_revision is distinct from detail.event_revision
 then raise exception 'INQUIRY_CHANGED' using errcode='40001'; end if;
 if p_action='accept_website' and detail.channel='website' and detail.state<>'resolved' then
   if not exists(select from audit where conversation=p_id and version=p_version and decision='website_staff_takeover') then
     insert into audit(conversation,version,agency,staff,decision,actor) values
       (p_id,p_version,p_agency,owner.staff,'website_staff_takeover',auth.uid()::text);
   end if;
   update marketplace_triage set state='suppressed',lease=null,lease_until=null where conversation=p_id and state in('queued','working');
 elsif p_action='resolve' and detail.state='staff_active' then
   resolved_time:=clock_timestamp();
   insert into audit(conversation,version,agency,staff,decision,actor,created_at,communication_event_count)
      select p_id,p_version,p_agency,owner.staff,'communication_resolved',auth.uid()::text,resolved_time,count(*) filter(where date_trunc('second',m.occurred_at)=date_trunc('second',resolved_time))
      from event e join message m using(account,provider_event) where e.conversation=p_id and m.content->>'type' not in ('reaction','status');
 else raise exception 'WORKFLOW_TRANSITION_UNAVAILABLE' using errcode='55000'; end if;
 return public.app_marketplace_communication_detail(p_agency,p_id);
end $$;

revoke all on function lead_routing.marketplace_communication_facts(bigint),lead_routing.marketplace_communication_state(bigint),
 lead_routing.marketplace_web_staff_guard(),public.app_marketplace_communication_detail(text,bigint),
 public.app_marketplace_communication_action(text,bigint,bigint,text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_communication_detail(text,bigint),
 public.app_marketplace_communication_action(text,bigint,bigint,text,text) to authenticated;
commit;

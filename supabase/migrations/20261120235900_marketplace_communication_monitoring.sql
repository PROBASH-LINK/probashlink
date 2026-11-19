-- Central communication: verified staff, tenant supervisors and Master use separate capabilities.
begin;
create table lead_routing.distribution_rule_audit (
  id bigint generated always as identity primary key,
  agency text not null references lead_routing.agency,
  staff text,
  enabled boolean not null,
  actor uuid not null,
  changed_at timestamptz not null default now()
);
alter table lead_routing.distribution_rule_audit enable row level security;
revoke all on lead_routing.distribution_rule_audit from public,anon,authenticated,service_role;

create function public.app_master_distribution_rule(p_org uuid,p_agency text,p_staff text,p_expected boolean,p_enabled boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare previous boolean;
begin
 perform lead_routing.require_marketplace_master(p_org);
 perform lead_routing.require_marketplace_writes();
 if p_expected is null or p_enabled is null then raise exception 'INVALID_RULE' using errcode='22023'; end if;
 if p_staff is null then
   select receiving into strict previous from lead_routing.agency where id=p_agency for update;
 else
   select available into strict previous from lead_routing.staff where (agency,id)=(p_agency,p_staff) for update;
 end if;
 if previous=p_enabled then return previous; end if;
 if previous<>p_expected then raise exception 'STALE_RULE' using errcode='40001'; end if;
 if p_staff is null then
   update lead_routing.agency set receiving=p_enabled where id=p_agency;
 else
   update lead_routing.staff set available=p_enabled where (agency,id)=(p_agency,p_staff);
 end if;
 insert into lead_routing.distribution_rule_audit(agency,staff,enabled,actor) values(p_agency,p_staff,p_enabled,auth.uid());
 return p_enabled;
exception when no_data_found then raise exception 'UNKNOWN_RULE' using errcode='22023';
end $$;

create view lead_routing.communication_replies with (security_invoker=true) as
  select r.conversation,'reply:'||r.request_id as provider_event,r.created_at as occurred_at,r.body,
    case when i.channel='website' or wa.state='accepted' or fb.state='accepted' then 'staff_reply'
         else 'staff_draft' end as kind,r.agency
  from lead_routing.marketplace_staff_reply r
  left join lead_routing.marketplace_inquiry i using(conversation)
  left join lead_routing.send_attempt wa using(request_id)
  left join lead_routing.marketplace_page_send fb using(request_id)
  union all
  select r.conversation,'linked:'||r.request_id,r.created_at,r.body,
    case when r.state='accepted' then 'linked_whatsapp_reply' else 'linked_whatsapp_draft' end,r.agency
  from lead_routing.marketplace_contact_staff_reply r;
revoke all on lead_routing.communication_replies from public,anon,authenticated,service_role;
create view lead_routing.communication_history with (security_invoker=true) as
  select e.conversation,m.provider_event,m.occurred_at,m.content->>'text' as body,m.content->>'type' as kind,null::text agency
  from lead_routing.event e join lead_routing.message m using(account,provider_event)
  union all select r.conversation,r.provider_event,r.occurred_at,r.body,r.kind,r.agency from lead_routing.communication_replies r
  union all select t.conversation,'assistant:'||t.id,t.created_at,t.reply,'assistant',null from lead_routing.marketplace_triage t
    where t.state in ('published','accepted');
revoke all on lead_routing.communication_history from public,anon,authenticated,service_role;

create or replace function public.app_marketplace_staff_messages(p_agency text,p_id bigint,p_before_time timestamptz default null,p_before_event text default null)
returns table(provider_event text,occurred_at timestamptz,body text,kind text)
language sql stable security definer set search_path='' as $$
  select h.provider_event,h.occurred_at,h.body,h.kind
  from public.app_marketplace_staff_scope(p_agency,p_id,null) owned
  join lead_routing.communication_history h on h.conversation=owned.id::bigint and h.conversation=p_id
  where (h.agency is null or h.agency=p_agency) and
    (p_before_time is null or (h.occurred_at,h.provider_event)<(p_before_time,p_before_event))
  order by h.occurred_at desc,h.provider_event desc limit 50
$$;

create table lead_routing.marketplace_followup (
  conversation bigint primary key references lead_routing.conversation,
  agency text not null, staff text not null, due_at timestamptz not null,
  subject uuid not null, changed_at timestamptz not null default now(),
  foreign key (agency,staff) references lead_routing.staff(agency,id)
);
alter table lead_routing.marketplace_followup enable row level security;
revoke all on lead_routing.marketplace_followup from public,anon,authenticated,service_role;

create function public.app_marketplace_inquiry_activity(p_agency text,p_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare owner_id text;
begin
 select staff into strict owner_id from public.app_marketplace_staff_scope(p_agency,p_id,null) where id=p_id::text;
 return jsonb_build_object(
   'followup',(select due_at from lead_routing.marketplace_followup where (conversation,agency,staff)=(p_id,p_agency,owner_id)),
   'history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.id::bigint desc),'[]'::jsonb) from
     (select a.id::text id,a.decision,a.created_at,a.staff from lead_routing.audit a
       where a.conversation=p_id and a.agency=p_agency and a.staff=owner_id order by a.id desc limit 25) h));
exception when no_data_found then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501';
end $$;
create function public.app_marketplace_set_followup(p_agency text,p_id bigint,p_expected timestamptz,p_due timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare owner_id text; previous timestamptz; ver bigint;
begin
 perform lead_routing.require_marketplace_writes();
 perform from lead_routing.conversation c where c.id=p_id for update;
 select staff,version::bigint into strict owner_id,ver from public.app_marketplace_staff_scope(p_agency,p_id,null) where id=p_id::text;
 select due_at into previous from lead_routing.marketplace_followup where (conversation,agency,staff)=(p_id,p_agency,owner_id);
 if previous is not distinct from p_due then return jsonb_build_object('followup',previous); end if;
 if previous is distinct from p_expected then raise exception 'STALE_FOLLOWUP' using errcode='40001'; end if;
 if p_due is null then delete from lead_routing.marketplace_followup where conversation=p_id;
 else
   if p_due<=now() or p_due>now()+interval '2 years' then raise exception 'INVALID_FOLLOWUP_DATE' using errcode='22023'; end if;
   insert into lead_routing.marketplace_followup(conversation,agency,staff,due_at,subject) values(p_id,p_agency,owner_id,p_due,auth.uid())
   on conflict(conversation) do update set agency=excluded.agency,staff=excluded.staff,due_at=excluded.due_at,subject=excluded.subject,changed_at=now();
 end if;
 insert into lead_routing.audit(conversation,version,agency,staff,decision,actor)
   values(p_id,ver,p_agency,owner_id,case when p_due is null then 'followup_cleared' else 'followup_scheduled' end,auth.uid()::text);
 return jsonb_build_object('followup',p_due);
exception when no_data_found then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501';
end $$;
revoke all on function public.app_marketplace_inquiry_activity(text,bigint),
 public.app_marketplace_set_followup(text,bigint,timestamptz,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_inquiry_activity(text,bigint),
 public.app_marketplace_set_followup(text,bigint,timestamptz,timestamptz) to authenticated;

create function public.app_master_communication(p_org uuid,p_agency text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform lead_routing.require_marketplace_master(p_org);
 if p_agency is not null and not exists(select from lead_routing.agency where id=p_agency) then
   raise exception 'UNKNOWN_AGENCY' using errcode='22023';
 end if;
 with inquiries as materialized (
   select c.id,c.agency,c.staff,c.kind,c.closed_at,i.channel
   from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation=c.id
   where p_agency is null or c.agency=p_agency
 ), last_reply as (
   select r.conversation,max(r.occurred_at) at from lead_routing.communication_replies r
   join inquiries i on i.id=r.conversation where r.kind in ('staff_reply','linked_whatsapp_reply') group by r.conversation
 ), inbound as (
   select i.id,max(m.occurred_at) at from inquiries i join lead_routing.event e on e.conversation=i.id
   join lead_routing.message m using(account,provider_event) group by i.id
 ), triage as (
   select distinct on(t.conversation) t.conversation,t.disposition,t.state
   from lead_routing.marketplace_triage t join inquiries i on i.id=t.conversation
   order by t.conversation,t.created_at desc,t.provider_event desc
 ), stats as (
   select i.*,m.at inbound,r.at reply,t.disposition,t.state from inquiries i left join inbound m using(id)
   left join last_reply r on r.conversation=i.id left join triage t on t.conversation=i.id
 ), roster as (
   select a.id,s.id staff,s.available,count(x.id) assigned,
     count(x.id) filter(where x.closed_at is null and (x.reply is null or x.reply<x.inbound)) awaiting
   from lead_routing.agency a join lead_routing.staff s on s.agency=a.id left join stats x on (x.agency,x.staff)=(a.id,s.id)
   where p_agency is null or a.id=p_agency group by a.id,s.id,s.available
 )
 select jsonb_build_object(
   'totals',(select jsonb_build_object('inquiries',count(*),'leads',count(*) filter(where kind='inquiry'),
     'active',count(*) filter(where closed_at is null),'unassigned',count(*) filter(where staff is null and closed_at is null),
     'aiPublished',count(*) filter(where state in ('published','accepted')),
     'handover',count(*) filter(where disposition='handover' and closed_at is null and (reply is null or reply<inbound))) from stats),
   'agencies',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',coalesce(p.display_name,a.id),
     'receiving',a.receiving,'approved',a.approved,'verified',coalesce(a.connection_verified_until>now(),false),
     'assigned',(select count(*) from stats x where x.agency=a.id),
     'responded',(select count(*) from stats x where x.agency=a.id and x.reply is not null),
     'staff',(select coalesce(jsonb_agg(jsonb_build_object('id',r.staff,'available',r.available,
       'assigned',r.assigned,'awaiting',r.awaiting) order by r.staff),'[]') from roster r where r.id=a.id)
     ) order by a.position),'[]') from lead_routing.agency a left join lead_routing.marketplace_profile p on p.agency=a.id
     where p_agency is null or a.id=p_agency),
   'activity',(select coalesce(jsonb_object_agg(channel,last_at),'{}') from
     (select channel,max(inbound) last_at from stats group by channel) sources),
    'receipts',(select coalesce(jsonb_object_agg(x.channel,x.received),'{}'::jsonb) from (
      select t.channel,max(t.receipt_at) received from lead_routing.marketplace_transport_attempt t
      left join lead_routing.marketplace_triage tri on tri.id=t.id
      left join lead_routing.marketplace_staff_reply reply on reply.request_id=t.id
      left join lead_routing.marketplace_contact_staff_reply linked on linked.request_id=t.id
      join inquiries i on i.id=coalesce(tri.conversation,reply.conversation,linked.conversation)
      group by t.channel) x),
    'controls',jsonb_build_object(
     'facebookEnabled',(select enabled from lead_routing.marketplace_page where singleton),
     'facebookVerifiedAt',(select webhook_verified_at from lead_routing.marketplace_page where singleton),
     'whatsappLane',(select new_peer_lane from lead_routing.ingress_control where account='1316430438228100'),
     'agentEnabled',(select enabled from lead_routing.marketplace_agent_control where singleton)),
   'lastReceipt',(select max(s.receipt_at) from lead_routing.send_attempt s join inquiries i on i.id=s.conversation),
   'asOf',statement_timestamp()) into result;
 return result;
end $$;

create function lead_routing.agency_inbox_supervisor(p_agency text) returns boolean
language plpgsql stable security invoker set search_path='' as $$
declare tenant jsonb;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2') or app_private.session_is_active() is not true then return false; end if;
 if exists(select from public.app_marketplace_my_agencies() m where m.id=p_agency and m.role='admin') then return true; end if;
 if p_agency in ('ayman','thawabet','srp','mahmuda') and to_regprocedure(format('public.app_my_%s_access()',p_agency)) is not null then
   execute format('select public.%I()', 'app_my_'||p_agency||'_access') into tenant;
   return coalesce(tenant->>'company'=p_agency and tenant->>'role' in ('admin','owner'),false);
 end if;
 return false;
end $$;
revoke all on function lead_routing.agency_inbox_supervisor(text) from public,anon,authenticated,service_role;

-- Publish only a per-owner revision. Sensitive conversation content stays in private tables.
create table public.communication_inbox_revision (
  agency text not null, staff text not null, revision bigint not null default 1,
  primary key(agency,staff), foreign key(agency,staff) references lead_routing.staff(agency,id)
);
alter table public.communication_inbox_revision enable row level security;
revoke all on public.communication_inbox_revision from public,anon,authenticated,service_role;
grant select on public.communication_inbox_revision to authenticated;
create function public.app_can_watch_communication(p_agency text,p_staff text) returns boolean
language sql stable security definer set search_path='' as $$
  select lead_routing.agency_inbox_supervisor(p_agency) or exists (
    select from public.app_marketplace_staff_scope(p_agency,null,null) s where s.staff=p_staff)
$$;
revoke all on function public.app_can_watch_communication(text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_can_watch_communication(text,text) to authenticated;
create policy communication_revision_owner on public.communication_inbox_revision for select to authenticated
using(public.app_can_watch_communication(agency,staff));
do $$
begin
 if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables)
   and not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='communication_inbox_revision')
 then alter publication supabase_realtime add table public.communication_inbox_revision; end if;
end $$;
create function lead_routing.notify_communication_inbox() returns trigger language plpgsql security definer set search_path='' as $$
declare a text; s text;
begin
 if tg_table_name='message' then
   select c.agency,c.staff into a,s from lead_routing.event e join lead_routing.conversation c on c.id=e.conversation
     where (e.account,e.provider_event)=(new.account,new.provider_event);
 elsif tg_table_name='audit' then a:=new.agency; s:=new.staff;
 else select c.agency,c.staff into a,s from lead_routing.conversation c where c.id=new.conversation;
 end if;
 if a is not null and s is not null then
   insert into public.communication_inbox_revision(agency,staff) values(a,s)
   on conflict(agency,staff) do update set revision=communication_inbox_revision.revision+1;
 end if;
 return new;
end $$;
revoke all on function lead_routing.notify_communication_inbox() from public,anon,authenticated,service_role;
create trigger communication_realtime_message after insert on lead_routing.message
for each row execute function lead_routing.notify_communication_inbox();
create trigger communication_realtime_assignment after insert on lead_routing.audit
for each row execute function lead_routing.notify_communication_inbox();
create trigger communication_realtime_reply after insert on lead_routing.marketplace_staff_reply
for each row execute function lead_routing.notify_communication_inbox();
create trigger communication_realtime_assistant after insert or update of state on lead_routing.marketplace_triage
for each row when(new.state in ('published','accepted')) execute function lead_routing.notify_communication_inbox();

-- No body or identity of a central unassigned inquiry is made visible to a tenant.
create function public.app_marketplace_agency_inbox(p_agency text,p_before bigint default null,p_id bigint default null,
  p_before_time timestamptz default null,p_before_event text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb; item jsonb;
begin
 if not lead_routing.agency_inbox_supervisor(p_agency) then raise exception 'AGENCY_ADMIN_REQUIRED' using errcode='42501'; end if;
 if (p_before_time is null)<>(p_before_event is null) or (p_id is not null and p_before is not null) then raise exception 'INVALID_CURSOR' using errcode='22023'; end if;
 if p_id is null then
   select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_id desc),'[]') into rows from (
     select c.id sort_id,c.id::text id,c.staff,i.channel,i.country,i.work,c.closed_at is null as open
     from lead_routing.marketplace_inquiry i join lead_routing.conversation c on c.id=i.conversation
     where c.agency=p_agency and (p_before is null or c.id<p_before) order by c.id desc limit 51
   ) x;
   return jsonb_build_object('assignments',(select coalesce(jsonb_agg(val-'sort_id' order by n),'[]')
     from jsonb_array_elements(rows) with ordinality x(val,n) where n<=50),
     'nextBefore',case when jsonb_array_length(rows)>50 then rows->49->>'id' end);
 end if;
 select jsonb_build_object('id',c.id::text,'staff',c.staff,'channel',i.channel,'country',i.country,'work',i.work,
   'service',i.service,'open',c.closed_at is null) into item
 from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation=c.id
 where c.id=p_id and c.agency=p_agency;
 if item is null then raise exception 'AGENCY_SCOPE_REQUIRED' using errcode='42501'; end if;
 with history as (
   select provider_event,occurred_at,body,kind from lead_routing.communication_history where conversation=p_id and (agency is null or agency=p_agency)
 ) select coalesce(jsonb_agg(to_jsonb(x) order by x.occurred_at desc,x.provider_event desc),'[]') into rows from
   (select * from history where p_before_time is null or (occurred_at,provider_event)<(p_before_time,p_before_event)
    order by occurred_at desc,provider_event desc limit 51) x;
 return jsonb_build_object('lead',item,'messages',(select coalesce(jsonb_agg(val order by n),'[]')
    from jsonb_array_elements(rows) with ordinality x(val,n) where n<=50),
   'next',case when jsonb_array_length(rows)>50 then jsonb_build_object('beforeTime',rows->49->>'occurred_at','beforeEvent',rows->49->>'provider_event') end);
end $$;
revoke all on function public.app_master_communication(uuid,text), public.app_master_distribution_rule(uuid,text,text,boolean,boolean),
 public.app_marketplace_agency_inbox(text,bigint,bigint,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.app_master_communication(uuid,text), public.app_master_distribution_rule(uuid,text,text,boolean,boolean),
 public.app_marketplace_agency_inbox(text,bigint,bigint,timestamptz,text) to authenticated;
commit;

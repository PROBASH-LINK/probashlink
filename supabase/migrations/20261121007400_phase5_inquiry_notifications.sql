begin;

-- Provider event time and the time Central received a message serve different purposes.
-- Keep historical rows undated when the actual receipt time is unknown.
alter table lead_routing.message add column if not exists inquiry_received_at timestamptz;
alter table lead_routing.message alter column inquiry_received_at set default statement_timestamp();

-- Business events and active schedules already have durable keys. Store only the
-- authenticated reader's acknowledgement, without copying messages, notes or contact details.
create table lead_routing.marketplace_notice_read (
  subject uuid not null,
  notice_key text not null check(length(notice_key)=64),
  primary key(subject,notice_key)
);
alter table lead_routing.marketplace_notice_read enable row level security;
revoke all on lead_routing.marketplace_notice_read from public,anon,authenticated,service_role;

create function lead_routing.inquiry_notices(p_agency text,p_scope text,p_id bigint)
returns table(notice_key text,conversation bigint,kind text,occurred_at timestamptz,channel text,reason text)
language sql stable set search_path='' as $$
  with owned as materialized (
    select c.id,c.version,c.staff,c.agency,i.channel,assign.assigned_at
    from lead_routing.conversation c
    left join lead_routing.marketplace_inquiry i on i.conversation=c.id
    join lead_routing.staff s on (s.agency,s.id)=(c.agency,c.staff) and s.auth_user_id=auth.uid()
    left join lateral (select min(a.created_at) as assigned_at from lead_routing.audit a
      where a.conversation=c.id and a.version=c.version and a.decision='assign') assign on true
    where p_scope='staff' and c.agency=p_agency and c.closed_at is null and (p_id is null or c.id=p_id)
      and lead_routing.marketplace_work_visible(p_agency,'staff',c.id)
  ), events as (
    select o.id,o.version,'assigned'::text as kind,'assignment'::text as source,o.assigned_at as occurred_at,
      coalesce(o.channel,'whatsapp') as channel,null::text as reason
    from owned o where o.assigned_at is not null
    union all
    select o.id,o.version,'customer_message',m.provider_event,coalesce(m.inquiry_received_at,m.occurred_at),
      case when m.provider_event like 'web:%' then 'website' when m.provider_event like 'fb:%' then 'messenger' else 'whatsapp' end,null
    from owned o join lead_routing.event e on e.conversation=o.id
    join lead_routing.message m using(account,provider_event)
    where coalesce(m.content->>'type','') not in ('reaction','status')
      and coalesce(m.content->>'text','') !~* '^(CONNECT WHATSAPP|PL-(ALLOW|REPLY|MORE|CONNECT)([[:space:]].*)?)$'
      and (o.version<=1 or coalesce(m.inquiry_received_at,m.occurred_at)>=o.assigned_at)
    union all
    select o.id,o.version,'handover','handover',h.requested_at,coalesce(o.channel,'whatsapp'),null
    from owned o join lead_routing.marketplace_handover h on h.conversation=o.id and h.state='awaiting_staff'
    union all
    select o.id,o.version,'followup_overdue',extract(epoch from f.due_at)::text,f.due_at,coalesce(o.channel,'whatsapp'),null
    from owned o join lead_routing.marketplace_followup f on (f.conversation,f.agency,f.staff)=(o.id,o.agency,o.staff)
    left join lead_routing.marketplace_inquiry_work w on (w.conversation,w.version,w.agency,w.staff)=(o.id,o.version,o.agency,o.staff)
    where f.due_at<=statement_timestamp() and w.status is distinct from 'completed'
    union all
    -- Unallocated records with no explicit agency stay with Master. This projection
    -- permits only the operational waiting detail, without exposing the customer thread.
    select c.id,c.version,'waiting_assignment','waiting',i.created_at,i.channel,
      coalesce(c.marketplace_wait_reason,c.pending_reason)
    from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation=c.id
    where p_scope='agency' and lead_routing.agency_inbox_supervisor(p_agency) is true
      and c.closed_at is null and c.staff is null and c.agency is null and (p_id is null or c.id=p_id)
      and (c.kind='inquiry' or (c.kind='clarification' and c.pending_reason='inquiry_context_required'))
      and (c.preferred_agency=p_agency or (c.preferred_agency is null and c.kind='clarification' and i.requested_agency=p_agency))
  )
  select encode(sha256(convert_to(jsonb_build_array(p_agency,e.id,e.version,e.kind,e.source)::text,'UTF8')),'hex'),
    e.id,e.kind,e.occurred_at,e.channel,e.reason from events e
$$;
revoke all on function lead_routing.inquiry_notices(text,text,bigint) from public,anon,authenticated,service_role;

create function public.app_marketplace_inquiry_notices(p_agency text,p_scope text,p_id bigint default null,
  p_key text default null,p_before_time timestamptz default null,p_before_key text default null,p_mark boolean default false,
  p_indicator boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; actor uuid:=auth.uid();
begin
  if actor is null or app_private.session_is_active() is not true or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2') then
    raise exception 'SESSION_REQUIRED' using errcode='42501';
  end if;
  if p_agency is null or p_agency !~ '^[a-z0-9][a-z0-9_-]{0,79}$' or p_scope is null or p_scope not in ('agency','staff')
    or (p_before_time is null)<>(p_before_key is null) or p_before_key !~ '^[a-f0-9]{64}$'
    or (p_key is not null and p_id is null) or (p_id is not null and (p_id<=0 or p_before_key is not null))
    or (p_scope='staff' and p_id is not null and p_key is null) or p_key !~ '^[a-f0-9]{64}$'
    or (p_indicator and (p_id is not null or p_before_key is not null or p_mark))
    or (p_mark and p_key is null) then raise exception 'INVALID_NOTICE' using errcode='22023'; end if;
  if p_scope='agency' and lead_routing.agency_inbox_supervisor(p_agency) is not true then
    raise exception 'AGENCY_ADMIN_REQUIRED' using errcode='42501'; end if;

  if p_indicator then
    return jsonb_build_object('unread',exists(
      select from lead_routing.inquiry_notices(p_agency,p_scope,null) n
      where not exists(select from lead_routing.marketplace_notice_read r where (r.subject,r.notice_key)=(actor,n.notice_key))
    ));
  end if;

  with page as materialized (
    select n.*,r.notice_key is null as unread from lead_routing.inquiry_notices(p_agency,p_scope,p_id) n
    left join lead_routing.marketplace_notice_read r on (r.subject,r.notice_key)=(actor,n.notice_key)
    where (p_key is null or n.notice_key=p_key) and (p_before_key is null or (n.occurred_at,n.notice_key)<(p_before_time,p_before_key))
    order by n.occurred_at desc,n.notice_key desc limit 21
  ), shown as (select * from page order by occurred_at desc,notice_key desc limit 20)
  select jsonb_build_object('rows',coalesce((select jsonb_agg(jsonb_build_object('key',s.notice_key,'id',s.conversation::text,
    'kind',s.kind,'at',s.occurred_at,'channel',s.channel,'reason',s.reason,'unread',s.unread)
    order by s.occurred_at desc,s.notice_key desc) from shown s),'[]'::jsonb),'more',(select count(*)>20 from page)) into result;
  if p_id is not null and jsonb_array_length(result->'rows')=0 then
    raise exception 'NOTICE_NOT_AVAILABLE' using errcode='42501'; end if;
  if p_mark and exists(select from lead_routing.marketplace_write_control where singleton and enabled) then
    insert into lead_routing.marketplace_notice_read(subject,notice_key) values(actor,p_key) on conflict do nothing;
  end if;
  return result;
end $$;
revoke all on function public.app_marketplace_inquiry_notices(text,text,bigint,text,timestamptz,text,boolean,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_inquiry_notices(text,text,bigint,text,timestamptz,text,boolean,boolean) to authenticated;

commit;

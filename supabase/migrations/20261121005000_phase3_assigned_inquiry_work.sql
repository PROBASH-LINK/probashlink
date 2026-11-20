-- Agency and Staff work starts with an existing assignment. Keep private work
-- separate from the public receipt, messages, outbound queue and roster.
begin;

create table lead_routing.marketplace_inquiry_work (
  conversation bigint not null references lead_routing.conversation,
  version bigint not null,
  agency text not null,
  staff text not null,
  status text not null check (status in ('new','in_progress','waiting_customer','completed')),
  note text not null default '' check (length(note) <= 2000),
  revision uuid not null default gen_random_uuid(),
  changed_by uuid not null,
  primary key (conversation, version),
  foreign key (agency, staff) references lead_routing.staff(agency, id)
);
alter table lead_routing.marketplace_inquiry_work enable row level security;
revoke all on lead_routing.marketplace_inquiry_work from public, anon, authenticated, service_role;

create function lead_routing.marketplace_work_visible(p_agency text,p_scope text,p_id bigint)
returns boolean language sql stable set search_path='' as $$
  select case
    when p_id is null then false
    when p_scope='staff' then exists (
      select from public.app_marketplace_staff_scope(p_agency,p_id,null) g where g.id=p_id::text
    )
    when p_scope='agency' then lead_routing.agency_inbox_supervisor(p_agency) and exists (
      select from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation=c.id
      where c.id=p_id and c.agency=p_agency and c.staff is not null
    )
    else false end
$$;

-- These fields belong to the current assignment. The existing due-date table
-- remains canonical so older clients and pre-existing schedules keep working.
create view lead_routing.marketplace_work_items with (security_invoker=true) as
select c.id, c.agency, c.staff, c.version, c.closed_at is null as open,
  coalesce(i.channel,'whatsapp') as channel, i.country, i.work,
  coalesce(service.title_bn,i.work,c.topic) as topic_bn,
  case when c.closed_at is not null then 'completed'
       else coalesce(w.status,case when h.state='staff_active' or answers.staff_answered
                                  then 'in_progress' else 'new' end) end as status,
  case when c.closed_at is null and w.status is distinct from 'completed' then f.due_at end as followup,
  coalesce(w.note,'') as note,
  encode(sha256(convert_to(jsonb_build_array(c.version, w.revision, extract(epoch from f.due_at),
    extract(epoch from f.changed_at), h.state, coalesce(answers.staff_answered,false), c.closed_at is null)::text,'UTF8')),'hex') as revision,
  inbound.body as latest_customer_message, inbound.occurred_at as latest_customer_at, inbound.kind as latest_customer_kind,
  inbound.occurred_at is not null and (answers.latest_answer is null or answers.latest_answer < inbound.occurred_at) as awaiting_reply,
  h.state as handover_state, coalesce(w.status='completed',false) as staff_completed
from lead_routing.conversation c
left join lead_routing.marketplace_inquiry i on i.conversation=c.id
left join lead_routing.marketplace_service service on service.id=i.service
left join lead_routing.marketplace_handover h on h.conversation=c.id
left join lead_routing.marketplace_inquiry_work w on
  (w.conversation,w.version,w.agency,w.staff)=(c.id,c.version,c.agency,c.staff)
left join lead_routing.marketplace_followup f on (f.conversation,f.agency,f.staff)=(c.id,c.agency,c.staff)
left join lateral (
  select left(h.body,400) as body,h.occurred_at,h.kind
  from lead_routing.marketplace_message_rows h
  where h.conversation=c.id and h.source='customer' and coalesce(h.kind,'') not in ('reaction','status')
  order by h.occurred_at desc,h.provider_event desc limit 1
) inbound on true
left join lateral (
  select max(h.occurred_at) as latest_answer,bool_or(h.source='staff') as staff_answered
  from lead_routing.marketplace_message_rows h
  where h.conversation=c.id and h.direction='outbound' and (h.agency is null or h.agency=c.agency)
    and h.delivery_status in ('published','accepted','sent','delivered','read')
) answers on true
where c.staff is not null;

revoke all on lead_routing.marketplace_work_items from public, anon, authenticated, service_role;
revoke all on function lead_routing.marketplace_work_visible(text,text,bigint) from public, anon, authenticated, service_role;

-- Keep the inbox and the Master drill on the same active schedule and Dhaka
-- calendar day. The caller supplies one reference instant for the whole page.
create function lead_routing.marketplace_followup_flags(p_open boolean,p_status text,p_due timestamptz,p_reference timestamptz)
returns table(active boolean,today boolean,overdue boolean)
language sql immutable set search_path='' as $$
  select eligible,
    eligible and (p_due at time zone 'Asia/Dhaka')::date=(p_reference at time zone 'Asia/Dhaka')::date,
    eligible and p_due<p_reference
  from (select (p_open and p_status<>'completed' and p_due is not null and p_reference is not null) is true as eligible) f
$$;
revoke all on function lead_routing.marketplace_followup_flags(boolean,text,timestamptz,timestamptz)
  from public,anon,authenticated,service_role;

create function public.app_marketplace_work_detail(p_agency text,p_scope text,p_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if lead_routing.marketplace_work_visible(p_agency,p_scope,p_id) is not true then
    raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501';
  end if;
  return (select jsonb_build_object('status',w.status,'followup',w.followup,'note',w.note,'revision',w.revision)
          from lead_routing.marketplace_work_items w where w.id=p_id);
end $$;

create function public.app_marketplace_save_work(p_agency text,p_id bigint,p_status text,p_due timestamptz,
  p_note text,p_expected text,p_version bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare owner_row lead_routing.conversation%rowtype; previous lead_routing.marketplace_work_items%rowtype; stored_due timestamptz;
begin
  perform lead_routing.require_marketplace_writes();
  p_note := coalesce(p_note,'');
  if p_status is null or p_status not in ('new','in_progress','waiting_customer','completed') or
     length(p_note)>2000 or p_expected is null or p_expected !~ '^[0-9a-f]{64}$' or p_version is null then
    raise exception 'INVALID_INQUIRY_WORK' using errcode='22023';
  end if;
  -- Both assignment changes and the original follow-up writer lock this same row.
  select c.* into owner_row from lead_routing.conversation c where c.id=p_id and c.agency=p_agency
    and lead_routing.marketplace_work_visible(p_agency,'staff',c.id) for update;
  if not found or lead_routing.marketplace_work_visible(p_agency,'staff',p_id) is not true then
    raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501';
  end if;
  if owner_row.version<>p_version then raise exception 'STALE_ASSIGNMENT' using errcode='40001'; end if;
  select w.* into strict previous from lead_routing.marketplace_work_items w where w.id=p_id;
  select f.due_at into stored_due from lead_routing.marketplace_followup f
    where (f.conversation,f.agency,f.staff)=(p_id,owner_row.agency,owner_row.staff);
  if p_status='completed' or (previous.status='completed' and p_due=stored_due) then p_due:=null; end if;
  if (previous.status,previous.note,stored_due) is not distinct from (p_status,p_note,p_due) then
    return public.app_marketplace_work_detail(p_agency,'staff',p_id);
  end if;
  if previous.revision<>p_expected then raise exception 'STALE_INQUIRY_WORK' using errcode='40001'; end if;
  if (previous.status,previous.note) is distinct from (p_status,p_note) then
    insert into lead_routing.marketplace_inquiry_work(conversation,version,agency,staff,status,note,changed_by)
      values(p_id,owner_row.version,p_agency,owner_row.staff,p_status,p_note,auth.uid())
    on conflict(conversation,version) do update set status=excluded.status,note=excluded.note,
      revision=gen_random_uuid(),changed_by=excluded.changed_by;
    -- No note text enters the assignment journal or the realtime revision feed.
    insert into lead_routing.audit(conversation,version,agency,staff,decision,actor)
      values(p_id,owner_row.version,p_agency,owner_row.staff,'inquiry_work_updated',auth.uid()::text);
  end if;
  -- The new work state is visible to the date writer in this transaction.
  -- Reopening can explicitly schedule a fresh time; completing always clears it.
  if stored_due is distinct from p_due then
    perform public.app_marketplace_set_followup(p_agency,p_id,stored_due,p_due);
  end if;
  return public.app_marketplace_work_detail(p_agency,'staff',p_id);
end $$;

-- The capability for the selected inquiry does not grant other records on the
-- same customer. Authorize every history row, before pagination, in its own right.
create function public.app_marketplace_work_profile(p_agency text,p_scope text,p_id bigint,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if lead_routing.marketplace_work_visible(p_agency,p_scope,p_id) is not true then
    raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501';
  end if;
  with anchor as materialized (
    select c.account,c.peer_key,c.staff,customer.customer_id,i.channel
    from lead_routing.conversation c
    join lead_routing.marketplace_inquiry i on i.conversation=c.id
    join lead_routing.marketplace_customer_identity customer using(account,peer_key)
    where c.id=p_id
  ), matching as materialized (
    select c.id,i.channel,i.country,i.work,i.service,i.created_at,coalesce(s.title_bn,i.work,c.topic) as topic_bn
    from anchor a join lead_routing.conversation c on (c.account,c.peer_key)=(a.account,a.peer_key)
    join lead_routing.marketplace_inquiry i on i.conversation=c.id
    left join lead_routing.marketplace_service s on s.id=i.service
    where c.agency=p_agency and (p_scope='agency' or c.staff=a.staff)
      and (p_before is null or c.id<p_before)
      and lead_routing.marketplace_work_visible(p_agency,p_scope,c.id)
    order by c.id desc limit 26
  ), page as (select * from matching order by id desc limit 25)
  select jsonb_build_object(
    'customer',encode(sha256(convert_to(jsonb_build_array(p_agency,a.customer_id)::text,'UTF8')),'hex'),
    'channel',a.channel,
    'inquiries',coalesce((select jsonb_agg(jsonb_build_object('id',p.id::text,'channel',p.channel,'country',p.country,
      'work',p.work,'topic_bn',p.topic_bn,'service',p.service,'createdAt',p.created_at) order by p.id desc) from page p),'[]'::jsonb),
    'next',case when (select count(*) from matching)>25 then (select min(id)::text from page) end)
  into result from anchor a;
  if result is null then
    if exists(select from lead_routing.marketplace_inquiry i where i.conversation=p_id) then
      raise exception 'CUSTOMER_IDENTITY_UNAVAILABLE' using errcode='55000';
    end if;
    return jsonb_build_object('customer',null,'channel','whatsapp','inquiries','[]'::jsonb,'next',null);
  end if;
  return result;
end $$;

create or replace function public.app_marketplace_customer_profile(p_agency text,p_id bigint,p_before bigint default null)
returns jsonb language sql stable security definer set search_path='' as $$
  select public.app_marketplace_work_profile(p_agency,'staff',p_id,p_before)
$$;

create function public.app_marketplace_work_inbox(p_agency text,p_scope text default 'staff',p_staff text default null,
  p_view text default 'all',p_status text default null,p_before bigint default null,p_id bigint default null,
  p_counts_only boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  mine text; result jsonb; roster jsonb := '[]'::jsonb; staff_gap text; staff_options jsonb;
begin
  if p_scope is null or p_scope not in ('agency','staff') or p_view is null or
    p_view not in ('all','assigned','new','awaiting_reply','followup_due','today','overdue') or
    (p_status is not null and p_status not in ('new','in_progress','waiting_customer','completed')) or
    (p_scope='staff' and p_staff is not null) or (p_id is not null and p_before is not null) or
    p_counts_only is null then
    raise exception 'INVALID_WORK_FILTER' using errcode='22023';
  end if;
  if auth.uid() is null or app_private.session_is_active() is not true or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2') then
    raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501';
  end if;
  if p_scope='agency' then
    if lead_routing.agency_inbox_supervisor(p_agency) is not true then
      raise exception 'AGENCY_ADMIN_REQUIRED' using errcode='42501';
    end if;
  else
    select s.id into mine from lead_routing.staff s join lead_routing.agency a on a.id=s.agency
    where s.agency=p_agency and s.auth_user_id=auth.uid() and a.approved and a.connection_verified_until>statement_timestamp()
      and s.active and not s.suspended and s.staff_role='Staff' and s.lead_permission and s.membership_verified_until>statement_timestamp();
  end if;
  if p_id is not null and lead_routing.marketplace_work_visible(p_agency,p_scope,p_id) is not true then
    raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501';
  end if;

  -- Count the complete authorized result before applying the keyset cursor.
  -- Agency supervisors retain their existing historical marketplace scope;
  -- a Staff actor can also see legacy WhatsApp assignments returned by Phase 1.
  with owned as materialized (
    select c.id from lead_routing.conversation c
    where c.agency=p_agency and c.staff is not null and (p_id is null or c.id=p_id)
      and (p_staff is null or c.staff=p_staff)
      and case when p_scope='agency' then exists(select from lead_routing.marketplace_inquiry i where i.conversation=c.id)
          else c.staff=mine and c.closed_at is null and exists (
            select from public.app_marketplace_staff_scope(p_agency,c.id,null) g where g.id=c.id::text
          ) end
  ), filtered as materialized (
    select w.id,w.staff,w.version,w.agency,w.channel,w.country,w.work,w.topic_bn,w.open,w.status,w.followup,
      w.revision,w.latest_customer_message,w.latest_customer_at,w.latest_customer_kind,w.handover_state,
      (w.open and w.awaiting_reply) as awaiting_reply,
      (w.open and w.status='new') as is_new,
      due.today as due_today, due.overdue
    from owned o join lead_routing.marketplace_work_items w on w.id=o.id
    cross join lateral lead_routing.marketplace_followup_flags(w.open,w.status,w.followup,statement_timestamp()) due
    where p_status is null or w.status=p_status
  ), matches as materialized (
    select f.* from filtered f where not p_counts_only and (p_before is null or f.id<p_before)
      and case p_view when 'all' then true when 'assigned' then f.open when 'new' then f.is_new
        when 'awaiting_reply' then f.awaiting_reply when 'followup_due' then f.overdue or f.due_today
        when 'today' then f.due_today when 'overdue' then f.overdue end
    order by f.id desc limit 51
  ), page as (select * from matches order by id desc limit 50)
  select jsonb_build_object('counts',(
      select jsonb_build_object('all',count(*),'assigned',count(*) filter(where open),'new',count(*) filter(where is_new),
        'awaiting_reply',count(*) filter(where awaiting_reply),'followup_due',count(*) filter(where overdue or due_today),
        'today',count(*) filter(where due_today),'overdue',count(*) filter(where overdue)) from filtered),
    'assignments',coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id::text,'version',p.version::text,'agency',p.agency,'staff',p.staff,'open',p.open,
      'channel',p.channel,'country',p.country,'work',p.work,'topic_bn',p.topic_bn,'assigned_at',d.assigned_at,
      'staff_name',d.staff_name,'latest_customer_message',p.latest_customer_message,'latest_customer_at',p.latest_customer_at,
      'latest_customer_kind',p.latest_customer_kind,'awaiting_reply',p.awaiting_reply,
      'handover',lead_routing.marketplace_handover_summary(p.id),'status',p.status,'followup',p.followup,'revision',p.revision,
      'next_action',case when not p.open then 'completed' when p.overdue then 'overdue'
        when p.handover_state='awaiting_staff' then 'takeover' when p.awaiting_reply then 'reply'
        when p.status='completed' then 'completed' when p.followup is not null then 'followup' else 'review' end
    ) order by p.id desc) from page p join lead_routing.marketplace_assignment_details d on d.id=p.id),'[]'::jsonb),
    'nextBefore',case when (select count(*) from matches)>50 then (select min(id)::text from page) end)
  into result;

  if not p_counts_only and p_id is null and (p_scope='agency' or mine is not null) then
    -- Count exactly the open assignments used by the Phase 2 capacity rule,
    -- including legacy conversations. A null limit is an uncapped roster.
    select coalesce(jsonb_agg(jsonb_build_object('staff',s.id,'staff_name',d.config->>'name',
      'on_duty',s.available and not s.on_leave and (s.working_window is null or s.working_window @> statement_timestamp())
        and (coalesce(s.duty_until>statement_timestamp(),false) or
             (s.central_directory_member and s.availability_source='live_crm' and r.gap is distinct from 'staff_crm_unavailable')),
      'on_leave',s.on_leave,'open_leads',load.open_leads,'max_open',s.max_open_inquiries,
      'remaining',case when s.max_open_inquiries is not null then greatest(s.max_open_inquiries-load.open_leads,0) end,
      'gap',r.gap) order by coalesce(d.config->>'name',s.id),s.id),'[]'::jsonb)
    into roster
    from lead_routing.marketplace_staff_routing_status(p_agency) r
    join lead_routing.staff s on (s.agency,s.id)=(p_agency,r.staff)
    left join lead_routing.staff_identity_duty_setup d on (d.agency,d.id)=(s.agency,s.id)
    cross join lateral (select count(*) as open_leads from lead_routing.conversation c
                        where (c.agency,c.staff)=(s.agency,s.id) and c.closed_at is null) load
    where r.gap is distinct from 'verified_membership_missing' and (p_scope='agency' or s.id=mine);
    if p_scope='agency' then
      staff_gap := lead_routing.marketplace_agency_staff_gap(p_agency);
      -- A historical assignee can still be selected without adding anyone to the roster.
      select coalesce(jsonb_agg(jsonb_build_object('staff',f.staff,'staff_name',f.staff_name)
        order by coalesce(f.staff_name,f.staff),f.staff),'[]'::jsonb) into staff_options
      from (
        select owners.staff,max(owners.staff_name) as staff_name from (
          select r->>'staff' as staff,r->>'staff_name' as staff_name from jsonb_array_elements(roster) r
          union all
          select distinct c.staff,null::text from lead_routing.conversation c
          join lead_routing.marketplace_inquiry i on i.conversation=c.id
          where c.agency=p_agency and c.staff is not null
        ) owners group by owners.staff
      ) f;
    end if;
  end if;
  return result || jsonb_build_object('roster',roster,'staffGap',staff_gap,'staffOptions',staff_options);
end $$;

revoke all on function public.app_marketplace_work_detail(text,text,bigint),
  public.app_marketplace_save_work(text,bigint,text,timestamptz,text,text,bigint),
  public.app_marketplace_work_inbox(text,text,text,text,text,bigint,bigint,boolean),
  public.app_marketplace_work_profile(text,text,bigint,bigint)
from public, anon, authenticated, service_role;
grant execute on function public.app_marketplace_work_detail(text,text,bigint),
  public.app_marketplace_save_work(text,bigint,text,timestamptz,text,text,bigint),
  public.app_marketplace_work_inbox(text,text,text,text,text,bigint,bigint,boolean),
  public.app_marketplace_work_profile(text,text,bigint,bigint)
to authenticated;

commit;

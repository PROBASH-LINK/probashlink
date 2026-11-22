begin;
create table lead_routing.official_meta_interaction (
  surface text not null check(surface in ('comment','call')),
  provider_id text not null,
  inquiry bigint references lead_routing.conversation,
  state text not null,
  observed_at timestamptz not null,
  detail jsonb not null,
  primary key(surface,provider_id)
);
create table lead_routing.official_meta_interaction_event (
  key text primary key,
  received_at timestamptz not null default clock_timestamp(),
  event jsonb not null
);
create table lead_routing.official_meta_interaction_action (
  key uuid primary key,
  surface text not null,
  provider_id text not null,
  action text not null,
  actor uuid not null,
  state text not null default 'sending',
  response_id text,
  created_at timestamptz not null default clock_timestamp(),
  foreign key(surface,provider_id) references lead_routing.official_meta_interaction
);
create unique index official_meta_one_ring_decision on lead_routing.official_meta_interaction_action(surface,provider_id)
  where surface='call' and action in ('accept','reject');
create unique index official_meta_one_hangup on lead_routing.official_meta_interaction_action(surface,provider_id)
  where surface='call' and action='terminate';

alter table lead_routing.official_meta_interaction enable row level security;
alter table lead_routing.official_meta_interaction_event enable row level security;
alter table lead_routing.official_meta_interaction_action enable row level security;
revoke all on lead_routing.official_meta_interaction,lead_routing.official_meta_interaction_event,
  lead_routing.official_meta_interaction_action from public,anon,authenticated,service_role;

create function lead_routing.official_meta_interaction_revision() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.official_meta_revision(inquiry,agency)
  select c.id,c.agency from lead_routing.conversation c where c.id=new.inquiry and c.agency is not null
  on conflict(inquiry) do update set revision=gen_random_uuid(),agency=excluded.agency;
  return new;
end $$;
revoke all on function lead_routing.official_meta_interaction_revision() from public,anon,authenticated,service_role;
create trigger official_meta_interaction_revision after insert or update on lead_routing.official_meta_interaction
for each row execute function lead_routing.official_meta_interaction_revision();

create function public.official_meta_accept_interactions(events jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare e jsonb; target bigint; phase text; event_time timestamptz; packet_surface text; packet_id text;
begin
  for e in select value from jsonb_array_elements(events) loop
    packet_surface:=e->>'surface'; packet_id:=e->>'id'; event_time:=(e->>'timestamp')::timestamptz;
    if (packet_surface='comment' and e->>'account'='1444015505466912')
      or (packet_surface='call' and e->>'account'='1495328603655136') then
      if packet_surface='comment' and exists(select from lead_routing.official_meta_interaction_action a
        where a.surface='comment' and a.response_id=packet_id) then continue; end if;
      insert into lead_routing.official_meta_interaction_event(key,event) values(e->>'key',e) on conflict do nothing;
      if not found then continue; end if;
      target:=null;
      if packet_surface='call' then
        select case when count(*)=1 then min(t.inquiry) end into target
        from lead_routing.official_meta_thread t join lead_routing.conversation c on c.id=t.inquiry
        where t.channel='whatsapp' and t.account=e->>'account' and t.peer=e->>'peer' and c.closed_at is null
          and c.kind='inquiry' and c.agency is not null and c.staff is not null;
        phase:=case when e->>'kind'='terminate' then 'ended'
          when e->>'kind'='connect' and e->>'direction'='USER_INITIATED' then 'ringing' end;
      else phase:=e->>'state';
      end if;
      if phase is null then continue; end if;
      insert into lead_routing.official_meta_interaction(surface,provider_id,inquiry,state,observed_at,detail)
      values(packet_surface,packet_id,target,phase,event_time,jsonb_strip_nulls(e))
      on conflict(surface,provider_id) do update set state=case
        when excluded.state='ended' and lead_routing.official_meta_interaction.state='ringing' then 'missed'
        else excluded.state end,
        observed_at=excluded.observed_at,detail=lead_routing.official_meta_interaction.detail||excluded.detail
      where lead_routing.official_meta_interaction.state not in ('removed','ended','rejected','missed')
        and (excluded.observed_at>lead_routing.official_meta_interaction.observed_at
          or (excluded.observed_at=lead_routing.official_meta_interaction.observed_at and excluded.state in ('removed','ended')))
        and (excluded.surface='comment' or excluded.state='ended');
    end if;
  end loop;
end $$;

-- An operator maps comments to a verified inquiry explicitly. Unbound records
-- are visible only to the service operator and never create a lead or DM.
create function public.official_meta_interaction_triage() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb)
 from (select surface,provider_id,state,observed_at,detail-'sdp' detail from lead_routing.official_meta_interaction
   where inquiry is null order by observed_at desc limit 50) q
$$;
create function public.official_meta_bind_interaction(p_surface text,p_id text,p_inquiry bigint,p_version bigint)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform 1 from lead_routing.conversation c where c.id=p_inquiry and c.version=p_version
    and c.kind='inquiry' and c.closed_at is null and c.agency is not null and c.staff is not null for share;
  if not found then return false; end if;
  update lead_routing.official_meta_interaction set inquiry=p_inquiry
    where surface=p_surface and provider_id=p_id and inquiry is null and state not in ('removed','ended')
      and (surface='comment' or exists(select from lead_routing.official_meta_thread t
        where t.inquiry=p_inquiry and t.channel='whatsapp' and t.account='1495328603655136'
          and t.peer=lead_routing.official_meta_interaction.detail->>'peer'));
  return found;
end $$;

create function public.official_meta_staff_interactions(p_agency text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (
   select x.surface,x.provider_id,x.inquiry::text,
    case when x.state='ringing' and x.observed_at<now()-interval '45 seconds' then 'missed' else x.state end as state,
    x.detail->>'body' as body,x.detail->>'post' as post,x.detail->>'parent' as parent,
    x.observed_at,
    case when x.state='ringing' and x.observed_at>=now()-interval '45 seconds' then x.detail->>'sdp' end as offer,
    (select a.state from lead_routing.official_meta_interaction_action a
      where (a.surface,a.provider_id)=(x.surface,x.provider_id) order by a.created_at desc limit 1) as last_action
   from lead_routing.official_meta_interaction x join lead_routing.conversation c on c.id=x.inquiry
   where c.agency=p_agency and exists(select from public.app_marketplace_staff_scope(p_agency,c.id,null) s where s.id=c.id::text)
   order by x.observed_at desc limit 60
 ) q
$$;

create function public.official_meta_reserve_interaction(p_agency text,p_surface text,p_id text,p_action text,p_key uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare current_row lead_routing.official_meta_interaction%rowtype;
begin
  select * into current_row from lead_routing.official_meta_interaction where surface=p_surface and provider_id=p_id for update;
  if not found or not exists(select from public.app_marketplace_staff_scope(p_agency,current_row.inquiry,null) s
    where s.id=current_row.inquiry::text) then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
  if not ((p_surface='comment' and p_action='reply' and current_row.state in ('open','edited'))
    or (p_surface='call' and p_action in ('accept','reject') and current_row.state='ringing'
      and current_row.observed_at>=clock_timestamp()-interval '45 seconds')
    or (p_surface='call' and p_action='terminate' and current_row.state='active' and exists(
      select from lead_routing.official_meta_interaction_action a where (a.surface,a.provider_id)=(p_surface,p_id)
        and a.action='accept' and a.actor=auth.uid() and a.state='confirmed'))) then return false; end if;
  insert into lead_routing.official_meta_interaction_action(key,surface,provider_id,action,actor)
    values(p_key,p_surface,p_id,p_action,auth.uid()) on conflict do nothing;
  return found;
end $$;

create function public.official_meta_finish_interaction(p_key uuid,p_success boolean,p_reply text)
returns void language plpgsql security definer set search_path='' as $$
declare a lead_routing.official_meta_interaction_action%rowtype;
begin
  update lead_routing.official_meta_interaction_action set state=case when p_success then 'confirmed' else 'uncertain' end,
    response_id=case when p_success then p_reply end where key=p_key and state='sending' returning * into a;
  if found and a.surface='call' then
    update lead_routing.official_meta_interaction set state=case when not p_success then 'uncertain'
      when a.action='accept' then 'active' when a.action='reject' then 'rejected' else 'ended' end
      where surface=a.surface and provider_id=a.provider_id and state in ('ringing','active');
  end if;
end $$;

revoke all on function public.official_meta_accept_interactions(jsonb),public.official_meta_interaction_triage(),
  public.official_meta_bind_interaction(text,text,bigint,bigint),public.official_meta_finish_interaction(uuid,boolean,text),
  public.official_meta_staff_interactions(text),public.official_meta_reserve_interaction(text,text,text,text,uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.official_meta_accept_interactions(jsonb),public.official_meta_interaction_triage(),
  public.official_meta_bind_interaction(text,text,bigint,bigint),public.official_meta_finish_interaction(uuid,boolean,text) to service_role;
grant execute on function public.official_meta_staff_interactions(text),public.official_meta_reserve_interaction(text,text,text,text,uuid) to authenticated;
commit;

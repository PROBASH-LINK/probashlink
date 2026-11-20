begin;

-- The work list includes the signed-in Staff member's own duty and workload,
-- even when they have no assignments. Check the current directory before
-- returning that roster row. Assignment-level checks still run for each case.
alter function public.app_marketplace_work_inbox(text,text,text,text,text,bigint,bigint,boolean) set schema lead_routing;
alter function lead_routing.app_marketplace_work_inbox(text,text,text,text,text,bigint,bigint,boolean) rename to phase3_work_inbox;
revoke all on function lead_routing.phase3_work_inbox(text,text,text,text,text,bigint,bigint,boolean)
  from public,anon,authenticated,service_role;

create function public.app_marketplace_work_inbox(p_agency text,p_scope text default 'staff',p_staff text default null,
  p_view text default 'all',p_status text default null,p_before bigint default null,p_id bigint default null,
  p_counts_only boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if p_scope='staff' and not exists (
    select from lead_routing.staff s join lead_routing.agency a on a.id=s.agency
    where s.agency=p_agency and s.auth_user_id=auth.uid() and s.staff_role='Staff' and s.active and not s.suspended
      and s.lead_permission and s.membership_verified_until>statement_timestamp() and a.approved
      and a.connection_verified_until>statement_timestamp()
      and case when s.agency in ('alislah','srp','thawabet','mahmuda','ayman') then exists(
        select from lead_routing.marketplace_directory_staff() d
        where (d.agency,d.staff,d.subject)=(s.agency,s.id,s.auth_user_id))
      else lead_routing.marketplace_member_role(s.agency,s.id,s.auth_user_id)='staff' end
  ) then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
  return lead_routing.phase3_work_inbox(p_agency,p_scope,p_staff,p_view,p_status,p_before,p_id,p_counts_only);
end $$;

-- Fetch the selected case, authorized linked profile, notes and messages at
-- one database snapshot with the caller's JWT; every child RPC retains its gate.
create function public.app_marketplace_inbox_detail(p_agency text,p_scope text,p_id bigint,
  p_before_time timestamptz default null,p_before_event text default null,p_profile_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare lead jsonb; history jsonb; activity jsonb; contact boolean:=false; last_row jsonb;
begin
  if p_id is null or (p_before_time is null)<>(p_before_event is null) then
    raise exception 'INVALID_INQUIRY' using errcode='22023';
  end if;
  lead:=public.app_marketplace_work_inbox(p_agency,p_scope,null,'all',null,null,p_id,false)->'assignments'->0;
  if (lead->>'id',lead->>'agency') is distinct from (p_id::text,p_agency) then
    raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501';
  end if;
  if p_scope='agency' then
    select coalesce(jsonb_agg(to_jsonb(m) order by m.occurred_at desc,m.provider_event desc),'[]'::jsonb)
    into history from public.app_marketplace_agency_messages_v2(p_agency,p_id,p_before_time,p_before_event) m;
  else
    select coalesce(jsonb_agg(to_jsonb(m) order by m.occurred_at desc,m.provider_event desc),'[]'::jsonb)
    into history from public.app_marketplace_staff_messages_v2(p_agency,p_id,p_before_time,p_before_event) m;
    activity:=public.app_marketplace_inquiry_activity(p_agency,p_id);
    contact:=public.app_marketplace_contact_available(p_agency,p_id);
  end if;
  last_row:=history->-1;
  return jsonb_build_object('lead',lead,'handover',lead->'handover','messages',history,
    'work',public.app_marketplace_work_detail(p_agency,p_scope,p_id),
    'profile',public.app_marketplace_work_profile(p_agency,p_scope,p_id,p_profile_before),
    'activity',activity,'linkedWhatsapp',contact,'next',case when jsonb_array_length(history)=50 then
    jsonb_build_object('beforeTime',last_row->>'occurred_at','beforeEvent',last_row->>'provider_event') end);
end $$;
revoke all on function public.app_marketplace_work_inbox(text,text,text,text,text,bigint,bigint,boolean),
  public.app_marketplace_inbox_detail(text,text,bigint,timestamptz,text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_work_inbox(text,text,text,text,text,bigint,bigint,boolean),
  public.app_marketplace_inbox_detail(text,text,bigint,timestamptz,text,bigint) to authenticated;

-- Search only inquiry metadata. Notes, message bodies, and contact proof never enter search results.
create function public.app_marketplace_search_inbox(p_agency text, p_scope text, p_query text, p_before bigint default null)
returns table(id text, channel text, topic text, country text)
language plpgsql stable security definer set search_path='' as $$
declare term text := lower(btrim(p_query));
begin
  if auth.uid() is null or app_private.session_is_active() is not true or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2') then
    raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501';
  end if;
  if p_scope is null or p_scope not in ('staff','agency') or coalesce(length(term),0) not between 1 and 80 then
    raise exception 'INVALID_SEARCH' using errcode='22023';
  end if;
  if p_scope='agency' and lead_routing.agency_inbox_supervisor(p_agency) is not true then
    raise exception 'AGENCY_ADMIN_REQUIRED' using errcode='42501';
  end if;
  return query select c.id::text,coalesce(d.channel,'whatsapp'),coalesce(d.topic_bn,d.topic),d.country
    from lead_routing.conversation c join lead_routing.marketplace_assignment_details d on d.id=c.id
    where c.agency=p_agency and c.staff is not null and (p_before is null or c.id<p_before)
      and lead_routing.marketplace_work_visible(p_agency,p_scope,c.id)
      and (c.id::text=ltrim(term,'#') or strpos(lower(concat_ws(' ',d.topic,d.topic_bn,d.country,d.work,coalesce(d.channel,'whatsapp'))),term)>0)
    order by c.id desc limit 26;
end $$;

-- Lock the same assignment row as redistribution. This also fences older direct
-- callers of either reply function, including website publication on insert.
create function lead_routing.phase5_check_reply_owner() returns trigger
language plpgsql set search_path='' as $$
begin
  perform from lead_routing.conversation c where c.id=new.conversation and c.closed_at is null
    and (c.agency,c.staff,c.version)=(new.agency,new.staff,new.version) for share;
  if not found or auth.uid() is distinct from new.subject or not exists(
    select from public.app_marketplace_staff_scope(new.agency,new.conversation,null) g
    where (g.id,g.staff,g.version)=(new.conversation::text,new.staff,new.version::text)
  ) then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501'; end if;
  -- Serialize a request key across both original and linked reply ledgers.
  perform pg_advisory_xact_lock(hashtextextended('inbox-reply:'||new.request_id::text,0));
  if (tg_table_name='marketplace_staff_reply' and exists(
      select from lead_routing.marketplace_contact_staff_reply where request_id=new.request_id))
     or (tg_table_name='marketplace_contact_staff_reply' and exists(
      select from lead_routing.marketplace_staff_reply where request_id=new.request_id)) then
    raise exception 'REQUEST_CONFLICT' using errcode='23505';
  end if;
  return new;
end $$;
create trigger phase5_check_reply_owner before insert on lead_routing.marketplace_staff_reply
  for each row execute function lead_routing.phase5_check_reply_owner();
create trigger phase5_check_reply_owner before insert on lead_routing.marketplace_contact_staff_reply
  for each row execute function lead_routing.phase5_check_reply_owner();

create function public.app_marketplace_prepare_inbox_reply(p_agency text,p_id bigint,p_version bigint,
  p_key uuid,p_body text,p_linked boolean)
returns text language plpgsql security definer set search_path='' as $$
begin
  perform from lead_routing.conversation c where c.id=p_id and c.agency=p_agency and c.closed_at is null
    and c.version=p_version for share;
  if not found or not exists(select from public.app_marketplace_staff_scope(p_agency,p_id,null) g
    where g.version=p_version::text) then
    raise exception 'ASSIGNMENT_CHANGED' using errcode='42501';
  end if;
  if p_linked then
    return public.app_marketplace_contact_reply(p_agency,p_id,p_key,p_body);
  end if;
  return public.app_marketplace_staff_reply(p_agency,p_id,p_key,p_body);
end $$;

revoke all on function lead_routing.phase5_check_reply_owner(),
  public.app_marketplace_prepare_inbox_reply(text,bigint,bigint,uuid,text,boolean),
  public.app_marketplace_search_inbox(text,text,text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_prepare_inbox_reply(text,bigint,bigint,uuid,text,boolean),
  public.app_marketplace_search_inbox(text,text,text,bigint) to authenticated;
commit;

-- Central directory-backed information intake. Install before its reviewed bootstrap.
begin;
alter table lead_routing.marketplace_service add column opportunity_type text not null default 'verified_service'
  check(opportunity_type in ('verified_service','information'));
alter table lead_routing.staff add column availability_source text not null default 'declared_duty'
  check(availability_source in ('declared_duty','live_crm')),
  add column central_directory_member boolean not null default false;
alter table lead_routing.staff add constraint marketplace_live_availability_source
  check(availability_source<>'live_crm' or (central_directory_member and agency in('alislah','srp','thawabet','mahmuda','ayman')));
create table lead_routing.marketplace_directory_control (
  singleton boolean primary key check(singleton), initialized_at timestamptz, checked_at timestamptz
);
insert into lead_routing.marketplace_directory_control(singleton) values(true);
alter table lead_routing.marketplace_directory_control enable row level security;
revoke all on lead_routing.marketplace_directory_control from public,anon,authenticated,service_role;

create or replace function public.app_marketplace_catalog() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('agencies',coalesce((
   select jsonb_agg(jsonb_build_object('id',p.agency,'name',p.display_name,'registration',p.registration,'type',p.kind) order by a.position)
   from lead_routing.marketplace_profile p join lead_routing.agency a on a.id=p.agency where p.published
 ),'[]'::jsonb),'offerings',coalesce((
   select jsonb_agg(jsonb_build_object('serviceId',s.id,'agency',s.agency,'country',s.country,
       'work',s.work,'bn',s.title_bn,'en',s.title_en,'opportunityType',d.opportunity_type) order by s.id,s.agency)
   from lead_routing.public_offers s join lead_routing.marketplace_service d using(id)
 ),'[]'::jsonb))
$$;

-- Resolve members even when ADS is off so a verified assignee can continue to
-- read an existing inquiry. Re-evaluate availability separately at assignment.
create function lead_routing.marketplace_directory_staff()
returns table(agency text,staff text,subject uuid) language sql stable set search_path='' as $$
  with native as (
    select 'alislah'::text as agency,s.id::text as staff,m.user_id as subject
    from public.staff_list s join public.app_memberships m on m.legacy_table='staff_list' and m.legacy_id::text=s.id::text
    join public.app_organizations o on o.id=m.organization_id and o.active
    where s.role='Staff' and m.active and m.verified_at is not null and m.portal='management'
      and 'portal.management'=any(m.permissions) and 1=(select count(*) from public.app_memberships x
        where x.organization_id=o.id and x.legacy_table='staff_list' and x.legacy_id=m.legacy_id and x.active)
    union all
    select 'srp',s.id::text,m.auth_user_id from srp.staff_list s join srp_private.memberships m on m.staff_id=s.id
    where s.role='Staff' and m.access_role='staff' and m.active and m.verified_at is not null and m.verified_by is not null
      and 1=(select count(*) from srp_private.memberships x where x.staff_id=s.id and x.active)
    union all
    select 'thawabet',s.id::text,m.auth_user_id from thawabet.staff_list s join thawabet_private.memberships m on m.staff_id=s.id
    where s.role='Staff' and m.access_role='staff' and m.active and m.verified_at is not null and m.verified_by is not null
      and 1=(select count(*) from thawabet_private.memberships x where x.staff_id=s.id and x.active)
    union all
    select 'mahmuda',s.id::text,m.auth_user_id from mahmuda.staff_list s join mahmuda_private.memberships m on m.staff_id=s.id
    where s.role='Staff' and m.access_role='staff' and m.active and m.verified_at is not null and m.verified_by is not null
      and 1=(select count(*) from mahmuda_private.memberships x where x.staff_id=s.id and x.active)
    union all
    select 'ayman',s.id::text,m.auth_user_id from ayman.staff_list s join ayman_private.memberships m on m.staff_id=s.id
    where s.role='Staff' and m.access_role='staff' and m.active and m.verified_at is not null and m.verified_by is not null
      and 1=(select count(*) from ayman_private.memberships x where x.staff_id=s.id and x.active)
  ), checked as (
    select n.*,count(*) over(partition by n.agency,n.staff) as ids,count(*) over(partition by n.agency,n.subject) as subjects
    from native n join auth.users u on u.id=n.subject where u.confirmed_at is not null and u.deleted_at is null and u.is_anonymous is false
      and (u.banned_until is null or u.banned_until<=statement_timestamp())
      and not exists(select from app_private.employee_transfers x where x.company=n.agency and x.staff_id::text=n.staff)
      and not exists(select from app_private.employee_deletions x where x.company=n.agency and x.staff_id::text=n.staff)
  ) select agency,staff,subject from checked where ids=1 and subjects=1
$$;

create function lead_routing.marketplace_receiving_directory_staff()
returns table(agency text,staff text,subject uuid) language sql stable set search_path='' as $$
  with crm as materialized (
    select a.agency,entry->>'id' as staff from unnest(array['alislah','srp','thawabet','mahmuda','ayman']) a(agency)
    cross join lateral ai_private.customer_chat_eligible(a.agency) entry
  ) select d.agency,d.staff,d.subject from lead_routing.marketplace_directory_staff() d
    where exists(select from crm e where (e.agency,e.staff)=(d.agency,d.staff))
      and lead_routing.current_staff_can_receive(d.agency,d.staff,d.subject)
$$;

-- The initial owner-approved set can receive immediately. A later directory
-- discovery is paused until a Master enables it. Never replace a reused ID.
create function lead_routing.discover_marketplace_staff(p_receive boolean) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
begin
  with current_members as materialized(select * from marketplace_receiving_directory_staff()), new_members as (
    select m.*,row_number() over(partition by m.agency order by m.staff collate "C") as seq
    from current_members m where not exists(select from staff s where s.agency=m.agency and
      (s.id=m.staff or s.auth_user_id=m.subject))
  )
  insert into staff(agency,id,position,auth_user_id,membership_verified_until,effective_ads,available,duty_until,
    staff_role,active,lead_permission,suspended,on_leave,central_directory_member,availability_source)
    select m.agency,m.staff,(coalesce((select max(s.position) from staff s where s.agency=m.agency),0)+m.seq)::integer,
      m.subject,statement_timestamp()+interval '72 hours',true,p_receive,null,'Staff',true,true,false,false,true,'live_crm'
    from new_members m on conflict do nothing;
end $$;

-- A lease attests that the central database could read the actual memberships.
-- It never asserts that somebody is working a shift. Master-edited receiving,
-- availability, duty times, ownership, roles and routing position remain intact.
create function lead_routing.refresh_marketplace_directory(p_force boolean) returns boolean
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare checked timestamptz; renewed_until timestamptz:=statement_timestamp()+interval '72 hours';
begin
  if not exists(select from marketplace_directory_control where singleton and initialized_at is not null and
    (p_force or checked_at is null or checked_at<statement_timestamp()-interval '4 hours')) then return false; end if;
  select checked_at into checked from marketplace_directory_control where singleton and initialized_at is not null for update;
  if not found or (not p_force and checked>=statement_timestamp()-interval '4 hours') then return false; end if;
  perform lead_routing.discover_marketplace_staff(false);
  with actual as materialized (select * from marketplace_directory_staff())
  update staff s set membership_verified_until=case when exists(select from actual d
    where (d.agency,d.staff,d.subject)=(s.agency,s.id,s.auth_user_id)) then renewed_until else statement_timestamp() end
    where s.central_directory_member;
  update agency set connection_verified_until=renewed_until where id in('alislah','srp','thawabet','mahmuda','ayman');
  update marketplace_directory_control set checked_at=statement_timestamp() where singleton;
  return true;
end $$;
create function public.app_marketplace_refresh_roster() returns boolean language sql security definer set search_path='' as $$
  select lead_routing.refresh_marketplace_directory(false)
$$;
revoke all on function lead_routing.marketplace_directory_staff(),lead_routing.marketplace_receiving_directory_staff(),
  lead_routing.refresh_marketplace_directory(boolean),
  lead_routing.discover_marketplace_staff(boolean),public.app_marketplace_refresh_roster() from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_refresh_roster() to service_role;

create or replace function lead_routing.assign_pending(p_id bigint,p_account text) returns void
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare context marketplace_inquiry%rowtype; inquiry conversation%rowtype; previous integer; picked record; reason text;
begin
  select * into context from marketplace_inquiry where conversation=p_id;
  if not found then perform lead_routing.assign_campaign_pending(p_id,p_account); return; end if;
  perform 1 from lead_routing.cursor where account=p_account for update;
  if not found then raise exception 'Routing cursor unavailable'; end if;
  select * into strict inquiry from conversation where id=p_id and account=p_account and closed_at is null for update;
  if inquiry.staff is not null or inquiry.kind<>'inquiry' then return; end if;
  perform lead_routing.refresh_marketplace_directory(false);
  if exists (select from ingress_control where account=p_account and not allocation_paused) then
    select a.position into previous from lead_routing.cursor cur join agency a on a.id=cur.last_agency where cur.account=p_account;
    select a.id as agency,s.id as staff into picked from agency a
      join staff s on s.agency=a.id left join staff prior on (prior.agency,prior.id)=(a.id,a.last_staff)
      where a.approved and a.receiving and a.connection_verified_until>now()
        and (inquiry.preferred_agency is null or a.id=inquiry.preferred_agency)
        and exists (select from public_offers offer where offer.agency=a.id and offer.country=context.country and offer.work=context.work
          and (context.service is null or offer.id=context.service))
        and s.staff_role='Staff' and s.active and not s.suspended and not s.on_leave and s.available and s.effective_ads and s.lead_permission
        and s.membership_verified_until>now() and (s.duty_until>now() or
          (s.central_directory_member and s.availability_source='live_crm' and a.id in ('alislah','srp','thawabet','mahmuda','ayman')))
        and (s.allocation_policy_until is null or s.allocation_policy_until>now())
        and (s.working_window is null or s.working_window @> now())
        and (s.max_open_inquiries is null or s.max_open_inquiries>(select count(*) from conversation c
          where c.closed_at is null and (c.agency,c.staff)=(a.id,s.id)))
        and case when a.id in ('alislah','thawabet','srp','mahmuda','ayman')
          then lead_routing.current_staff_can_receive(a.id,s.id,s.auth_user_id)
            and exists(select from ai_private.customer_chat_eligible(a.id) eligible where eligible->>'id'=s.id)
          else lead_routing.marketplace_member_role(a.id,s.id,s.auth_user_id)='staff' end
      order by coalesce(a.position<=previous,false),a.position,coalesce(s.position<=prior.position,false),s.position
      limit 1 for update of a,s;
    if found then
      update conversation set agency=picked.agency,staff=picked.staff,pending_reason=null where id=p_id;
      update agency set last_staff=picked.staff where id=picked.agency;
      if inquiry.preferred_agency is null then update lead_routing.cursor set last_agency=picked.agency where account=p_account; end if;
      return;
    end if;
    reason:=case when inquiry.preferred_agency is null then 'no_eligible_campaign_staff' else 'preferred_agency_unavailable_consent_required' end;
  else reason:='allocation_paused'; end if;
  update conversation set pending_reason=reason where id=p_id and pending_reason is distinct from reason;
  if found then insert into audit(conversation,version,decision,actor) values(p_id,inquiry.version,reason,current_user); end if;
end $$;
commit;

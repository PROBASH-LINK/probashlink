-- Central only. Install without binding an account or changing any existing grant or switch.
begin;

create table app_private.dashboard_founder (
  singleton boolean primary key default true check(singleton),
  user_id uuid not null references auth.users(id),
  organization_id uuid not null references public.app_organizations(id)
);
create table app_private.dashboard_governance_audit (
  id bigint generated always as identity primary key,
  organization_id uuid not null,
  actor uuid not null,
  subject uuid,
  action text not null,
  reason text not null,
  occurred_at timestamptz not null default statement_timestamp()
);
alter table app_private.dashboard_founder enable row level security;
alter table app_private.dashboard_governance_audit enable row level security;
revoke all on app_private.dashboard_founder, app_private.dashboard_governance_audit from public,anon,authenticated,service_role;

create function app_private.dashboard_verified_people(p_org uuid)
returns table(subject uuid, email text, staff bigint, role text, verified_by uuid, permissions text[])
language sql stable security invoker set search_path='' as $$
  select m.user_id,u.email::text,s.id::bigint,s.role::text,m.verified_by,m.permissions
  from public.app_memberships m
  join public.staff_list s on m.legacy_id::text=s.id::text
  join auth.users u on u.id=m.user_id
  where m.organization_id=p_org and m.active and m.verified_at is not null
    and m.portal='management' and m.legacy_table='staff_list' and 'portal.management'=any(m.permissions)
    and u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null
    and u.is_anonymous is false and u.deleted_at is null and coalesce(u.banned_until,now())<=now()
    and not exists (select from app_private.employee_deletions d where d.company='alislah' and d.staff_id=s.id)
    and not exists (select from app_private.employee_transfers t where t.company='alislah' and t.staff_id=s.id)
    and (select count(*) from public.app_memberships r where r.active and r.organization_id=p_org
      and r.legacy_table='staff_list' and r.legacy_id::text=s.id::text)=1;
$$;
revoke all on function app_private.dashboard_verified_people(uuid) from public,anon,authenticated,service_role;

-- Run only as the database owner with the separately verified local Founder binding.
-- Calling this does not create a user, promote a member, or replace an existing binding.
create function app_private.bind_dashboard_founder(p_org uuid,p_user uuid,p_email text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
  if nullif(btrim(p_email),'') is null or not exists (
    select from app_private.dashboard_verified_people(p_org) v
    where v.subject=p_user and lower(v.email)=lower(btrim(p_email)) and v.role='Admin'
  ) or app_private.master_identity(p_user,p_org) is not true then
    raise exception 'FOUNDER_IDENTITY_UNVERIFIED' using errcode='42501';
  end if;
  insert into app_private.dashboard_founder(user_id,organization_id) values(p_user,p_org)
    on conflict(singleton) do nothing;
  if not exists(select from app_private.dashboard_founder f where (f.user_id,f.organization_id)=(p_user,p_org)) then
    raise exception 'FOUNDER_BINDING_CONFLICT' using errcode='23505';
  end if;
  return true;
end $$;
revoke all on function app_private.bind_dashboard_founder(uuid,uuid,text) from public,anon,authenticated,service_role;

create function public.app_founder_dashboard(p_org uuid, p_action text, p_target uuid default null,
  p_value text default null, p_reason text default null, p_page integer default 1)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  person record;
  permission_key text;
  switch_value boolean;
  result jsonb;
begin
  if actor is null or app_private.session_is_active() is not true
     or not exists(select from app_private.dashboard_founder f where f.singleton and (f.user_id,f.organization_id)=(actor,p_org))
     or app_private.master_identity(actor,p_org) is not true then
    raise exception 'FOUNDER_ACCESS_DENIED' using errcode='42501';
  end if;
  if coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'AAL2_REQUIRED' using errcode='42501'; end if;
  if p_page is null or p_page not between 1 and 400 or length(coalesce(p_value,''))>80 then
    raise exception 'INVALID_INPUT' using errcode='22023';
  end if;
  if p_action='people' then
    select coalesce(jsonb_agg(to_jsonb(p) order by p.email,p.subject),'[]'::jsonb) into result from (
      select v.subject,v.email,v.role, v.subject=actor as founder,
        app_private.master_identity(v.subject,p_org) as master,
        exists(select from app_private.master_grants g where (g.user_id,g.organization_id)=(v.subject,p_org)
          and g.active) and v.subject<>actor as "canRevokeMaster",
        coalesce((case v.role when 'Staff' then 'workspace.marketing' when 'HR' then 'workspace.finance'
          when 'Operations' then 'workspace.it' end)=any(v.permissions),false) as specialist,
        v.staff<>7 and v.role='Admin' and v.verified_by is not null and v.subject<>actor
          and nullif(btrim(s.username),'') is not null and (select count(*) from public.app_memberships m
          where m.active and m.user_id=v.subject)=1 as "canGrantMaster"
      from app_private.dashboard_verified_people(p_org) v join public.staff_list s on s.id=v.staff
      where strpos(lower(v.email),lower(coalesce(p_value,'')))>0 or coalesce(p_value,'')=''
      order by v.email,v.subject limit 26 offset (p_page-1)*25
    ) p;
    return result;
  elsif p_action='audit' then
    select coalesce(jsonb_agg(to_jsonb(e) order by e.at desc,e.source,e.id desc),'[]'::jsonb) into result from (
      select * from (
        select id,changed_at as at,'master' as source,operation as action,user_id as subject,null::text as agency,
          coalesce(next_grant->>'revoked_by',next_grant->>'granted_by') as actor,next_grant->>'reason' as reason
          from app_private.master_grant_audit where organization_id=p_org
        union all
        select a.id,a.occurred_at,'organization',a.action,a.target,a.agency,a.actor::text,null::text
          from lead_routing.organization_workspace_audit a join lead_routing.organization_workspace w using(agency)
          where w.master_organization=p_org
        union all
        select g.id,g.occurred_at,'settings/access',g.action,g.subject,null::text,g.actor::text,g.reason
          from app_private.dashboard_governance_audit g where g.organization_id=p_org
      ) entries order by at desc,source,id desc limit 26 offset (p_page-1)*25
    ) e;
    return result;
  elsif p_action='settings' then
    select registry_writes_enabled into switch_value from lead_routing.marketplace_control where singleton;
    return jsonb_build_object('registryWrites',switch_value,
      'canEditRegistry',exists(select from lead_routing.master_read_control where organization_id=p_org));
  end if;
  if p_reason is null or length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'REASON_REQUIRED' using errcode='22023';
  end if;

  if p_action='registry' then
    if p_target is not null or p_value is null or p_value not in ('true','false') then
      raise exception 'INVALID_SETTING' using errcode='22023';
    end if;
    if not exists(select from lead_routing.master_read_control where organization_id=p_org for share) then
      raise exception 'REGISTRY_SCOPE_DENIED' using errcode='42501';
    end if;
    update lead_routing.marketplace_control set registry_writes_enabled=p_value::boolean
    where singleton and registry_writes_enabled is distinct from p_value::boolean;
    if found then
      insert into app_private.dashboard_governance_audit(organization_id,actor,action,reason)
        values(p_org,actor,'registry:'||p_value,btrim(p_reason));
    end if;
  elsif p_action='revoke_master' then
    if p_target is null or p_target=actor then raise exception 'TARGET_DENIED' using errcode='42501'; end if;
    update app_private.master_grants set active=false,revoked_by=actor,revoked_at=statement_timestamp(),reason=btrim(p_reason)
      where (user_id,organization_id)=(p_target,p_org) and active;
    if not found then raise exception 'GRANT_NOT_ACTIVE' using errcode='P0002'; end if;
  elsif p_action in ('grant_master','grant_specialist','revoke_specialist') then
    if p_target is null or p_target=actor then raise exception 'TARGET_DENIED' using errcode='42501'; end if;
    perform 1 from public.app_memberships m where (m.user_id,m.organization_id)=(p_target,p_org) and m.active for update;
    select * into person from app_private.dashboard_verified_people(p_org) v where v.subject=p_target;
    if not found or person.verified_by is null or person.staff=7 then raise exception 'TARGET_DENIED' using errcode='42501'; end if;
    if p_action='grant_master' then
      if person.role<>'Admin' or not exists(select from public.staff_list s where s.id=person.staff and nullif(btrim(s.username),'') is not null)
         or (select count(*) from public.app_memberships m where m.active and m.user_id=p_target)<>1 then
        raise exception 'TARGET_DENIED' using errcode='42501';
      end if;
      insert into app_private.master_grants(user_id,organization_id,staff_id,granted_by,granted_at,expires_at,reason)
        values(p_target,p_org,person.staff,actor,statement_timestamp(),statement_timestamp()+interval '90 days',btrim(p_reason))
      on conflict(user_id) do update set active=true,granted_by=excluded.granted_by,granted_at=excluded.granted_at,
        expires_at=excluded.expires_at,revoked_by=null,revoked_at=null,reason=excluded.reason
        where (master_grants.organization_id,master_grants.staff_id)=(excluded.organization_id,excluded.staff_id);
      if not found then raise exception 'BINDING_MISMATCH' using errcode='42501'; end if;
    else
      permission_key:=case p_value when 'marketing' then 'workspace.marketing' when 'finance' then 'workspace.finance' when 'it' then 'workspace.it' end;
      if permission_key is null or (p_action='grant_specialist' and person.role is distinct from
         case p_value when 'marketing' then 'Staff' when 'finance' then 'HR' when 'it' then 'Operations' end) then
        raise exception 'ROLE_MISMATCH' using errcode='42501';
      end if;
      update public.app_memberships m set permissions=case when p_action='grant_specialist'
        then array_append(m.permissions,permission_key) else array_remove(m.permissions,permission_key) end
        where (m.user_id,m.organization_id)=(p_target,p_org) and m.active
          and (permission_key=any(m.permissions))<>(p_action='grant_specialist');
      if found then
        insert into app_private.dashboard_governance_audit(organization_id,actor,subject,action,reason)
          values(p_org,actor,p_target,p_action||':'||p_value,btrim(p_reason));
      end if;
    end if;
  else
    raise exception 'INVALID_ACTION' using errcode='22023';
  end if;
  return jsonb_build_object('saved',true);
end $$;
revoke all on function public.app_founder_dashboard(uuid,text,uuid,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_founder_dashboard(uuid,text,uuid,text,text,integer) to authenticated;

create table lead_routing.organization_workspace_role (
  agency text not null,
  subject uuid not null,
  label text not null check(label in ('marketing','hr','finance','operations','staff','it')),
  active boolean not null default true,
  primary key(agency,subject),
  foreign key(agency,subject) references lead_routing.marketplace_member(agency,subject) on delete cascade
);
alter table lead_routing.organization_workspace_role enable row level security;
revoke all on lead_routing.organization_workspace_role from public,anon,authenticated,service_role;

create function lead_routing.reset_workspace_role() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not new.active or new.role<>'staff' or not old.active or old.verified_until<=statement_timestamp() then
    update lead_routing.organization_workspace_role set active=false where (agency,subject)=(new.agency,new.subject) and active;
  end if;
  return null;
end $$;
revoke all on function lead_routing.reset_workspace_role() from public,anon,authenticated,service_role;
create trigger reset_workspace_role after update of active,role,verified_until on lead_routing.marketplace_member
  for each row execute function lead_routing.reset_workspace_role();

create function public.app_dashboard_workspace_role(p_agency text,p_action text,p_subject uuid default null,
  p_label text default null,p_org uuid default null,p_page integer default 1)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  workspace lead_routing.organization_workspace;
  base_role text;
  desk text;
  result jsonb;
  total bigint;
begin
  if actor is null or app_private.session_is_active() is not true or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2') then
    raise exception 'ACCESS_DENIED' using errcode='42501';
  end if;
  if p_page is null or p_page not between 1 and 400 then raise exception 'INVALID_PAGE' using errcode='22023'; end if;
  if p_action in ('set','clear') then
    select * into workspace from lead_routing.organization_workspace where agency=p_agency for update;
  else
    select * into workspace from lead_routing.organization_workspace where agency=p_agency;
  end if;
  if workspace.phase is distinct from 'active' then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
  select m.role into base_role from public.app_marketplace_my_agencies() m where m.id=p_agency;
  if p_action='self' then
    if base_role is null then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
    select label into desk from lead_routing.organization_workspace_role where (agency,subject)=(p_agency,actor) and active and base_role='staff';
    if desk='marketing' then
      select coalesce(jsonb_agg(to_jsonb(c) order by c.channel),'[]'::jsonb) into result from (
        select i.channel,count(*) as inquiries from lead_routing.marketplace_inquiry i
        join lead_routing.conversation c on c.id=i.conversation and c.agency=p_agency
        where i.created_at>=statement_timestamp()-interval '7 days' group by i.channel
      ) c;
    elsif desk='hr' then
      select count(*) into total from lead_routing.marketplace_member m
      where m.agency=p_agency and lead_routing.marketplace_member_role(m.agency,m.staff,m.subject)=m.role;
    elsif desk='operations' then
      select count(*) into total from lead_routing.conversation c
      where c.agency=p_agency and c.staff is not null and c.closed_at is null;
    end if;
    return jsonb_build_object('role',coalesce(desk,case when actor=workspace.owner_subject then 'owner' else base_role end),
      'channels',result,'total',total);
  end if;
  if p_org is null then
    if workspace.owner_subject is distinct from actor or base_role is distinct from 'admin' then
      raise exception 'ACCESS_DENIED' using errcode='42501';
    end if;
  else
    perform lead_routing.require_marketplace_master(p_org);
    if workspace.master_organization is distinct from p_org then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
  end if;
  if coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'AAL2_REQUIRED' using errcode='42501'; end if;
  if p_action='directory' then
    select coalesce(jsonb_agg(to_jsonb(d) order by d.email,d.subject),'[]'::jsonb) into result from (
      select m.subject,u.email,case when m.subject=workspace.owner_subject then 'owner' else m.role end as role,
        r.label as desk, (m.staff like 'workspace-%' and m.role='staff') as "canAssign"
      from lead_routing.marketplace_member m join auth.users u on u.id=m.subject
        left join lead_routing.organization_workspace_role r on (r.agency,r.subject)=(m.agency,m.subject) and r.active
      where m.agency=p_agency and u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null
        and lead_routing.marketplace_member_role(m.agency,m.staff,m.subject)=m.role
      order by u.email,m.subject limit 26 offset (p_page-1)*25
    ) d;
    return result;
  end if;
  if p_action is null or p_action not in ('set','clear') or (p_action='set' and (p_label is null or p_label not in ('marketing','hr','finance','operations','staff','it'))) then
    raise exception 'INVALID_ROLE' using errcode='22023';
  end if;
  if (select registry_writes_enabled from lead_routing.marketplace_control where singleton for share) is not true or not exists(
      select from lead_routing.marketplace_member m join auth.users u on u.id=m.subject
      where (m.agency,m.subject)=(p_agency,p_subject) and m.staff like 'workspace-%'
        and u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null
        and lead_routing.marketplace_member_role(m.agency,m.staff,m.subject)='staff'
    ) then raise exception 'TARGET_DENIED' using errcode='42501'; end if;
  if p_action='set' then
    insert into lead_routing.organization_workspace_role(agency,subject,label) values(p_agency,p_subject,p_label)
    on conflict (agency,subject) do update set label=excluded.label,active=true
      where not organization_workspace_role.active or organization_workspace_role.label<>excluded.label;
  else
    update lead_routing.organization_workspace_role set active=false where (agency,subject)=(p_agency,p_subject) and active;
  end if;
  if found then
    insert into lead_routing.organization_workspace_audit(agency,actor,action,target)
      values(p_agency,actor,case when p_action='set' then 'desk:'||p_label else 'desk:clear' end,p_subject);
  end if;
  return jsonb_build_object('saved',true);
end $$;
revoke all on function public.app_dashboard_workspace_role(text,text,uuid,text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_dashboard_workspace_role(text,text,uuid,text,uuid,integer) to authenticated;
commit;

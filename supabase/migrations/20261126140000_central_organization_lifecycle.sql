-- Central only. Existing agency records and routing eligibility remain intact.
begin;
create table lead_routing.organization_workspace (
  agency text primary key references lead_routing.marketplace_profile(agency),
  master_organization uuid not null references public.app_organizations(id),
  phase text not null check (phase in ('approved','provisioned','active')),
  owner_subject uuid references auth.users(id),
  accent text check (accent ~ '^#[0-9a-fA-F]{6}$')
);
create table lead_routing.organization_workspace_audit (
  id bigint generated always as identity primary key,
  agency text not null references lead_routing.organization_workspace(agency),
  actor uuid not null,
  action text not null,
  target uuid,
  occurred_at timestamptz not null default now()
);
alter table lead_routing.organization_workspace enable row level security;
alter table lead_routing.organization_workspace_audit enable row level security;
revoke all on lead_routing.organization_workspace, lead_routing.organization_workspace_audit from public, anon, authenticated, service_role;

create function public.app_organization_lifecycle(
  p_organization uuid, p_agency text, p_action text, p_target uuid default null,
  p_name text default null, p_registration text default null, p_accent text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  workspace lead_routing.organization_workspace;
  profile lead_routing.marketplace_profile;
  staff_key text;
  expires timestamptz := statement_timestamp()+interval '90 days';
begin
  if actor is null or app_private.session_is_active() is not true
     or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2') then
    raise exception 'ACCESS_DENIED' using errcode='42501';
  end if;
  if p_agency is null or p_agency !~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' or length(p_agency)>60
     or p_agency in ('alislah','srp','thawabet','mahmuda','ayman','all','new','demo') then
    raise exception 'INVALID_AGENCY' using errcode='22023';
  end if;
  if p_organization is not null then
    perform lead_routing.require_marketplace_master(p_organization);
    if not exists(select from lead_routing.marketplace_registry_audit r
      where r.agency=p_agency and r.organization_id=p_organization) then
      raise exception 'REGISTRY_SCOPE_DENIED' using errcode='42501';
    end if;
  elsif not exists(select from public.app_marketplace_my_agencies() m where m.id=p_agency) then
    raise exception 'ACCESS_DENIED' using errcode='42501';
  end if;
  if p_action is null or p_action not in ('read','approve','provision','owner','profile','activate','admin','staff','revoke') then
    raise exception 'INVALID_ACTION' using errcode='22023';
  end if;
  select * into profile from lead_routing.marketplace_profile where agency=p_agency for update;
  if not found then raise exception 'REGISTRY_NOT_FOUND' using errcode='P0002'; end if;
  select * into workspace from lead_routing.organization_workspace where agency=p_agency for update;
  if p_organization is not null and workspace.agency is not null and workspace.master_organization<>p_organization then
    raise exception 'ACCESS_DENIED' using errcode='42501';
  end if;
  if p_organization is null and workspace.phase is distinct from 'active' then
    raise exception 'ACCESS_DENIED' using errcode='42501';
  end if;
  if p_action <> 'read' then
    if coalesce(auth.jwt()->>'aal','') <> 'aal2'
       or (select registry_writes_enabled from lead_routing.marketplace_control where singleton for share) is not true then
      raise exception 'CHANGE_DENIED' using errcode='42501';
    end if;
    if p_action in ('admin','staff','revoke') then
      if workspace.phase is distinct from 'active' or (p_organization is null and workspace.owner_subject is distinct from actor)
         or p_target is null or p_target=workspace.owner_subject then
        raise exception 'DELEGATION_DENIED' using errcode='42501';
      end if;
    elsif p_organization is null and (p_action<>'profile' or workspace.owner_subject is distinct from actor) then
      raise exception 'CHANGE_DENIED' using errcode='42501';
    end if;
    if p_action='approve' then
      if workspace.agency is not null then raise exception 'STAGE_CHANGED' using errcode='40001'; end if;
      insert into lead_routing.organization_workspace(agency,master_organization,phase)
        values(p_agency,p_organization,'approved');
    elsif p_action='provision' then
      if workspace.phase is distinct from 'approved'
         or exists(select from lead_routing.staff where agency=p_agency)
         or exists(select from lead_routing.conversation where agency=p_agency) then
        raise exception 'WORKSPACE_NOT_EMPTY_OR_APPROVED' using errcode='40001';
      end if;
      update lead_routing.organization_workspace set phase='provisioned' where agency=p_agency;
    elsif p_action='profile' then
      if workspace.phase is null or workspace.phase='approved'
         or p_name is null or length(btrim(p_name)) not between 1 and 120
         or p_registration is null or length(p_registration)>80
         or p_accent is null or p_accent !~ '^#[0-9a-fA-F]{6}$' then
        raise exception 'INVALID_PROFILE' using errcode='22023';
      end if;
      update lead_routing.marketplace_profile set display_name=btrim(p_name), registration=btrim(p_registration) where agency=p_agency;
      update lead_routing.organization_workspace set accent=p_accent where agency=p_agency;
    elsif p_action='activate' then
      if workspace.phase is distinct from 'provisioned' or workspace.owner_subject is null or workspace.accent is null
         or not exists(select from lead_routing.marketplace_member m join auth.users u on u.id=m.subject
           where m.agency=p_agency and m.subject=workspace.owner_subject and m.role='admin' and m.verified_until>now()
             and u.confirmed_at is not null and u.deleted_at is null and u.is_anonymous is false and coalesce(u.banned_until,now())<=now()) then
        raise exception 'WORKSPACE_INCOMPLETE' using errcode='40001';
      end if;
      update lead_routing.staff set active=true,suspended=false,on_leave=false
        where agency=p_agency and auth_user_id=workspace.owner_subject;
      update lead_routing.marketplace_member set active=true where agency=p_agency and subject=workspace.owner_subject;
      update lead_routing.organization_workspace set phase='active' where agency=p_agency;
    elsif p_action='revoke' then
      update lead_routing.marketplace_member set active=false
        where agency=p_agency and subject=p_target and staff like 'workspace-%';
      if not found then raise exception 'MEMBERSHIP_NOT_FOUND' using errcode='P0002'; end if;
      update lead_routing.staff set active=false,suspended=true
        where agency=p_agency and auth_user_id=p_target and id like 'workspace-%';
    else
      if (p_action='owner' and (workspace.phase not in ('provisioned','active') or workspace.phase is null
           or (workspace.owner_subject is not null and workspace.owner_subject<>p_target)))
         or p_target is null
         or not exists(select from auth.users u where u.id=p_target and u.confirmed_at is not null
           and u.deleted_at is null and u.is_anonymous is false and coalesce(u.banned_until,now())<=now())
         or exists(select from public.app_memberships m where m.user_id=p_target and m.active) then
        raise exception 'ACCOUNT_NOT_ELIGIBLE' using errcode='42501';
      end if;
      select id into staff_key from lead_routing.staff where agency=p_agency and auth_user_id=p_target and id like 'workspace-%';
      staff_key := coalesce(staff_key,'workspace-'||gen_random_uuid()::text);
      insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,staff_role,active,suspended,on_leave,lead_permission)
        select p_agency,staff_key,coalesce(max(s.position),0)+1,p_target,expires,
          case when p_action='staff' then 'Staff' else 'Admin' end,workspace.phase='active',workspace.phase<>'active',false,p_action='staff'
        from lead_routing.staff s where s.agency=p_agency
        on conflict (agency,id) do update set membership_verified_until=excluded.membership_verified_until,
          active=excluded.active,suspended=excluded.suspended,staff_role=excluded.staff_role,lead_permission=excluded.lead_permission
        where lead_routing.staff.auth_user_id=excluded.auth_user_id;
      if not found then raise exception 'BINDING_MISMATCH' using errcode='42501'; end if;
      insert into lead_routing.marketplace_member(agency,staff,subject,role,active,verified_until)
        values(p_agency,staff_key,p_target,case when p_action='staff' then 'staff' else 'admin' end,workspace.phase='active',expires)
        on conflict (agency,staff) do update set role=excluded.role,active=excluded.active,verified_until=excluded.verified_until
        where lead_routing.marketplace_member.subject=excluded.subject;
      if not found then raise exception 'BINDING_MISMATCH' using errcode='42501'; end if;
      if p_action='owner' then
        update lead_routing.organization_workspace set owner_subject=p_target where agency=p_agency;
      end if;
    end if;
    insert into lead_routing.organization_workspace_audit(agency,actor,action,target) values(p_agency,actor,p_action,p_target);
    select * into workspace from lead_routing.organization_workspace where agency=p_agency;
    select * into profile from lead_routing.marketplace_profile where agency=p_agency;
  end if;
  return jsonb_build_object('agency',p_agency,'phase',coalesce(workspace.phase,'pending'),
    'name',profile.display_name,'registration',profile.registration,'accent',workspace.accent,
    'ownerAssigned',workspace.owner_subject is not null,
    'canDelegate',p_organization is not null or coalesce(workspace.owner_subject=actor,false),
    'assuranceReady',coalesce(auth.jwt()->>'aal','')='aal2',
    'routingReady',exists(select from lead_routing.agency a where a.id=p_agency
      and a.approved and a.connection_verified_until>now()),
    'teamSize',(select count(*) from lead_routing.marketplace_member m
      where m.agency=p_agency and lead_routing.marketplace_member_role(m.agency,m.staff,m.subject)=m.role));
end $$;
revoke all on function public.app_organization_lifecycle(uuid,text,text,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_organization_lifecycle(uuid,text,text,uuid,text,text,text) to authenticated;
commit;

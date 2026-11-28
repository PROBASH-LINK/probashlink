-- Central Founder permission is independent of the protected original Master and delegated Master grants.
begin;
create table app_private.dashboard_founder_grants (
  slot smallint primary key check (slot in (1,2)),
  user_id uuid not null unique references auth.users(id),
  organization_id uuid not null references public.app_organizations(id)
);
create table app_private.dashboard_founder_grant_audit (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  database_operator name not null default session_user,
  actor_id uuid default auth.uid(),
  target_user_id uuid not null,
  organization_id uuid not null,
  action text not null check (action in ('preserve','grant','revoke')),
  reason text not null check (length(btrim(reason)) between 8 and 500)
);
alter table app_private.dashboard_founder_grants enable row level security;
alter table app_private.dashboard_founder_grant_audit enable row level security;
revoke all on app_private.dashboard_founder_grants,app_private.dashboard_founder_grant_audit
  from public,anon,authenticated,service_role;

-- An installation with the original governance migration may have one existing Founder.
do $preserve$
begin
  if to_regclass('app_private.dashboard_founder') is not null then
    insert into app_private.dashboard_founder_grants(slot,user_id,organization_id)
      select 1,user_id,organization_id from app_private.dashboard_founder where singleton;
    insert into app_private.dashboard_founder_grant_audit(target_user_id,organization_id,action,reason)
      select user_id,organization_id,'preserve','Retained original verified Founder binding'
      from app_private.dashboard_founder_grants;
  end if;
end $preserve$;

-- Database operator only. Revocation removes only this grant and retains the audit.
create function app_private.set_dashboard_founder_grant(
  p_org uuid,p_user uuid,p_email text,p_active boolean,p_reason text
) returns boolean language plpgsql security invoker set search_path='' as $set_grant$
declare next_slot smallint;
begin
  if p_active is null or p_org is null or p_user is null or p_reason is null or length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'INVALID_FOUNDER_GRANT' using errcode='22023';
  end if;
  lock table app_private.dashboard_founder_grants in share row exclusive mode;
  if p_active then
    if p_email is null or not exists (
      select from auth.users u
      where u.id=p_user and lower(u.email)=lower(btrim(p_email)) and u.email_confirmed_at is not null
        and u.deleted_at is null and u.is_anonymous is false and coalesce(u.banned_until,now())<=now()
        and exists(select from auth.identities i where i.user_id=u.id and i.provider='google')
    ) or app_private.master_identity(p_user,p_org) is not true then
      raise exception 'FOUNDER_IDENTITY_UNVERIFIED' using errcode='42501';
    end if;
    if exists(select from app_private.dashboard_founder_grants where (user_id,organization_id)=(p_user,p_org)) then return true; end if;
    select n into next_slot from generate_series(1,2) n where not exists
      (select from app_private.dashboard_founder_grants f where f.slot=n) order by n limit 1;
    if next_slot is null then raise exception 'FOUNDER_LIMIT' using errcode='23505'; end if;
    insert into app_private.dashboard_founder_grants values(next_slot,p_user,p_org);
  else
    delete from app_private.dashboard_founder_grants where (user_id,organization_id)=(p_user,p_org);
    if not found then return false; end if;
  end if;
  insert into app_private.dashboard_founder_grant_audit(target_user_id,organization_id,action,reason)
    values(p_user,p_org,case when p_active then 'grant' else 'revoke' end,btrim(p_reason));
  return p_active;
end $set_grant$;
revoke all on function app_private.set_dashboard_founder_grant(uuid,uuid,text,boolean,text)
  from public,anon,authenticated,service_role;

create function public.app_dashboard_founder_access(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $check_grant$
  select auth.uid() is not null and app_private.session_is_active() is true and exists (
    select from app_private.dashboard_founder_grants f
    where f.user_id=auth.uid() and f.organization_id=p_org
      and app_private.master_identity(auth.uid(),p_org) is true
  )
$check_grant$;
revoke all on function public.app_dashboard_founder_access(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_dashboard_founder_access(uuid) to authenticated;

-- Upgrade the reviewed governance function only on installations that already provide it.
-- Keep its original AAL2, tenant, role, audit and time-limited delegation checks.
do $governance$
declare
  target regprocedure:=to_regprocedure('public.app_founder_dashboard(uuid,text,uuid,text,text,integer)');
  definition text;
  bound text:='exists(select from app_private.dashboard_founder_grants f where (f.user_id,f.organization_id)=(v.subject,p_org))';
begin
  if target is null then return; end if;
  if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=target) <> '70e89ea8f3af75dd1f1ef7bdc34707f6' then
    raise exception 'UNREVIEWED_FOUNDER_GOVERNANCE';
  end if;
  definition:=replace(pg_get_functiondef(target),chr(13),'');
  definition:=replace(definition,'not exists(select from app_private.dashboard_founder f where f.singleton and (f.user_id,f.organization_id)=(actor,p_org))','public.app_dashboard_founder_access(p_org) is not true');
  definition:=replace(definition,'v.subject=actor as founder',bound||' as founder');
  definition:=replace(definition,'v.subject<>actor as "canRevokeMaster"','not '||bound||' as "canRevokeMaster"');
  definition:=replace(definition,'and v.subject<>actor','and not '||bound);
  definition:=replace(definition,'if p_target is null or p_target=actor then','if p_target is null or p_target=actor or exists(select from app_private.dashboard_founder_grants f where (f.user_id,f.organization_id)=(p_target,p_org)) then');
  execute definition;
end $governance$;
notify pgrst,'reload schema';
commit;

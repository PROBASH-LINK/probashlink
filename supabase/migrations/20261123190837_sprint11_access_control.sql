-- Central only. New grants start empty. Legacy users, business tables and policies are untouched.
begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog;

create type app_private.s11_agency_role as enum
  ('central_admin','agency_admin','finance_staff','operations_staff','team_leader','marketing_staff');
create type app_private.s11_grant_state as enum ('active','revoked','suspended','expired');

-- Explicit full-platform authority is independent of agency memberships. Never seed an identity here.
create table app_private.s11_platform_masters (
  user_id uuid primary key references auth.users(id),
  state app_private.s11_grant_state not null check (state<>'expired'),
  expires_at timestamptz
);

create table app_private.s11_role_grants (
  user_id uuid not null references auth.users(id),
  role app_private.s11_agency_role not null,
  state app_private.s11_grant_state not null,
  expires_at timestamptz,
  primary key (user_id,role)
);
create table app_private.s11_agency_grants (
  user_id uuid not null,
  role app_private.s11_agency_role not null,
  agency_id text not null references lead_routing.agency(id),
  state app_private.s11_grant_state not null,
  permissions text[] not null,
  expires_at timestamptz,
  central_slot smallint,
  primary key (user_id,role,agency_id),
  foreign key (user_id,role) references app_private.s11_role_grants(user_id,role),
  check ((central_slot is not null) = (role='central_admin' and state='active')),
  check (central_slot between 1 and 3),
  unique (user_id,central_slot)
);
create index s11_grants_by_agency on app_private.s11_agency_grants(agency_id);
create unique index s11_single_own_agency on app_private.s11_agency_grants(user_id)
  where role='agency_admin' and state='active';

-- No free-form payloads: audit identifiers and permission keys are sufficient for the change record.
create table app_private.s11_audit (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  actor_id uuid not null,
  action text not null check (action in ('role.assigned','role.revoked','role.suspended',
    'agency.assigned','agency.revoked','agency.suspended','agency.expired','grant.renewed',
    'permission.changed','grant.denied','approval.approved','approval.rejected','access.denied',
    'platform_master.assigned','platform_master.suspended','platform_master.revoked')),
  outcome text not null check (outcome = case when action in ('grant.denied','access.denied') then 'denied' else 'allowed' end),
  target_user_id uuid,
  target_role app_private.s11_agency_role,
  agency_id text,
  target_id text check (target_id ~ '^([1-9][0-9]{0,18}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'),
  permission_key text,
  permissions_before text[], permissions_after text[],
  expires_before timestamptz, expires_after timestamptz
);
create index s11_agency_audit_time on app_private.s11_audit(agency_id,occurred_at desc,id desc);
alter table app_private.s11_role_grants enable row level security;
alter table app_private.s11_platform_masters enable row level security;
alter table app_private.s11_agency_grants enable row level security;
alter table app_private.s11_audit enable row level security;
revoke all on app_private.s11_platform_masters, app_private.s11_role_grants, app_private.s11_agency_grants, app_private.s11_audit
  from public, anon, authenticated, service_role;
revoke all on sequence app_private.s11_audit_id_seq from public, anon, authenticated, service_role;

create function app_private.s11_protect_audit() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  raise exception using errcode='42501', message='APPEND_ONLY_AUDIT';
end $$;
create trigger s11_protect_audit before update or delete or truncate on app_private.s11_audit
  for each statement execute function app_private.s11_protect_audit();

-- Use a fresh database lookup, even while the caller's signed JWT still has time remaining.
create function app_private.s11_actor() returns uuid
language sql stable security invoker set search_path='' as $$
  select u.id from auth.users u join auth.sessions s on s.user_id=u.id
  where u.id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
    and (s.not_after is null or s.not_after>statement_timestamp())
    and app_private.session_is_active() is true and auth.jwt()->>'aal' in ('aal1','aal2')
    and public.app_employee_onboarding_status()='ready'
    and u.confirmed_at is not null and u.deleted_at is null and u.is_anonymous is false
    and (u.banned_until is null or u.banned_until<=statement_timestamp())
$$;
-- A second active mapping makes the original owner's staff identity ambiguous, even if that
-- second mapping is still awaiting verification. Other verified Masters retain their own authority.
create function app_private.s11_legacy_master(actor uuid,original_only boolean default false) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists (select from lead_routing.master_read_control c where c.organization_id is not null
    and app_private.master_identity(actor,c.organization_id) is true
    and (select case when count(*) filter (where m.user_id=actor and m.verified_at is not null
        and m.portal='management' and 'portal.management'=any(m.permissions))>0
      then count(*)=1 else not original_only end
      from public.app_memberships m where m.organization_id=c.organization_id and m.active
        and m.legacy_table='staff_list' and m.legacy_id::text='7'))
$$;
create function app_private.s11_master(actor uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select app_private.s11_legacy_master(actor)
    or exists(select from app_private.s11_platform_masters m where m.user_id=actor and m.state='active'
      and (m.expires_at is null or m.expires_at>statement_timestamp()))
$$;

-- A context contains only the current caller's active roles and explicitly granted agency permissions.
create function public.s11_access_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid := app_private.s11_actor();
begin
  if actor is null then raise exception using errcode='28000',message='AUTH_REQUIRED'; end if;
  return jsonb_build_object('userId',actor,'master',app_private.s11_master(actor),
    'roles',coalesce((select jsonb_agg(r.role order by r.role) from app_private.s11_role_grants r
      where r.user_id=actor and r.state='active' and (r.expires_at is null or r.expires_at>statement_timestamp())), '[]'::jsonb),
    'grants',coalesce((select jsonb_agg(jsonb_build_object('role',g.role,'agencyId',g.agency_id,
      'permissions',g.permissions) order by g.role,g.agency_id)
      from app_private.s11_agency_grants g join app_private.s11_role_grants r using(user_id,role)
      where g.user_id=actor and g.state='active' and r.state='active'
        and (r.expires_at is null or r.expires_at>statement_timestamp())
        and (g.expires_at is null or g.expires_at>statement_timestamp())), '[]'::jsonb));
end $$;

-- Only verified Master mutations reach the two grant tables. Audit every material transition atomically.
create function app_private.s11_journal_grant() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  actor uuid := app_private.s11_actor();
  agency text; verb text; prior_keys text[]; next_keys text[]; prior_expiry timestamptz;
begin
  if actor is null or not app_private.s11_master(actor) then raise insufficient_privilege; end if;
  if tg_op='UPDATE' then prior_expiry:=old.expires_at; end if;
  if tg_table_name='s11_agency_grants' then
    agency:=new.agency_id; next_keys:=new.permissions;
    if tg_op='UPDATE' then prior_keys:=old.permissions; end if;
  end if;
  if tg_op='INSERT' or old.state is distinct from new.state then
    verb:=case new.state when 'active' then 'assigned' else new.state::text end;
    verb:=case when agency is null then 'role.' else 'agency.' end || verb;
  elsif prior_expiry is distinct from new.expires_at then verb:='grant.renewed'; end if;
  if verb is not null then
    insert into app_private.s11_audit(actor_id,action,outcome,target_user_id,target_role,agency_id,expires_before,expires_after)
      values(actor,verb,'allowed',new.user_id,new.role,agency,prior_expiry,new.expires_at);
  end if;
  if coalesce(prior_keys,'{}'::text[]) is distinct from coalesce(next_keys,'{}'::text[]) then
    insert into app_private.s11_audit(actor_id,action,outcome,target_user_id,target_role,agency_id,permissions_before,permissions_after)
      values(actor,'permission.changed','allowed',new.user_id,new.role,agency,coalesce(prior_keys,'{}'::text[]),next_keys);
  end if;
  return null;
end $$;
create trigger s11_role_history after insert or update on app_private.s11_role_grants
  for each row execute function app_private.s11_journal_grant();
create trigger s11_agency_history after insert or update on app_private.s11_agency_grants
  for each row execute function app_private.s11_journal_grant();

-- Provision a platform grant explicitly after verifying the original owner's current authority.
create function public.s11_set_platform_master(p_user_id uuid,p_state text,p_expires_at timestamptz,p_confirmed boolean)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=app_private.s11_actor(); prior app_private.s11_platform_masters%rowtype;
  desired app_private.s11_grant_state; verb text; code text;
begin
  if actor is null then return jsonb_build_object('ok',false,'code','AUTH_REQUIRED'); end if;
  if not app_private.s11_legacy_master(actor,true) then code:='FORBIDDEN';
  elsif p_confirmed is not true then code:='CONFIRMATION_REQUIRED'; end if;
  if code is not null then
    insert into app_private.s11_audit(actor_id,action,outcome,target_user_id) values(actor,'grant.denied','denied',p_user_id);
    return jsonb_build_object('ok',false,'code',code);
  end if;
  if p_user_id is null or p_state is null or p_state not in ('active','suspended','revoked') then
    return jsonb_build_object('ok',false,'code','INVALID_GRANT'); end if;
  desired:=p_state::app_private.s11_grant_state;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,611));
  -- This RPC manages only the new explicit grant. Legacy authority has its own revocation workflow.
  if app_private.s11_legacy_master(p_user_id) then
    insert into app_private.s11_audit(actor_id,action,outcome,target_user_id)
      values(actor,'grant.denied','denied',p_user_id);
    return jsonb_build_object('ok',false,'code','LEGACY_MASTER_MANAGED');
  end if;
  if desired='active' and ((p_expires_at is not null and (not isfinite(p_expires_at) or p_expires_at<=clock_timestamp()))
    or not exists(select from auth.users u where u.id=p_user_id and u.confirmed_at is not null and u.deleted_at is null
      and u.is_anonymous is false and app_private.employee_account_ready(u.id) is true
      and (u.banned_until is null or u.banned_until<=clock_timestamp()))) then
    return jsonb_build_object('ok',false,'code','INVALID_GRANT'); end if;
  if desired<>'active' then p_expires_at:=null; end if;
  select * into prior from app_private.s11_platform_masters where user_id=p_user_id for update;
  if (prior.user_id is null and desired<>'active') or
    (prior.state,prior.expires_at) is not distinct from (desired,p_expires_at) then
    return jsonb_build_object('ok',true,'code','OK'); end if;
  insert into app_private.s11_platform_masters(user_id,state,expires_at) values(p_user_id,desired,p_expires_at)
    on conflict (user_id) do update set state=excluded.state,expires_at=excluded.expires_at;
  verb:=case when prior.state=desired then 'grant.renewed' when desired='active' then 'platform_master.assigned'
    else 'platform_master.' || desired::text end;
  insert into app_private.s11_audit(actor_id,action,outcome,target_user_id,expires_before,expires_after)
    values(actor,verb,'allowed',p_user_id,prior.expires_at,p_expires_at);
  return jsonb_build_object('ok',true,'code','OK');
end $$;

-- Scope-changing platform operations and reserved document deletion are never assignable to an agency role.
create function app_private.s11_delegable_permissions() returns text[]
language sql immutable security invoker set search_path='' as $$
  select array['agency.view','agency.edit','user.view','user.edit','passport.view','passport.edit','visa.view',
    'visa.edit','medical.view','medical.edit','bmet.view','bmet.edit','flight.view','flight.edit','iqama.view',
    'iqama.edit','finance.receipt.view','finance.receipt.create','finance.payment.approve','finance.payment.reject',
    'finance.adjustment.create','staff.view','staff.task.view','staff.task.edit','staff.task.assign','lead.view',
    'lead.edit','lead.assign','campaign.view','campaign.edit','inquiry.view','inquiry.assign','whatsapp.view',
    'whatsapp.create','ai.view','ai.configure','report.view','report.export','finance.report.view',
    'marketing.report.view','audit.view','activity.audit','document.view','document.create']::text[]
$$;

-- Keep the database write boundary aligned with the typed application role ceilings.
create function app_private.s11_role_permissions(p_role app_private.s11_agency_role) returns text[]
language sql immutable security invoker set search_path='' as $$
  select case when p_role in ('central_admin','agency_admin') then app_private.s11_delegable_permissions()
    else array['staff.task.view','staff.task.edit','audit.view'] || case p_role
      when 'finance_staff' then array['finance.receipt.view','finance.receipt.create','finance.payment.approve',
        'finance.payment.reject','finance.adjustment.create','finance.report.view']
      when 'operations_staff' then array['passport.view','passport.edit','visa.view','visa.edit','medical.view',
        'medical.edit','bmet.view','bmet.edit','flight.view','flight.edit','iqama.view','iqama.edit',
        'document.view','document.create','whatsapp.view','whatsapp.create','report.view']
      when 'team_leader' then array['staff.view','staff.task.assign','passport.view','visa.view','medical.view',
        'bmet.view','flight.view','iqama.view','lead.view','inquiry.view','report.view']
      when 'marketing_staff' then array['lead.view','lead.edit','lead.assign','inquiry.view','inquiry.assign',
        'campaign.view','campaign.edit','marketing.report.view','whatsapp.view','whatsapp.create']
    end end
$$;
alter table app_private.s11_agency_grants add check (permissions <@ app_private.s11_role_permissions(role));

create function public.s11_set_agency_grant(p_user_id uuid,p_role text,p_agency_id text,p_state text,
  p_permissions text[],p_expires_at timestamptz,p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
  actor uuid:=app_private.s11_actor(); selected_role app_private.s11_agency_role;
  selected_state app_private.s11_grant_state; role_row app_private.s11_role_grants%rowtype;
  grant_row app_private.s11_agency_grants%rowtype;
  keys text[]; slot smallint; code text; changed_at timestamptz; conflicting_constraint text;
begin
  if actor is null then return jsonb_build_object('ok',false,'code','AUTH_REQUIRED'); end if;
  -- Do not expose target identity, assignment status, or agency existence to an unauthorized caller.
  if not app_private.s11_master(actor) then code:='FORBIDDEN';
  elsif p_confirmed is not true then code:='CONFIRMATION_REQUIRED'; end if;
  if code is not null then
    insert into app_private.s11_audit(actor_id,action,outcome,target_user_id) values(actor,'grant.denied','denied',p_user_id);
    return jsonb_build_object('ok',false,'code',code);
  end if;
  if p_user_id is null or p_role is null or p_role <> all(enum_range(null::app_private.s11_agency_role)::text[])
    or p_state is null or p_state not in ('active','revoked','suspended') or p_permissions is null
    or cardinality(p_permissions)>128 or coalesce(array_ndims(p_permissions),1)<>1 then
    return jsonb_build_object('ok',false,'code','INVALID_GRANT'); end if;
  selected_role:=p_role::app_private.s11_agency_role; selected_state:=p_state::app_private.s11_grant_state;
  if array_position(p_permissions,null) is not null or not (p_permissions <@ app_private.s11_role_permissions(selected_role))
    or (p_agency_id is null and cardinality(p_permissions)>0)
    -- The directory ID identifies the agency. Routing approval and receiving flags control lead delivery.
    or (p_agency_id is not null and not exists(select from lead_routing.agency where id=p_agency_id)) then
    return jsonb_build_object('ok',false,'code','INVALID_GRANT'); end if;
  select coalesce(array_agg(distinct k order by k),'{}'::text[]) into keys from unnest(p_permissions) k;

  -- Serialize all role and grant changes for one subject, including the initial insert.
  -- Even under an old snapshot the physical slot uniqueness constraint makes a fourth grant impossible.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,611));
  changed_at:=clock_timestamp();
  if selected_state='active' and ((p_expires_at is not null and (not isfinite(p_expires_at) or p_expires_at<=changed_at))
    or not exists(select from auth.users u where u.id=p_user_id and u.confirmed_at is not null and u.deleted_at is null
      and u.is_anonymous is false and app_private.employee_account_ready(u.id) is true
      and (u.banned_until is null or u.banned_until<=changed_at))) then
    return jsonb_build_object('ok',false,'code','INVALID_GRANT'); end if;
  select * into role_row from app_private.s11_role_grants where (user_id,role)=(p_user_id,selected_role) for update;

  -- NULL agency explicitly manages the role itself. A subject may hold Central with zero agencies.
  if p_agency_id is null then
    if role_row.user_id is null and selected_state<>'active' then return jsonb_build_object('ok',true,'code','OK'); end if;
    -- A re-grant following removal or expiry must not recover old agency permissions.
    if selected_state<>'active' or role_row.expires_at<=changed_at then
      update app_private.s11_agency_grants set state='revoked',central_slot=null,permissions='{}',expires_at=null
        where user_id=p_user_id and role=selected_role and state<>'revoked';
    end if;
    insert into app_private.s11_role_grants as r (user_id,role,state,expires_at)
      values(p_user_id,selected_role,selected_state,p_expires_at)
      on conflict (user_id,role) do update set state=excluded.state,expires_at=excluded.expires_at
      where (r.state,r.expires_at) is distinct from (excluded.state,excluded.expires_at);
    return jsonb_build_object('ok',true,'code','OK');
  end if;

  if role_row.user_id is null then
    if selected_state<>'active' then return jsonb_build_object('ok',true,'code','OK'); end if;
    insert into app_private.s11_role_grants(user_id,role,state) values(p_user_id,selected_role,'active');
  elsif selected_state='active' and (role_row.state<>'active' or role_row.expires_at<=changed_at) then
    return jsonb_build_object('ok',false,'code','ROLE_INACTIVE');
  end if;
  -- Expired grants never authorize reads. Reclaim their physical slots before allocating a new one.
  update app_private.s11_agency_grants set state='expired',central_slot=null
    where user_id=p_user_id and role=selected_role and state='active' and expires_at<=changed_at;
  select * into grant_row from app_private.s11_agency_grants
    where (user_id,role,agency_id)=(p_user_id,selected_role,p_agency_id);
  if selected_state<>'active' then
    if grant_row.user_id is null then return jsonb_build_object('ok',true,'code','OK'); end if;
    keys:='{}'; p_expires_at:=null;
  elsif selected_role='agency_admin' and exists (select from app_private.s11_agency_grants g
    where g.user_id=p_user_id and g.role=selected_role and g.state='active' and g.agency_id<>p_agency_id) then
    insert into app_private.s11_audit(actor_id,action,outcome,target_user_id,target_role,agency_id)
      values(actor,'grant.denied','denied',p_user_id,selected_role,p_agency_id);
    return jsonb_build_object('ok',false,'code','AGENCY_LIMIT');
  elsif selected_role='central_admin' then
    slot:=grant_row.central_slot;
    if slot is null then
      select n into slot from generate_series(1,3) n where not exists (
        select from app_private.s11_agency_grants g where g.user_id=p_user_id and g.central_slot=n) order by n limit 1;
      if slot is null then
        insert into app_private.s11_audit(actor_id,action,outcome,target_user_id,target_role,agency_id)
          values(actor,'grant.denied','denied',p_user_id,selected_role,p_agency_id);
        return jsonb_build_object('ok',false,'code','AGENCY_LIMIT');
      end if;
    end if;
  end if;
  insert into app_private.s11_agency_grants as g (user_id,role,agency_id,state,permissions,expires_at,central_slot)
    values(p_user_id,selected_role,p_agency_id,selected_state,keys,p_expires_at,slot)
    on conflict (user_id,role,agency_id) do update set state=excluded.state,permissions=excluded.permissions,
      expires_at=excluded.expires_at,central_slot=excluded.central_slot
    where (g.state,g.permissions,g.expires_at,g.central_slot) is distinct from
          (excluded.state,excluded.permissions,excluded.expires_at,excluded.central_slot);
  return jsonb_build_object('ok',true,'code','OK');
exception when unique_violation then
  get stacked diagnostics conflicting_constraint=constraint_name;
  if conflicting_constraint in ('s11_agency_grants_user_id_central_slot_key','s11_single_own_agency',
    's11_role_grants_pkey','s11_agency_grants_pkey') then
    -- The caller's REPEATABLE READ snapshot may predate the assignment which acquired the slot.
    -- PostgreSQL requires a fresh transaction for a definitive result or an idempotent retry.
    raise exception using errcode='40001', message='RETRY_GRANT';
  end if;
  raise;
end $$;

-- Call only inside a trusted business RPC, after it resolves the authoritative target and outcome.
-- Successful business changes and their audit row must commit in the same transaction.
create function app_private.s11_record_decision(p_action text,p_permission text,p_agency_id text,p_target_id text)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare actor uuid:=app_private.s11_actor();
begin
  if actor is null or p_action is null or p_action not in ('approval.approved','approval.rejected','access.denied')
    or p_permission is null or not (p_permission=any(app_private.s11_delegable_permissions() ||
      array['agency.create','agency.assign','agency.revoke','role.delegate','role.revoke','platform.configure','document.delete']))
    or (p_action='approval.approved' and p_permission<>'finance.payment.approve')
    or (p_action='approval.rejected' and p_permission<>'finance.payment.reject')
    or p_target_id is null or p_target_id !~ '^([1-9][0-9]{0,18}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'
    or not exists(select from lead_routing.agency where id=p_agency_id) then
    raise exception using errcode='42501',message='INVALID_AUDIT_DECISION'; end if;
  insert into app_private.s11_audit(actor_id,action,outcome,target_id,agency_id,permission_key)
    values(actor,p_action,case when p_action='access.denied' then 'denied' else 'allowed' end,
      p_target_id,p_agency_id,p_permission);
end $$;

-- Only the self-validating RPCs have authenticated EXECUTE. All grant and journal tables are private.
revoke all on function app_private.s11_actor(), app_private.s11_master(uuid), app_private.s11_legacy_master(uuid,boolean), app_private.s11_journal_grant(), app_private.s11_protect_audit(),
  app_private.s11_role_permissions(app_private.s11_agency_role), app_private.s11_delegable_permissions(),
  app_private.s11_record_decision(text,text,text,text), public.s11_access_context(), public.s11_set_platform_master(uuid,text,timestamptz,boolean),
  public.s11_set_agency_grant(uuid,text,text,text,text[],timestamptz,boolean) from public, anon, authenticated, service_role;
grant execute on function public.s11_access_context(), public.s11_set_platform_master(uuid,text,timestamptz,boolean),
  public.s11_set_agency_grant(uuid,text,text,text,text[],timestamptz,boolean) to authenticated;
notify pgrst,'reload schema';
commit;

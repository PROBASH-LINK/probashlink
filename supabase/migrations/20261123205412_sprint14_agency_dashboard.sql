-- Central installation, no seed or legacy role conversions. Changes only explicit delegated agency staff access.
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;
create or replace function app_private.s11_role_permissions(p_role app_private.s11_agency_role) returns text[]
language sql immutable security invoker set search_path='' as $$
  select case when p_role='agency_admin' then app_private.s11_delegable_permissions() || array['staff.access.assign','staff.access.revoke']
    when p_role='central_admin' then app_private.s11_delegable_permissions()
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
-- A delegated grant retains its authoritative roster binding. Existing Master grants have no such dependency.
alter table app_private.s11_agency_grants add column delegated_staff_id text;
create function app_private.s14_staff_roles() returns app_private.s11_agency_role[]
language sql immutable security invoker set search_path='' as $$
  select array['finance_staff','operations_staff','team_leader','marketing_staff']::app_private.s11_agency_role[]
$$;

-- This table records offers and the verified recipient's response. Only the existing Sprint 11 grant tables authorize access.
create table app_private.s14_invitations (
  id uuid primary key default gen_random_uuid(), agency text not null references lead_routing.agency(id),
  staff_id text not null, subject uuid not null references auth.users(id), inviter uuid not null references auth.users(id),
  role app_private.s11_agency_role not null check(role in ('finance_staff','operations_staff','team_leader','marketing_staff')), check(subject<>inviter),
  source_version text not null, created_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null,
  state text not null default 'pending' check(state in ('pending','accepted','declined','fulfilled')),
  answered_at timestamptz, fulfilled_at timestamptz
);
create index s14_invite_target on app_private.s14_invitations(agency,subject,role,created_at desc);
create index s14_invite_inbox on app_private.s14_invitations(subject,created_at desc);
alter table app_private.s14_invitations enable row level security;
revoke all on app_private.s14_invitations from public,anon,authenticated,service_role;
create trigger s14_preserve_invitations before delete or truncate on app_private.s14_invitations
  for each statement execute function app_private.s11_protect_audit();

-- A retained offer can change only through its bound recipient's single decision, then the
-- issuing administrator's fulfillment. Neither party can rewrite the offer or undo its history.
create function app_private.s14_invitation_transition() returns trigger
language plpgsql security invoker set search_path='' as $$
declare actor uuid:=app_private.s11_actor();
begin
  if actor is not null and (new.id,new.agency,new.staff_id,new.subject,new.inviter,new.role,new.created_at,new.expires_at,new.source_version)
    is not distinct from (old.id,old.agency,old.staff_id,old.subject,old.inviter,old.role,old.created_at,old.expires_at,old.source_version)
    and ((actor=old.subject and old.state='pending' and new.state in ('accepted','declined') and old.answered_at is null
      and new.answered_at is not null and new.fulfilled_at is null)
      or (actor=old.inviter and old.state='accepted' and new.state='fulfilled' and old.fulfilled_at is null
        and new.fulfilled_at is not null and old.answered_at is not distinct from new.answered_at)) then return new; end if;
  raise insufficient_privilege;
end $$;
revoke all on function app_private.s14_invitation_transition() from public,anon,authenticated,service_role;
create trigger s14_invitation_transition before update on app_private.s14_invitations
  for each row execute function app_private.s14_invitation_transition();

create function app_private.s14_verified_staff(agency text,staff_id text,subject uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select from lead_routing.staff s join auth.users u on u.id=s.auth_user_id
    where (s.agency,s.id,s.auth_user_id)=($1,$2,$3) and s.active and not s.suspended
      and s.membership_verified_until>statement_timestamp() and app_private.s12_eligible_user(u))
$$;

-- Filter only the new Agency Admin-originated grants. A roster remap, revocation, or suspension
-- takes effect immediately in all Sprint 11 consumers, including after the recipient already signed in.
create or replace function public.s11_access_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare context jsonb:=app_private.s11_access_context(); active_grants jsonb;
begin
  select coalesce(jsonb_agg(g.item order by g.seq),'[]'::jsonb) into active_grants
    from jsonb_array_elements(context->'grants') with ordinality g(item,seq)
    join app_private.s11_agency_grants actual on actual.user_id=(context->>'userId')::uuid
      and actual.agency_id=g.item->>'agencyId' and actual.role::text=g.item->>'role'
    where not exists(select from app_private.s12_agency_access a where a.agency_id=actual.agency_id and a.state='suspended')
      and (actual.delegated_staff_id is null or app_private.s14_verified_staff(actual.agency_id,actual.delegated_staff_id,actual.user_id));
  return jsonb_set(context,'{grants}',active_grants);
end $$;

-- Master review and version checks must reflect the same current roster decision as the staff session.
create or replace function app_private.s12_grant_detail(subject uuid) returns jsonb
language plpgsql stable security invoker set search_path='' set timezone='UTC' as $$
declare account jsonb; ready boolean; legacy boolean; detail jsonb; watermark bigint;
begin
  select jsonb_build_object('id',u.id,'label',app_private.s12_user_label(u),'active',app_private.s12_eligible_user(u)),
    app_private.s12_eligible_user(u) into account,ready from auth.users u where u.id=subject and u.deleted_at is null and u.is_anonymous is false;
  if account is null then raise exception using errcode='P0002',message='USER_NOT_FOUND'; end if;
  legacy:=app_private.s11_legacy_master(subject);
  select jsonb_build_object('user',account,'master',jsonb_build_object('legacy',legacy,'effective',ready and
      (legacy or (m.state='active' and (m.expires_at is null or m.expires_at>statement_timestamp()))) is true,
      'state',m.state,'expiresAt',m.expires_at),
    'roles',coalesce((select jsonb_agg(jsonb_build_object('role',r.role,'state',r.state,'expiresAt',r.expires_at,
      'effective',ready and r.state='active' and (r.expires_at is null or r.expires_at>statement_timestamp())) order by r.role)
      from app_private.s11_role_grants r where r.user_id=subject),'[]'::jsonb),
    'grants',coalesce((select jsonb_agg(jsonb_build_object('role',g.role,'agencyId',g.agency_id,'state',g.state,
      'expiresAt',g.expires_at,'permissions',g.permissions,'effective',ready and r.state='active' and g.state='active'
      and (r.expires_at is null or r.expires_at>statement_timestamp()) and (g.expires_at is null or g.expires_at>statement_timestamp())
      and coalesce(a.state,'active')='active' and (g.delegated_staff_id is null
        or app_private.s14_verified_staff(g.agency_id,g.delegated_staff_id,g.user_id))) order by g.role,g.agency_id)
      from app_private.s11_agency_grants g join app_private.s11_role_grants r using(user_id,role)
      left join app_private.s12_agency_access a on a.agency_id=g.agency_id where g.user_id=subject),'[]'::jsonb)) into detail
    from (values(subject)) v(id) left join app_private.s11_platform_masters m on m.user_id=v.id;
  -- The journal watermark prevents A→B→A edits from accepting an earlier review. Actual effective state catches expiry.
  select coalesce(max(id),0) into watermark from app_private.s11_audit where target_user_id=subject and outcome='allowed';
  return detail || jsonb_build_object('version',encode(sha256(convert_to((detail || jsonb_build_object('revision',watermark))::text,'UTF8')),'hex'));
end $$;

-- Preserve the existing verified Master writer and CAS behavior, including its original zero-to-three limits.
create or replace function public.s11_set_agency_grant(p_user_id uuid,p_role text,p_agency_id text,p_state text,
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
      expires_at=excluded.expires_at,central_slot=excluded.central_slot,
      -- A material active Master reissue establishes independent authority. The WHERE below
      -- intentionally leaves a delegated roster binding intact on an exact no-op.
      delegated_staff_id=case when excluded.state='active' then null else g.delegated_staff_id end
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

create function app_private.s14_admin_grant(subject uuid) returns app_private.s11_agency_grants
language sql stable security invoker set search_path='' as $$
  select g.* from app_private.s11_agency_grants g join app_private.s11_role_grants r using(user_id,role)
    join auth.users u on u.id=g.user_id
    where g.user_id=$1 and g.role='agency_admin' and g.state='active' and r.state='active'
      and (r.expires_at is null or r.expires_at>statement_timestamp()) and (g.expires_at is null or g.expires_at>statement_timestamp())
      and app_private.s12_eligible_user(u)
      and (select count(*) from app_private.s11_agency_grants x where x.user_id=g.user_id and x.role=g.role
        and x.state='active' and (x.expires_at is null or x.expires_at>statement_timestamp()))=1
      and not exists(select from app_private.s12_agency_access a where a.agency_id=g.agency_id and a.state='suspended')
$$;

create function app_private.s14_own(agency text default null) returns app_private.s11_agency_grants
language plpgsql stable security invoker set search_path='' as $$
declare actor uuid:=app_private.s11_actor(); g app_private.s11_agency_grants;
begin
  if actor is null then raise exception using errcode='28000',message='AUTH_REQUIRED'; end if;
  g:=app_private.s14_admin_grant(actor);
  if g.user_id is null or ($1 is not null and g.agency_id<>$1) then raise insufficient_privilege; end if;
  return g;
end $$;

create function public.s14_agency_context() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g app_private.s11_agency_grants:=app_private.s14_own();
begin
  return (select jsonb_build_object('userId',g.user_id,'asOf',statement_timestamp(),'agencies',jsonb_build_array(
    jsonb_build_object('id',a.id,'name',coalesce(nullif(btrim(p.display_name),''),a.id),'permissions',g.permissions,
    'state',case when s.revision>0 then 'active' else 'inherited' end))) from lead_routing.agency a
    left join lead_routing.marketplace_profile p on p.agency=a.id left join app_private.s12_agency_access s on s.agency_id=a.id
    where a.id=g.agency_id);
end $$;

-- Only a current routing identity that is independent of the administrator may receive a staff role.
-- Master, Central, and Agency Admin identities are protected even when the selected staff role is ordinary.
create function app_private.s14_manageable(agency text,staff_id text,subject uuid,actor uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select $3<>$4 and app_private.s14_verified_staff($1,$2,$3) and not app_private.s11_master($3)
    and not exists(select from app_private.s11_role_grants r where r.user_id=$3 and r.role in ('central_admin','agency_admin')
      and r.state='active' and (r.expires_at is null or r.expires_at>statement_timestamp()))
$$;

create function app_private.s14_source_version(agency text,staff_id text,subject uuid,role_name app_private.s11_agency_role,issuer uuid)
returns text language sql stable security invoker set search_path='' set timezone='UTC' as $$
  select encode(sha256(convert_to(jsonb_build_array($1,$2,$3,$4,$5,
    (select max(a.id) from app_private.s11_audit a where a.target_user_id=$5 and a.outcome='allowed'
      and a.target_role='agency_admin' and (a.agency_id is null or a.agency_id=$1)),
    coalesce((select a.revision from app_private.s12_agency_access a where a.agency_id=$1),0),
    (select max(a.id) from app_private.s11_audit a where a.target_user_id=$3 and a.outcome='allowed'
      and (a.target_role=$4 or a.action like 'platform_master.%') and (a.agency_id is null or a.agency_id=$1)),
    (select row(s.active,s.suspended,s.membership_verified_until,s.auth_user_id)::text from lead_routing.staff s
      where (s.agency,s.id)=($1,$2)),
    (select r.state::text from app_private.s11_role_grants r where r.user_id=$3 and r.role=$4 and
      (r.expires_at is null or r.expires_at>statement_timestamp())))::text,'UTF8')),'hex')
$$;

create function app_private.s14_invite_state(i app_private.s14_invitations) returns text
language sql stable security invoker set search_path='' as $$
  select case when i.state in ('declined','fulfilled') then i.state
    when i.expires_at<=statement_timestamp() or i.source_version<>app_private.s14_source_version(i.agency,i.staff_id,i.subject,i.role,i.inviter)
      or not app_private.s14_manageable(i.agency,i.staff_id,i.subject,i.inviter)
      or not exists(select from app_private.s14_admin_grant(i.inviter) g where g.agency_id=i.agency
        and g.permissions @> array['staff.view','staff.access.assign']) then 'expired' else i.state end
$$;

create function app_private.s14_member(agency text,staff_position bigint,g app_private.s11_agency_grants)
returns jsonb language plpgsql stable security invoker set search_path='' set timezone='UTC' as $$
declare s lead_routing.staff; manageable boolean; can_assign boolean; can_revoke boolean; rolename app_private.s11_agency_role;
  assigns jsonb:='{}'; offers jsonb:='[]'; grants jsonb:='[]'; label text; revision text;
begin
  if g.agency_id is distinct from agency or not ('staff.view'=any(g.permissions)) then raise insufficient_privilege; end if;
  select * into strict s from lead_routing.staff r where r.agency=$1 and r.position=$2;
  manageable:=app_private.s14_manageable(agency,s.id,s.auth_user_id,g.user_id);
  can_assign:=manageable and 'staff.access.assign'=any(g.permissions);
  can_revoke:=manageable and 'staff.access.revoke'=any(g.permissions);
  label:='রাউটিং কর্মী #'||s.position;
  if to_regclass('lead_routing.phase4_staff_roster') is not null then
    select coalesce(nullif(btrim(left(r.staff_name,120)),''),label) into label from (values(1)) stub(v)
      left join lead_routing.phase4_staff_roster r on (r.agency,r.staff)=($1,s.id);
  end if;
  if manageable then
    foreach rolename in array app_private.s14_staff_roles() loop
      assigns:=assigns||jsonb_build_object(rolename,case when can_assign then array(select k from unnest(app_private.s11_role_permissions(rolename)) k
        where k=any(g.permissions) order by k) else '{}'::text[] end);
    end loop;
    select coalesce(jsonb_agg(jsonb_build_object('role',x.role,'state',case
      when x.state='active' and (x.expires_at<=statement_timestamp() or r.expires_at<=statement_timestamp()) then 'expired'
      when x.state='active' and r.state<>'active' then r.state::text
      when x.state='active' and x.delegated_staff_id is not null and x.delegated_staff_id<>s.id then 'suspended' else x.state::text end,
      'permissions',x.permissions,'effectivePermissions',case when x.state='active' and r.state='active'
        and (x.expires_at is null or x.expires_at>statement_timestamp()) and (r.expires_at is null or r.expires_at>statement_timestamp())
        and (x.delegated_staff_id is null or x.delegated_staff_id=s.id) then x.permissions else '{}'::text[] end,
      'expiresAt',least(x.expires_at,r.expires_at)) order by x.role),'[]') into grants
      from app_private.s11_agency_grants x join app_private.s11_role_grants r using(user_id,role)
      where x.agency_id=$1 and x.user_id=s.auth_user_id and x.role=any(app_private.s14_staff_roles());
    select coalesce(jsonb_agg(x.item order by x.at desc,x.id),'[]') into offers from (
      select i.id,i.created_at at,jsonb_build_object('id',i.id,'role',i.role,'state',v.state,'createdAt',i.created_at,
        'issuedByMe',i.inviter=g.user_id,'canFulfill',can_assign and i.inviter=g.user_id and v.state='accepted') item
      from app_private.s14_invitations i cross join lateral (select app_private.s14_invite_state(i) state) v
      where (i.agency,i.staff_id,i.subject)=($1,s.id,s.auth_user_id) order by i.created_at desc,i.id limit 40) x;
  end if;
  revision:=encode(sha256(convert_to(jsonb_build_array(agency,s.id,s.auth_user_id,manageable,grants,offers,assigns,can_revoke,
    (select max(a.id) from app_private.s11_audit a where a.target_user_id=s.auth_user_id and a.outcome='allowed'
      and (a.agency_id is null or a.agency_id=$1)))::text,'UTF8')),'hex');
  return jsonb_build_object('agencyId',agency,'staffId',s.position::text,'label',label,'manageable',manageable,
    'revision',revision,'grants',grants,'assignable',assigns,'canAssign',can_assign,'canRevoke',can_revoke,'invitations',offers);
exception when no_data_found or too_many_rows then raise insufficient_privilege;
end $$;

create function public.s14_agency_staff_member(p_agency text,p_staff_id bigint) returns jsonb
language sql stable security definer set search_path='' as $$
  select app_private.s14_member($1,$2,app_private.s14_own($1))
$$;

-- Use the same per-user lock namespace as the Master writer. A tuple write also protects a
-- transaction which already established an older REPEATABLE READ snapshot before waiting.
create function app_private.s14_lock(agency text,issuer uuid,subject uuid) returns void
language plpgsql volatile security invoker set search_path='' as $$
declare participant uuid;
begin
  for participant in select distinct id from unnest(array[issuer,subject]) id order by id loop
    perform pg_advisory_xact_lock(hashtextextended(participant::text,611));
  end loop;
  perform app_private.s12_lock_agency(agency);
  insert into app_private.s12_last_grant_write as w(user_id) values(subject)
    on conflict(user_id) do update set revision=w.revision;
  perform 1 from app_private.s11_role_grants r where r.user_id=issuer and r.role='agency_admin' for share;
  perform 1 from app_private.s11_agency_grants g where (g.user_id,g.agency_id,g.role)=(issuer,$1,'agency_admin') for share;
  perform 1 from auth.users u where u.id in (issuer,subject) order by u.id for share;
  perform 1 from auth.sessions s where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid() for share;
end $$;

create function app_private.s14_locked_staff(agency text,staff_position bigint) returns lead_routing.staff
language plpgsql volatile security invoker set search_path='' as $$
declare g app_private.s11_agency_grants:=app_private.s14_own(agency); s lead_routing.staff; subject uuid;
begin
  if agency is null or not ('staff.view'=any(g.permissions)) then raise insufficient_privilege; end if;
  select r.auth_user_id into strict subject from lead_routing.staff r where r.agency=$1 and r.position=$2;
  perform app_private.s14_lock(agency,g.user_id,subject);
  g:=app_private.s14_own(agency);
  select * into strict s from lead_routing.staff r where r.agency=$1 and r.position=$2 and r.auth_user_id=subject for share;
  if not ('staff.view'=any(g.permissions)) then raise insufficient_privilege; end if;
  return s;
exception when no_data_found or too_many_rows then raise insufficient_privilege;
end $$;

create function app_private.s14_transition(p_agency text,p_staff_id bigint,p_role text,p_state text,p_permissions text[],
  p_expected text,p_confirmed boolean,p_invite boolean) returns jsonb
language plpgsql volatile security invoker set search_path='' as $$
declare
  s lead_routing.staff:=app_private.s14_locked_staff(p_agency,p_staff_id);
  g app_private.s11_agency_grants:=app_private.s14_own(p_agency); role_name app_private.s11_agency_role;
  desired app_private.s11_grant_state; role_row app_private.s11_role_grants; existing app_private.s11_agency_grants;
  current_member jsonb; keys text[]; code text; fp text; next_version text; invite app_private.s14_invitations;
  expiry timestamptz; target_user uuid:=s.auth_user_id; actor uuid:=g.user_id;
begin
  if not app_private.s14_manageable(p_agency,s.id,target_user,actor) or
    not ((case when p_invite or p_state='active' then 'staff.access.assign' else 'staff.access.revoke' end)=any(g.permissions)) then code:='FORBIDDEN';
  elsif p_confirmed is not true then code:='CONFIRMATION_REQUIRED';
  elsif p_role is null or not (p_role=any(app_private.s14_staff_roles()::text[]))
    or p_state is null or p_state not in ('active','revoked','suspended') or p_permissions is null
    or coalesce(array_ndims(p_permissions),1)<>1 or cardinality(p_permissions)>64 or array_position(p_permissions,null) is not null
    or (p_state<>'active' and cardinality(p_permissions)>0) or p_expected is null or p_expected !~ '^[0-9a-f]{64}$' then code:='INVALID_GRANT';
  end if;
  if code is not null then return app_private.s12_denied(actor,target_user,p_agency,code); end if;
  role_name:=p_role::app_private.s11_agency_role; desired:=p_state::app_private.s11_grant_state;
  select coalesce(array_agg(distinct k order by k),'{}') into keys from unnest(p_permissions) k;
  if not (keys <@ app_private.s11_role_permissions(role_name) and keys <@ g.permissions) then
    return app_private.s12_denied(actor,target_user,p_agency,'FORBIDDEN'); end if;
  select * into role_row from app_private.s11_role_grants r where (r.user_id,r.role)=(target_user,role_name) for update;
  select * into existing from app_private.s11_agency_grants a where (a.user_id,a.role,a.agency_id)=(target_user,role_name,p_agency) for update;
  if not p_invite and desired='active' and existing.user_id is not null and (not (existing.permissions <@ g.permissions)
    or (not (existing.permissions <@ keys) and not ('staff.access.revoke'=any(g.permissions)))) then return app_private.s12_denied(actor,target_user,p_agency,'FORBIDDEN'); end if;
  if desired='active' and role_row.user_id is not null and (role_row.state<>'active' or role_row.expires_at<=statement_timestamp()) then
    return app_private.s12_denied(actor,target_user,p_agency,'ROLE_INACTIVE'); end if;
  current_member:=app_private.s14_member(p_agency,p_staff_id,g);
  fp:=encode(sha256(convert_to(jsonb_build_array('s14',p_agency,s.id,target_user,p_role,p_state,keys,p_expected,p_invite)::text,'UTF8')),'hex');
  if current_member->>'revision'<>p_expected then
    if exists(select from app_private.s12_last_grant_write w where w.user_id=target_user and w.actor_id=actor
      and w.request_hash=fp and w.result_version=current_member->>'revision') then return jsonb_build_object('ok',true,'code','OK'); end if;
    return jsonb_build_object('ok',false,'code','STALE_VERSION');
  end if;
  if p_invite or desired='active' then
    select * into invite from app_private.s14_invitations i where (i.agency,i.staff_id,i.subject,i.inviter,i.role)=(p_agency,s.id,target_user,actor,role_name)
      and app_private.s14_invite_state(i) in ('pending','accepted') order by i.created_at desc,i.id limit 1 for update;
  end if;
  if p_invite then
    if existing.state='active' and (existing.delegated_staff_id is null or existing.delegated_staff_id=s.id) and (existing.expires_at is null or existing.expires_at>statement_timestamp()) then
      return jsonb_build_object('ok',false,'code','ALREADY_ACTIVE'); end if;
    if invite.id is null then
      select least(statement_timestamp()+interval '7 days',g.expires_at,r.expires_at,s.membership_verified_until) into expiry
        from app_private.s11_role_grants r where (r.user_id,r.role)=(actor,'agency_admin');
      insert into app_private.s14_invitations(agency,staff_id,subject,inviter,role,source_version,expires_at)
        values(p_agency,s.id,target_user,actor,role_name,app_private.s14_source_version(p_agency,s.id,target_user,role_name,actor),expiry);
    end if;
  else
    if desired='active' and (existing.user_id is null or existing.state<>'active' or existing.expires_at<=statement_timestamp()
        or (existing.delegated_staff_id is not null and existing.delegated_staff_id<>s.id)) then
      if invite.state is distinct from 'accepted' then return app_private.s12_denied(actor,target_user,p_agency,'INVITATION_REQUIRED'); end if;
      update app_private.s14_invitations set state='fulfilled',fulfilled_at=clock_timestamp() where id=invite.id;
    end if;
    if role_row.user_id is null and desired='active' then
      -- A new parent with no other children can confer no other agency rights. Never reactivate an existing parent.
      insert into app_private.s11_role_grants(user_id,role,state) values(target_user,role_name,'active');
    end if;
    if desired='active' then
      select least(s.membership_verified_until,g.expires_at,a.expires_at,
        case when existing.expires_at>statement_timestamp() then existing.expires_at end) into expiry
        from app_private.s11_role_grants a where (a.user_id,a.role)=(actor,'agency_admin');
      insert into app_private.s11_agency_grants as x(user_id,role,agency_id,state,permissions,expires_at,delegated_staff_id)
        values(target_user,role_name,p_agency,desired,keys,expiry,s.id)
        on conflict(user_id,role,agency_id) do update set state=excluded.state,permissions=excluded.permissions,
          expires_at=excluded.expires_at,delegated_staff_id=excluded.delegated_staff_id
        where (x.state,x.permissions,x.expires_at,x.delegated_staff_id) is distinct from
          (excluded.state,excluded.permissions,excluded.expires_at,excluded.delegated_staff_id);
    elsif existing.user_id is not null then
      update app_private.s11_agency_grants set state=desired,permissions='{}',expires_at=null
        where (user_id,role,agency_id)=(target_user,role_name,p_agency) and state<>desired;
    end if;
  end if;
  next_version:=app_private.s14_member(p_agency,p_staff_id,g)->>'revision';
  update app_private.s12_last_grant_write set actor_id=actor,request_hash=fp,result_version=next_version where user_id=target_user;
  return jsonb_build_object('ok',true,'code','OK');
end $$;

create function public.s14_agency_staff_access(p_agency text,p_staff_id bigint,p_role text,p_state text,p_permissions text[],
  p_expected text,p_confirmed boolean) returns jsonb language sql volatile security definer set search_path='' as $$
  select app_private.s14_transition($1,$2,$3,$4,$5,$6,$7,false)
$$;
create function public.s14_agency_invite(p_agency text,p_staff_id bigint,p_role text,p_expected text,p_confirmed boolean)
returns jsonb language sql volatile security definer set search_path='' as $$
  select app_private.s14_transition($1,$2,$3,'active','{}',$4,$5,true)
$$;

create function public.s14_my_invitations() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=app_private.s11_actor(); items jsonb;
begin
  if actor is null then raise exception using errcode='28000',message='AUTH_REQUIRED'; end if;
  select coalesce(jsonb_agg(x.item order by x.at desc,x.id),'[]') into items from (
    select i.id,i.created_at at,jsonb_build_object('id',i.id,'agencyId',i.agency,'agencyName',coalesce(nullif(btrim(p.display_name),''),i.agency),
      'role',i.role,'state',app_private.s14_invite_state(i),'createdAt',i.created_at,'expiresAt',i.expires_at) item
    from app_private.s14_invitations i left join lead_routing.marketplace_profile p on p.agency=i.agency
    where i.subject=actor and app_private.s14_verified_staff(i.agency,i.staff_id,actor)
    order by i.created_at desc,i.id limit 50) x;
  return jsonb_build_object('invitations',items);
end $$;

create function public.s14_answer_invitation(p_id uuid,p_accept boolean,p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=app_private.s11_actor(); i app_private.s14_invitations; desired text;
begin
  if actor is null then raise exception using errcode='28000',message='AUTH_REQUIRED'; end if;
  select * into i from app_private.s14_invitations where id=p_id and subject=actor;
  if i.id is null then raise insufficient_privilege; end if;
  if p_confirmed is not true or p_accept is null then return jsonb_build_object('ok',false,'code','CONFIRMATION_REQUIRED'); end if;
  perform app_private.s14_lock(i.agency,i.inviter,actor);
  perform 1 from lead_routing.staff s where (s.agency,s.id,s.auth_user_id)=(i.agency,i.staff_id,actor) for share;
  if app_private.s11_actor() is distinct from actor then raise insufficient_privilege; end if;
  select * into i from app_private.s14_invitations where id=p_id and subject=actor for update;
  desired:=case when p_accept then 'accepted' else 'declined' end;
  if app_private.s14_invite_state(i)='expired' then return jsonb_build_object('ok',false,'code','INVITATION_EXPIRED'); end if;
  if i.state=desired then return jsonb_build_object('ok',true,'code','OK'); end if;
  if i.state<>'pending' then return jsonb_build_object('ok',false,'code','STALE_VERSION'); end if;
  update app_private.s14_invitations set state=desired,answered_at=clock_timestamp() where id=p_id;
  return jsonb_build_object('ok',true,'code','OK');
end $$;

-- The shared journal keeps the verified acting user. Its only non-Master path is an exact verified
-- staff record under the issuing administrator's own agency. Parent role reactivation is always forbidden.
create function app_private.s14_journal_allowed(actor uuid,target_user uuid,role_name app_private.s11_agency_role,agency text,
  new_state app_private.s11_grant_state,new_keys text[],operation text) returns boolean
language plpgsql stable security invoker set search_path='' as $$
declare g app_private.s11_agency_grants:=app_private.s14_admin_grant(actor);
begin
  if actor is distinct from app_private.s11_actor() or g.user_id is null or not role_name=any(app_private.s14_staff_roles())
    or g.agency_id is distinct from coalesce(agency,g.agency_id)
    or not (g.permissions @> array['staff.view',case when new_state='active' then 'staff.access.assign' else 'staff.access.revoke' end])
    or not (coalesce(new_keys,'{}') <@ g.permissions and coalesce(new_keys,'{}') <@ app_private.s11_role_permissions(role_name))
    or not exists(select from lead_routing.staff s where s.agency=g.agency_id and s.auth_user_id=target_user
      and app_private.s14_manageable(s.agency,s.id,target_user,actor)) then return false; end if;
  if agency is null then
    return operation='INSERT' and new_state='active' and exists(select from app_private.s14_invitations i
      where (i.agency,i.subject,i.inviter,i.role)=(g.agency_id,target_user,actor,role_name) and i.state='fulfilled'
        and i.fulfilled_at>=transaction_timestamp());
  end if;
  return true;
end $$;

create or replace function app_private.s11_journal_grant() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  actor uuid := app_private.s11_actor();
  agency text; verb text; prior_keys text[]; next_keys text[]; prior_expiry timestamptz;
begin

  if tg_op='UPDATE' then prior_expiry:=old.expires_at; end if;
  if tg_table_name='s11_agency_grants' then
    agency:=new.agency_id; next_keys:=new.permissions;
    if tg_op='UPDATE' then prior_keys:=old.permissions; end if;
  end if;
  if actor is null or not (app_private.s11_master(actor) or app_private.s14_journal_allowed(actor,new.user_id,new.role,
    agency,new.state,next_keys,tg_op)) then raise insufficient_privilege; end if;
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

create function app_private.s14_source_page(agency text,section text,q text,filter_status text,page_offset int,page_size int,keys jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare source_sql text; result_state text; label text; required_key text; total bigint; items jsonb:='[]'; metrics jsonb;
begin
  select x.title,x.permission into strict label,required_key from (values
    ('conversations','অফিশিয়াল ইনবক্সে নির্ধারিত সাম্প্রতিক বার্তা','whatsapp.view'),
    ('notifications','অফিশিয়াল ইনবক্সে সাম্প্রতিক বহির্গামী বার্তার অবস্থা','whatsapp.view'),
    ('profile','এজেন্সির প্রকাশনা প্রোফাইল','agency.view'),('preferences','ইনকোয়ারি গ্রহণের সেটিংস','agency.view')
    ) x(name,title,permission) where x.name=section;
  if not (keys ? required_key) then result_state:='denied';
  else begin
    if section in ('conversations','notifications') then
      -- The authorized Official Meta RPC has its own verified assignment check and a 200-message recent window.
      -- Select metadata from that same result. No peer, sender account, body, attachment, location, or provider ID leaves here.
      source_sql:=$q$select m.received_at at, m.direction||'-'||m.id id,
        case m.channel when 'whatsapp' then 'WhatsApp' else 'Messenger' end||' · ইনকোয়ারি #'||m.inquiry label,
        case when m.direction='inbound' then 'received'
          when m.delivery_status in ('queued','sending','accepted','sent','delivered','read','failed','uncertain') then m.delivery_status
          else 'unknown' end status,null::text detail
        from public.official_meta_staff_messages($1) m
        where m.channel in ('whatsapp','messenger') and m.direction in ('inbound','outbound')
          and m.inquiry ~ '^[1-9][0-9]{0,18}$' and ($6='conversations' or m.direction='outbound')$q$;
    elsif section='profile' then
      source_sql:=$q$select null::timestamptz at,'profile' id,coalesce(nullif(btrim(p.display_name),''),p.agency) label,
        case when p.published then 'published' else 'unpublished' end status,
        nullif(concat_ws(' · ',case p.kind when 'recruiting' then 'রিক্রুটিং' when 'travel' then 'ট্রাভেল' end,
          nullif(left(btrim(p.registration),80),'')),'') detail from lead_routing.marketplace_profile p where p.agency=$1$q$;
    else
      source_sql:=$q$select null::timestamptz at,t.id,t.label,t.status,null::text detail from lead_routing.agency a
        cross join lateral (values ('routing-approval','ইনকোয়ারি রাউটিং অনুমোদন',case when a.approved then 'approved' else 'not_approved' end),
          ('routing-receiving','ইনকোয়ারি গ্রহণ',case when a.receiving then 'enabled' else 'disabled' end),
          ('routing-verification','রাউটিং সংযোগ যাচাই',case when a.connection_verified_until>statement_timestamp()
            then 'verified' else 'unverified' end)) t(id,label,status) where a.id=$1$q$;
    end if;
    execute 'with matched as (select * from ('||source_sql||') s where
      ($2='''' or position(lower($2) in lower(label))>0 or id=$2) and ($3='''' or status=$3)),
      page as (select * from matched order by at desc nulls last,id limit $5 offset $4)
      select (select count(*) from matched),coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        ''id'',id,''label'',label,''status'',status,''detail'',detail,''updatedAt'',at)) order by at desc nulls last,id),''[]''::jsonb) from page'
      into total,items using agency,q,filter_status,page_offset,page_size,section;
    result_state:=case when total=0 then 'empty' else 'available' end;
  exception when undefined_table or undefined_column or undefined_function or invalid_schema_name or insufficient_privilege then
    result_state:='unavailable';
  end; end if;
  metrics:=jsonb_build_array(app_private.s13_metric(section,label,to_jsonb(total),result_state));
  return jsonb_build_object('agencyId',agency,'section',section,'asOf',statement_timestamp(),'state',result_state,'total',total,
    'rows',items,'metrics',metrics,'hasMore',coalesce(total>page_offset+page_size,false));
end $$;

-- The management source contains both appointments and the remote-staff referral/commission
-- workflow. A parseable date alone does not distinguish those workflows: the latter also writes dates.
create function app_private.s14_appointment_date(raw text) returns date
language plpgsql immutable strict security invoker set search_path='' as $$
declare first_day date; day_number int; proposed date;
begin
  if raw !~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then return null; end if;
  first_day:=make_date(left(raw,4)::int,substring(raw,6,2)::int,1);
  day_number:=right(raw,2)::int;
  proposed:=first_day+(day_number-1);
  if extract(day from proposed)<>day_number then return null; end if;
  return proposed;
end $$;

create function app_private.s14_interviews(agency text,q text,filter_status text,page_offset int,page_size int,keys jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' set datestyle='ISO, YMD' as $$
declare total bigint; rows_json jsonb:='[]'; metric_state text:='unavailable'; record_state text;
  can_read_rows boolean:=keys ?& array['report.view','passport.view']; label text:='নির্ধারিত ইন্টারভিউ';
begin
  if not (keys ? 'report.view') then metric_state:='denied';
  elsif not can_read_rows and (q<>'' or filter_status<>'' or page_offset<>0) then raise insufficient_privilege;
  elsif agency='alislah' and app_private.s13_business_schema(agency,'processing')='public' and exists(
    select from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='interview_list' and c.relkind in ('r','p') and c.relrowsecurity) then begin
    with appointments as (
      select i.id::text id,app_private.s14_appointment_date(btrim(i.appointment_date::text)) scheduled_date,
        lower(btrim(coalesce(i.result::text,''))) outcome
      from public.interview_list i where i.id::text ~ '^[1-9][0-9]{0,18}$'
    ), visible as (
      select a.id,a.scheduled_date,'ইন্টারভিউ #'||a.id label,case
        when a.outcome in ('','pending','scheduled') then 'scheduled'
        when a.outcome='selected' then 'selected'
        when a.outcome in ('not selected','not_selected','rejected') then 'not_selected'
        when a.outcome in ('cancelled','canceled') then 'cancelled'
        else 'other' end status
      from appointments a where a.scheduled_date is not null and a.outcome not in
        ('sent to hq','passed','withdraw requested','commission cleared')
    ), matched as (
      select * from visible v where (q='' or v.id=q or position(lower(q) in lower(v.label))>0)
        and (filter_status='' or v.status=filter_status)
    ), page as (
      select * from matched v where can_read_rows order by v.scheduled_date desc,v.id::numeric desc limit page_size offset page_offset
    )
    select (select count(*) from matched),coalesce(jsonb_agg(jsonb_build_object('id',p.id,'label',p.label,
      'status',p.status,'detail',to_char(p.scheduled_date,'YYYY-MM-DD')) order by p.scheduled_date desc,p.id::numeric desc),'[]')
      into total,rows_json from page p;
    metric_state:=case when total=0 then 'empty' else 'available' end;
  exception when undefined_table or undefined_column or undefined_function or insufficient_privilege then
    total:=null;rows_json:='[]';
  end; end if;
  record_state:=case when metric_state='denied' then 'denied' when can_read_rows then metric_state else 'unavailable' end;
  return jsonb_build_object('agencyId',agency,'section','interviews','asOf',statement_timestamp(),'state',record_state,
    'total',case when can_read_rows then total end,'rows',rows_json,'hasMore',can_read_rows and page_size>0 and coalesce(total>page_offset+page_size,false),
    'metrics',jsonb_build_array(app_private.s13_metric('interviews',label,to_jsonb(total),metric_state)));
end $$;

create function public.s14_agency_workspace(p_agency text,p_section text,p_query text,p_status text,p_offset int,p_limit int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g app_private.s11_agency_grants:=app_private.s14_own(p_agency); keys jsonb:=to_jsonb(g.permissions);
  part text; data jsonb; metrics jsonb:='[]'; pending_n bigint; approval_n bigint;
begin
  if p_agency is null or p_query is null or length(p_query)>80 or p_status is null or length(p_status)>40 or p_offset is null
    or p_offset not between 0 and 100000 or p_limit is null or p_limit not between 1 and 50 or p_section is null then
    raise exception using errcode='22023',message='INVALID_PAGE'; end if;
  if p_section='overview' then
    foreach part in array array['staff','tasks','leads','inquiries','passport','visa','medical','bmet','flight','iqama','documents','finance','financeReport','audit'] loop
      data:=app_private.s13_page(p_agency,part,'','',0,0,keys); metrics:=metrics||(data->'metrics');
    end loop;
    foreach part in array array['conversations','notifications'] loop
      data:=app_private.s14_source_page(p_agency,part,'','',0,0,keys); metrics:=metrics||(data->'metrics');
    end loop;
    data:=app_private.s14_interviews(p_agency,'','',0,0,keys); metrics:=metrics||(data->'metrics');
    if keys ?& array['staff.view','staff.access.assign'] then
      select count(*) filter(where i.state='pending' and app_private.s14_invite_state(i)='pending'),
        count(*) filter(where i.state='accepted' and i.inviter=g.user_id and app_private.s14_invite_state(i)='accepted')
        into pending_n,approval_n from app_private.s14_invitations i where i.agency=p_agency and i.state in ('pending','accepted');
    end if;
    metrics:=metrics||jsonb_build_array(app_private.s13_metric('pendingInvitations','উত্তরের অপেক্ষায় কর্মী আমন্ত্রণ',to_jsonb(pending_n),
      case when pending_n is null then 'denied' when pending_n=0 then 'empty' else 'available' end),
      app_private.s13_metric('pendingStaffApprovals','চূড়ান্ত অনুমোদনের অপেক্ষায় গৃহীত কর্মী আমন্ত্রণ',to_jsonb(approval_n),
      case when approval_n is null then 'denied' when approval_n=0 then 'empty' else 'available' end));
    return jsonb_build_object('agencyId',p_agency,'section',p_section,'asOf',statement_timestamp(),'state','available',
      'total',null,'rows','[]'::jsonb,'metrics',metrics,'hasMore',false);
  elsif p_section='interviews' then
    data:=app_private.s14_interviews(p_agency,btrim(p_query),btrim(p_status),p_offset,p_limit,keys);
  elsif p_section in ('conversations','notifications','profile','preferences') then
    data:=app_private.s14_source_page(p_agency,p_section,btrim(p_query),btrim(p_status),p_offset,p_limit,keys);
  else data:=app_private.s13_page(p_agency,p_section,btrim(p_query),btrim(p_status),p_offset,p_limit,keys); end if;
  if data->>'state'='denied' then raise insufficient_privilege; end if;
  return data;
end $$;

create function app_private.s14_task_status(selected_role app_private.s11_agency_role,p_agency text,p_id bigint,p_status text,p_expected text,p_version bigint,p_confirmed boolean)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare current_actor uuid:=app_private.s11_actor(); keys jsonb; work record;
begin
  if current_actor is null then raise exception using errcode='28000',message='AUTH_REQUIRED'; end if;
  if selected_role='agency_admin' then keys:=to_jsonb((app_private.s14_own(p_agency)).permissions);
  elsif selected_role='central_admin' then keys:=app_private.s13_permissions(p_agency);
  else raise insufficient_privilege; end if;
  if not (keys ?& array['staff.task.view','staff.task.edit']) then raise insufficient_privilege; end if;
  if p_confirmed is not true or p_id is null or p_id<=0 or p_version is null or p_version<1
    or p_status is null or p_status not in ('new','in_progress','waiting_customer','completed')
    or p_expected is null or p_expected !~ '^[0-9a-f]{64}$' then raise exception using errcode='22023',message='INVALID_TASK_CHANGE'; end if;
  perform pg_advisory_xact_lock(hashtextextended(current_actor::text,611));
  perform 1 from app_private.s11_role_grants where user_id=current_actor and role=selected_role for share;
  perform 1 from app_private.s11_agency_grants where user_id=current_actor and role=selected_role and agency_id=p_agency for share;
  perform app_private.s12_lock_agency(p_agency);
  if selected_role='agency_admin' then keys:=to_jsonb((app_private.s14_own(p_agency)).permissions);
  elsif selected_role='central_admin' then keys:=app_private.s13_permissions(p_agency);
  else raise insufficient_privilege; end if;
  if not (keys ?& array['staff.task.view','staff.task.edit']) then raise insufficient_privilege; end if;
  perform 1 from lead_routing.conversation c where c.id=p_id and c.agency=p_agency
    and lead_routing.marketplace_work_visible(p_agency,'staff',p_id) for update;
  if not found or lead_routing.marketplace_work_visible(p_agency,'staff',p_id) is not true then raise insufficient_privilege; end if;
  select w.note,w.followup,w.status,w.version into work from lead_routing.marketplace_work_items w
    join lead_routing.staff s on s.agency=w.agency and s.id=w.staff and s.auth_user_id=current_actor
    where w.agency=p_agency and w.id=p_id and w.open;
  if not found or (work.followup is null and not (work.status='completed' and p_status='completed' and exists(
      select from lead_routing.audit h where h.agency=p_agency and h.conversation=p_id and h.version=p_version
        and h.decision='followup_cleared' and h.actor=current_actor::text))) then raise insufficient_privilege; end if;
  perform public.app_marketplace_save_work(p_agency,p_id,p_status,work.followup,work.note,p_expected,p_version);
  return jsonb_build_object('ok',true,'agencyId',p_agency,'id',p_id::text,'status',p_status);
end $$;

create or replace function public.s13_central_task_status(p_agency text,p_id bigint,p_status text,p_expected text,p_version bigint,p_confirmed boolean)
returns jsonb language sql volatile security definer set search_path='' as $$
  select app_private.s14_task_status('central_admin',$1,$2,$3,$4,$5,$6)
$$;

create function public.s14_agency_task_status(p_agency text,p_id bigint,p_status text,p_expected text,p_version bigint,p_confirmed boolean)
returns jsonb language sql volatile security definer set search_path='' as $$
  select app_private.s14_task_status('agency_admin',$1,$2,$3,$4,$5,$6)
$$;

revoke all on function public.s14_agency_context(),
  public.s14_agency_staff_member(text,bigint),
  public.s14_agency_staff_access(text,bigint,text,text,text[],text,boolean),
  public.s14_agency_invite(text,bigint,text,text,boolean),
  public.s14_my_invitations(),
  public.s14_answer_invitation(uuid,boolean,boolean),
  public.s14_agency_workspace(text,text,text,text,int,int),
  public.s14_agency_task_status(text,bigint,text,text,bigint,boolean),
  app_private.s14_staff_roles(),
  app_private.s14_verified_staff(text,text,uuid),
  app_private.s14_admin_grant(uuid),
  app_private.s14_own(text),
  app_private.s14_manageable(text,text,uuid,uuid),
  app_private.s14_source_version(text,text,uuid,app_private.s11_agency_role,uuid),
  app_private.s14_invite_state(app_private.s14_invitations),
  app_private.s14_member(text,bigint,app_private.s11_agency_grants),
  app_private.s14_lock(text,uuid,uuid),
  app_private.s14_locked_staff(text,bigint),
  app_private.s14_transition(text,bigint,text,text,text[],text,boolean,boolean),
  app_private.s14_journal_allowed(uuid,uuid,app_private.s11_agency_role,text,app_private.s11_grant_state,text[],text),
  app_private.s14_interviews(text,text,text,int,int,jsonb),
  app_private.s14_appointment_date(text),
  app_private.s14_source_page(text,text,text,text,int,int,jsonb),
  app_private.s14_task_status(app_private.s11_agency_role,text,bigint,text,text,bigint,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.s14_agency_context(),
  public.s14_agency_staff_member(text,bigint),
  public.s14_agency_staff_access(text,bigint,text,text,text[],text,boolean),
  public.s14_agency_invite(text,bigint,text,text,boolean),
  public.s14_my_invitations(),
  public.s14_answer_invitation(uuid,boolean,boolean),
  public.s14_agency_workspace(text,text,text,text,int,int),
  public.s14_agency_task_status(text,bigint,text,text,bigint,boolean)
  to authenticated;
notify pgrst,'reload schema';
commit;

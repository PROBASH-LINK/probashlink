-- Central only. Review with the Sprint 11 migration and obtain approval before production use.
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;

-- A missing policy preserves the previous explicit-grant checks; directory presence grants no authority.
create table app_private.s12_agency_access (
  agency_id text primary key references lead_routing.agency(id),
  state text not null check (state in ('active','suspended')),
  revision bigint not null check (revision>=0),
  updated_by uuid, updated_at timestamptz,
  check ((revision=0 and state='active' and updated_by is null and updated_at is null)
    or (revision>0 and updated_by is not null and updated_at is not null))
);
create table app_private.s12_agency_history (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(), actor_id uuid not null,
  agency_id text not null references lead_routing.agency(id),
  previous_state text check (previous_state in ('active','suspended')),
  state text not null check (state in ('active','suspended')), revision bigint not null,
  unique(agency_id,revision)
);
create table app_private.s12_last_grant_write (
  user_id uuid primary key, revision bigint not null default 0, actor_id uuid, request_hash text, result_version text
);
alter table app_private.s12_agency_access enable row level security;
alter table app_private.s12_agency_history enable row level security;
alter table app_private.s12_last_grant_write enable row level security;
revoke all on app_private.s12_agency_access,app_private.s12_agency_history,app_private.s12_last_grant_write from public,anon,authenticated,service_role;
revoke all on sequence app_private.s12_agency_history_id_seq from public,anon,authenticated,service_role;
create trigger s12_append_only before update or delete or truncate on app_private.s12_agency_history
  for each statement execute function app_private.s11_protect_audit();

create function app_private.s12_master_actor() returns uuid
language plpgsql stable security invoker set search_path='' as $$
declare actor uuid:=app_private.s11_actor();
begin
  if actor is null then raise exception using errcode='28000',message='AUTH_REQUIRED'; end if;
  if not app_private.s11_master(actor) then raise exception using errcode='42501',message='MASTER_REQUIRED'; end if;
  return actor;
end $$;
create function app_private.s12_page(query text,page_offset int,page_size int) returns void
language plpgsql immutable security invoker set search_path='' as $$
begin
  if query is null or length(query)>128 or page_offset is null or page_offset not between 0 and 100000
    or page_size is null or page_size not between 1 and 100 then
    raise exception using errcode='22023',message='INVALID_PAGE'; end if;
end $$;

-- Retain the complete Sprint 11 identity, role, permission and expiration implementation. Only the
-- caller-bound public name can return grants, after applying this layer's explicit agency suspensions.
alter function public.s11_access_context() set schema app_private;
revoke all on function app_private.s11_access_context() from public,anon,authenticated,service_role;
create function public.s11_access_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare context jsonb:=app_private.s11_access_context(); active_grants jsonb;
begin
  select coalesce(jsonb_agg(g.item order by g.seq),'[]'::jsonb) into active_grants
    from jsonb_array_elements(context->'grants') with ordinality g(item,seq)
    where not exists(select from app_private.s12_agency_access a where a.agency_id=g.item->>'agencyId' and a.state='suspended');
  return jsonb_set(context,'{grants}',active_grants);
end $$;

-- Initialize a private, undecided lock row on first write. A real row on both sides of the
-- transition also protects callers using an older REPEATABLE READ snapshot. No authority is granted.
create function app_private.s12_lock_agency(p_agency text) returns app_private.s12_agency_access
language plpgsql volatile security invoker set search_path='' as $$
declare access_row app_private.s12_agency_access%rowtype;
begin
  insert into app_private.s12_agency_access(agency_id,state,revision)
    select id,'active',0 from lead_routing.agency a where a.id=p_agency on conflict(agency_id) do nothing;
  select * into access_row from app_private.s12_agency_access where agency_id=p_agency for update;
  return access_row;
end $$;

-- Old grant RPCs still pass through the same database boundary as the new Master controls.
create function app_private.s12_check_grant_agency() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.state='active' then
    if (app_private.s12_lock_agency(new.agency_id)).state='suspended' then
      raise exception using errcode='42501',message='AGENCY_SUSPENDED'; end if;
  end if;
  return new;
end $$;
create trigger s12_check_grant_agency before insert or update on app_private.s11_agency_grants
  for each row execute function app_private.s12_check_grant_agency();

create function public.s12_master_agencies(p_query text,p_offset int,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  perform app_private.s12_master_actor(); perform app_private.s12_page(p_query,p_offset,p_limit);
  with matched as materialized (
    select a.id,coalesce(p.display_name,a.id) name,coalesce(s.state,'active') state,
      coalesce(s.revision,0)>0 configured,coalesce(s.revision,0)::text version,
      a.approved "routingApproved",a.receiving,coalesce(p.published,false) published
    from lead_routing.agency a left join lead_routing.marketplace_profile p on p.agency=a.id
    left join app_private.s12_agency_access s on s.agency_id=a.id
    where position(lower(btrim(p_query)) in lower(a.id))>0 or position(lower(btrim(p_query)) in lower(p.display_name))>0
  ), page as (select * from matched order by id limit p_limit offset p_offset)
  select jsonb_build_object('total',(select count(*) from matched),'items',coalesce(jsonb_agg(to_jsonb(page) order by id),'[]'))
    into result from page;
  return result;
end $$;

create function app_private.s12_eligible_user(u auth.users) returns boolean
language sql stable security invoker set search_path='' as $$
  select u.confirmed_at is not null and u.deleted_at is null and u.is_anonymous is false
    and (u.banned_until is null or u.banned_until<=statement_timestamp()) and app_private.employee_account_ready(u.id) is true
$$;
create function app_private.s12_user_label(u auth.users) returns text
language sql immutable security invoker set search_path='' as $$
  select coalesce(nullif(u.email,''), case when u.phone_confirmed_at is not null and length(u.phone)>=4
    then '••••' || right(u.phone,4) end,u.id::text)
$$;
create function public.s12_master_users(p_query text,p_offset int,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  perform app_private.s12_master_actor(); perform app_private.s12_page(p_query,p_offset,p_limit);
  with matched as materialized (
    select u.id,app_private.s12_user_label(u) label from auth.users u
    where u.deleted_at is null and u.is_anonymous is false and (position(lower(btrim(p_query)) in lower(u.email))>0
      or position(lower(btrim(p_query)) in u.id::text)>0 or (u.phone_confirmed_at is not null
        and btrim(p_query) ~ '^\+?[0-9]{7,15}$' and ltrim(u.phone,'+')=ltrim(btrim(p_query),'+')))
  ), page as (select m.*,app_private.s12_eligible_user(u) active from matched m join auth.users u on u.id=m.id
    order by m.id limit p_limit offset p_offset)
  select jsonb_build_object('total',(select count(*) from matched),'items',coalesce(jsonb_agg(to_jsonb(page) order by id),'[]'))
    into result from page;
  return result;
end $$;

create function app_private.s12_grant_detail(subject uuid) returns jsonb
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
      and coalesce(a.state,'active')='active') order by g.role,g.agency_id)
      from app_private.s11_agency_grants g join app_private.s11_role_grants r using(user_id,role)
      left join app_private.s12_agency_access a on a.agency_id=g.agency_id where g.user_id=subject),'[]'::jsonb)) into detail
    from (values(subject)) v(id) left join app_private.s11_platform_masters m on m.user_id=v.id;
  -- The journal watermark prevents A→B→A edits from accepting an earlier review. Actual effective state catches expiry.
  select coalesce(max(id),0) into watermark from app_private.s11_audit where target_user_id=subject and outcome='allowed';
  return detail || jsonb_build_object('version',encode(sha256(convert_to((detail || jsonb_build_object('revision',watermark))::text,'UTF8')),'hex'));
end $$;
create function public.s12_master_user(p_user_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=app_private.s12_master_actor();
begin
  return app_private.s12_grant_detail(p_user_id) || jsonb_build_object('canManagePlatformMaster',app_private.s11_legacy_master(actor,true));
end $$;

create function public.s12_master_overview() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=app_private.s12_master_actor(); result jsonb;
begin
  with live_roles as materialized (select r.* from app_private.s11_role_grants r join auth.users u on u.id=r.user_id
    where r.state='active' and (r.expires_at is null or r.expires_at>statement_timestamp()) and app_private.s12_eligible_user(u)),
  directory as (select count(*) agencies,count(*) filter(where s.state='active' and s.revision>0) active,
    count(*) filter(where s.state='suspended') suspended
    from lead_routing.agency a left join app_private.s12_agency_access s on s.agency_id=a.id)
  select jsonb_build_object('agencies',agencies,'activeAgencies',active,'suspendedAgencies',suspended,'inheritedAgencies',agencies-active-suspended,
    'assignedUsers',(select count(distinct user_id) from live_roles),
    'centralAssignments',(select count(*) from app_private.s11_agency_grants g join live_roles r using(user_id,role)
      left join app_private.s12_agency_access s on s.agency_id=g.agency_id where g.role='central_admin' and g.state='active'
      and (g.expires_at is null or g.expires_at>statement_timestamp()) and coalesce(s.state,'active')='active'),
    'denied24h',(select count(*) from app_private.s11_audit where outcome='denied' and occurred_at>=statement_timestamp()-interval '24 hours'),
    'canManagePlatformMaster',app_private.s11_legacy_master(actor,true)) into result from directory;
  return result;
end $$;
create function public.s12_master_activity(p_offset int,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  perform app_private.s12_master_actor(); perform app_private.s12_page('',p_offset,p_limit);
  with events as (
    select 'grant-'||h.id id,h.occurred_at at,h.actor_id "actorId",h.action,h.outcome,h.agency_id "agencyId",
      h.target_user_id "targetUserId",h.target_role::text role,h.permissions_before "permissionsBefore",h.permissions_after "permissionsAfter"
      from app_private.s11_audit h
    union all
    select 'agency-'||h.id,h.occurred_at,h.actor_id,'agency_access.'||case h.state when 'active' then 'activated' else 'suspended' end,
      'allowed',h.agency_id,null::uuid,null::text,null::text[],null::text[] from app_private.s12_agency_history h
  ), page as (select * from events order by at desc,id desc limit p_limit offset p_offset)
  select jsonb_build_object('total',(select count(*) from app_private.s11_audit)+(select count(*) from app_private.s12_agency_history),
    'items',coalesce(jsonb_agg(to_jsonb(page) order by at desc,id desc),'[]')) into result from page;
  return result;
end $$;
create index s12_user_grant_watermark on app_private.s11_audit(target_user_id,id desc) where outcome='allowed';
create index s12_grant_history_time on app_private.s11_audit(occurred_at desc,id desc);
create index s12_agency_history_time on app_private.s12_agency_history(occurred_at desc,id desc);

-- A legacy RPC may change a different grant for the same subject. Updating a shared physical row
-- makes a stale REPEATABLE READ writer serialize even if its specific grant row was never touched.
create function app_private.s12_touch_subject_revision() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  insert into app_private.s12_last_grant_write as w(user_id,revision) values(new.target_user_id,1)
    on conflict(user_id) do update set revision=w.revision+1;
  return null;
end $$;
create trigger s12_touch_subject after insert on app_private.s11_audit for each row
  when (new.outcome='allowed' and new.target_user_id is not null) execute function app_private.s12_touch_subject_revision();

-- Only the authoritative agency ID and target UUID are recorded for denied administrative attempts.
create function app_private.s12_denied(actor uuid,subject uuid,p_agency text,reason text) returns jsonb
language plpgsql volatile security invoker set search_path='' as $$
begin
  if actor is not null then
    insert into app_private.s11_audit(actor_id,action,outcome,target_user_id,agency_id)
      values(actor,'grant.denied','denied',subject,(select a.id from lead_routing.agency a where a.id=p_agency));
  end if;
  return jsonb_build_object('ok',false,'code',reason);
end $$;
create function public.s12_set_agency_access(p_agency_id text,p_state text,p_expected_version text,p_confirmed boolean)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=app_private.s11_actor(); prior app_private.s12_agency_access%rowtype; version bigint;
begin
  if actor is null then return jsonb_build_object('ok',false,'code','AUTH_REQUIRED'); end if;
  if not app_private.s11_master(actor) then return app_private.s12_denied(actor,null,null,'FORBIDDEN'); end if;
  if p_confirmed is not true then return app_private.s12_denied(actor,null,p_agency_id,'CONFIRMATION_REQUIRED'); end if;
  if p_state is null or p_state not in ('active','suspended') or p_expected_version is null
    or p_expected_version !~ '^(0|[1-9][0-9]{0,18})$' then return jsonb_build_object('ok',false,'code','INVALID_INPUT'); end if;
  prior:=app_private.s12_lock_agency(p_agency_id);
  if prior.agency_id is null then return jsonb_build_object('ok',false,'code','AGENCY_NOT_FOUND'); end if;
  version:=coalesce(prior.revision,0);
  if version::text<>p_expected_version then
    if prior.state=p_state and prior.updated_by=actor and (version-1)::text=p_expected_version then
      return jsonb_build_object('ok',true,'code','OK'); end if;
    return jsonb_build_object('ok',false,'code','STALE_VERSION');
  end if;
  if prior.revision>0 and prior.state=p_state then return jsonb_build_object('ok',true,'code','OK'); end if;
  update app_private.s12_agency_access set state=p_state,revision=version+1,updated_by=actor,updated_at=clock_timestamp()
    where agency_id=p_agency_id;
  insert into app_private.s12_agency_history(actor_id,agency_id,previous_state,state,revision)
    values(actor,p_agency_id,case when version>0 then prior.state end,p_state,version+1);
  return jsonb_build_object('ok',true,'code','OK');
end $$;

-- The revision describes the entire reviewed user, not a client-supplied previous grant. The same
-- subject lock as Sprint 11 serializes stale edits with all supported grant administration paths.
create function public.s12_set_user_grant(p_user_id uuid,p_role text,p_agency_id text,p_state text,p_permissions text[],
  p_expires_at timestamptz,p_expected_version text,p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare actor uuid:=app_private.s11_actor(); current_version text; fingerprint text; result jsonb; new_version text;
  agency_policy app_private.s12_agency_access%rowtype;
begin
  if actor is null then return jsonb_build_object('ok',false,'code','AUTH_REQUIRED'); end if;
  if not app_private.s11_master(actor) then return app_private.s12_denied(actor,p_user_id,null,'FORBIDDEN'); end if;
  if p_confirmed is not true then return app_private.s12_denied(actor,p_user_id,p_agency_id,'CONFIRMATION_REQUIRED'); end if;
  if p_expected_version is null or p_expected_version !~ '^[0-9a-f]{64}$' or p_user_id is null or p_role is null
    or p_permissions is null or cardinality(p_permissions)>128 or p_state is null or p_state not in ('active','suspended','revoked')
    or (p_role='master_admin' and (p_agency_id is not null or cardinality(p_permissions)>0)) then
    return jsonb_build_object('ok',false,'code','INVALID_GRANT'); end if;
  if p_role='master_admin' and not app_private.s11_legacy_master(actor,true) then
    return app_private.s12_denied(actor,p_user_id,null,'FORBIDDEN'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,611));
  if p_agency_id is not null then
    agency_policy:=app_private.s12_lock_agency(p_agency_id);
    if agency_policy.agency_id is null then return jsonb_build_object('ok',false,'code','AGENCY_NOT_FOUND'); end if;
    if p_state='active' and agency_policy.state='suspended' then
      return app_private.s12_denied(actor,p_user_id,p_agency_id,'AGENCY_SUSPENDED'); end if;
  end if;
  insert into app_private.s12_last_grant_write(user_id) values(p_user_id) on conflict(user_id) do nothing;
  perform 1 from app_private.s12_last_grant_write where user_id=p_user_id for update;
  current_version:=app_private.s12_grant_detail(p_user_id)->>'version';
  fingerprint:=encode(sha256(convert_to(jsonb_build_array(p_role,p_agency_id,p_state,
    (select array_agg(distinct k order by k) from unnest(p_permissions) k),p_expires_at,p_expected_version)::text,'UTF8')),'hex');
  if current_version<>p_expected_version then
    if exists(select from app_private.s12_last_grant_write w where w.user_id=p_user_id and w.actor_id=actor
      and w.request_hash=fingerprint and w.result_version=current_version) then
      return jsonb_build_object('ok',true,'code','OK'); end if;
    return jsonb_build_object('ok',false,'code','STALE_VERSION');
  end if;
  if p_role='master_admin' then result:=public.s11_set_platform_master(p_user_id,p_state,p_expires_at,true);
  else result:=public.s11_set_agency_grant(p_user_id,p_role,p_agency_id,p_state,p_permissions,p_expires_at,true); end if;
  if (result->>'ok')::boolean then
    new_version:=app_private.s12_grant_detail(p_user_id)->>'version';
    insert into app_private.s12_last_grant_write(user_id,actor_id,request_hash,result_version)
      values(p_user_id,actor,fingerprint,new_version) on conflict(user_id) do update
      set actor_id=excluded.actor_id,request_hash=excluded.request_hash,result_version=excluded.result_version;
  end if;
  return result;
exception when no_data_found then return jsonb_build_object('ok',false,'code','USER_NOT_FOUND');
end $$;

revoke all on function app_private.s12_master_actor(),app_private.s12_page(text,int,int),
  app_private.s12_touch_subject_revision(),app_private.s12_lock_agency(text),app_private.s12_user_label(auth.users),app_private.s12_check_grant_agency(),app_private.s12_eligible_user(auth.users),app_private.s12_grant_detail(uuid),
  app_private.s12_denied(uuid,uuid,text,text), public.s11_access_context(),public.s12_master_agencies(text,int,int),
  public.s12_master_users(text,int,int),public.s12_master_user(uuid),public.s12_master_overview(),
  public.s12_master_activity(int,int),public.s12_set_agency_access(text,text,text,boolean),
  public.s12_set_user_grant(uuid,text,text,text,text[],timestamptz,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.s11_access_context(),public.s12_master_agencies(text,int,int),
  public.s12_master_users(text,int,int),public.s12_master_user(uuid),public.s12_master_overview(),
  public.s12_master_activity(int,int),public.s12_set_agency_access(text,text,text,boolean),
  public.s12_set_user_grant(uuid,text,text,text,text[],timestamptz,text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;

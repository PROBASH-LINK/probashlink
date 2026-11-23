-- Withdraw active delegated grants and the two staff administration keys via the verified Master
-- first. Refuse to lose invite history or change effective grants during a software downgrade.
begin;
set local search_path=pg_catalog;
set local lock_timeout='5s';
-- Serialize with in-flight Master, Agency Admin, and recipient writes before inspecting effective authority.
lock table app_private.s11_role_grants,app_private.s11_agency_grants,app_private.s14_invitations in access exclusive mode;
do $$begin
  if exists(select from app_private.s11_agency_grants where state='active' and (delegated_staff_id is not null
    or permissions && array['staff.access.assign','staff.access.revoke'])) then
    raise exception 'REVIEW_ACTIVE_SPRINT14_GRANTS';
  end if;
end $$;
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
      and coalesce(a.state,'active')='active') order by g.role,g.agency_id)
      from app_private.s11_agency_grants g join app_private.s11_role_grants r using(user_id,role)
      left join app_private.s12_agency_access a on a.agency_id=g.agency_id where g.user_id=subject),'[]'::jsonb)) into detail
    from (values(subject)) v(id) left join app_private.s11_platform_masters m on m.user_id=v.id;
  -- The journal watermark prevents A→B→A edits from accepting an earlier review. Actual effective state catches expiry.
  select coalesce(max(id),0) into watermark from app_private.s11_audit where target_user_id=subject and outcome='allowed';
  return detail || jsonb_build_object('version',encode(sha256(convert_to((detail || jsonb_build_object('revision',watermark))::text,'UTF8')),'hex'));
end $$;
create or replace function app_private.s11_journal_grant() returns trigger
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
create or replace function public.s11_access_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare context jsonb:=app_private.s11_access_context(); active_grants jsonb;
begin
  select coalesce(jsonb_agg(g.item order by g.seq),'[]'::jsonb) into active_grants
    from jsonb_array_elements(context->'grants') with ordinality g(item,seq)
    where not exists(select from app_private.s12_agency_access a where a.agency_id=g.item->>'agencyId' and a.state='suspended');
  return jsonb_set(context,'{grants}',active_grants);
end $$;
create or replace function app_private.s11_role_permissions(p_role app_private.s11_agency_role) returns text[]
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
create or replace function public.s13_central_task_status(p_agency text,p_id bigint,p_status text,p_expected text,p_version bigint,p_confirmed boolean)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare current_actor uuid:=app_private.s11_actor(); keys jsonb; work record;
begin
  if current_actor is null then raise exception using errcode='28000',message='AUTH_REQUIRED'; end if;
  keys:=app_private.s13_permissions(p_agency);
  if not (keys ?& array['staff.task.view','staff.task.edit']) then raise insufficient_privilege; end if;
  if p_confirmed is not true or p_id is null or p_id<=0 or p_version is null or p_version<1
    or p_status is null or p_status not in ('new','in_progress','waiting_customer','completed')
    or p_expected is null or p_expected !~ '^[0-9a-f]{64}$' then raise exception using errcode='22023',message='INVALID_TASK_CHANGE'; end if;
  perform pg_advisory_xact_lock(hashtextextended(current_actor::text,611));
  perform 1 from app_private.s11_role_grants where user_id=current_actor and role='central_admin' for share;
  perform 1 from app_private.s11_agency_grants where user_id=current_actor and role='central_admin' and agency_id=p_agency for share;
  perform app_private.s12_lock_agency(p_agency);
  keys:=app_private.s13_permissions(p_agency);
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

drop function public.s14_agency_context(),
  public.s14_agency_staff_member(text,bigint),
  public.s14_agency_staff_access(text,bigint,text,text,text[],text,boolean),
  public.s14_agency_invite(text,bigint,text,text,boolean),
  public.s14_my_invitations(),
  public.s14_answer_invitation(uuid,boolean,boolean),
  public.s14_agency_workspace(text,text,text,text,int,int),
  public.s14_agency_task_status(text,bigint,text,text,bigint,boolean);
drop function app_private.s14_task_status(app_private.s11_agency_role,text,bigint,text,text,bigint,boolean),
  app_private.s14_interviews(text,text,text,int,int,jsonb),
  app_private.s14_appointment_date(text),
  app_private.s14_source_page(text,text,text,text,int,int,jsonb),
  app_private.s14_journal_allowed(uuid,uuid,app_private.s11_agency_role,text,app_private.s11_grant_state,text[],text),
  app_private.s14_transition(text,bigint,text,text,text[],text,boolean,boolean),
  app_private.s14_locked_staff(text,bigint),
  app_private.s14_lock(text,uuid,uuid),
  app_private.s14_member(text,bigint,app_private.s11_agency_grants),
  app_private.s14_invite_state(app_private.s14_invitations),
  app_private.s14_source_version(text,text,uuid,app_private.s11_agency_role,uuid),
  app_private.s14_manageable(text,text,uuid,uuid),
  app_private.s14_own(text),
  app_private.s14_admin_grant(uuid),
  app_private.s14_verified_staff(text,text,uuid),
  app_private.s14_staff_roles();
drop trigger s14_invitation_transition on app_private.s14_invitations;
drop function app_private.s14_invitation_transition();
create trigger s14_archive_no_updates before update on app_private.s14_invitations
  for each statement execute function app_private.s11_protect_audit();
-- Preserve invitation decisions and verified actors as an ACL-closed audit archive.
create schema if not exists sprint14_downgrade_archive;
revoke all on schema sprint14_downgrade_archive from public,anon,authenticated,service_role;
do $$begin
  if exists(select from app_private.s14_invitations) then
    if to_regclass('sprint14_downgrade_archive.s14_invitations') is not null then
      raise exception 'ARCHIVE_PREVIOUS_INVITATIONS_BEFORE_REPEATED_DOWNGRADE'; end if;
    alter table app_private.s14_invitations set schema sprint14_downgrade_archive;
  else drop table app_private.s14_invitations; end if;
end $$;
alter table app_private.s11_agency_grants drop column delegated_staff_id;
notify pgrst,'reload schema';
commit;

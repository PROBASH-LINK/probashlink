-- Hybrid Workflow Engine · step 1 (owner decisions of 28 Nov 2026, handoff/hybrid-workflow-engine/DESIGN.md).
-- Grows the existing central_services_private engine so that agencies come from one registry row instead of five
-- hard-coded names: lead_routing.agency becomes the agency record (name, license, logo, colour, active), the
-- company_config / orders / rates CHECK lists become foreign keys, a stage catalog carries the Saudi processing
-- order as data, and every (agency, passport, stage) gets one current state plus an append-only event history.
-- A Master-only provisioning RPC creates an agency in one transaction under the existing registry kill switch;
-- nothing here guesses a fee, a license or a marketplace kind.
-- All changes are additive: no column or table is dropped, no existing row is rewritten except the registry seed.
-- The one existing function replaced is central_services_private.company_actor(); its legacy body survives as
-- legacy_company_actor() and is still the fallback, so the five agencies keep their current access unchanged.
-- Prepared for review; apply only with the owner's separate migration approval. Rollback: supabase/rollbacks/.
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Registry: lead_routing.agency is already the identity every grant, access row and ledger points at.
-- ---------------------------------------------------------------------------------------------------------------
alter table lead_routing.agency
  add column if not exists name text,
  add column if not exists license text,
  add column if not exists logo_url text,
  add column if not exists brand_color text,
  add column if not exists active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists created_by uuid references auth.users(id);

update lead_routing.agency a set name=nullif(btrim(p.display_name),''), license=nullif(btrim(p.registration),'')
  from lead_routing.marketplace_profile p where p.agency=a.id and a.name is null;
update lead_routing.agency set name=upper(id) where name is null;

-- name stays nullable: the live registration RPC app_register_marketplace_agency inserts (id, position) only and
-- must keep working; readers fall back to the marketplace display name, then the slug.
alter table lead_routing.agency
  add constraint agency_id_check check (id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and length(id) between 2 and 60),
  add constraint agency_name_check check (name is null or (length(btrim(name)) between 2 and 120 and name !~ '[[:cntrl:]]')),
  add constraint agency_license_check check (license is null or (length(btrim(license)) between 2 and 80 and license !~ '[[:cntrl:]]')),
  add constraint agency_logo_url_check check (logo_url is null or logo_url ~ '^(https://|/)[^[:space:][:cntrl:]]{1,500}$'),
  add constraint agency_brand_color_check check (brand_color is null or brand_color ~ '^#[0-9A-Fa-f]{6}$');

-- The one CHECK that pinned the whole engine to five names becomes a foreign key into the registry.
alter table central_services_private.company_config drop constraint if exists company_config_company_check;
alter table central_services_private.company_config
  add constraint company_config_company_fkey foreign key (company) references lead_routing.agency(id);

-- Which paid stages an agency settles outside the engine (AL ISLAH: Batch 03 Medical, the Takamol module, BMET
-- Work Center). The board links there instead of opening an engine order; status comes from the legacy bridge.
alter table central_services_private.company_config
  add column if not exists legacy_fee_stages text[] not null default '{}'::text[];
update central_services_private.company_config set legacy_fee_stages=array['medical','takamul','manpower'] where company='alislah' and legacy_fee_stages='{}'::text[];

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Stage catalog: order, kind and validity live here as data. Keys match the existing orders.service values.
-- ---------------------------------------------------------------------------------------------------------------
create table central_services_private.stage_catalog(
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,31}$'),
  label_bn text not null check (length(btrim(label_bn)) between 1 and 80 and label_bn !~ '[[:cntrl:]]'),
  label_en text not null check (length(btrim(label_en)) between 1 and 80 and label_en !~ '[[:cntrl:]]'),
  country text not null default 'Saudi Arabia' check (length(btrim(country)) between 2 and 60),
  position integer not null check (position between 1 and 999),
  kind text not null check (kind in ('paid_service','processing')),
  validity_days integer check (validity_days is null or validity_days between 1 and 3650),
  stuck_after_days integer check (stuck_after_days is null or stuck_after_days between 1 and 3650),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint stage_catalog_country_position_key unique (country, position)
);
alter table central_services_private.stage_catalog enable row level security;
revoke all on central_services_private.stage_catalog from public, anon, authenticated, service_role;

insert into central_services_private.stage_catalog(key,label_bn,label_en,position,kind) values
  ('medical','মেডিকেল','Medical',1,'paid_service'),
  ('takamul','তাকামুল','Takamol',2,'paid_service'),
  ('police','পুলিশ ক্লিয়ারেন্স','Police Clearance',3,'processing'),
  ('mofa','মোফা ও ফিঙ্গার','MOFA & Finger',4,'processing'),
  ('okala','ওকালা','OKALA',5,'processing'),
  ('visa','ভিসা','Visa',6,'processing'),
  ('manpower','ম্যানপাওয়ার (BMET)','Manpower (BMET)',7,'paid_service'),
  ('ticket','ফ্লাইট / টিকিট','Flight / Ticket',8,'processing');

create function central_services_private.paid_stage_only() returns trigger
language plpgsql set search_path='' as $$
begin
  if not exists (select 1 from central_services_private.stage_catalog c where c.key=new.service and c.kind='paid_service') then
    raise exception 'SERVICE_NOT_PAID_STAGE' using errcode='22023';
  end if;
  return new;
end $$;
revoke all on function central_services_private.paid_stage_only() from public, anon, authenticated, service_role;

alter table central_services_private.orders drop constraint if exists orders_service_check;
alter table central_services_private.orders
  add constraint orders_service_fkey foreign key (service) references central_services_private.stage_catalog(key);
create trigger orders_paid_stage before insert or update of service on central_services_private.orders
  for each row execute function central_services_private.paid_stage_only();

alter table central_services_private.rates drop constraint if exists rates_service_check;
alter table central_services_private.rates
  add constraint rates_service_fkey foreign key (service) references central_services_private.stage_catalog(key);
create trigger rates_paid_stage before insert or update of service on central_services_private.rates
  for each row execute function central_services_private.paid_stage_only();

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Candidates, stage states and the append-only event history.
-- ---------------------------------------------------------------------------------------------------------------
create table central_services_private.passports(
  id uuid primary key default gen_random_uuid(),
  company text not null references lead_routing.agency(id),
  passport_no text not null check (passport_no ~ '^[A-Z0-9-]{4,24}$'),
  candidate_name text not null check (length(btrim(candidate_name)) between 2 and 160 and candidate_name !~ '[[:cntrl:]]'),
  country text not null default 'Saudi Arabia' check (length(btrim(country)) between 2 and 60),
  staff_name text check (staff_name is null or (length(btrim(staff_name)) between 1 and 120 and staff_name !~ '[[:cntrl:]]')),
  legacy_passport_id bigint check (legacy_passport_id is null or legacy_passport_id > 0),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision >= 1),
  constraint passports_company_passport_no_key unique (company, passport_no),
  constraint passports_company_legacy_key unique (company, legacy_passport_id),
  constraint passports_company_id_key unique (company, id),
  -- Only AL ISLAH has rows in public.passport_list; nothing else may claim one of its ids.
  constraint passports_legacy_company_check check (legacy_passport_id is null or company='alislah')
);
alter table central_services_private.passports enable row level security;
revoke all on central_services_private.passports from public, anon, authenticated, service_role;

create table central_services_private.stage_states(
  id bigint generated always as identity primary key,
  company text not null references lead_routing.agency(id),
  passport_id uuid not null,
  stage text not null references central_services_private.stage_catalog(key),
  status text not null default 'pending' check (status in ('pending','scheduled','in_progress','done','failed','not_applicable')),
  scheduled_for date check (scheduled_for is null or scheduled_for between date '2000-01-01' and date '2100-12-31'),
  status_since timestamptz not null default now(),
  note text check (note is null or (length(note) between 1 and 500 and note !~ '[[:cntrl:]]')),
  order_id uuid references central_services_private.orders(id),
  revision bigint not null default 1 check (revision >= 1),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint stage_states_passport_fkey foreign key (company, passport_id) references central_services_private.passports(company, id),
  constraint stage_states_company_passport_id_stage_key unique (company, passport_id, stage),
  constraint stage_states_scheduled_check check (status <> 'scheduled' or scheduled_for is not null)
);
create index stage_states_company_stage_status_idx on central_services_private.stage_states(company, stage, status);
create index stage_states_company_passport_idx on central_services_private.stage_states(company, passport_id);
alter table central_services_private.stage_states enable row level security;
revoke all on central_services_private.stage_states from public, anon, authenticated, service_role;

create table central_services_private.stage_events(
  id bigint generated always as identity primary key,
  state_id bigint not null references central_services_private.stage_states(id),
  company text not null references lead_routing.agency(id),
  passport_id uuid not null,
  stage text not null,
  previous_status text,
  status text not null,
  previous_scheduled_for date,
  scheduled_for date,
  note text,
  actor uuid,
  source text not null check (source in ('intake','board','order','legacy','backfill','provision')),
  at timestamptz not null default now()
);
create index stage_events_company_passport_idx on central_services_private.stage_events(company, passport_id, id);
alter table central_services_private.stage_events enable row level security;
revoke all on central_services_private.stage_events from public, anon, authenticated, service_role;
revoke all on sequence central_services_private.stage_states_id_seq, central_services_private.stage_events_id_seq from public, anon, authenticated, service_role;
create trigger stage_events_append_only before update or delete on central_services_private.stage_events
  for each row execute function central_services_private.immutable_audit();

-- The money layer learns the engine's candidate identity, so a registry-only agency can hold takamul and manpower
-- orders without a legacy bigint passport id. The create command keeps its current contract; a later step teaches
-- it this column (see DESIGN §3, "known gap").
alter table central_services_private.orders add column if not exists engine_passport_id uuid;
alter table central_services_private.orders
  add constraint orders_engine_passport_fkey foreign key (company, engine_passport_id) references central_services_private.passports(company, id);
alter table central_services_private.orders drop constraint if exists orders_check5;
alter table central_services_private.orders
  add constraint orders_check5 check (service='medical' or passport_id is not null or engine_passport_id is not null);
create unique index orders_engine_passport_cycle_key on central_services_private.orders(company, engine_passport_id, service, cycle) where engine_passport_id is not null;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Who may see or change a board. One Master definition (Sprint 11 platform master, as Sprints 12–19 use);
--    agency staff through Sprint 11 grants (passport.view / passport.edit) or, for the five existing agencies,
--    the legacy membership path. The engine's own company_actor() learns the grant path too, so a provisioned
--    agency's staff reach the existing service RPCs without a per-agency function.
-- ---------------------------------------------------------------------------------------------------------------
create function central_services_private.board_master() returns boolean
language plpgsql stable security definer set search_path='' as $$
declare actor uuid;
begin
  if auth.uid() is null then return false; end if;
  actor:=app_private.s11_actor();
  return actor is not null and coalesce(app_private.s11_master(actor),false);
end $$;
revoke all on function central_services_private.board_master() from public, anon, authenticated, service_role;

-- The production company_actor() body, kept verbatim as the legacy membership path.
create function central_services_private.legacy_company_actor(p_company text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a jsonb;
begin
  if not exists (select 1 from central_services_private.company_config where company=p_company) then raise exception 'INVALID_COMPANY' using errcode='22023'; end if;
  a:=public.app_paid_service_context(p_company);
  if auth.uid() is null or a->>'company' is distinct from p_company or coalesce(a->>'role','') not in ('Staff','HR','Admin') then raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501'; end if;
  return a||jsonb_build_object('userId',auth.uid());
end $$;
revoke all on function central_services_private.legacy_company_actor(text) from public, anon, authenticated, service_role;

-- Sprint 11 grants on the registry agency: passport.edit acts for the agency; a view-only grant has no service role.
create function central_services_private.grant_company_actor(p_company text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare ctx jsonb; g jsonb; can_edit boolean:=false; can_view boolean:=false; role_name text;
begin
  if auth.uid() is null then return null; end if;
  begin
    ctx:=public.s11_access_context();
  exception when sqlstate '28000' then return null;
  end;
  for g in select value from jsonb_array_elements(coalesce(ctx->'grants','[]'::jsonb)) loop
    if g->>'agencyId'=p_company then
      if g->'permissions' ? 'passport.view' or g->'permissions' ? 'passport.edit' then can_view:=true; role_name:=coalesce(role_name,g->>'role'); end if;
      if g->'permissions' ? 'passport.edit' then can_edit:=true; role_name:=g->>'role'; end if;
    end if;
  end loop;
  if not can_view then return null; end if;
  return jsonb_build_object('userId',auth.uid(),'company',p_company,'grantRole',role_name,'canView',true,'canEdit',can_edit);
end $$;
revoke all on function central_services_private.grant_company_actor(text) from public, anon, authenticated, service_role;

-- Legacy memberships answer first, exactly as today; only when none applies does a Sprint 11 passport.edit grant
-- on the registry agency act for it. The five live agencies therefore keep their current roles unchanged.
create or replace function central_services_private.company_actor(p_company text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare g jsonb; legacy jsonb;
begin
  if not exists (select 1 from central_services_private.company_config where company=p_company) then raise exception 'INVALID_COMPANY' using errcode='22023'; end if;
  begin
    legacy:=central_services_private.legacy_company_actor(p_company);
  exception when insufficient_privilege or invalid_parameter_value then legacy:=null;
  end;
  if legacy is not null then return legacy; end if;
  g:=central_services_private.grant_company_actor(p_company);
  if g is not null and coalesce((g->>'canEdit')::boolean,false) then
    return jsonb_build_object('company',p_company,'role','Admin','id',auth.uid()::text,'name',null,'username',null,'userId',auth.uid(),'source','grant');
  end if;
  raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501';
end $$;

create function central_services_private.board_actor(p_company text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare agency lead_routing.agency; g jsonb; legacy jsonb;
begin
  if auth.uid() is null then raise exception 'SIGN_IN_REQUIRED' using errcode='42501'; end if;
  if p_company is null then raise exception 'INVALID_COMPANY' using errcode='22023'; end if;
  select * into agency from lead_routing.agency where id=p_company;
  if agency.id is null then raise exception 'INVALID_COMPANY' using errcode='22023'; end if;
  if central_services_private.board_master() then
    return jsonb_build_object('userId',auth.uid(),'company',p_company,'role','master','master',true,'canEdit',true,'source','master');
  end if;
  if not agency.active or exists (select 1 from app_private.s12_agency_access s where s.agency_id=p_company and s.state='suspended') then
    raise exception 'COMPANY_SUSPENDED' using errcode='42501';
  end if;
  g:=central_services_private.grant_company_actor(p_company);
  if g is not null then
    return jsonb_build_object('userId',auth.uid(),'company',p_company,'role',g->>'grantRole','master',false,'canEdit',coalesce((g->>'canEdit')::boolean,false),'source','grant');
  end if;
  begin
    legacy:=central_services_private.legacy_company_actor(p_company);
  exception when insufficient_privilege or invalid_parameter_value then legacy:=null;
  end;
  if legacy is not null then
    return jsonb_build_object('userId',auth.uid(),'company',p_company,'role',legacy->>'role','master',false,
      'canEdit',coalesce(legacy->>'role','') in ('HR','Admin'),'source','legacy');
  end if;
  raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501';
end $$;
revoke all on function central_services_private.board_actor(text) from public, anon, authenticated, service_role;

create function central_services_private.require_board_editor(p_company text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a jsonb:=central_services_private.board_actor(p_company);
begin
  if not coalesce((a->>'canEdit')::boolean,false) then raise exception 'WORKFLOW_WRITE_DENIED' using errcode='42501'; end if;
  return a;
end $$;
revoke all on function central_services_private.require_board_editor(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. State transitions. One function writes every state change and its event, whatever the source.
-- ---------------------------------------------------------------------------------------------------------------
create function central_services_private.stage_transition_allowed(p_from text, p_to text) returns boolean
language sql immutable set search_path='' as $$
  select case p_from
    when 'pending' then p_to in ('scheduled','in_progress','done','failed','not_applicable')
    when 'scheduled' then p_to in ('pending','scheduled','in_progress','done','failed','not_applicable')
    when 'in_progress' then p_to in ('scheduled','done','failed','not_applicable')
    when 'done' then p_to in ('in_progress','failed')
    when 'failed' then p_to in ('pending','scheduled','in_progress','not_applicable')
    when 'not_applicable' then p_to in ('pending')
    else false end
$$;
revoke all on function central_services_private.stage_transition_allowed(text,text) from public, anon, authenticated, service_role;

create function central_services_private.set_stage(
  p_company text, p_passport uuid, p_stage text, p_status text, p_scheduled_for date, p_note text,
  p_actor uuid, p_source text, p_expected_revision bigint default null, p_order uuid default null)
returns central_services_private.stage_states
language plpgsql security definer set search_path='' as $$
declare s central_services_private.stage_states; prev_status text; prev_sched date;
begin
  select * into s from central_services_private.stage_states where company=p_company and passport_id=p_passport and stage=p_stage for update;
  if s.id is null then raise exception 'STAGE_NOT_FOUND' using errcode='PT404'; end if;
  if p_expected_revision is not null and p_expected_revision<>s.revision then raise exception 'STAGE_CHANGED' using errcode='PT409'; end if;
  if p_status is null or p_status not in ('pending','scheduled','in_progress','done','failed','not_applicable') then raise exception 'INVALID_STAGE_STATUS' using errcode='22023'; end if;
  if p_status='scheduled' and p_scheduled_for is null then raise exception 'SCHEDULE_DATE_REQUIRED' using errcode='22023'; end if;
  if p_source='board' then
    if not central_services_private.stage_transition_allowed(s.status,p_status) then raise exception 'INVALID_STAGE_TRANSITION' using errcode='22023'; end if;
    -- Going back, or taking a passport out of a stage, always says why.
    if (s.status='done' or p_status in ('not_applicable','failed') or (s.status='scheduled' and p_status='pending')) and nullif(btrim(coalesce(p_note,'')),'') is null then
      raise exception 'NOTE_REQUIRED' using errcode='22023';
    end if;
  end if;
  prev_status:=s.status; prev_sched:=s.scheduled_for;
  if prev_status=p_status and prev_sched is not distinct from p_scheduled_for and nullif(btrim(coalesce(p_note,'')),'') is null then
    -- Nothing moved. An order attaching itself to its stage is bookkeeping, not a history entry.
    if p_order is not null and p_order is distinct from s.order_id then
      update central_services_private.stage_states set order_id=p_order, updated_at=clock_timestamp() where id=s.id returning * into s;
    end if;
    return s;
  end if;
  update central_services_private.stage_states set
    status=p_status,
    scheduled_for=p_scheduled_for,
    status_since=case when p_status<>prev_status then clock_timestamp() else status_since end,
    note=coalesce(nullif(btrim(p_note),''),note),
    order_id=coalesce(p_order,order_id),
    revision=revision+1, updated_by=p_actor, updated_at=clock_timestamp()
  where id=s.id returning * into s;
  insert into central_services_private.stage_events(state_id,company,passport_id,stage,previous_status,status,previous_scheduled_for,scheduled_for,note,actor,source)
  values (s.id,s.company,s.passport_id,s.stage,prev_status,s.status,prev_sched,s.scheduled_for,nullif(btrim(p_note),''),p_actor,p_source);
  return s;
end $$;
revoke all on function central_services_private.set_stage(text,uuid,text,text,date,text,uuid,text,bigint,uuid) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. Intake: one candidate row per agency and passport; every active stage of the passport's country starts pending.
-- ---------------------------------------------------------------------------------------------------------------
create function central_services_private.intake_passport(
  p_company text, p_passport_no text, p_candidate_name text, p_country text, p_staff_name text,
  p_legacy_passport_id bigint, p_actor uuid, p_source text)
returns central_services_private.passports
language plpgsql security definer set search_path='' as $$
declare p central_services_private.passports; normalized text:=upper(btrim(coalesce(p_passport_no,''))); v_country text:=coalesce(nullif(btrim(p_country),''),'Saudi Arabia'); c record; s central_services_private.stage_states;
begin
  if normalized !~ '^[A-Z0-9-]{4,24}$' then raise exception 'INVALID_PASSPORT_NO' using errcode='22023'; end if;
  if not exists (select 1 from central_services_private.stage_catalog sc where sc.country=v_country and sc.active) then raise exception 'NO_STAGES_FOR_COUNTRY' using errcode='22023'; end if;
  select * into p from central_services_private.passports where company=p_company and passport_no=normalized for update;
  if p.id is null and p_legacy_passport_id is not null then
    select * into p from central_services_private.passports where company=p_company and legacy_passport_id=p_legacy_passport_id for update;
  end if;
  if p.id is null then
    insert into central_services_private.passports(company,passport_no,candidate_name,country,staff_name,legacy_passport_id,created_by)
    values (p_company,normalized,btrim(p_candidate_name),v_country,nullif(btrim(p_staff_name),''),p_legacy_passport_id,p_actor) returning * into p;
  end if;
  for c in select sc.key from central_services_private.stage_catalog sc where sc.country=p.country and sc.active order by sc.position loop
    insert into central_services_private.stage_states(company,passport_id,stage,updated_by) values (p.company,p.id,c.key,p_actor)
    on conflict (company,passport_id,stage) do nothing returning * into s;
    if s.id is not null then
      insert into central_services_private.stage_events(state_id,company,passport_id,stage,previous_status,status,actor,source)
      values (s.id,s.company,s.passport_id,s.stage,null,s.status,p_actor,p_source);
    end if;
    s:=null;
  end loop;
  return p;
end $$;
revoke all on function central_services_private.intake_passport(text,text,text,text,text,bigint,uuid,text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 7. Paid stages follow their central order. For an AL ISLAH-linked passport the legacy columns stay authoritative,
--    so the order only attaches itself; for every other passport the order drives the stage.
-- ---------------------------------------------------------------------------------------------------------------
create function central_services_private.order_stage_sync() returns trigger
language plpgsql security definer set search_path='' as $$
declare p central_services_private.passports; target text; s central_services_private.stage_states;
begin
  if not new.is_current then return new; end if;
  if new.engine_passport_id is not null then
    select * into p from central_services_private.passports where company=new.company and id=new.engine_passport_id;
  else
    select * into p from central_services_private.passports where company=new.company and passport_no=new.passport_no;
  end if;
  if p.id is null then
    p:=central_services_private.intake_passport(new.company,new.passport_no,new.candidate_name,new.passport_country,null,
      case when new.company='alislah' then new.passport_id end,new.created_by,'order');
  end if;
  if new.engine_passport_id is null then
    update central_services_private.orders set engine_passport_id=p.id where id=new.id and engine_passport_id is null;
  end if;
  select * into s from central_services_private.stage_states where company=p.company and passport_id=p.id and stage=new.service;
  if s.id is null then return new; end if;
  if p.legacy_passport_id is not null then
    perform central_services_private.set_stage(p.company,p.id,new.service,s.status,s.scheduled_for,null,coalesce(new.approved_by,new.created_by),'order',null,new.id);
    return new;
  end if;
  target:=case when new.service='takamul' and new.takamul_result='failed' then 'failed'
    when new.work_state='waiting' then 'pending' when new.work_state='in_progress' then 'in_progress' when new.work_state='completed' then 'done' end;
  if target is null then return new; end if;
  perform central_services_private.set_stage(p.company,p.id,new.service,target,null,null,coalesce(new.approved_by,new.created_by),'order',null,new.id);
  return new;
end $$;
revoke all on function central_services_private.order_stage_sync() from public, anon, authenticated, service_role;
create trigger orders_stage_sync after insert or update of work_state, is_current, takamul_result on central_services_private.orders
  for each row execute function central_services_private.order_stage_sync();

-- ---------------------------------------------------------------------------------------------------------------
-- 8. AL ISLAH bridge: the legacy passport_list columns and the engine stay in step, in both directions.
-- ---------------------------------------------------------------------------------------------------------------
create function central_services_private.safe_date(p_text text) returns date
language plpgsql immutable set search_path='' as $$
begin
  if p_text is null or btrim(p_text)='' then return null; end if;
  return left(btrim(p_text),10)::date;
exception when others then return null;
end $$;
revoke all on function central_services_private.safe_date(text) from public, anon, authenticated, service_role;

-- One vocabulary for every legacy status text the old pages write (useWorkflowLogic, workflow-fields, imports).
-- Returns status; p_sched receives the schedule text after '|' when present.
create function central_services_private.legacy_value_status(p_value text, out status text, out scheduled_for date, out unreadable boolean)
language plpgsql immutable set search_path='' as $$
declare v text:=upper(btrim(coalesce(p_value,''))); head text:=split_part(upper(btrim(coalesce(p_value,''))),'|',1); tail text:=split_part(coalesce(p_value,''),'|',2);
begin
  unreadable:=false;
  if v in ('','PENDING','NOT UPDATE','UNRECORDED','NO','FALSE','SEND TO OFFICE') then status:='pending';
  elsif head='SCHEDULED' then scheduled_for:=central_services_private.safe_date(tail);
    if scheduled_for is null then status:='in_progress'; unreadable:=true; else status:='scheduled'; end if;
  elsif head like 'DONE%' or head in ('COMPLETE','COMPLETED','YES','ISSUE','ISSUED','FIT','UPDATED') or head like 'PASSED%' then status:='done';
  elsif head like 'FAILED%' or head in ('UNFIT','REJECTED') then status:='failed';
  elsif head like 'NON-TAKAMOL%' or head in ('NOT APPLICABLE','N/A') then status:='not_applicable';
  else status:='in_progress'; end if;
end $$;
revoke all on function central_services_private.legacy_value_status(text) from public, anon, authenticated, service_role;

-- Reads the legacy row the way the live pages write it. Shared by the trigger and the backfill so both agree.
-- Tasheer appointments are MOFA fingerprint appointments (the legacy page writes the same text into both columns),
-- so they belong to the mofa stage; the visa stage reads only the visa columns.
create function central_services_private.legacy_stage_status(p public.passport_list, p_stage text, out status text, out scheduled_for date, out note text)
language plpgsql stable set search_path='' as $$
declare j jsonb:=to_jsonb(p); v text; m record; m2 record;
begin
  case p_stage
  when 'medical' then
    select * into m from central_services_private.legacy_value_status(j->>'medical_status');
    status:=m.status;
    if status<>'done' then scheduled_for:=central_services_private.safe_date(j->>'medical_date'); if scheduled_for is not null and status='pending' then status:='scheduled'; end if; end if;
  when 'takamul' then
    v:=upper(btrim(coalesce(j->>'takamol_status','')));
    select * into m from central_services_private.legacy_value_status(v);
    status:=m.status;
    if status='in_progress' and v not in ('PROCESSING','IN-PROGRESS','SUBMITTED','UNDER REVIEW') then note:='Trade: '||left(v,60); end if;
  when 'police' then
    select * into m from central_services_private.legacy_value_status(j->>'police_status'); status:=m.status;
  when 'mofa' then
    select * into m from central_services_private.legacy_value_status(j->>'mofa_status');
    select * into m2 from central_services_private.legacy_value_status(j->>'tasheer_status');
    if m.status='done' or m2.status='done' then status:='done';
    elsif m.status='scheduled' or m2.status='scheduled' then status:='scheduled'; scheduled_for:=coalesce(m.scheduled_for,m2.scheduled_for);
    elsif m.unreadable or m2.unreadable then status:='in_progress'; note:='Unreadable schedule: '||left(coalesce(j->>'mofa_status',j->>'tasheer_status',''),60);
    elsif m.status='pending' and m2.status='pending' then status:='pending';
    else status:='in_progress'; end if;
  when 'okala' then
    status:='pending';
  when 'visa' then
    select * into m from central_services_private.legacy_value_status(j->>'visa_status');
    if m.status='done' then status:='done'; scheduled_for:=central_services_private.safe_date(j->>'visa_issued_date');
    elsif upper(btrim(coalesce(j->>'visa_submission_status',''))) in ('MOFA DONE','ISSUE VISA') or m.status='in_progress' then status:='in_progress';
    else status:='pending'; end if;
  when 'manpower' then
    select * into m from central_services_private.legacy_value_status(j->>'bmet_status');
    if m.status='done' then status:='done';
    elsif upper(btrim(coalesce(j->>'bmet_training_status','')))='DONE' or upper(btrim(coalesce(j->>'bmet_progress',''))) in ('PROCESSING','COMPLETE') or m.status='in_progress' then status:='in_progress';
    else status:='pending'; end if;
  when 'ticket' then
    select * into m from central_services_private.legacy_value_status(j->>'ticket_status');
    status:=case when m.status='done' then 'done' when m.status='in_progress' then 'in_progress' else 'pending' end;
    if status='done' then scheduled_for:=central_services_private.safe_date(j->>'flight_date'); end if;
  else
    status:=null;
  end case;
end $$;
revoke all on function central_services_private.legacy_stage_status(public.passport_list,text) from public, anon, authenticated, service_role;

-- The board marks the passport it is writing through for this transaction only; every other writer of the legacy
-- row (the old pages, apply_workflow, module triggers) is synced back into the engine.
create function central_services_private.bridge_marked(p_legacy_id bigint) returns boolean
language sql stable set search_path='' as $$
  select coalesce(current_setting('central_services.bridge_passport',true),'')=p_legacy_id::text
$$;
revoke all on function central_services_private.bridge_marked(bigint) from public, anon, authenticated, service_role;

-- legacy → engine. Never raises: a failure here must not block the pages AL ISLAH staff use every day; it is
-- recorded in the engine audit instead.
create function central_services_private.legacy_passport_sync() returns trigger
language plpgsql security definer set search_path='' as $$
declare p central_services_private.passports; c record; mapped record; s central_services_private.stage_states;
begin
  if central_services_private.bridge_marked(new.id) then return new; end if;
  select * into p from central_services_private.passports where company='alislah' and legacy_passport_id=new.id;
  if p.id is null then return new; end if;
  for c in select sc.key from central_services_private.stage_catalog sc where sc.country=p.country and sc.active order by sc.position loop
    select * into mapped from central_services_private.legacy_stage_status(new,c.key);
    if mapped.status is null then continue; end if;
    select * into s from central_services_private.stage_states where company=p.company and passport_id=p.id and stage=c.key;
    if s.id is null then continue; end if;
    if s.status is distinct from mapped.status or s.scheduled_for is distinct from mapped.scheduled_for then
      perform central_services_private.set_stage(p.company,p.id,c.key,mapped.status,mapped.scheduled_for,mapped.note,auth.uid(),'legacy');
    end if;
  end loop;
  return new;
exception when others then
  perform central_services_private.append_audit('alislah',null,auth.uid(),'legacy_sync_failed',null,null,jsonb_build_object('passportId',new.id,'error',sqlerrm,'sqlstate',sqlstate));
  return new;
end $$;
revoke all on function central_services_private.legacy_passport_sync() from public, anon, authenticated, service_role;
create trigger zzzz_hybrid_workflow_legacy_sync after update of medical_status, medical_date, takamol_status, police_status, mofa_status,
  tasheer_status, visa_status, visa_issued_date, visa_submission_status, bmet_status, bmet_training_status, bmet_progress, ticket_status, flight_date, status
  on public.passport_list for each row execute function central_services_private.legacy_passport_sync();

-- The live Workflow accordion keeps its own ledger (workflow_private.records). OKALA has no passport_list column,
-- so that ledger is the only live source for it; for the other stages it may only move a stage forward to done.
create function central_services_private.records_stage_sync() returns trigger
language plpgsql security definer set search_path='' as $$
declare p central_services_private.passports; stage_key text; mapped text; s central_services_private.stage_states;
begin
  if new.company<>'alislah' or new.passport_id is null then return new; end if;
  if central_services_private.bridge_marked(new.passport_id) then return new; end if;
  select * into p from central_services_private.passports where company='alislah' and legacy_passport_id=new.passport_id;
  if p.id is null then return new; end if;
  stage_key:=case new.stage when 'takamol' then 'takamul' else new.stage end;
  mapped:=case upper(btrim(coalesce(new.status,''))) when 'PENDING' then 'pending' when 'NOT READY' then 'pending' when 'READY' then 'in_progress'
    when 'PROCESSING' then 'in_progress' when 'DONE' then 'done' when 'FIT' then 'done' else null end;
  if mapped is null then return new; end if;
  select * into s from central_services_private.stage_states where company=p.company and passport_id=p.id and stage=stage_key;
  if s.id is null then return new; end if;
  if stage_key<>'okala' and not (mapped='done' and s.status<>'done') then return new; end if;
  if s.status is distinct from mapped then
    perform central_services_private.set_stage(p.company,p.id,stage_key,mapped,null,'Workflow ledger: '||coalesce(new.status,''),auth.uid(),'legacy');
  end if;
  return new;
exception when others then
  perform central_services_private.append_audit('alislah',null,auth.uid(),'legacy_sync_failed',null,null,jsonb_build_object('passportId',new.passport_id,'record',new.id,'error',sqlerrm,'sqlstate',sqlstate));
  return new;
end $$;
revoke all on function central_services_private.records_stage_sync() from public, anon, authenticated, service_role;
do $$
begin
  if to_regclass('workflow_private.records') is not null then
    execute 'create trigger zzzz_hybrid_workflow_records_sync after insert or update of status on workflow_private.records for each row execute function central_services_private.records_stage_sync()';
  end if;
end $$;

-- engine → legacy. Writes the column the old pages read, in the format they expect, inside the board's transaction.
-- Only processing stages; paid stages and flight_date (KSA module) are never written from here.
create function central_services_private.legacy_stage_write(p_legacy_id bigint, p_stage text, p_status text, p_scheduled_for date, p_actor uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare patch jsonb; schedule_text text;
begin
  schedule_text:=case when p_scheduled_for is not null then 'SCHEDULED|'||to_char(p_scheduled_for,'YYYY-MM-DD')||'T12:00:00' end;
  patch:=case p_stage
    when 'police' then case when p_status='done' then jsonb_build_object('police_status','YES')
                            when p_status in ('pending','not_applicable') then jsonb_build_object('police_status','Pending')
                            else null end
    when 'mofa' then case when p_status='done' then jsonb_build_object('mofa_status','DONE','tasheer_status','DONE')
                          when p_status='scheduled' then jsonb_build_object('mofa_status',schedule_text,'tasheer_status',schedule_text)
                          when p_status in ('pending','not_applicable') then jsonb_build_object('mofa_status','Pending','tasheer_status','Pending')
                          else null end
    when 'visa' then case when p_status='done' then jsonb_build_object('visa_status','DONE','visa_issued_date',to_jsonb(coalesce(p_scheduled_for::timestamptz,now())))
                          when p_status in ('pending','not_applicable') then jsonb_build_object('visa_status','Pending')
                          else null end
    when 'ticket' then case when p_status='done' then jsonb_build_object('ticket_status','ISSUE')
                            when p_status in ('pending','not_applicable') then jsonb_build_object('ticket_status','Pending')
                            else null end
    else null end;
  if patch is null then return false; end if;
  insert into central_services_private.workflow_grants as g (transaction_id,company,passport_id,actor,patch) values (txid_current(),'alislah',p_legacy_id,p_actor,patch)
  on conflict (transaction_id,company,passport_id) do update set patch=g.patch||excluded.patch;
  -- The marker lives only for the statement below, so every other writer in the same transaction still syncs back.
  perform set_config('central_services.bridge_passport',p_legacy_id::text,true);
  update public.passport_list set
    police_status=coalesce(patch->>'police_status',police_status),
    mofa_status=coalesce(patch->>'mofa_status',mofa_status),
    tasheer_status=coalesce(patch->>'tasheer_status',tasheer_status),
    visa_status=coalesce(patch->>'visa_status',visa_status),
    visa_issued_date=coalesce((patch->>'visa_issued_date')::timestamptz,visa_issued_date),
    ticket_status=coalesce(patch->>'ticket_status',ticket_status)
  where id=p_legacy_id;
  perform set_config('central_services.bridge_passport','',true);
  -- The same audit row the engine guard writes for a protected passport update when enforcement is on.
  perform central_services_private.append_audit('alislah',null,p_actor,'protected_passport_update',null,null,
    jsonb_build_object('passportId',p_legacy_id,'fields',patch,'via','workflow_board','stage',p_stage));
  return found;
end $$;
revoke all on function central_services_private.legacy_stage_write(bigint,text,text,date,uuid) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 9. Public RPCs. Reads are STABLE so the macOS read-only development relay can serve them.
-- ---------------------------------------------------------------------------------------------------------------
-- The macOS development relay forwards RPC arguments as query-string scalars, so a JSON payload may arrive as
-- JSON text; both spellings mean the same object.
create function central_services_private.payload_object(p_payload jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
begin
  if p_payload is null then return '{}'::jsonb; end if;
  if jsonb_typeof(p_payload)='string' then
    begin
      return coalesce((p_payload#>>'{}')::jsonb,'{}'::jsonb);
    exception when others then raise exception 'INVALID_INPUT' using errcode='22023';
    end;
  end if;
  return p_payload;
end $$;
revoke all on function central_services_private.payload_object(jsonb) from public, anon, authenticated, service_role;

create function central_services_private.present_agency(a lead_routing.agency) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',a.id,
    'name',coalesce(a.name,(select nullif(btrim(p.display_name),'') from lead_routing.marketplace_profile p where p.agency=a.id),upper(a.id)),
    'license',a.license,'logoUrl',a.logo_url,'brandColor',a.brand_color,
    'active',a.active,'position',a.position,
    'configured',exists (select 1 from central_services_private.company_config c where c.company=a.id),
    'legacyFeeStages',coalesce((select to_jsonb(c.legacy_fee_stages) from central_services_private.company_config c where c.company=a.id),'[]'::jsonb),
    'accessState',coalesce((select s.state from app_private.s12_agency_access s where s.agency_id=a.id),'active'),
    'ratesMissing',coalesce((select jsonb_agg(c.key order by c.position) from central_services_private.stage_catalog c
       where c.kind='paid_service' and c.active and not exists (select 1 from central_services_private.rates r where r.company=a.id and r.service=c.key and r.active)),'[]'::jsonb),
    'passports',(select count(*) from central_services_private.passports p where p.company=a.id))
$$;
revoke all on function central_services_private.present_agency(lead_routing.agency) from public, anon, authenticated, service_role;

create function central_services_private.present_catalog() returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('key',c.key,'labelBn',c.label_bn,'labelEn',c.label_en,'country',c.country,'position',c.position,
    'kind',c.kind,'validityDays',c.validity_days,'stuckAfterDays',c.stuck_after_days,'active',c.active) order by c.country,c.position),'[]'::jsonb)
  from central_services_private.stage_catalog c
$$;
revoke all on function central_services_private.present_catalog() from public, anon, authenticated, service_role;

create function central_services_private.stage_counts(p_company text) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_object_agg(c.key,jsonb_build_object(
    'pending',coalesce(x.pending,0),'scheduled',coalesce(x.scheduled,0),'inProgress',coalesce(x.in_progress,0),'done',coalesce(x.done,0),
    'failed',coalesce(x.failed,0),'notApplicable',coalesce(x.not_applicable,0),'open',coalesce(x.pending,0)+coalesce(x.scheduled,0)+coalesce(x.in_progress,0),
    'overdue',coalesce(x.overdue,0),'stuck',coalesce(x.stuck,0),'expiring',coalesce(x.expiring,0))),'{}'::jsonb)
  from central_services_private.stage_catalog c
  left join lateral (
    select count(*) filter (where s.status='pending') pending, count(*) filter (where s.status='scheduled') scheduled,
      count(*) filter (where s.status='in_progress') in_progress, count(*) filter (where s.status='done') done,
      count(*) filter (where s.status='failed') failed, count(*) filter (where s.status='not_applicable') not_applicable,
      count(*) filter (where s.status='scheduled' and s.scheduled_for<current_date) overdue,
      count(*) filter (where c.stuck_after_days is not null and s.status in ('pending','scheduled','in_progress') and s.status_since<now()-make_interval(days=>c.stuck_after_days)) stuck,
      count(*) filter (where c.validity_days is not null and s.status='done' and s.status_since+make_interval(days=>c.validity_days)<now()+interval '15 days') expiring
    from central_services_private.stage_states s where s.company=p_company and s.stage=c.key) x on true
  where c.active
$$;
revoke all on function central_services_private.stage_counts(text) from public, anon, authenticated, service_role;

create function public.app_workflow_registry() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare master boolean; a lead_routing.agency; items jsonb:='[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'SIGN_IN_REQUIRED' using errcode='42501'; end if;
  master:=central_services_private.board_master();
  for a in select * from lead_routing.agency order by active desc, position loop
    if not master then
      begin perform central_services_private.board_actor(a.id); exception when insufficient_privilege or invalid_parameter_value then continue; end;
    end if;
    items:=items||(central_services_private.present_agency(a)||jsonb_build_object('counts',central_services_private.stage_counts(a.id)));
  end loop;
  return jsonb_build_object('master',master,'userId',auth.uid(),'agencies',items,'catalog',central_services_private.present_catalog());
end $$;

create function public.app_workflow_board_read(p_company text, p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare ctx jsonb; a lead_routing.agency; matrix jsonb:='[]'::jsonb; payload jsonb:=central_services_private.payload_object(p_payload);
begin
  perform central_services_private.check_keys(payload,array[]::text[],array[]::text[]);
  if p_company='all' then
    if not central_services_private.board_master() then raise exception 'MASTER_ONLY' using errcode='42501'; end if;
    for a in select * from lead_routing.agency where active order by position loop
      matrix:=matrix||(central_services_private.present_agency(a)||jsonb_build_object('counts',central_services_private.stage_counts(a.id)));
    end loop;
    return jsonb_build_object('context',jsonb_build_object('company','all','role','master','userId',auth.uid(),'master',true,'canEdit',true,'source','master'),
      'catalog',central_services_private.present_catalog(),'agencies',matrix);
  end if;
  ctx:=central_services_private.board_actor(p_company);
  select * into a from lead_routing.agency where id=p_company;
  return jsonb_build_object('context',ctx,'catalog',central_services_private.present_catalog(),
    'agency',central_services_private.present_agency(a)||jsonb_build_object('counts',central_services_private.stage_counts(a.id)));
end $$;

create function public.app_workflow_queue_read(p_company text, p_stage text, p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare ctx jsonb; lim integer; after bigint; status_filter text; pattern text; rows jsonb; next_cursor bigint; payload jsonb:=central_services_private.payload_object(p_payload);
begin
  ctx:=central_services_private.board_actor(p_company);
  perform central_services_private.check_keys(payload,array['status','search','limit','cursor'],array[]::text[]);
  if not exists (select 1 from central_services_private.stage_catalog where key=p_stage) then raise exception 'INVALID_STAGE' using errcode='22023'; end if;
  lim:=coalesce((payload->>'limit')::integer,50); if lim not between 1 and 100 then raise exception 'INVALID_FILTER' using errcode='22023'; end if;
  after:=coalesce((payload->>'cursor')::bigint,0);
  status_filter:=coalesce(payload->>'status','open');
  if status_filter not in ('open','all','pending','scheduled','in_progress','done','failed','not_applicable') then raise exception 'INVALID_FILTER' using errcode='22023'; end if;
  if length(coalesce(payload->>'search',''))>80 then raise exception 'INVALID_FILTER' using errcode='22023'; end if;
  pattern:='%'||replace(replace(replace(coalesce(payload->>'search',''),'\','\\'),'%','\%'),'_','\_')||'%';
  select coalesce(jsonb_agg(v order by id),'[]'::jsonb) into rows from (
    select s.id, jsonb_build_object('stateId',s.id,'passportId',p.id,'passportNo',p.passport_no,'candidateName',p.candidate_name,'staffName',p.staff_name,
      'legacyPassportId',p.legacy_passport_id,'status',s.status,'scheduledFor',s.scheduled_for,'statusSince',s.status_since,'note',s.note,'orderId',s.order_id,
      'revision',s.revision,'updatedAt',s.updated_at,
      'overdue',s.status='scheduled' and s.scheduled_for<current_date) v
    from central_services_private.stage_states s join central_services_private.passports p on p.id=s.passport_id and p.company=s.company
    where s.company=p_company and s.stage=p_stage and s.id>after
      and (status_filter='all' or (status_filter='open' and s.status in ('pending','scheduled','in_progress')) or s.status=status_filter)
      and (p.passport_no ilike pattern or p.candidate_name ilike pattern)
    order by s.id limit lim+1) q;
  if jsonb_array_length(rows)>lim then next_cursor:=(rows->(lim-1)->>'stateId')::bigint; rows:=rows-(jsonb_array_length(rows)-1); end if;
  return jsonb_build_object('context',ctx,'stage',(select jsonb_build_object('key',c.key,'labelBn',c.label_bn,'labelEn',c.label_en,'kind',c.kind) from central_services_private.stage_catalog c where c.key=p_stage),
    'items',rows,'nextCursor',next_cursor,'canEdit',coalesce((ctx->>'canEdit')::boolean,false));
end $$;

create function public.app_workflow_passport_read(p_company text, p_passport uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare ctx jsonb; p central_services_private.passports; stages jsonb; events jsonb;
begin
  ctx:=central_services_private.board_actor(p_company);
  select * into p from central_services_private.passports where company=p_company and id=p_passport;
  if p.id is null then raise exception 'PASSPORT_NOT_FOUND' using errcode='PT404'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('stage',s.stage,'labelBn',c.label_bn,'labelEn',c.label_en,'kind',c.kind,'position',c.position,'status',s.status,
    'scheduledFor',s.scheduled_for,'statusSince',s.status_since,'note',s.note,'orderId',s.order_id,'revision',s.revision) order by c.position),'[]'::jsonb) into stages
  from central_services_private.stage_states s join central_services_private.stage_catalog c on c.key=s.stage where s.company=p_company and s.passport_id=p.id;
  select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'stage',e.stage,'previousStatus',e.previous_status,'status',e.status,'previousScheduledFor',e.previous_scheduled_for,
    'scheduledFor',e.scheduled_for,'note',e.note,'actor',e.actor,'source',e.source,'at',e.at) order by e.id desc),'[]'::jsonb) into events
  from (select * from central_services_private.stage_events where company=p_company and passport_id=p.id order by id desc limit 200) e;
  return jsonb_build_object('context',ctx,'passport',jsonb_build_object('id',p.id,'passportNo',p.passport_no,'candidateName',p.candidate_name,'country',p.country,
    'staffName',p.staff_name,'legacyPassportId',p.legacy_passport_id,'createdAt',p.created_at),'stages',stages,'events',events);
end $$;

create function public.app_workflow_passport_intake(p_company text, p_payload jsonb, p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare ctx jsonb; logged central_services_private.command_log; p central_services_private.passports; result jsonb;
begin
  ctx:=central_services_private.require_board_editor(p_company);
  if p_request is null then raise exception 'REQUEST_ID_REQUIRED' using errcode='22023'; end if;
  p_payload:=central_services_private.payload_object(p_payload);
  perform central_services_private.check_keys(p_payload,array['passportNo','candidateName','country','staffName'],array['passportNo','candidateName']);
  select * into logged from central_services_private.command_log where command_log.actor=auth.uid() and request_key=p_request;
  if logged.actor is not null then
    if logged.command<>'workflow_intake' or logged.company<>p_company or logged.input<>p_payload then raise exception 'REQUEST_CONFLICT' using errcode='22023'; end if;
    return logged.result;
  end if;
  p:=central_services_private.intake_passport(p_company,p_payload->>'passportNo',p_payload->>'candidateName',p_payload->>'country',p_payload->>'staffName',null,auth.uid(),'intake');
  result:=jsonb_build_object('ok',true,'passport',jsonb_build_object('id',p.id,'passportNo',p.passport_no,'candidateName',p.candidate_name,'country',p.country,'staffName',p.staff_name));
  insert into central_services_private.command_log(actor,request_key,company,order_id,command,input,result) values (auth.uid(),p_request,p_company,null,'workflow_intake',p_payload,result);
  return result;
end $$;

create function public.app_workflow_stage_update(p_company text, p_passport uuid, p_stage text, p_expected_revision bigint, p_status text,
  p_scheduled_for date default null, p_note text default null, p_request uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare ctx jsonb; logged central_services_private.command_log; c central_services_private.stage_catalog; p central_services_private.passports; s central_services_private.stage_states; result jsonb; input jsonb; synced boolean:=false;
begin
  ctx:=central_services_private.require_board_editor(p_company);
  if p_request is null then raise exception 'REQUEST_ID_REQUIRED' using errcode='22023'; end if;
  input:=jsonb_build_object('passport',p_passport,'stage',p_stage,'expectedRevision',p_expected_revision,'status',p_status,'scheduledFor',p_scheduled_for,'note',p_note);
  select * into logged from central_services_private.command_log where command_log.actor=auth.uid() and request_key=p_request;
  if logged.actor is not null then
    if logged.command<>'workflow_stage_update' or logged.company<>p_company or logged.input<>input then raise exception 'REQUEST_CONFLICT' using errcode='22023'; end if;
    return logged.result;
  end if;
  select * into c from central_services_private.stage_catalog where key=p_stage;
  if c.key is null then raise exception 'INVALID_STAGE' using errcode='22023'; end if;
  select * into p from central_services_private.passports where company=p_company and id=p_passport;
  if p.id is null then raise exception 'PASSPORT_NOT_FOUND' using errcode='PT404'; end if;
  if c.kind='paid_service' and p_status not in ('not_applicable','pending') then raise exception 'PAID_STAGE_USES_SERVICE_COMMAND' using errcode='PT409'; end if;
  if p_note is not null and (length(p_note)>500 or p_note ~ '[[:cntrl:]]') then raise exception 'INVALID_NOTE' using errcode='22023'; end if;
  s:=central_services_private.set_stage(p_company,p.id,p_stage,p_status,p_scheduled_for,p_note,auth.uid(),'board',p_expected_revision);
  -- Write-through to the legacy row only for actors who may edit it today: the legacy Master (the predicate the
  -- engine's own passport_guard applies) or an AL ISLAH HR/Admin membership. Grant-only actors change engine state only.
  if p_company='alislah' and p.legacy_passport_id is not null and c.kind='processing'
     and ((ctx->>'source'='master' and central_services_private.is_master()) or ctx->>'source'='legacy') then
    synced:=central_services_private.legacy_stage_write(p.legacy_passport_id,p_stage,s.status,s.scheduled_for,auth.uid());
  end if;
  result:=jsonb_build_object('ok',true,'legacySynced',synced,'state',jsonb_build_object('stage',s.stage,'status',s.status,'scheduledFor',s.scheduled_for,'note',s.note,'revision',s.revision,'statusSince',s.status_since));
  insert into central_services_private.command_log(actor,request_key,company,order_id,command,input,result) values (auth.uid(),p_request,p_company,null,'workflow_stage_update',input,result);
  return result;
end $$;

-- Provisioning runs under the existing registry governance: the Master kill switch, the reserved ids and the
-- audit row of app_register_marketplace_agency, plus the Sprint 12 access row and the engine config row.
create function public.app_provision_agency(p_slug text, p_name text, p_license text default null, p_logo_url text default null, p_brand_color text default null, p_request uuid default null, p_kind text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; a lead_routing.agency; created boolean:=false; slug text:=lower(btrim(coalesce(p_slug,''))); org uuid;
begin
  if not central_services_private.board_master() then raise exception 'MASTER_ONLY' using errcode='42501'; end if;
  actor:=auth.uid();
  if slug !~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' or length(slug) not between 2 and 60 or slug in ('all','new','demo','master','central') then raise exception 'INVALID_AGENCY_SLUG' using errcode='22023'; end if;
  if nullif(btrim(coalesce(p_name,'')),'') is null or length(btrim(p_name))>120 then raise exception 'AGENCY_NAME_REQUIRED' using errcode='22023'; end if;
  if p_kind is not null and p_kind not in ('recruiting','travel') then raise exception 'INVALID_AGENCY_KIND' using errcode='22023'; end if;
  lock table lead_routing.agency in share row exclusive mode;
  select * into a from lead_routing.agency where id=slug;
  if a.id is null then
    if (select registry_writes_enabled from lead_routing.marketplace_control where singleton for share) is not true then
      raise exception 'REGISTRY_WRITES_DISABLED' using errcode='42501';
    end if;
    select organization_id into org from lead_routing.master_read_control where organization_id is not null limit 1;
    insert into lead_routing.agency(id,position,approved,receiving,name,license,logo_url,brand_color,active,created_by)
    values (slug,(select coalesce(max(position),0)+1 from lead_routing.agency),false,false,btrim(p_name),nullif(btrim(p_license),''),nullif(btrim(p_logo_url),''),nullif(btrim(p_brand_color),''),true,actor)
    returning * into a;
    insert into lead_routing.marketplace_registry_audit(agency,organization_id,registered_by) values (a.id,org,actor);
    created:=true;
  end if;
  -- A marketplace profile only when the Master states the kind; it stays unpublished either way.
  if p_kind is not null then
    insert into lead_routing.marketplace_profile(agency,display_name,registration,kind,published) values (a.id,coalesce(a.name,upper(a.id)),coalesce(a.license,''),p_kind,false) on conflict (agency) do nothing;
  end if;
  perform app_private.s12_lock_agency(a.id);
  insert into central_services_private.company_config(company,feature_enabled,office_name,configured_by,configured_at) values (a.id,true,a.name,actor,clock_timestamp()) on conflict (company) do nothing;
  if created then perform central_services_private.append_audit(a.id,null,actor,'agency_provisioned',null,null,jsonb_build_object('name',a.name,'license',a.license,'requestId',p_request)); end if;
  return jsonb_build_object('ok',true,'created',created,'agency',central_services_private.present_agency(a));
end $$;

create function public.app_workflow_backfill_alislah(p_dry_run boolean default true) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; r public.passport_list; c record; mapped record; p central_services_private.passports; summary jsonb:='{}'::jsonb; anomalies jsonb:='[]'::jsonb; total integer:=0; key text; s central_services_private.stage_states;
begin
  if not central_services_private.board_master() then raise exception 'MASTER_ONLY' using errcode='42501'; end if;
  actor:=auth.uid();
  for r in select * from public.passport_list where status='Active' order by id loop
    total:=total+1;
    if upper(btrim(coalesce(r.passport_no,''))) !~ '^[A-Z0-9-]{4,24}$' or length(btrim(coalesce(r.name,''))) not between 2 and 160 then
      anomalies:=anomalies||jsonb_build_object('passportId',r.id,'stage',null,'note','Skipped: passport number or name outside the engine format');
      continue;
    end if;
    if not p_dry_run then
      p:=central_services_private.intake_passport('alislah',r.passport_no,r.name,coalesce(r.country,'Saudi Arabia'),r.staff,r.id,actor,'backfill');
    end if;
    for c in select stage_catalog.key, stage_catalog.position from central_services_private.stage_catalog where country=coalesce(r.country,'Saudi Arabia') and active order by position loop
      select * into mapped from central_services_private.legacy_stage_status(r,c.key);
      if mapped.status is null then continue; end if;
      key:=c.key||'.'||mapped.status;
      summary:=jsonb_set(summary,array[key],to_jsonb(coalesce((summary->>key)::integer,0)+1));
      if mapped.note like 'Unreadable%' then anomalies:=anomalies||jsonb_build_object('passportId',r.id,'stage',c.key,'note',mapped.note); end if;
      if mapped.status='scheduled' and mapped.scheduled_for<current_date then anomalies:=anomalies||jsonb_build_object('passportId',r.id,'stage',c.key,'note','Scheduled date passed: '||mapped.scheduled_for); end if;
      if not p_dry_run then
        select * into s from central_services_private.stage_states where company='alislah' and passport_id=p.id and stage=c.key;
        if s.id is not null and (s.status is distinct from mapped.status or s.scheduled_for is distinct from mapped.scheduled_for) then
          perform central_services_private.set_stage('alislah',p.id,c.key,mapped.status,mapped.scheduled_for,mapped.note,actor,'backfill');
        end if;
      end if;
    end loop;
  end loop;
  return jsonb_build_object('dryRun',p_dry_run,'passports',total,'byStageStatus',summary,'anomalies',anomalies);
end $$;

revoke all on function public.app_workflow_registry() from public, anon;
revoke all on function public.app_workflow_board_read(text,jsonb) from public, anon;
revoke all on function public.app_workflow_queue_read(text,text,jsonb) from public, anon;
revoke all on function public.app_workflow_passport_read(text,uuid) from public, anon;
revoke all on function public.app_workflow_passport_intake(text,jsonb,uuid) from public, anon;
revoke all on function public.app_workflow_stage_update(text,uuid,text,bigint,text,date,text,uuid) from public, anon;
revoke all on function public.app_provision_agency(text,text,text,text,text,uuid,text) from public, anon;
revoke all on function public.app_workflow_backfill_alislah(boolean) from public, anon;
grant execute on function public.app_workflow_registry() to authenticated;
grant execute on function public.app_workflow_board_read(text,jsonb) to authenticated;
grant execute on function public.app_workflow_queue_read(text,text,jsonb) to authenticated;
grant execute on function public.app_workflow_passport_read(text,uuid) to authenticated;
grant execute on function public.app_workflow_passport_intake(text,jsonb,uuid) to authenticated;
grant execute on function public.app_workflow_stage_update(text,uuid,text,bigint,text,date,text,uuid) to authenticated;
grant execute on function public.app_provision_agency(text,text,text,text,text,uuid,text) to authenticated;
grant execute on function public.app_workflow_backfill_alislah(boolean) to authenticated;

commit;

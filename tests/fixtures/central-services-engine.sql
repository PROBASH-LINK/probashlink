-- Production-shaped stub of the central_services_private engine (Central project, read 28 Nov 2026).
-- The repository has no CREATE for these tables, so the PGlite tests rebuild the parts the Hybrid Workflow Engine
-- migration touches: the named CHECK constraints it replaces, the FKs it must keep valid, and the helper functions
-- the new RPCs call. Behaviour that depends on other legacy schemas (paid_services_private, app_private.master_staff_owner)
-- is reduced to the fixture roles: a Sprint 11 master is the engine master; the legacy company_actor path is closed.
create schema if not exists central_services_private;
revoke all on schema central_services_private from public, anon, authenticated;

create table central_services_private.company_config(
  company text primary key,
  revision bigint not null default 1 constraint company_config_revision_check check (revision >= 1),
  feature_enabled boolean not null default false,
  enforcement_enabled boolean not null default false,
  dispatch_enabled boolean not null default false,
  office_name text not null,
  clinic jsonb,
  contact text,
  notification_destination text constraint company_config_notification_destination_check check (notification_destination is null or notification_destination ~ '^[1-9][0-9]{7,14}$'),
  destination_version uuid,
  configured_by uuid references auth.users(id),
  configured_at timestamptz,
  constraint company_config_company_check check (company = any (array['alislah','thawabet','srp','mahmuda','ayman'])),
  constraint company_config_check check ((notification_destination is null) = (destination_version is null))
);

create table central_services_private.rates(
  id uuid primary key default gen_random_uuid(),
  company text not null references central_services_private.company_config(company),
  service text not null constraint rates_service_check check (service = any (array['medical','takamul','manpower'])),
  amount_minor bigint not null constraint rates_amount_minor_check check (amount_minor >= 1 and amount_minor <= 9007199254740991),
  currency text not null default 'BDT' constraint rates_currency_check check (currency = 'BDT'),
  active boolean not null default true,
  reason text not null constraint rates_reason_check check (length(reason) >= 10 and length(reason) <= 500),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint rates_company_service_id_key unique (company, service, id)
);

create table central_services_private.orders(
  id uuid primary key,
  company text not null references central_services_private.company_config(company),
  service text not null constraint orders_service_check check (service = any (array['medical','takamul','manpower'])),
  passport_no text not null constraint orders_passport_no_check check (passport_no ~ '^[A-Z0-9-]{4,24}$'),
  candidate_name text not null constraint orders_candidate_name_check check (length(candidate_name) >= 2 and length(candidate_name) <= 160),
  passport_id bigint,
  passport_country text,
  cycle integer not null default 1 constraint orders_cycle_check check (cycle > 0),
  is_current boolean not null default true,
  revision bigint not null default 1 constraint orders_revision_check check (revision >= 1),
  last_command_receipt jsonb,
  last_workflow_receipt jsonb,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rate_id uuid references central_services_private.rates(id),
  amount_minor bigint constraint orders_amount_minor_check check (amount_minor >= 1 and amount_minor <= 9007199254740991),
  currency text not null default 'BDT' constraint orders_currency_check check (currency = 'BDT'),
  payment_state text not null default 'not_submitted' constraint orders_payment_state_check check (payment_state = any (array['not_submitted','submitted','approved','rejected','refunded'])),
  payment_method text constraint orders_payment_method_check check (payment_method = any (array['pending','manual'])),
  payment_reference text,
  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  evidence_reference text,
  review_reason text,
  work_state text not null default 'waiting' constraint orders_work_state_check check (work_state = any (array['waiting','in_progress','completed'])),
  held boolean not null default false,
  hold_reason text,
  completion_proof text,
  takamul_released_at timestamptz,
  takamul_released_by uuid references auth.users(id),
  takamul_result text constraint orders_takamul_result_check check (takamul_result = any (array['passed','failed','not_applicable'])),
  takamul_result_proof text,
  takamul_result_by uuid references auth.users(id),
  constraint orders_company_id_key unique (company, id),
  constraint orders_company_passport_no_service_cycle_key unique (company, passport_no, service, cycle),
  constraint orders_company_service_rate_id_fkey foreign key (company, service, rate_id) references central_services_private.rates(company, service, id),
  constraint orders_check check ((rate_id is null) = (amount_minor is null)),
  constraint orders_check1 check ((payment_state = 'not_submitted') = (submitted_at is null)),
  constraint orders_check3 check (held = (hold_reason is not null)),
  constraint orders_check4 check ((work_state = 'completed') = (completion_proof is not null)),
  constraint orders_check5 check (service = 'medical' or passport_id is not null),
  constraint orders_check6 check (payment_method is distinct from 'pending' or service = 'medical')
);

create table central_services_private.audit(
  id bigint generated always as identity primary key,
  company text not null,
  order_id uuid,
  actor uuid,
  operation text not null,
  previous_revision bigint,
  next_revision bigint,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table central_services_private.workflow_grants(
  transaction_id bigint not null,
  company text not null,
  passport_id bigint not null,
  actor uuid not null,
  patch jsonb not null,
  created_at timestamptz not null default now(),
  primary key (transaction_id, company, passport_id)
);

create table central_services_private.command_log(
  actor uuid not null,
  request_key uuid not null,
  company text not null,
  order_id uuid,
  command text not null,
  input jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (actor, request_key)
);

create table central_services_private.exceptions(
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references central_services_private.orders(id),
  action text not null constraint exceptions_action_check check (action = any (array['passport_entry','medical_referral','takamul_start','mofa_submit','manpower_apply'])),
  reason text not null,
  expires_at timestamptz not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id)
);

create table central_services_private.documents(
  id uuid primary key,
  order_id uuid not null references central_services_private.orders(id),
  company text not null,
  kind text not null constraint documents_kind_check check (kind = any (array['passport_copy','payment_slip'])),
  object_key text not null unique,
  mime text not null,
  size bigint not null,
  sha256 text not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint documents_order_id_kind_key unique (order_id, kind)
);

-- Engine master = the legacy organisation identity (production: app_private.master_staff_owner() → master_identity),
-- which the Sprint 11 fixture models as s11_legacy_master. A platform-only master (s11_platform_masters) is NOT an
-- engine master, exactly as in production, so the two Master sets can be told apart in the tests.
create function central_services_private.is_master() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
 if auth.uid() is null then return false; end if;
 return coalesce(app_private.s11_legacy_master(auth.uid()), false);
end $$;

create function central_services_private.require_master() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
 if auth.uid() is null or not central_services_private.is_master() then raise exception 'MASTER_ONLY' using errcode = '42501'; end if;
 return auth.uid();
end $$;

-- The legacy membership path. Production branches on the five agency names into app_memberships / <agency>_private
-- memberships; the fixture grants one synthetic AL ISLAH HR membership (legacy_hr_id) and refuses everyone else,
-- with the production error codes, so the legacy fallback is exercised positively for A and negatively for B.
create table central_services_private.fixture_legacy_members(user_id uuid primary key, company text not null, role text not null, staff_id bigint not null);

create function public.app_paid_service_context(p_company text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m central_services_private.fixture_legacy_members;
begin
 if auth.uid() is null then raise exception 'SIGN_IN_REQUIRED' using errcode = '42501'; end if;
 if p_company not in ('alislah','thawabet','srp','mahmuda','ayman') then raise exception 'INVALID_COMPANY' using errcode = '22023'; end if;
 select * into m from central_services_private.fixture_legacy_members where user_id = auth.uid() and company = p_company;
 if m.user_id is null then raise exception 'ACCESS_DENIED' using errcode = '42501'; end if;
 return jsonb_build_object('id', m.staff_id, 'username', 'legacy-' || m.staff_id, 'name', 'Legacy member ' || m.staff_id, 'role', m.role, 'company', p_company);
end $$;

-- Production body of company_actor (read 28 Nov 2026); the engine migration replaces it and keeps this as the fallback.
create function central_services_private.company_actor(p_company text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a jsonb;
begin
 if not exists (select 1 from central_services_private.company_config where company = p_company) then raise exception 'INVALID_COMPANY' using errcode = '22023'; end if;
 a := public.app_paid_service_context(p_company);
 if auth.uid() is null or a->>'company' is distinct from p_company or coalesce(a->>'role','') not in ('Staff','HR','Admin') then raise exception 'COMPANY_ACCESS_DENIED' using errcode = '42501'; end if;
 return a || jsonb_build_object('userId', auth.uid());
end $$;

-- Registry governance tables the provisioning RPC reads (production: 20261119232000_central_marketplace_catalog).
create table if not exists lead_routing.marketplace_control(singleton boolean primary key default true check (singleton), registry_writes_enabled boolean not null default false);
insert into lead_routing.marketplace_control(singleton, registry_writes_enabled) values (true, false) on conflict do nothing;
create table if not exists lead_routing.marketplace_registry_audit(agency text not null, organization_id uuid, registered_by uuid, registered_at timestamptz not null default transaction_timestamp());

-- The live Workflow accordion's ledger, reduced to the columns the records sync trigger reads.
create schema if not exists workflow_private;
create table if not exists workflow_private.records(id bigint generated by default as identity primary key, company text not null default 'alislah', country text, stage text not null,
  passport_id bigint, payment_id uuid, candidate_name text, passport_no text, staff_name text, status text not null default 'Pending', medical_date date, report_date date,
  revision integer not null default 1, created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create function central_services_private.immutable_audit() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'AUDIT_APPEND_ONLY' using errcode = '42501'; end $$;

create trigger audit_append_only before update or delete on central_services_private.audit
for each row execute function central_services_private.immutable_audit();

create function central_services_private.append_audit(p_company text, p_order uuid, p_actor uuid, p_operation text, p_old bigint, p_new bigint, p_detail jsonb) returns void
language sql security definer set search_path = '' as $$
 insert into central_services_private.audit(company, order_id, actor, operation, previous_revision, next_revision, detail)
 values (p_company, p_order, p_actor, p_operation, p_old, p_new, coalesce(p_detail, '{}'::jsonb));
$$;

create function central_services_private.check_keys(p_value jsonb, p_allowed text[], p_required text[] default '{}'::text[]) returns void
language plpgsql immutable set search_path = '' as $$
begin
 if jsonb_typeof(p_value) is distinct from 'object' or exists (select 1 from jsonb_object_keys(p_value) k where not (k = any(p_allowed)))
   or exists (select 1 from unnest(p_required) k where not (p_value ? k)) then raise exception 'INVALID_INPUT' using errcode = '22023'; end if;
end $$;

create function central_services_private.neutral(p_value jsonb) returns boolean
language sql immutable set search_path = '' as $$
 select p_value is null or p_value = 'null'::jsonb or p_value = 'false'::jsonb
   or upper(btrim(coalesce(p_value #>> '{}', ''))) in ('', 'PENDING', 'UNRECORDED', 'NOT UPDATE', 'NO', 'FALSE', 'SEND TO OFFICE', 'ACTIVE', 'DELIVERED', 'CANCELLED', 'CANCELED', 'RETURNED')
$$;

create function central_services_private.field_action(p_field text, p_value jsonb) returns text
language sql immutable set search_path = '' as $$
 select case
  when p_field in ('medical_status','medical_date','medical_progress','fit_card_status','is_medical_done') then 'medical_referral'
  when p_field in ('takamol_ticket_status','takamol_status','takamol_progress','takamol_pdf','is_takamol_done') then case when upper(coalesce(p_value #>> '{}', '')) like '%MOFA%' then 'mofa_submit' else 'takamul_start' end
  when p_field in ('processing_office','mofa_status','tasheer_status','visa_submission_status','is_in_visa_excel','visa_status','visa_issued_date','visa_pdf')
    or (p_field = 'status' and upper(coalesce(p_value #>> '{}', '')) not in ('', 'ACTIVE', 'PENDING', 'DELIVERED', 'CANCELLED', 'CANCELED', 'RETURNED')) then 'mofa_submit'
  when p_field in ('bmet_training_status','bmet_status','bmet_progress','manpower_date','training_pdf','finger_pdf','manpower_pdf') then 'manpower_apply'
  when p_field in ('ticket_status','flight_date','in_room_date','in_work_date','iqama_no','ksa_status','is_other_done') then 'departure'
  else null end
$$;

create function central_services_private.gate(p_order central_services_private.orders, p_action text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare expected text; exceptional boolean;
begin
 expected := case when p_action in ('passport_entry','medical_referral') then 'medical' when p_action = 'manpower_apply' then 'manpower' when p_action in ('takamul_start','mofa_submit') then 'takamul' end;
 if expected is null or p_order.service <> expected then return 'WRONG_SERVICE'; end if;
 if not p_order.is_current then return 'SERVICE_CYCLE_SUPERSEDED'; end if;
 if p_order.held then return 'MASTER_HOLD'; end if;
 if p_order.payment_state = 'refunded' then return 'PAYMENT_REFUNDED'; end if;
 exceptional := exists (select 1 from central_services_private.exceptions e where e.order_id = p_order.id and e.action = p_action and e.revoked_at is null and e.expires_at > now());
 if expected = 'medical' then
  if p_order.payment_state not in ('submitted','approved') and not exceptional then return 'FEE_SUBMISSION_REQUIRED'; end if;
  if not exists (select 1 from central_services_private.documents d where d.order_id = p_order.id and d.kind = 'passport_copy') then return 'PASSPORT_COPY_REQUIRED'; end if;
 else
  if p_order.payment_state <> 'approved' and not exceptional then return 'MASTER_PAYMENT_APPROVAL_REQUIRED'; end if;
 end if;
 if p_action = 'mofa_submit' and (p_order.takamul_released_at is null or p_order.takamul_result not in ('passed','not_applicable') or p_order.takamul_result is null) then return 'VERIFIED_TAKAMUL_RELEASE_REQUIRED'; end if;
 return 'OK';
end $$;

insert into central_services_private.company_config(company, feature_enabled, office_name) values
 ('alislah', true, 'AL ISLAH RL-1628'), ('thawabet', true, 'THAWABET RL-1439'), ('srp', true, 'SRP INT RL-33'),
 ('mahmuda', true, 'MAHMUDA GLOBAL'), ('ayman', true, 'FLY AYMAN');

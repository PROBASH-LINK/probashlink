-- Rollback for 20261128120000_hybrid_workflow_engine.sql. Removes the stage engine objects, restores the production
-- body of central_services_private.company_actor() and the three CHECK lists, and drops the registry columns.
-- Run only after exporting central_services_private.passports, stage_states and stage_events if any rows exist,
-- and only when no agency beyond the original five has been provisioned (the restored company_config CHECK would
-- otherwise fail; delete that agency's company_config, s12_agency_access, marketplace_registry_audit and
-- lead_routing.agency rows first, in that order).
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;

drop trigger if exists zzzz_hybrid_workflow_legacy_sync on public.passport_list;
do $$
begin
  if to_regclass('workflow_private.records') is not null then execute 'drop trigger if exists zzzz_hybrid_workflow_records_sync on workflow_private.records'; end if;
end $$;
drop trigger if exists orders_stage_sync on central_services_private.orders;
drop trigger if exists orders_paid_stage on central_services_private.orders;
drop trigger if exists rates_paid_stage on central_services_private.rates;

drop function if exists public.app_workflow_backfill_alislah(boolean);
drop function if exists public.app_provision_agency(text,text,text,text,text,uuid,text);
drop function if exists public.app_workflow_stage_update(text,uuid,text,bigint,text,date,text,uuid);
drop function if exists public.app_workflow_passport_intake(text,jsonb,uuid);
drop function if exists public.app_workflow_passport_read(text,uuid);
drop function if exists public.app_workflow_queue_read(text,text,jsonb);
drop function if exists public.app_workflow_board_read(text,jsonb);
drop function if exists public.app_workflow_registry();
drop function if exists central_services_private.stage_counts(text);
drop function if exists central_services_private.present_catalog();
drop function if exists central_services_private.present_agency(lead_routing.agency);
drop function if exists central_services_private.payload_object(jsonb);
drop function if exists central_services_private.legacy_stage_write(bigint,text,text,date,uuid);
drop function if exists central_services_private.records_stage_sync();
drop function if exists central_services_private.legacy_passport_sync();
drop function if exists central_services_private.bridge_marked(bigint);
drop function if exists central_services_private.legacy_stage_status(public.passport_list,text);
drop function if exists central_services_private.legacy_value_status(text);
drop function if exists central_services_private.safe_date(text);
drop function if exists central_services_private.order_stage_sync();
drop function if exists central_services_private.intake_passport(text,text,text,text,text,bigint,uuid,text);
drop function if exists central_services_private.set_stage(text,uuid,text,text,date,text,uuid,text,bigint,uuid);
drop function if exists central_services_private.stage_transition_allowed(text,text);
drop function if exists central_services_private.require_board_editor(text);
drop function if exists central_services_private.board_actor(text);

-- company_actor() goes back to its production body (read 28 Nov 2026) before its helpers are dropped.
create or replace function central_services_private.company_actor(p_company text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a jsonb;
begin
 if not exists(select 1 from central_services_private.company_config where company=p_company)then raise exception 'INVALID_COMPANY'using errcode='22023';end if;
 a:=public.app_paid_service_context(p_company);
 if auth.uid()is null or a->>'company'is distinct from p_company or coalesce(a->>'role','')not in('Staff','HR','Admin')then raise exception 'COMPANY_ACCESS_DENIED'using errcode='42501';end if;
 return a||jsonb_build_object('userId',auth.uid());
end $$;
drop function if exists central_services_private.grant_company_actor(text);
drop function if exists central_services_private.legacy_company_actor(text);
drop function if exists central_services_private.board_master();
drop function if exists central_services_private.paid_stage_only();

drop table if exists central_services_private.stage_events;
drop table if exists central_services_private.stage_states;
drop index if exists central_services_private.orders_engine_passport_cycle_key;
alter table central_services_private.orders drop constraint if exists orders_engine_passport_fkey;
alter table central_services_private.orders drop constraint if exists orders_check5;
alter table central_services_private.orders add constraint orders_check5 check (service = 'medical' or passport_id is not null);
alter table central_services_private.orders drop column if exists engine_passport_id;
drop table if exists central_services_private.passports;
alter table central_services_private.company_config drop column if exists legacy_fee_stages;

alter table central_services_private.orders drop constraint if exists orders_service_fkey;
alter table central_services_private.orders add constraint orders_service_check check (service = any (array['medical','takamul','manpower']));
alter table central_services_private.rates drop constraint if exists rates_service_fkey;
alter table central_services_private.rates add constraint rates_service_check check (service = any (array['medical','takamul','manpower']));
drop table if exists central_services_private.stage_catalog;

alter table central_services_private.company_config drop constraint if exists company_config_company_fkey;
alter table central_services_private.company_config
  add constraint company_config_company_check check (company = any (array['alislah','thawabet','srp','mahmuda','ayman']));

alter table lead_routing.agency
  drop constraint if exists agency_id_check,
  drop constraint if exists agency_name_check,
  drop constraint if exists agency_license_check,
  drop constraint if exists agency_logo_url_check,
  drop constraint if exists agency_brand_color_check,
  drop column if exists created_by,
  drop column if exists created_at,
  drop column if exists active,
  drop column if exists brand_color,
  drop column if exists logo_url,
  drop column if exists license,
  drop column if exists name;

commit;

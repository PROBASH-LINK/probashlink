begin;
set local lock_timeout='5s';
lock table app_private.s11_role_grants,app_private.s11_agency_grants in access exclusive mode;
do $$begin if exists(select from app_private.s11_agency_grants where state='active' and permissions && array['marketing.dashboard.view','inquiry.edit','campaign.report.view','messenger.view','facebook.comment.view']) then raise exception 'REVIEW_ACTIVE_MARKETING_GRANTS'; end if; end$$;
create or replace function app_private.s11_role_permissions(p_role app_private.s11_agency_role) returns text[]
language sql immutable security invoker set search_path='' as $$
  select case when p_role='agency_admin' then app_private.s11_delegable_permissions() || array['staff.access.assign','staff.access.revoke','finance.view','finance.receipt.edit','finance.payment.view','finance.payment.verify','finance.export']
    when p_role='central_admin' then app_private.s11_delegable_permissions()
    else array['staff.task.view','staff.task.edit','audit.view'] || case p_role
      when 'finance_staff' then array['finance.receipt.view','finance.receipt.create','finance.payment.approve',
        'finance.payment.reject','finance.adjustment.create','finance.report.view','finance.view','finance.receipt.edit',
        'finance.payment.view','finance.payment.verify','finance.export']
      when 'operations_staff' then array['passport.view','passport.edit','visa.view','visa.edit','medical.view',
        'medical.edit','bmet.view','bmet.edit','flight.view','flight.edit','iqama.view','iqama.edit',
        'document.view','document.create','whatsapp.view','whatsapp.create','report.view']
      when 'team_leader' then array['staff.view','staff.task.assign','passport.view','visa.view','medical.view',
        'bmet.view','flight.view','iqama.view','lead.view','inquiry.view','report.view']
      when 'marketing_staff' then array['lead.view','lead.edit','lead.assign','inquiry.view','inquiry.assign',
        'campaign.view','campaign.edit','marketing.report.view','whatsapp.view','whatsapp.create']
    end end
$$;
do $$begin if to_regclass('public.leads') is not null then execute 'drop trigger if exists s16_marketing_lead_event on public.leads';end if;end$$;
drop function s16_marketing_gateway.prepare(text,text,bigint,text,text,text,boolean);
drop schema s16_marketing_gateway;
drop table app_private.s16_lead_intents;
drop function public.s16_marketing_update(text,text,bigint,text,text,text,boolean),
 app_private.s16_record_lead_event(),
 app_private.s16_lock(text,text[]),
 public.s16_marketing_detail(text,text,bigint),
 app_private.s16_lead_editable(text,bigint,text),
 public.s16_marketing_workspace(text,text,text,text,int,int),
 app_private.s16_summary(text,jsonb,boolean),
 app_private.s16_metric(text,numeric,text),
 app_private.s16_rows(text,text,bigint),
 app_private.s16_history(text,text,bigint),
 app_private.s16_ad_rows(text,bigint),
 app_private.s16_work_rows(text,bigint),
 app_private.s16_lead_rows(text,bigint),
 app_private.s16_crm_read_ready(),
 app_private.s16_lead_version(uuid,bigint,text),
 app_private.s16_hash(jsonb),
 app_private.s16_source(text),
 app_private.s16_lead_status(text),
 app_private.s16_statuses(),
 app_private.s16_perm(text),
 app_private.s16_work_owned(text,bigint),
 app_private.s16_roster(text),
 public.s16_marketing_context(),
 app_private.s16_keys(text);
create schema if not exists sprint16_downgrade_archive;
revoke all on schema sprint16_downgrade_archive from public,anon,authenticated,service_role;
alter table app_private.s16_marketing_events set schema sprint16_downgrade_archive;
notify pgrst,'reload schema';
commit;

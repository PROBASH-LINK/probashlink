begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;
lock table app_private.s11_role_grants,app_private.s11_agency_grants in access exclusive mode;
do $$begin
  if exists(select from app_private.s11_agency_grants where state='active' and permissions &&
    array['finance.view','finance.receipt.edit','finance.payment.view','finance.payment.verify','finance.export']) then
    raise exception 'REVIEW_ACTIVE_SPRINT15_FINANCE_GRANTS'; end if;
end $$;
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

drop function public.s15_staff_context(),
  public.s15_staff_workspace(text,text,text,text,text,int,int),
  public.s15_staff_task_status(text,text,bigint,text,text,bigint,boolean),
  public.s15_staff_task_followup(text,text,bigint,timestamptz,text,bigint,boolean),
  public.s15_staff_document(text,text,bigint),
  public.s15_staff_receipt_options(text,text,text,int,int),
  public.s15_staff_receipt_create(text,text,bigint,uuid,uuid,text,text,boolean);
drop function app_private.s15_receipt_version(uuid,bigint,numeric,numeric,numeric,text,text),
  app_private.s15_collector(text),
  app_private.s15_post_keys(),
  app_private.s15_task_change(text,text,bigint,text,timestamptz,text,bigint,boolean,boolean),
  app_private.s15_lock(text,text,text[]),
  app_private.s15_team_workload(text,uuid),
  app_private.s15_operations_history(text,text,jsonb),
  app_private.s15_page(text,text,text,text,text,int,int,jsonb),
  app_private.s15_sections(text),
  app_private.s15_doc_binding(text),
  app_private.s15_doc_name(text),
  app_private.s15_team(text,uuid,text[]),
  app_private.s15_bound(uuid,text,text,uuid),
  app_private.s15_staff_aliases(text),
  app_private.s15_table(text),
  app_private.s15_org(text),
  app_private.s15_keys(text,text),
  app_private.s15_staff_roles();
-- Preserve the immutable confirmation record for each actual canonical receipt.
create schema if not exists sprint15_downgrade_archive;
revoke all on schema sprint15_downgrade_archive from public,anon,authenticated,service_role;
do $$begin
 if exists(select from app_private.s15_posted_requests) then
  if to_regclass('sprint15_downgrade_archive.s15_posted_requests') is not null then raise exception 'ARCHIVE_PRIOR_RECEIPT_METADATA'; end if;
  alter table app_private.s15_posted_requests set schema sprint15_downgrade_archive;
 else drop table app_private.s15_posted_requests; end if;
end $$;
notify pgrst,'reload schema';
commit;

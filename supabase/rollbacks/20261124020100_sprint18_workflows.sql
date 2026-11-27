-- Run dependent source/finance/audit rollback files first. Preserve original row identifiers, history and nonces.
begin;
set local lock_timeout='5s';
lock table app_private.s11_agency_grants,app_private.s18_tasks,app_private.s18_history in share row exclusive mode;
do $$begin
 if exists(select from app_private.s11_agency_grants where permissions && array['workflow.approve']) then raise exception 'REVIEW_ACTIVE_WORKFLOW_KEYS';end if;
end$$;
create or replace function app_private.s11_role_permissions(p_role app_private.s11_agency_role) returns text[]
language sql immutable security invoker set search_path='' as $$
  select case when p_role='agency_admin' then app_private.s11_delegable_permissions() || array['audit.team.view','audit.export','staff.access.assign','staff.access.revoke','marketing.dashboard.view','inquiry.edit','campaign.report.view','messenger.view','facebook.comment.view','finance.view','finance.receipt.edit','finance.payment.view','finance.payment.verify','finance.export']
    when p_role='central_admin' then app_private.s11_delegable_permissions() || array['audit.export']
    else array['staff.task.view','staff.task.edit','audit.view'] || case p_role
      when 'finance_staff' then array['finance.receipt.view','finance.receipt.create','finance.payment.approve',
        'finance.payment.reject','finance.adjustment.create','finance.report.view','finance.view','finance.receipt.edit',
        'finance.payment.view','finance.payment.verify','finance.export']
      when 'operations_staff' then array['passport.view','passport.edit','visa.view','visa.edit','medical.view',
        'medical.edit','bmet.view','bmet.edit','flight.view','flight.edit','iqama.view','iqama.edit',
        'document.view','document.create','whatsapp.view','whatsapp.create','report.view']
      when 'team_leader' then array['audit.team.view','staff.view','staff.task.assign','passport.view','visa.view','medical.view',
        'bmet.view','flight.view','iqama.view','lead.view','inquiry.view','report.view']
      when 'marketing_staff' then array['marketing.dashboard.view','inquiry.edit','campaign.report.view','messenger.view','facebook.comment.view','lead.view','lead.edit','lead.assign','inquiry.view','inquiry.assign',
        'campaign.view','campaign.edit','marketing.report.view','whatsapp.view','whatsapp.create']
    end end
$$;
drop function public.s18_workflow_action(text,text,jsonb),public.s18_workflow_read(text,text,text,text,text,int,int,uuid);
drop function app_private.s18_dto(text,text,uuid,text[],app_private.s18_tasks),app_private.s18_actions(text,text,uuid,text[],app_private.s18_tasks),
 app_private.s18_visible(text,text,uuid,app_private.s18_tasks),app_private.s18_review_grants(app_private.s18_tasks),app_private.s18_in_team(text,uuid),
 app_private.s18_member(text,uuid,text,text),app_private.s18_proof(text,text,text,text,uuid,boolean),app_private.s18_domain(text,text,text[]),
 app_private.s18_keys(text,text),app_private.s18_effective(text,text,uuid),app_private.s18_lock_person(text,uuid);
-- Retained operational state stays private and both retention triggers remain active.
notify pgrst,'reload schema';
commit;

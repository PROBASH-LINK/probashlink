-- Apply in reverse migration order. Refuse downgrade while new authority is present.
-- Revoke these explicit grants through normal grant administration before retrying.
begin;
set local lock_timeout='5s';
lock table app_private.s11_role_grants,app_private.s11_agency_grants in share row exclusive mode;
do $$begin
  if exists(select from app_private.s11_agency_grants where permissions && array['audit.team.view','audit.export'])
    then raise exception 'REVIEW_SPRINT17_GRANT_KEYS'; end if;
end$$;
create or replace function app_private.s11_role_permissions(p_role app_private.s11_agency_role) returns text[]
language sql immutable security invoker set search_path='' as $$
  select case when p_role='agency_admin' then app_private.s11_delegable_permissions() || array['staff.access.assign','staff.access.revoke','marketing.dashboard.view','inquiry.edit','campaign.report.view','messenger.view','facebook.comment.view','finance.view','finance.receipt.edit','finance.payment.view','finance.payment.verify','finance.export']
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
      when 'marketing_staff' then array['marketing.dashboard.view','inquiry.edit','campaign.report.view','messenger.view','facebook.comment.view','lead.view','lead.edit','lead.assign','inquiry.view','inquiry.assign',
        'campaign.view','campaign.edit','marketing.report.view','whatsapp.view','whatsapp.create']
    end end
$$;
drop type app_private.s17_event;
-- Leave the original S11 audit journal, integrity constraint, request hashes and uniqueness
-- guard intact. Old RPCs have no route for issuing a Sprint 17 export.
commit;

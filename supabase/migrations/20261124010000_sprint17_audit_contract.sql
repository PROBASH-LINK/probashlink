-- Privately shared source ABI. A record reference is emitted only after its source has
-- independently checked that the selected viewer may currently see that record.
begin;
set local lock_timeout='5s';
create type app_private.s17_event as (
  id text, occurred_at timestamptz, agency_id text, actor_id uuid, actor_kind text,
  actor_role text, module text, action text, outcome text, source text, record_kind text,
  record_id text, correlation text, summary text
);
revoke all on type app_private.s17_event from public,anon,authenticated,service_role;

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

-- Extend the original protected append-only journal. No event rows, private export
-- contents or parallel event store are copied. The metadata is retained across rollback.
alter table app_private.s11_audit
  add column if not exists export_request uuid,
  add column if not exists export_role text,
  add column if not exists export_cutoff timestamptz,
  add column if not exists export_query_hash text,
  add column if not exists export_result_hash text,
  add column if not exists export_count integer;
alter table app_private.s11_audit drop constraint s11_audit_action_check;
alter table app_private.s11_audit add constraint s11_audit_action_check check (action in (
  'role.assigned','role.revoked','role.suspended','agency.assigned','agency.revoked','agency.suspended',
  'agency.expired','grant.renewed','permission.changed','grant.denied','approval.approved','approval.rejected',
  'access.denied','platform_master.assigned','platform_master.suspended','platform_master.revoked','audit.exported')) not valid;
alter table app_private.s11_audit validate constraint s11_audit_action_check;
do $guard$
begin
  if not exists(select from pg_constraint where conrelid='app_private.s11_audit'::regclass and conname='s17_export_integrity') then
    alter table app_private.s11_audit add constraint s17_export_integrity check (
      case when action='audit.exported' then
        export_request is not null and export_role is not null and export_role in ('master_admin','central_admin','agency_admin')
        and (export_role='master_admin' or agency_id is not null) and export_cutoff is not null
        and export_query_hash is not null and export_query_hash ~ '^[0-9a-f]{64}$'
        and export_result_hash is not null and export_result_hash ~ '^[0-9a-f]{64}$'
        and export_count is not null and export_count between 0 and 500
        and outcome='allowed' and permission_key='audit.export' and permission_key is not null
        and target_user_id is null and target_id is null and target_role is null
      else num_nonnulls(export_request,export_role,export_cutoff,export_query_hash,export_result_hash,export_count)=0 end
    ) not valid;
    alter table app_private.s11_audit validate constraint s17_export_integrity;
  end if;
end $guard$;
create unique index if not exists s17_export_once on app_private.s11_audit(actor_id,export_request) where action='audit.exported';
create index if not exists s17_agency_lifecycle_at on app_private.s12_agency_history(agency_id,occurred_at desc,id desc);
create index if not exists s17_invite_agency_created on app_private.s14_invitations(agency,created_at desc,id);
create index if not exists s17_invite_agency_answered on app_private.s14_invitations(agency,answered_at desc,id) where answered_at is not null;
create index if not exists s17_invite_agency_fulfilled on app_private.s14_invitations(agency,fulfilled_at desc,id) where fulfilled_at is not null;
create index if not exists s17_invite_created on app_private.s14_invitations(created_at,id);
create index if not exists s17_invite_answered on app_private.s14_invitations(answered_at,id) where answered_at is not null;
create index if not exists s17_invite_fulfilled on app_private.s14_invitations(fulfilled_at,id) where fulfilled_at is not null;
commit;

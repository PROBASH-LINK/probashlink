# Sprint 19 hosted RPC verification inventory

The acceptance catalog in a disposable local PostgreSQL-compatible database contains 39 expected public RPCs. The inventory includes the optional Sprint 15 Operations transition migration. A hosted reconciliation must check each deployed signature, effective grants and behavior using a separately authorized inspection. The historical November 23 catalog snapshot covered the first 35 names. Hosted installation of these 39 is unverified.

The signatures below include argument names because PostgREST uses them when matching a request. SQL defaults and return types are defined by the cited migrations. The last definition listed for an RPC is its active contract. The migration key also identifies its rollback in the file table below.

| Sprint | Public signature | Returns | EXECUTE grantees among checked roles | Source migration keys |
|---|---|---|---|---|
| 11 | `public.s11_access_context()` | `jsonb` | authenticated | 20261123190837, 20261123193546, 20261123205412 |
| 11 | `public.s11_set_agency_grant(p_user_id uuid, p_role text, p_agency_id text, p_state text, p_permissions text[], p_expires_at timestamp with time zone, p_confirmed boolean)` | `jsonb` | authenticated | 20261123190837, 20261123205412 |
| 11 | `public.s11_set_platform_master(p_user_id uuid, p_state text, p_expires_at timestamp with time zone, p_confirmed boolean)` | `jsonb` | authenticated | 20261123190837 |
| 12 | `public.s12_master_activity(p_offset integer, p_limit integer)` | `jsonb` | authenticated | 20261123193546 |
| 12 | `public.s12_master_agencies(p_query text, p_offset integer, p_limit integer)` | `jsonb` | authenticated | 20261123193546 |
| 12 | `public.s12_master_overview()` | `jsonb` | authenticated | 20261123193546 |
| 12 | `public.s12_master_user(p_user_id uuid)` | `jsonb` | authenticated | 20261123193546 |
| 12 | `public.s12_master_users(p_query text, p_offset integer, p_limit integer)` | `jsonb` | authenticated | 20261123193546 |
| 12 | `public.s12_set_agency_access(p_agency_id text, p_state text, p_expected_version text, p_confirmed boolean)` | `jsonb` | authenticated | 20261123193546 |
| 12 | `public.s12_set_user_grant(p_user_id uuid, p_role text, p_agency_id text, p_state text, p_permissions text[], p_expires_at timestamp with time zone, p_expected_version text, p_confirmed boolean)` | `jsonb` | authenticated | 20261123193546 |
| 13 | `public.s13_central_agencies()` | `jsonb` | authenticated | 20261123202357 |
| 13 | `public.s13_central_section(p_agency text, p_section text, p_query text, p_status text, p_offset integer, p_limit integer)` | `jsonb` | authenticated | 20261123202357 |
| 13 | `public.s13_central_task_status(p_agency text, p_id bigint, p_status text, p_expected text, p_version bigint, p_confirmed boolean)` | `jsonb` | authenticated | 20261123202357, 20261123205412 |
| 14 | `public.s14_agency_context()` | `jsonb` | authenticated | 20261123205412 |
| 14 | `public.s14_agency_invite(p_agency text, p_staff_id bigint, p_role text, p_expected text, p_confirmed boolean)` | `jsonb` | authenticated | 20261123205412 |
| 14 | `public.s14_agency_staff_access(p_agency text, p_staff_id bigint, p_role text, p_state text, p_permissions text[], p_expected text, p_confirmed boolean)` | `jsonb` | authenticated | 20261123205412 |
| 14 | `public.s14_agency_staff_member(p_agency text, p_staff_id bigint)` | `jsonb` | authenticated | 20261123205412 |
| 14 | `public.s14_agency_task_status(p_agency text, p_id bigint, p_status text, p_expected text, p_version bigint, p_confirmed boolean)` | `jsonb` | authenticated | 20261123205412 |
| 14 | `public.s14_agency_workspace(p_agency text, p_section text, p_query text, p_status text, p_offset integer, p_limit integer)` | `jsonb` | authenticated | 20261123205412 |
| 14 | `public.s14_answer_invitation(p_id uuid, p_accept boolean, p_confirmed boolean)` | `jsonb` | authenticated | 20261123205412 |
| 14 | `public.s14_my_invitations()` | `jsonb` | authenticated | 20261123205412 |
| 15 | `public.s15_staff_context()` | `jsonb` | authenticated | 20261123211408 |
| 15 | `public.s15_staff_document(p_role text, p_agency text, p_id bigint)` | `jsonb` | authenticated | 20261123211408 |
| 15 | `public.s15_staff_receipt_create(p_role text, p_agency text, p_passport bigint, p_account uuid, p_request uuid, p_amount text, p_expected text, p_confirmed boolean)` | `jsonb` | authenticated | 20261123211408 |
| 15 | `public.s15_staff_receipt_options(p_role text, p_agency text, p_query text, p_offset integer, p_limit integer)` | `jsonb` | authenticated | 20261123211408 |
| 15 | `public.s15_staff_task_followup(p_role text, p_agency text, p_id bigint, p_due timestamp with time zone, p_expected text, p_version bigint, p_confirmed boolean)` | `jsonb` | authenticated | 20261123211408 |
| 15 | `public.s15_staff_task_status(p_role text, p_agency text, p_id bigint, p_status text, p_expected text, p_version bigint, p_confirmed boolean)` | `jsonb` | authenticated | 20261123211408 |
| 15 | `public.s15_staff_workflow_options(p_role text, p_agency text, p_section text, p_id bigint)` | `jsonb` | authenticated | 20261123212403 |
| 15 | `public.s15_staff_workflow_update(p_role text, p_agency text, p_section text, p_id bigint, p_value text, p_expected text, p_confirmed boolean)` | `jsonb` | authenticated | 20261123212403 |
| 15 | `public.s15_staff_workspace(p_role text, p_agency text, p_section text, p_query text, p_status text, p_offset integer, p_limit integer)` | `jsonb` | authenticated | 20261123211408 |
| 16 | `public.s16_marketing_channel(p_agency text, p_section text, p_query text, p_status text, p_offset integer, p_limit integer)` | `jsonb` | authenticated | 20261123215502 |
| 16 | `public.s16_marketing_context()` | `jsonb` | authenticated | 20261123213500 |
| 16 | `public.s16_marketing_detail(p_agency text, p_section text, p_id bigint)` | `jsonb` | authenticated | 20261123213500 |
| 16 | `public.s16_marketing_update(p_agency text, p_section text, p_id bigint, p_action text, p_value text, p_expected text, p_confirmed boolean)` | `jsonb` | authenticated | 20261123213500 |
| 16 | `public.s16_marketing_workspace(p_agency text, p_section text, p_query text, p_status text, p_offset integer, p_limit integer)` | `jsonb` | authenticated | 20261123213500 |
| 17 | `public.s17_audit_export(p_role text, p_agency text, p_from date, p_to date, p_staff uuid, p_actor_role text, p_module text, p_action text, p_outcome text, p_query text, p_request uuid, p_confirmed boolean)` | `jsonb` | authenticated | 20261124010200 |
| 17 | `public.s17_audit_read(p_role text, p_agency text, p_from date, p_to date, p_staff uuid, p_actor_role text, p_module text, p_action text, p_outcome text, p_query text, p_cursor_at timestamp with time zone, p_cursor_id text, p_limit integer)` | `jsonb` | authenticated | 20261124010200 |
| 18 | `public.s18_workflow_action(p_role text, p_agency text, p_command jsonb)` | `jsonb` | authenticated | 20261124020100 |
| 18 | `public.s18_workflow_read(p_role text, p_agency text, p_view text, p_status text, p_module text, p_offset integer, p_limit integer, p_assignee uuid)` | `jsonb` | authenticated | 20261124020100 |

## Migration and rollback references

| Key | Local source | Rollback reference |
|---|---|---|
| 20261123190837 | [20261123190837_sprint11_access_control.sql](../../supabase/migrations/20261123190837_sprint11_access_control.sql) | [Sprint 11 grant-revocation and retention procedure](../batch-02-sprint-11/README.md) |
| 20261123193546 | [20261123193546_sprint12_master_dashboard.sql](../../supabase/migrations/20261123193546_sprint12_master_dashboard.sql) | [Rollback SQL](../../supabase/rollbacks/20261123193546_sprint12_master_dashboard.sql) |
| 20261123202357 | [20261123202357_sprint13_central_dashboard.sql](../../supabase/migrations/20261123202357_sprint13_central_dashboard.sql) | [Rollback SQL](../../supabase/rollbacks/20261123202357_sprint13_central_dashboard.sql) |
| 20261123205412 | [20261123205412_sprint14_agency_dashboard.sql](../../supabase/migrations/20261123205412_sprint14_agency_dashboard.sql) | [Rollback SQL](../../supabase/rollbacks/20261123205412_sprint14_agency_dashboard.sql) |
| 20261123211408 | [20261123211408_sprint15_staff_dashboard.sql](../../supabase/migrations/20261123211408_sprint15_staff_dashboard.sql) | [Rollback SQL](../../supabase/rollbacks/20261123211408_sprint15_staff_dashboard.sql) |
| 20261123212403 | [20261123212403_sprint15_operations_transitions.sql](../../supabase/migrations/20261123212403_sprint15_operations_transitions.sql) | [Rollback SQL](../../supabase/rollbacks/20261123212403_sprint15_operations_transitions.sql) |
| 20261123213500 | [20261123213500_sprint16_marketing_dashboard.sql](../../supabase/migrations/20261123213500_sprint16_marketing_dashboard.sql) | [Rollback SQL](../../supabase/rollbacks/20261123213500_sprint16_marketing_dashboard.sql) |
| 20261123215502 | [20261123215502_sprint16_marketing_channels.sql](../../supabase/migrations/20261123215502_sprint16_marketing_channels.sql) | [Rollback SQL](../../supabase/rollbacks/20261123215502_sprint16_marketing_channels.sql) |
| 20261124010200 | [20261124010200_sprint17_audit_center.sql](../../supabase/migrations/20261124010200_sprint17_audit_center.sql) | [Rollback SQL](../../supabase/rollbacks/20261124010200_sprint17_audit_center.sql) |
| 20261124020100 | [20261124020100_sprint18_workflows.sql](../../supabase/migrations/20261124020100_sprint18_workflows.sql) | [Rollback SQL](../../supabase/rollbacks/20261124020100_sprint18_workflows.sql) |

The Sprint 18 read uses the authenticated caller and a stable read-only transaction. Its action RPC requires confirmation and current actor, grant and source checks. The primary development relay permits only the read RPC. The native ledger, inquiry routing, verified document access, consent and provider acknowledgement dependencies remain independently versioned. [Source prerequisites and reverse-order Sprint 18 rollback](sources.md).

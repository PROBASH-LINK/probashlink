-- First remove the new cron RPC call and UI consumers. Preserve schedules, notices and audit records.
begin;
revoke execute on function public.app_marketplace_operations_tick() from service_role;
revoke execute on function public.app_master_marketplace_sla(uuid,text,text,bigint,integer,integer) from authenticated;
commit;

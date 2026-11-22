-- Central qxuxaymcsrjpzjserwzd only. Disable the new Staff roster / direct-message API surface.
-- Tables are kept so real private messages are not destroyed; drop them only by a separate, explicit decision.
begin;
revoke execute on function public.mahmuda_company_staff_roster(uuid) from service_role;
revoke execute on function public.mahmuda_company_staff_direct_read(uuid,uuid,bigint) from service_role;
revoke execute on function public.mahmuda_company_staff_direct_write(uuid,text,uuid,uuid,text,uuid) from service_role;
drop function public.mahmuda_company_staff_roster(uuid);
drop function public.mahmuda_company_staff_direct_read(uuid,uuid,bigint);
drop function public.mahmuda_company_staff_direct_write(uuid,text,uuid,uuid,text,uuid);
drop function mahmuda_private.staff_display_name(uuid);
-- Optional, destructive, not run by default:
-- drop table mahmuda_private.staff_direct_reads; drop table mahmuda_private.staff_direct_messages;
commit;

-- Central qxuxaymcsrjpzjserwzd only. Disable 1:1 attachments; rows, columns and the bucket stay.
begin;
revoke execute on function public.mahmuda_company_staff_direct_write(uuid,text,uuid,uuid,text,uuid,jsonb) from service_role;
revoke execute on function public.mahmuda_company_staff_direct_file(uuid,uuid) from service_role;
drop function public.mahmuda_company_staff_direct_file(uuid,uuid);
-- Restore text-only writes by reinstalling 20261122053000's write function body before re-granting service_role.
commit;

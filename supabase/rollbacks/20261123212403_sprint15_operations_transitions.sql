begin;
drop function if exists public.s15_staff_workflow_update(text,text,text,bigint,text,text,boolean);
drop function if exists public.s15_staff_workflow_options(text,text,text,bigint);
drop function if exists app_private.s15_operations_offer(text,text,text,bigint);
drop function if exists app_private.s15_operations_ready(text);
commit;

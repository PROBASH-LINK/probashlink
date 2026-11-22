-- Removes the Master-facing triage wrappers only. Service functions, audit rows,
-- threads and bound interactions created through them are evidence and stay.
begin;
drop function if exists public.app_master_meta_bind(uuid,text,text,bigint,bigint,text);
drop function if exists public.app_master_meta_triage(uuid);
commit;

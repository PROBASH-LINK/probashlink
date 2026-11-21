-- Pause Phase 6 Staff actions after reverting its website. Retain the human holds already accepted.
begin;
set local lock_timeout='3s';
revoke execute on function public.app_marketplace_communication_action(text,bigint,bigint,text,text) from authenticated;
commit;

-- Restore the Phase 5 worker before running. Keep previously recorded history and optional context columns.
begin;
set local lock_timeout='3s';
do $$ begin
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text)')) is distinct from '961375335547e0545ced11b59c244673'
    or (select md5(prosrc) from pg_proc where oid=to_regprocedure('lead_routing.marketplace_localize_initial_reply()')) is distinct from '020ee12cf485662e0883fa743b9a596d'
 then raise exception 'Refusing to change a different intake revision'; end if;
end $$;
drop trigger marketplace_localize_initial_reply on lead_routing.marketplace_triage;
drop function public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text);
drop function lead_routing.marketplace_localize_initial_reply();
commit;

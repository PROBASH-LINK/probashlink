begin;
set local lock_timeout='3s';
alter table lead_routing.marketplace_triage disable trigger marketplace_agent_retry_budget;
comment on trigger marketplace_agent_retry_budget on lead_routing.marketplace_triage is 'Paused recovery budget. Review existing dead letters individually; preserve send and audit state.';
commit;

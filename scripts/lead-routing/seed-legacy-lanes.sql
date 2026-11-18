-- Candidate only. psql -X --set=ON_ERROR_STOP=1. Requires confirmation of the source ref,
-- signed ingress already journaling in legacy mode, the reviewed exclusion/exception manifest,
-- complete integrations inventory, recoverable backup, and authorization for short table locks.
-- This operation never switches the lane, changes a legacy owner, or imports a staff identity.
\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
do $$ begin
  perform 1 from lead_routing.ingress_control where account='1316430438228100' and new_peer_lane='legacy' for update;
  if not found then raise exception 'Source ingress must be in legacy mode'; end if;
end $$;
lock table public.whatsapp_conversations,ai_private.delivery_jobs in share mode;
\ir legacy-continuity-inventory.sql
do $$ begin
  if exists(select 1 from routing_legacy_exceptions where n>0) then
    raise exception 'Legacy continuity exceptions require review; no seed was applied';
  end if;
end $$;
insert into lead_routing.peer_lane(account,peer_key,recipient,lane)
 select '1316430438228100',encode(sha256(convert_to(peer,'UTF8')),'hex'),peer,'legacy'
 from routing_legacy_bindings on conflict(account,peer_key) do nothing;
do $$ begin
 if exists(select 1 from routing_legacy_bindings b where not exists(
   select 1 from lead_routing.peer_lane p where p.account='1316430438228100' and p.lane='legacy'
   and p.recipient=b.peer and p.peer_key=encode(sha256(convert_to(b.peer,'UTF8')),'hex')
 )) then raise exception 'Legacy seed reconciliation failed'; end if;
end $$;
commit;

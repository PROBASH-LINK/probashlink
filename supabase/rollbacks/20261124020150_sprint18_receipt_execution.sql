-- Roll back after 020200 and before 020100, during an authorized maintenance window.
begin;
set local lock_timeout='5s';
drop function app_private.s18_post_receipt(uuid);
drop function app_private.s18_receipt_terms(uuid);
drop function app_private.s18_prepare_receipt(uuid,uuid,text,text);
-- Preserve consented terms, linked request IDs, existing ledger, postings and evidence.
commit;

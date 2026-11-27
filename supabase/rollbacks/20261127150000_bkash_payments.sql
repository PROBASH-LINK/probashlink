-- Rollback for 20261127150000_bkash_payments.sql. Drops the bKash ledger and its action function.
-- Run only after exporting app_private.bkash_payments if any live payment rows exist.
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;
drop function if exists public.bkash_payment_action(text,text,text,jsonb);
drop function if exists app_private.bkash_row(app_private.bkash_payments);
drop function if exists app_private.bkash_actor(text,text);
drop table if exists app_private.bkash_payment_events;
drop table if exists app_private.bkash_payments;
commit;

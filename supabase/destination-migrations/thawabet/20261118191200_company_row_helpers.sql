-- Reviewed private display functions for thawabet / yuiwevtkskpnadgxshoz, after the company module structures.
-- Each function formats a supplied row. New execution rights are restricted to the database owner.
BEGIN;
SET LOCAL search_path TO pg_catalog;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $identity$
BEGIN
 IF (SELECT count(*) FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz')<>1 THEN
  RAISE EXCEPTION 'DESTINATION_BINDING_MISMATCH';
 END IF;
END $identity$;
SELECT pg_advisory_xact_lock(hashtextextended('probashlink-module-preparation-thawabet',0));
DO $helper$
DECLARE routine regprocedure;
BEGIN
 IF to_regclass('paid_services_private.requests') IS NULL THEN RAISE EXCEPTION 'MISSING_ROW_SOURCE: paid_services_private.requests'; END IF;
 routine:=to_regprocedure('paid_services_private.present(paid_services_private.requests)');
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION paid_services_private.present(r paid_services_private.requests)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',r.id,'company',r.company,'service',r.service,'amount',r.amount,'candidate_name',r.candidate_name,'passport_no',r.passport_no,'passport_id',r.passport_id::text,'has_document',r.document_path is not null,'payment_state',r.payment_state,'work_state',r.work_state,'created_at',r.created_at,'invoice_id',r.invoice_id)
$function$
$install$;
  REVOKE ALL ON FUNCTION paid_services_private.present(paid_services_private.requests) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
 routine:=to_regprocedure('paid_services_private.present(paid_services_private.requests)');
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND NOT p.prosecdef AND p.provolatile='i'
     AND pg_get_userbyid(p.proowner)='postgres' AND p.proacl::text='{postgres=X/postgres}'
     AND md5(pg_get_functiondef(p.oid))='44f4eac2d892f36739047990ac7bb4be')
    OR has_function_privilege('anon',routine,'EXECUTE')
    OR has_function_privilege('authenticated',routine,'EXECUTE')
    OR has_function_privilege('service_role',routine,'EXECUTE')
 THEN RAISE EXCEPTION 'ROW_HELPER_CONTRACT_CONFLICT: paid_services_private.present'; END IF;
END $helper$;
DO $helper$
DECLARE routine regprocedure;
BEGIN
 IF to_regclass('receipt_accounts_private.accounts') IS NULL THEN RAISE EXCEPTION 'MISSING_ROW_SOURCE: receipt_accounts_private.accounts'; END IF;
 routine:=to_regprocedure('receipt_accounts_private.label(receipt_accounts_private.accounts)');
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION receipt_accounts_private.label(a receipt_accounts_private.accounts)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$select a.bank_name||' — '||a.account_name||' — '||a.account_number$function$
$install$;
  REVOKE ALL ON FUNCTION receipt_accounts_private.label(receipt_accounts_private.accounts) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
 routine:=to_regprocedure('receipt_accounts_private.label(receipt_accounts_private.accounts)');
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=routine AND NOT p.prosecdef AND p.provolatile='i'
     AND pg_get_userbyid(p.proowner)='postgres' AND p.proacl::text='{postgres=X/postgres}'
     AND md5(pg_get_functiondef(p.oid))='2fcc5a5266466021bdb3a41099c21a80')
    OR has_function_privilege('anon',routine,'EXECUTE')
    OR has_function_privilege('authenticated',routine,'EXECUTE')
    OR has_function_privilege('service_role',routine,'EXECUTE')
 THEN RAISE EXCEPTION 'ROW_HELPER_CONTRACT_CONFLICT: receipt_accounts_private.label'; END IF;
END $helper$;
COMMIT;

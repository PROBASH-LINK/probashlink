-- Roll back runtime authorization while retaining explicit grant/audit/recovery history.
-- All delegated grants are revoked; existing Staff/Auth/business rows are retained.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SELECT pg_advisory_xact_lock(615081180001);
DO $master_rollback$
DECLARE row record;target regprocedure;
BEGIN
 FOR row IN SELECT * FROM app_private.master_delegation_install WHERE rolled_back_at IS NULL ORDER BY signature LOOP
  target:=to_regprocedure(row.signature);
  IF target IS NULL OR md5(pg_get_functiondef(target)) IS DISTINCT FROM row.patched_md5
   OR (SELECT proacl FROM pg_proc WHERE oid=target) IS DISTINCT FROM row.original_acl THEN
   RAISE EXCEPTION 'MASTER_ROLLBACK_DRIFT: %',row.signature;
  END IF;
 END LOOP;
 UPDATE app_private.master_grants SET active=false,revoked_at=coalesce(revoked_at,now()) WHERE active;
 FOR row IN SELECT * FROM app_private.master_delegation_install WHERE rolled_back_at IS NULL ORDER BY signature LOOP
  EXECUTE row.original_definition;
  IF pg_get_functiondef(to_regprocedure(row.signature)) IS DISTINCT FROM row.original_definition THEN
   RAISE EXCEPTION 'MASTER_ROLLBACK_NOT_EXACT: %',row.signature;
  END IF;
  UPDATE app_private.master_delegation_install SET rolled_back_at=now() WHERE signature=row.signature;
 END LOOP;
END $master_rollback$;
-- New RPCs remain installed but cannot grant additional access after grants are revoked.
-- Keep audit and exact recovery rows rather than deleting security history.
COMMIT;

-- Keep native Operations scope bound to the same principal used by the gateway.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $migration$
DECLARE item record; definition text; target oid;
BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs')
 OR to_regprocedure('public.company_finance_dispatch(jsonb,text,jsonb)') IS NULL THEN RAISE EXCEPTION 'FINANCE_PROJECT_NOT_READY'; END IF;
 FOR item IN SELECT * FROM (VALUES
  ('mahmuda_private.finance_command_v1(uuid, text, jsonb, bigint)','07b58e4b4d664b6465d0f5d7691eb9f9','97264698e84c6430bf105cc2dd5b326c','mahmuda_private.staff_role(auth.uid())','mahmuda_private.staff_role(mahmuda_private.finance_actor())'),
  ('public.app_mahmuda_finance_command(uuid, text, jsonb, bigint)','cacd6a9871f89388429da5c2f9ce19d8','ae54989d8b6bf9c25874191b2f09c836','mahmuda_private.staff_role(auth.uid())','mahmuda_private.staff_role(mahmuda_private.finance_actor())'),
  ('public.app_mahmuda_finance_read(bigint)','9d6fe55af14fac60af4835d36aab27f9','a39d153dad3788ac2fe0dcbf6e46240f','join mahmuda_private.memberships own_m on own_m.staff_id=own_p.staff_id and own_m.auth_user_id=actor and own_m.active','join company_binding_private.finance_staff own_m on own_m.target_staff=own_p.staff_id and own_m.subject=actor and own_m.active')
 ) AS expected(signature,prior_hash,updated_hash,original,updated) LOOP
  target:=to_regprocedure(item.signature);
  SELECT pg_get_functiondef(p.oid) INTO definition FROM pg_proc p WHERE p.oid=target
   AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}';
  IF definition IS NULL OR md5(definition) NOT IN (item.prior_hash,item.updated_hash) THEN RAISE EXCEPTION 'NATIVE_FINANCE_ACTION_DRIFT: %',item.signature; END IF;
  IF md5(definition)=item.prior_hash THEN
   definition:=replace(definition,item.original,item.updated);
   IF md5(definition)<>item.updated_hash THEN RAISE EXCEPTION 'UNVERIFIED_REPLACEMENT'; END IF;
   EXECUTE definition;
  END IF;
  IF md5(pg_get_functiondef(target)) IS DISTINCT FROM item.updated_hash THEN RAISE EXCEPTION 'FINANCE_POSTFLIGHT_FAILED'; END IF;
 END LOOP;
END $migration$;
COMMIT;

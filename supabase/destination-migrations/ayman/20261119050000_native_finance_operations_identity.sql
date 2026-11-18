-- Keep native Operations scope bound to the same principal used by the gateway.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $migration$
DECLARE item record; definition text; target oid;
BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux')
 OR to_regprocedure('public.company_finance_dispatch(jsonb,text,jsonb)') IS NULL THEN RAISE EXCEPTION 'FINANCE_PROJECT_NOT_READY'; END IF;
 FOR item IN SELECT * FROM (VALUES
  ('ayman_private.finance_command_v1(uuid, text, jsonb, bigint)','b592767a862a1f75f30b5162bdc53ccf','3616a1b3de312ae1b3ff20171b667be2','ayman_private.staff_role(auth.uid())','ayman_private.staff_role(ayman_private.finance_actor())'),
  ('public.app_ayman_finance_command(uuid, text, jsonb, bigint)','7fd5d0057d9308ecefd637a90bebd799','db89aa53c089b33c15ba4b8e6a215c97','ayman_private.staff_role(auth.uid())','ayman_private.staff_role(ayman_private.finance_actor())'),
  ('public.app_ayman_finance_read(bigint)','652122c7a8cdf88c54d22b5499e2f779','1655517cae643cfbb459f60209d20b02','join ayman_private.memberships own_m on own_m.staff_id=own_p.staff_id and own_m.auth_user_id=actor and own_m.active','join company_binding_private.finance_staff own_m on own_m.target_staff=own_p.staff_id and own_m.subject=actor and own_m.active')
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

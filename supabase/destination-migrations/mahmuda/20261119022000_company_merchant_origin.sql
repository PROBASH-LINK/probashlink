-- Target mahmuda, pkvklrqjievifymscozs. No merchant data is seeded.
BEGIN;
SELECT pg_advisory_xact_lock(hashtext('company_payment_merchant_v1'));
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') THEN RAISE EXCEPTION 'WRONG_PAYMENT_PROJECT'; END IF;
END $guard$;
CREATE TABLE IF NOT EXISTS company_binding_private.payment_merchant (
 module text PRIMARY KEY CHECK(module IN ('paid_services','finance')),
 origin text NOT NULL CHECK(origin ~ '^https://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$')
);
ALTER TABLE company_binding_private.payment_merchant ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE company_binding_private.payment_merchant FROM PUBLIC,anon,authenticated,service_role;
DO $check$
BEGIN
 IF EXISTS(SELECT FROM pg_catalog.pg_policy WHERE polrelid='company_binding_private.payment_merchant'::regclass)
 OR (SELECT string_agg(attname||':'||atttypid::regtype::text||':'||attnotnull::text,',' ORDER BY attnum) FROM pg_catalog.pg_attribute WHERE attrelid='company_binding_private.payment_merchant'::regclass AND attnum>0 AND NOT attisdropped) IS DISTINCT FROM 'module:text:true,origin:text:true'
 OR NOT EXISTS(SELECT FROM pg_catalog.pg_constraint WHERE conrelid='company_binding_private.payment_merchant'::regclass AND contype='p' AND conkey=ARRAY[1]::smallint[])
 OR EXISTS(SELECT FROM pg_catalog.pg_trigger WHERE tgrelid='company_binding_private.payment_merchant'::regclass AND NOT tgisinternal)
 OR (SELECT relowner FROM pg_catalog.pg_class WHERE oid='company_binding_private.payment_merchant'::regclass) <> 'postgres'::regrole
 THEN RAISE EXCEPTION 'PAYMENT_POLICY_STRUCTURE_CHANGED'; END IF;
END $check$;
-- The legacy routine is left in place; the destination app calls its origin-bound variant.
DO $patch$
DECLARE p regprocedure:=to_regprocedure('public.app_paid_service_checkout_ready(text,uuid,uuid,text)'); bound regprocedure:=to_regprocedure('public.app_paid_service_checkout_ready_bound(text,uuid,uuid,text)'); acl text;
BEGIN
 IF p IS NULL AND bound IS NULL THEN RETURN; END IF;
 IF p IS NULL OR md5(pg_get_functiondef(p))<>'56b267f7a538497907adecc48af5cffa' THEN RAISE EXCEPTION 'CHECKOUT_FUNCTION_CHANGED'; END IF;
 SELECT proacl::text INTO acl FROM pg_proc WHERE oid=p;
 IF acl IS DISTINCT FROM '{postgres=X/postgres,authenticated=X/postgres}' OR (SELECT proowner FROM pg_proc WHERE oid=p)<>'postgres'::regrole THEN RAISE EXCEPTION 'CHECKOUT_GRANTS_CHANGED'; END IF;
 IF bound IS NULL THEN
  EXECUTE $def$CREATE OR REPLACE FUNCTION public.app_paid_service_checkout_ready_bound(p_company text, p_request_id uuid, p_nonce uuid, p_url text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform paid_services_private.visible_request(p_company,p_request_id);
 if p_url is null or p_company IS DISTINCT FROM 'mahmuda' OR NOT EXISTS (SELECT 1 FROM company_binding_private.payment_merchant m WHERE m.module='paid_services' AND left(p_url,length(m.origin)+1)=m.origin||'/' AND substr(p_url,length(m.origin)+1) ~ '^/(payment/[A-Za-z0-9_-]{10,200}|checkout/[A-Za-z0-9]{40})$') then raise exception 'INVALID_PAYMENT_URL' using errcode='22023';end if;
 update paid_services_private.requests set payment_state='checkout_ready',payment_url=p_url,updated_at=now() where id=p_request_id and company=p_company and checkout_nonce=p_nonce and payment_state='checkout_creating';
 if not found then raise exception 'CHECKOUT_CHANGED' using errcode='PT409';end if;return true;
end $function$$def$;
  REVOKE ALL ON FUNCTION public.app_paid_service_checkout_ready_bound(text,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.app_paid_service_checkout_ready_bound(text,uuid,uuid,text) TO authenticated;
  bound:=to_regprocedure('public.app_paid_service_checkout_ready_bound(text,uuid,uuid,text)');
 END IF;
 IF md5(pg_get_functiondef(bound))<>'bec1f77efdc6c58641696b32d592050e' OR (SELECT proowner FROM pg_proc WHERE oid=bound)<>'postgres'::regrole
   OR (SELECT proacl::text FROM pg_proc WHERE oid=bound) IS DISTINCT FROM acl THEN RAISE EXCEPTION 'CHECKOUT_PATCH_MISMATCH'; END IF;
END $patch$;
-- The legacy routine is left in place; the destination app calls its origin-bound variant.
DO $patch$
DECLARE p regprocedure:=to_regprocedure('public.app_mahmuda_finance_checkout_ready(uuid,uuid,uuid,text)'); bound regprocedure:=to_regprocedure('public.app_mahmuda_finance_checkout_ready_bound(uuid,uuid,uuid,text)'); acl text;
BEGIN
 IF p IS NULL AND bound IS NULL THEN RETURN; END IF;
 IF p IS NULL OR md5(pg_get_functiondef(p))<>'e56a5f9906026a006d40bc4b35e9ea75' THEN RAISE EXCEPTION 'CHECKOUT_FUNCTION_CHANGED'; END IF;
 SELECT proacl::text INTO acl FROM pg_proc WHERE oid=p;
 IF acl IS DISTINCT FROM '{postgres=X/postgres,service_role=X/postgres}' OR (SELECT proowner FROM pg_proc WHERE oid=p)<>'postgres'::regrole THEN RAISE EXCEPTION 'CHECKOUT_GRANTS_CHANGED'; END IF;
 IF bound IS NULL THEN
  EXECUTE $def$CREATE OR REPLACE FUNCTION public.app_mahmuda_finance_checkout_ready_bound(p_actor uuid, p_service_id uuid, p_nonce uuid, p_url text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s mahmuda_private.finance_services:=mahmuda_private.finance_server_service(p_actor,p_service_id);begin
 if p_url is null or NOT EXISTS (SELECT 1 FROM company_binding_private.payment_merchant m WHERE m.module='finance' AND left(p_url,length(m.origin)+1)=m.origin||'/' AND substr(p_url,length(m.origin)+1) ~ '^/(payment/[A-Za-z0-9_-]{10,200}|checkout/[A-Za-z0-9]{40})$') then raise exception 'INVALID_CHECKOUT_URL'using errcode='22023';end if;
 update mahmuda_private.finance_services set payment_state='checkout_ready',payment_url=p_url,revision=revision+1 where id=s.id and checkout_nonce=p_nonce and payment_state='checkout_creating';if not found then select *into s from mahmuda_private.finance_services where id=s.id;if s.checkout_nonce is distinct from p_nonce or s.payment_url is distinct from p_url then raise exception 'CHECKOUT_CHANGED'using errcode='PT409';end if;end if;return true;
end$function$$def$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_checkout_ready_bound(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.app_mahmuda_finance_checkout_ready_bound(uuid,uuid,uuid,text) TO service_role;
  bound:=to_regprocedure('public.app_mahmuda_finance_checkout_ready_bound(uuid,uuid,uuid,text)');
 END IF;
 IF md5(pg_get_functiondef(bound))<>'9860928235731992ad199c3040dab00e' OR (SELECT proowner FROM pg_proc WHERE oid=bound)<>'postgres'::regrole
   OR (SELECT proacl::text FROM pg_proc WHERE oid=bound) IS DISTINCT FROM acl THEN RAISE EXCEPTION 'CHECKOUT_PATCH_MISMATCH'; END IF;
END $patch$;
DO $lookup$
DECLARE p regprocedure:=to_regprocedure('public.company_payment_merchant(text,text)');
BEGIN
 IF p IS NULL THEN
  EXECUTE $fn$CREATE OR REPLACE FUNCTION public.company_payment_merchant(p_company text, p_module text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT jsonb_build_object('company',p_company,'module',m.module,'origin',m.origin)
 FROM company_binding_private.payment_merchant m
 WHERE p_company='mahmuda' AND m.module=p_module AND ((p_module='paid_services' AND md5(pg_get_functiondef(to_regprocedure('public.app_paid_service_checkout_ready_bound(text,uuid,uuid,text)')))='bec1f77efdc6c58641696b32d592050e') OR (p_module='finance' AND md5(pg_get_functiondef(to_regprocedure('public.app_mahmuda_finance_checkout_ready_bound(uuid,uuid,uuid,text)')))='9860928235731992ad199c3040dab00e'))
 AND EXISTS (SELECT 1 FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs')
$function$$fn$;
  REVOKE ALL ON FUNCTION public.company_payment_merchant(text,text) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.company_payment_merchant(text,text) TO service_role;
 ELSIF md5(pg_get_functiondef(p))<>'7473812f1f815bc563a09a82bf310ece' OR (SELECT proowner FROM pg_proc WHERE oid=p)<>'postgres'::regrole
   OR (SELECT proacl::text FROM pg_proc WHERE oid=p) IS DISTINCT FROM '{postgres=X/postgres,service_role=X/postgres}' THEN RAISE EXCEPTION 'PAYMENT_LOOKUP_CHANGED';
 END IF;
END $lookup$;
COMMIT;

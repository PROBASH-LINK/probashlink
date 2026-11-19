-- mahmuda / pkvklrqjievifymscozs. Delegated finance principals are business references without login credentials.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$
BEGIN
 IF NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') THEN
   RAISE EXCEPTION 'FINANCE_PROJECT_MISMATCH';
 END IF;
 IF to_regclass('company_binding_private.finance_staff') IS NOT NULL OR to_regprocedure('app_private.staff_edit_aliases(text,bigint)') IS NOT NULL
   OR EXISTS (SELECT FROM pg_proc WHERE pronamespace='mahmuda_private'::regnamespace AND proname IN ('staff_role','finance_actor','finance_is_master','finance_can_view','finance_can_operate'))
 THEN RAISE EXCEPTION 'VERIFY_EXISTING_FINANCE_AUTHORIZATION'; END IF;
END $$;
CREATE TABLE company_binding_private.finance_staff (
 subject uuid PRIMARY KEY,
 central_staff bigint NOT NULL CHECK(central_staff>0),
 target_staff bigint UNIQUE REFERENCES mahmuda.staff_list(id) ON DELETE RESTRICT,
 access_role text NOT NULL CHECK(access_role IN ('owner','admin','hr','operations','staff')),
 master_org uuid,
 aliases text[] NOT NULL DEFAULT '{}',
 active boolean NOT NULL DEFAULT true,
 CHECK ((master_org IS NULL AND target_staff IS NOT NULL) OR (master_org IS NOT NULL AND central_staff=7 AND access_role='owner' AND target_staff IS NULL))
);
CREATE UNIQUE INDEX finance_native_central_staff ON company_binding_private.finance_staff(central_staff) WHERE master_org IS NULL;
ALTER TABLE company_binding_private.finance_staff ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON company_binding_private.finance_staff FROM PUBLIC,anon,authenticated,service_role;
-- The gateway opens this context only after fresh Central verification. A stale roster alone confers no authority.
CREATE TABLE company_binding_private.finance_request (
 transaction_id xid8 PRIMARY KEY,
 subject uuid NOT NULL REFERENCES company_binding_private.finance_staff(subject)
);
ALTER TABLE company_binding_private.finance_request ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON company_binding_private.finance_request FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION mahmuda_private.staff_role(p_actor uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 SELECT f.access_role FROM company_binding_private.finance_request r JOIN company_binding_private.finance_staff f USING(subject)
 WHERE r.transaction_id=pg_current_xact_id_if_assigned() AND f.active AND f.subject=p_actor
$f$;
CREATE FUNCTION mahmuda_private.finance_actor() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE actor uuid;
BEGIN
 SELECT f.subject INTO actor FROM company_binding_private.finance_request r JOIN company_binding_private.finance_staff f USING(subject)
 WHERE r.transaction_id=pg_current_xact_id_if_assigned() AND f.active;
 IF actor IS NULL THEN RAISE EXCEPTION 'COMPANY_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 RETURN actor;
END $f$;
CREATE FUNCTION mahmuda_private.finance_is_master(p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 SELECT EXISTS (SELECT FROM company_binding_private.finance_staff f WHERE f.subject=p_actor AND f.master_org IS NOT NULL AND mahmuda_private.staff_role(p_actor)='owner')
$f$;
CREATE FUNCTION app_private.staff_edit_aliases(c text,s bigint) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 SELECT coalesce((SELECT f.aliases FROM company_binding_private.finance_staff f
 WHERE c='mahmuda' AND f.target_staff=s AND f.active),ARRAY[]::text[])
$f$;
CREATE FUNCTION mahmuda_private.finance_can_view(p_actor uuid,p_passport bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 SELECT coalesce(mahmuda_private.staff_role(p_actor) IN ('owner','admin','hr','operations') OR
  (mahmuda_private.staff_role(p_actor)='staff' AND EXISTS (SELECT FROM mahmuda_private.finance_passports p
     JOIN company_binding_private.finance_staff s ON s.target_staff=p.staff_id WHERE s.subject=p_actor AND p.passport_id=p_passport)),false)
$f$;
CREATE FUNCTION mahmuda_private.finance_can_operate(p_actor uuid,p_passport bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 SELECT coalesce(mahmuda_private.staff_role(p_actor) IN ('owner','admin','operations') OR
  (mahmuda_private.staff_role(p_actor)='hr' AND EXISTS(SELECT FROM mahmuda.passport_list p
   JOIN company_binding_private.finance_staff s ON s.subject=p_actor WHERE p.id=p_passport AND lower(btrim(p.staff))=ANY(s.aliases)
   AND NOT EXISTS(SELECT FROM company_binding_private.finance_staff other WHERE other.active AND other.subject<>p_actor AND lower(btrim(p.staff))=ANY(other.aliases)))),false)
$f$;
REVOKE ALL ON FUNCTION mahmuda_private.staff_role(uuid),mahmuda_private.finance_actor(),mahmuda_private.finance_is_master(uuid),app_private.staff_edit_aliases(text,bigint),mahmuda_private.finance_can_view(uuid,bigint),mahmuda_private.finance_can_operate(uuid,bigint) FROM PUBLIC,anon,authenticated,service_role;
-- Preserve every validated reference and its column. Only an empty reference set may change to a business principal.
DO $fk$
DECLARE k record; n int:=0; used boolean;
BEGIN
 FOR k IN SELECT c.conname,c.conrelid::regclass AS rel,a.attname FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid
 JOIN pg_attribute a ON a.attrelid=r.oid AND a.attnum=c.conkey[1]
 WHERE r.relnamespace='mahmuda_private'::regnamespace AND left(r.relname,8)='finance_' AND c.confrelid='auth.users'::regclass
 AND c.contype='f' AND array_length(c.conkey,1)=1 AND pg_get_constraintdef(c.oid)=format('FOREIGN KEY (%I) REFERENCES auth.users(id)',a.attname)
 ORDER BY r.relname,c.conname LOOP
   IF k.conname<>ALL(ARRAY['finance_adjustments_actor_fkey','finance_bookings_actor_fkey','finance_costs_actor_fkey','finance_documents_actor_fkey','finance_events_actor_fkey','finance_office_closures_actor_fkey','finance_office_costs_actor_fkey','finance_office_remittances_reviewed_by_fkey','finance_office_remittances_submitted_by_fkey','finance_passports_entered_by_fkey','finance_payments_verified_by_fkey','finance_policy_versions_created_by_fkey','finance_requests_actor_fkey','finance_service_refunds_approved_by_fkey','finance_service_refunds_confirmed_by_fkey','finance_services_created_by_fkey']) THEN RAISE EXCEPTION 'FINANCE_ACTOR_CONSTRAINT_DRIFT'; END IF;
   EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE',k.rel);
   EXECUTE format('SELECT EXISTS(SELECT FROM %s WHERE %I IS NOT NULL)',k.rel,k.attname) INTO used;
   IF used THEN RAISE EXCEPTION 'EXISTING_FINANCE_ACTORS_REQUIRE_RECONCILIATION'; END IF;
   EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I, ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES company_binding_private.finance_staff(subject)',k.rel,k.conname,k.conname,k.attname);
   n:=n+1;
 END LOOP;
 IF n<>16 THEN RAISE EXCEPTION 'FINANCE_ACTOR_CONSTRAINT_DRIFT'; END IF;
END $fk$;
COMMIT;

-- Verified ayman project xwrkcgiqbeksczvwqgux, private schema preparation only.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
DO $bind$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM lead_inbox.installation WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux')
 THEN RAISE EXCEPTION 'DESTINATION_BINDING_MISMATCH'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('probashlink-module-preparation-ayman',0));
END $bind$;
CREATE FUNCTION pg_temp.probash_module_shape_20261119(target regclass) RETURNS text LANGUAGE sql STABLE AS $shape$
 SELECT md5(jsonb_build_array(
 (SELECT jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attidentity,pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid=target AND a.attnum>0 AND NOT a.attisdropped),
 (SELECT jsonb_agg(jsonb_build_array(c.conname,pg_get_constraintdef(c.oid,true),c.convalidated) ORDER BY c.conname) FROM pg_constraint c WHERE c.conrelid=target AND c.contype<>'n'),
 (SELECT jsonb_agg(jsonb_build_array(pg_get_indexdef(i.indexrelid),i.indisvalid) ORDER BY pg_get_indexdef(i.indexrelid)) FROM pg_index i WHERE i.indrelid=target),
 (SELECT jsonb_agg(jsonb_build_array(pg_get_triggerdef(t.oid,true),t.tgenabled::text) ORDER BY t.tgname) FROM pg_trigger t WHERE t.tgrelid=target AND NOT t.tgisinternal),
 (SELECT jsonb_build_array(relrowsecurity,relforcerowsecurity) FROM pg_class WHERE oid=target),
 (SELECT jsonb_agg(p.polname ORDER BY p.polname) FROM pg_policy p WHERE p.polrelid=target)
 )::text)
$shape$;
DO $schema$ BEGIN
 IF to_regnamespace('finance_workspace_private') IS NULL THEN
  CREATE SCHEMA finance_workspace_private;
  REVOKE ALL ON SCHEMA finance_workspace_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('manpower_private') IS NULL THEN
  CREATE SCHEMA manpower_private;
  REVOKE ALL ON SCHEMA manpower_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('medical_entry_private') IS NULL THEN
  CREATE SCHEMA medical_entry_private;
  REVOKE ALL ON SCHEMA medical_entry_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('medical_payments_private') IS NULL THEN
  CREATE SCHEMA medical_payments_private;
  REVOKE ALL ON SCHEMA medical_payments_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('mofa_private') IS NULL THEN
  CREATE SCHEMA mofa_private;
  REVOKE ALL ON SCHEMA mofa_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('okala_private') IS NULL THEN
  CREATE SCHEMA okala_private;
  REVOKE ALL ON SCHEMA okala_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('paid_services_private') IS NULL THEN
  CREATE SCHEMA paid_services_private;
  REVOKE ALL ON SCHEMA paid_services_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('processing_private') IS NULL THEN
  CREATE SCHEMA processing_private;
  REVOKE ALL ON SCHEMA processing_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('receipt_accounts_private') IS NULL THEN
  CREATE SCHEMA receipt_accounts_private;
  REVOKE ALL ON SCHEMA receipt_accounts_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('takamol_private') IS NULL THEN
  CREATE SCHEMA takamol_private;
  REVOKE ALL ON SCHEMA takamol_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('workflow_private') IS NULL THEN
  CREATE SCHEMA workflow_private;
  REVOKE ALL ON SCHEMA workflow_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('medical_entry_private.immutable_mode()'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION medical_entry_private.immutable_mode()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 raise exception 'MEDICAL_ENTRY_MODE_IMMUTABLE' using errcode='PT409';
end $function$
$install$;
  REVOKE ALL ON FUNCTION medical_entry_private.immutable_mode() FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('medical_entry_private.immutable_mode()');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM '5a4105d9c0dc8e2ada7be83dd9306173' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: medical_entry_private.immutable_mode()'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: medical_entry_private.immutable_mode()'; END IF;
END $package$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('medical_entry_private.reject_exempt_payment()'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION medical_entry_private.reject_exempt_payment()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if exists(select 1 from medical_entry_private.registration_modes where company=new.company and passport_id=new.passport_id and mode='already_completed') then
  raise exception 'MEDICAL_ALREADY_COMPLETED' using errcode='PT409';
 end if;
 return new;
end $function$
$install$;
  REVOKE ALL ON FUNCTION medical_entry_private.reject_exempt_payment() FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('medical_entry_private.reject_exempt_payment()');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM '40870e262a288b6d623be159449ff3ae' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: medical_entry_private.reject_exempt_payment()'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: medical_entry_private.reject_exempt_payment()'; END IF;
END $package$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('receipt_accounts_private.immutable()'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION receipt_accounts_private.immutable()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$begin raise exception 'ACCOUNT_HISTORY_IMMUTABLE' using errcode='42501';end$function$
$install$;
  REVOKE ALL ON FUNCTION receipt_accounts_private.immutable() FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('receipt_accounts_private.immutable()');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM '1a058689198dfd4127fd34b176461a13' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: receipt_accounts_private.immutable()'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: receipt_accounts_private.immutable()'; END IF;
END $package$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('ayman_private.finance_append_only()'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION ayman_private.finance_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$begin raise exception 'FINANCE_HISTORY_APPEND_ONLY'using errcode='42501';end$function$
$install$;
  REVOKE ALL ON FUNCTION ayman_private.finance_append_only() FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('ayman_private.finance_append_only()');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM '8facd189547ecd5d8cb0117f88831328' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: ayman_private.finance_append_only()'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: ayman_private.finance_append_only()'; END IF;
END $package$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('ayman_private.finance_snapshot_guard()'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION ayman_private.finance_snapshot_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$begin if(new.terms,new.policy_id,new.policy_version,new.base_amount,new.staff_id,new.staff_label,new.entered_by)is distinct from(old.terms,old.policy_id,old.policy_version,old.base_amount,old.staff_id,old.staff_label,old.entered_by)then raise exception 'IMMUTABLE_POLICY_SNAPSHOT'using errcode='PT409';end if;return new;end$function$
$install$;
  REVOKE ALL ON FUNCTION ayman_private.finance_snapshot_guard() FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('ayman_private.finance_snapshot_guard()');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM '9b31d673c837ec40d106b9f70fb844df' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: ayman_private.finance_snapshot_guard()'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: ayman_private.finance_snapshot_guard()'; END IF;
END $package$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('ayman_private.prevent_comment_deletion()'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION ayman_private.prevent_comment_deletion()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ BEGIN RAISE EXCEPTION 'DELETE_DISABLED'; END $function$
$install$;
  REVOKE ALL ON FUNCTION ayman_private.prevent_comment_deletion() FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('ayman_private.prevent_comment_deletion()');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM '887a57a27aa29c0c4d8e69c88800fb8c' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: ayman_private.prevent_comment_deletion()'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: ayman_private.prevent_comment_deletion()'; END IF;
END $package$;
DO $check$ DECLARE r regclass:=to_regclass('finance_workspace_private.ksa_parties'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: finance_workspace_private.ksa_parties'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('finance_workspace_private.requests'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: finance_workspace_private.requests'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('manpower_private.ec_current'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: manpower_private.ec_current'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('manpower_private.ec_documents'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: manpower_private.ec_documents'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('manpower_private.ec_uploads'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: manpower_private.ec_uploads'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('medical_entry_private.registration_context'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: medical_entry_private.registration_context'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('medical_entry_private.registration_modes'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: medical_entry_private.registration_modes'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('medical_payments_private.audit'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: medical_payments_private.audit'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('medical_payments_private.enrollments'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: medical_payments_private.enrollments'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('medical_payments_private.payments'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: medical_payments_private.payments'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('medical_payments_private.proofs'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: medical_payments_private.proofs'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('medical_payments_private.receipts'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: medical_payments_private.receipts'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('medical_payments_private.requests'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: medical_payments_private.requests'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('mofa_private.audit'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: mofa_private.audit'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('mofa_private.finger_schedules'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: mofa_private.finger_schedules'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('mofa_private.finger_uploads'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: mofa_private.finger_uploads'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('mofa_private.passengers'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: mofa_private.passengers'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('mofa_private.requests'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: mofa_private.requests'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('okala_private.documents'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: okala_private.documents'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('okala_private.groups'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: okala_private.groups'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('okala_private.history'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: okala_private.history'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('okala_private.issuances'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: okala_private.issuances'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('okala_private.members'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: okala_private.members'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('okala_private.uploads'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: okala_private.uploads'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('paid_services_private.audit'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: paid_services_private.audit'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('paid_services_private.payments'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: paid_services_private.payments'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('paid_services_private.requests'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: paid_services_private.requests'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('processing_private.ec_current'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: processing_private.ec_current'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('processing_private.ec_documents'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: processing_private.ec_documents'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('processing_private.ec_uploads'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: processing_private.ec_uploads'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('processing_private.manpower'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: processing_private.manpower'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('processing_private.manpower_audit'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: processing_private.manpower_audit'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('processing_private.passports'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: processing_private.passports'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('public.passport_reader_files'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: public.passport_reader_files'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('receipt_accounts_private.accounts'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: receipt_accounts_private.accounts'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('receipt_accounts_private.audit'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: receipt_accounts_private.audit'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('receipt_accounts_private.config'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: receipt_accounts_private.config'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('receipt_accounts_private.journal'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: receipt_accounts_private.journal'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('receipt_accounts_private.proofs'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: receipt_accounts_private.proofs'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('receipt_accounts_private.receipt_posts'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: receipt_accounts_private.receipt_posts'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('receipt_accounts_private.requests'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: receipt_accounts_private.requests'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('receipt_accounts_private.transfers'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: receipt_accounts_private.transfers'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('takamol_private.attempts'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: takamol_private.attempts'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('takamol_private.documents'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: takamol_private.documents'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('takamol_private.events'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: takamol_private.events'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('takamol_private.jobs'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: takamol_private.jobs'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('takamol_private.uploads'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: takamol_private.uploads'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('workflow_private.audit'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: workflow_private.audit'; END IF;
END $check$;
DO $check$ DECLARE r regclass:=to_regclass('workflow_private.records'); BEGIN
 IF r IS NOT NULL AND obj_description(r,'pg_class') IS DISTINCT FROM 'probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119(r)
 THEN RAISE EXCEPTION 'EXISTING_MODULE_RELATION_REQUIRES_REVIEW: workflow_private.records'; END IF;
END $check$;
DO $exec$ BEGIN
 IF to_regclass('finance_workspace_private.ksa_parties') IS NULL THEN
  CREATE TABLE finance_workspace_private.ksa_parties (
   "company" text NOT NULL,
   "party" text NOT NULL,
   "advance" numeric DEFAULT 0 NOT NULL,
   CONSTRAINT "ksa_parties_advance_check" CHECK ((advance >= (0)::numeric)),
   CONSTRAINT "ksa_parties_pkey" PRIMARY KEY (company, party),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE finance_workspace_private.ksa_parties ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE finance_workspace_private.ksa_parties FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('finance_workspace_private.requests') IS NULL THEN
  CREATE TABLE finance_workspace_private.requests (
   "actor" uuid NOT NULL,
   "company" text,
   "request_id" uuid NOT NULL,
   "input" jsonb,
   "result" jsonb,
   "created_at" timestamp with time zone DEFAULT now(),
   CONSTRAINT "requests_pkey" PRIMARY KEY (actor, request_id),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE finance_workspace_private.requests ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE finance_workspace_private.requests FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('manpower_private.ec_current') IS NULL THEN
  CREATE TABLE manpower_private.ec_current (
   "record_id" bigint NOT NULL,
   "document_id" uuid NOT NULL,
   CONSTRAINT "ec_current_document_id_key" UNIQUE (document_id),
   CONSTRAINT "ec_current_pkey" PRIMARY KEY (record_id)
  );
  ALTER TABLE manpower_private.ec_current ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE manpower_private.ec_current FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('manpower_private.ec_documents') IS NULL THEN
  CREATE TABLE manpower_private.ec_documents (
   "id" uuid NOT NULL,
   "upload_id" uuid NOT NULL,
   "company" text NOT NULL,
   "country" text NOT NULL,
   "record_id" bigint NOT NULL,
   "passport_id" bigint NOT NULL,
   "passport_no" text NOT NULL,
   "name" text NOT NULL,
   "mime" text NOT NULL,
   "byte_size" integer NOT NULL,
   "sha256" text NOT NULL,
   "path" text NOT NULL,
   "created_by" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "ec_documents_byte_size_check" CHECK (((byte_size >= 1) AND (byte_size <= 10485760))),
   CONSTRAINT "ec_documents_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "ec_documents_mime_check" CHECK ((mime = 'application/pdf'::text)),
   CONSTRAINT "ec_documents_path_key" UNIQUE (path),
   CONSTRAINT "ec_documents_pkey" PRIMARY KEY (id),
   CONSTRAINT "ec_documents_sha256_check" CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text)),
   CONSTRAINT "ec_documents_upload_id_key" UNIQUE (upload_id),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE manpower_private.ec_documents ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE manpower_private.ec_documents FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('manpower_private.ec_uploads') IS NULL THEN
  CREATE TABLE manpower_private.ec_uploads (
   "id" uuid NOT NULL,
   "document_id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "company" text DEFAULT 'ayman'::text NOT NULL,
   "country" text NOT NULL,
   "record_id" bigint NOT NULL,
   "passport_id" bigint NOT NULL,
   "passport_no" text NOT NULL,
   "revision" integer NOT NULL,
   "actor_id" uuid NOT NULL,
   "name" text NOT NULL,
   "mime" text NOT NULL,
   "byte_size" integer NOT NULL,
   "sha256" text NOT NULL,
   "path" text NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "expires_at" timestamp with time zone DEFAULT (clock_timestamp() + '00:30:00'::interval) NOT NULL,
   "verified_at" timestamp with time zone,
   "committed_at" timestamp with time zone,
   "result_revision" integer,
   CONSTRAINT "ec_uploads_byte_size_check" CHECK (((byte_size >= 1) AND (byte_size <= 10485760))),
   CONSTRAINT "ec_uploads_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "ec_uploads_document_id_key" UNIQUE (document_id),
   CONSTRAINT "ec_uploads_mime_check" CHECK ((mime = 'application/pdf'::text)),
   CONSTRAINT "ec_uploads_name_check" CHECK (((length(name) >= 1) AND (length(name) <= 200))),
   CONSTRAINT "ec_uploads_path_key" UNIQUE (path),
   CONSTRAINT "ec_uploads_pkey" PRIMARY KEY (id),
   CONSTRAINT "ec_uploads_revision_check" CHECK ((revision > 0)),
   CONSTRAINT "ec_uploads_sha256_check" CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text)),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE manpower_private.ec_uploads ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE manpower_private.ec_uploads FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('medical_entry_private.registration_context') IS NULL THEN
  CREATE TABLE medical_entry_private.registration_context (
   "transaction_id" bigint NOT NULL,
   "actor_id" uuid NOT NULL,
   "request_id" uuid NOT NULL,
   "mode" text NOT NULL,
   CONSTRAINT "registration_context_mode_check" CHECK ((mode = ANY (ARRAY['new'::text, 'already_completed'::text]))),
   CONSTRAINT "registration_context_pkey" PRIMARY KEY (transaction_id, actor_id, request_id)
  );
  ALTER TABLE medical_entry_private.registration_context ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE medical_entry_private.registration_context FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('medical_entry_private.registration_modes') IS NULL THEN
  CREATE TABLE medical_entry_private.registration_modes (
   "company" text NOT NULL,
   "passport_id" bigint NOT NULL,
   "mode" text NOT NULL,
   "registered_month" date NOT NULL,
   "actor_id" uuid NOT NULL,
   "request_id" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT statement_timestamp() NOT NULL,
   CONSTRAINT "registration_modes_actor_id_request_id_key" UNIQUE (actor_id, request_id),
   CONSTRAINT "registration_modes_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "registration_modes_mode_check" CHECK ((mode = ANY (ARRAY['new'::text, 'already_completed'::text]))),
   CONSTRAINT "registration_modes_pkey" PRIMARY KEY (company, passport_id),
   CONSTRAINT "registration_modes_registered_month_check" CHECK ((EXTRACT(day FROM registered_month) = (1)::numeric)),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE medical_entry_private.registration_modes ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE medical_entry_private.registration_modes FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('medical_payments_private.audit') IS NULL THEN
  CREATE TABLE medical_payments_private.audit (
   "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
   "payment_id" uuid NOT NULL,
   "actor_id" uuid NOT NULL,
   "action" text NOT NULL,
   "from_revision" integer,
   "to_revision" integer,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   CONSTRAINT "audit_pkey" PRIMARY KEY (id)
  );
  ALTER TABLE medical_payments_private.audit ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE medical_payments_private.audit FROM PUBLIC,anon,authenticated,service_role;
  EXECUTE 'REVOKE ALL ON SEQUENCE '||pg_get_serial_sequence('medical_payments_private.audit','id')||' FROM PUBLIC,anon,authenticated,service_role';
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('medical_payments_private.enrollments') IS NULL THEN
  CREATE TABLE medical_payments_private.enrollments (
   "company" text NOT NULL,
   "passport_id" bigint NOT NULL,
   "registration_request_id" uuid NOT NULL,
   "created_by" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   CONSTRAINT "enrollments_created_by_registration_request_id_key" UNIQUE (created_by, registration_request_id),
   CONSTRAINT "enrollments_pkey" PRIMARY KEY (company, passport_id),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE medical_payments_private.enrollments ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE medical_payments_private.enrollments FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('medical_payments_private.payments') IS NULL THEN
  CREATE TABLE medical_payments_private.payments (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "company" text NOT NULL,
   "passport_id" bigint NOT NULL,
   "amount_minor" bigint NOT NULL,
   "currency" text DEFAULT 'BDT'::text NOT NULL,
   "state" text DEFAULT 'awaiting_proof'::text NOT NULL,
   "revision" integer DEFAULT 1 NOT NULL,
   "candidate_name" text NOT NULL,
   "passport_no" text NOT NULL,
   "phone" text NOT NULL,
   "identity" jsonb NOT NULL,
   "photo_file" uuid,
   "created_by" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
   "proof_id" uuid,
   "reference" text,
   "proof_sha256" text,
   "submitted_at" timestamp with time zone,
   "completed_by" uuid,
   "completed_at" timestamp with time zone,
   "receipt_number" text,
   "slip_language" text DEFAULT 'bn'::text NOT NULL,
   "document_entry_id" text,
   CONSTRAINT "payments_amount_minor_check" CHECK (((amount_minor >= 1) AND (amount_minor <= 100000000))),
   CONSTRAINT "payments_check" CHECK ((((state = 'awaiting_proof'::text) AND (proof_id IS NULL) AND (submitted_at IS NULL) AND (reference IS NULL)) OR ((state = ANY (ARRAY['pending'::text, 'completed'::text])) AND (proof_id IS NOT NULL) AND (submitted_at IS NOT NULL) AND (reference IS NOT NULL)))),
   CONSTRAINT "payments_check1" CHECK ((((state = 'completed'::text) AND (completed_by IS NOT NULL) AND (completed_at IS NOT NULL) AND (receipt_number IS NOT NULL)) OR ((state <> 'completed'::text) AND (completed_by IS NULL) AND (completed_at IS NULL) AND (receipt_number IS NULL)))),
   CONSTRAINT "payments_company_check" CHECK ((company = ANY (ARRAY['alislah'::text, 'thawabet'::text, 'srp'::text, 'mahmuda'::text, 'ayman'::text]))),
   CONSTRAINT "payments_company_passport_id_key" UNIQUE (company, passport_id),
   CONSTRAINT "payments_currency_check" CHECK ((currency = 'BDT'::text)),
   CONSTRAINT "payments_document_entry_id_check" CHECK ((document_entry_id ~ '^[0-9]{1,12}$'::text)),
   CONSTRAINT "payments_passport_id_check" CHECK ((passport_id > 0)),
   CONSTRAINT "payments_pkey" PRIMARY KEY (id),
   CONSTRAINT "payments_receipt_number_key" UNIQUE (receipt_number),
   CONSTRAINT "payments_revision_check" CHECK ((revision > 0)),
   CONSTRAINT "payments_slip_language_check" CHECK ((slip_language = ANY (ARRAY['bn'::text, 'en'::text]))),
   CONSTRAINT "payments_state_check" CHECK ((state = ANY (ARRAY['awaiting_proof'::text, 'pending'::text, 'completed'::text]))),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE medical_payments_private.payments ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE medical_payments_private.payments FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('medical_payments_private.proofs') IS NULL THEN
  CREATE TABLE medical_payments_private.proofs (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "payment_id" uuid NOT NULL,
   "company" text NOT NULL,
   "actor_id" uuid NOT NULL,
   "request_id" uuid NOT NULL,
   "path" text NOT NULL,
   "reference" text NOT NULL,
   "mime_type" text NOT NULL,
   "byte_size" integer NOT NULL,
   "sha256" text NOT NULL,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   "verified_at" timestamp with time zone,
   CONSTRAINT "proofs_actor_id_request_id_key" UNIQUE (actor_id, request_id),
   CONSTRAINT "proofs_byte_size_check" CHECK (((byte_size >= 1) AND (byte_size <= 4194304))),
   CONSTRAINT "proofs_check" CHECK ((path = ((((company || '/'::text) || (payment_id)::text) || '/'::text) || (id)::text))),
   CONSTRAINT "proofs_mime_type_check" CHECK ((mime_type = ANY (ARRAY['image/jpeg'::text, 'image/png'::text, 'image/webp'::text]))),
   CONSTRAINT "proofs_path_key" UNIQUE (path),
   CONSTRAINT "proofs_pkey" PRIMARY KEY (id),
   CONSTRAINT "proofs_sha256_check" CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text)),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE medical_payments_private.proofs ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE medical_payments_private.proofs FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('medical_payments_private.receipts') IS NULL THEN
  CREATE TABLE medical_payments_private.receipts (
   "payment_id" uuid NOT NULL,
   "company" text NOT NULL,
   "passport_id" bigint NOT NULL,
   "receipt_number" text NOT NULL,
   "amount_minor" bigint NOT NULL,
   "currency" text NOT NULL,
   "reference" text NOT NULL,
   "proof_id" uuid NOT NULL,
   "confirmed_by" uuid NOT NULL,
   "confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
   CONSTRAINT "receipts_amount_minor_check" CHECK ((amount_minor > 0)),
   CONSTRAINT "receipts_currency_check" CHECK ((currency = 'BDT'::text)),
   CONSTRAINT "receipts_pkey" PRIMARY KEY (payment_id),
   CONSTRAINT "receipts_receipt_number_key" UNIQUE (receipt_number),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE medical_payments_private.receipts ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE medical_payments_private.receipts FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('medical_payments_private.requests') IS NULL THEN
  CREATE TABLE medical_payments_private.requests (
   "actor_id" uuid NOT NULL,
   "request_id" uuid NOT NULL,
   "input" jsonb NOT NULL,
   "payment_id" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   CONSTRAINT "requests_pkey" PRIMARY KEY (actor_id, request_id)
  );
  ALTER TABLE medical_payments_private.requests ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE medical_payments_private.requests FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('mofa_private.audit') IS NULL THEN
  CREATE TABLE mofa_private.audit (
   "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
   "workflow_id" bigint NOT NULL,
   "actor_id" uuid NOT NULL,
   "request_id" uuid NOT NULL,
   "field" text NOT NULL,
   "old_value" text NOT NULL,
   "new_value" text NOT NULL,
   "action" text NOT NULL,
   "from_revision" integer NOT NULL,
   "to_revision" integer NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "audit_action_check" CHECK ((action = ANY (ARRAY['save'::text, 'clear'::text, 'manual_completion'::text]))),
   CONSTRAINT "audit_pkey" PRIMARY KEY (id)
  );
  ALTER TABLE mofa_private.audit ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE mofa_private.audit FROM PUBLIC,anon,authenticated,service_role;
  EXECUTE 'REVOKE ALL ON SEQUENCE '||pg_get_serial_sequence('mofa_private.audit','id')||' FROM PUBLIC,anon,authenticated,service_role';
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('mofa_private.finger_schedules') IS NULL THEN
  CREATE TABLE mofa_private.finger_schedules (
   "workflow_id" bigint NOT NULL,
   "job_id" uuid NOT NULL,
   "document_id" uuid NOT NULL,
   "finger_date" date NOT NULL,
   "uploaded_by" uuid NOT NULL,
   "uploaded_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "finger_schedules_document_id_key" UNIQUE (document_id),
   CONSTRAINT "finger_schedules_job_id_key" UNIQUE (job_id),
   CONSTRAINT "finger_schedules_pkey" PRIMARY KEY (workflow_id)
  );
  ALTER TABLE mofa_private.finger_schedules ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE mofa_private.finger_schedules FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('mofa_private.finger_uploads') IS NULL THEN
  CREATE TABLE mofa_private.finger_uploads (
   "id" uuid NOT NULL,
   "workflow_id" bigint NOT NULL,
   "job_id" uuid NOT NULL,
   "passport_id" bigint NOT NULL,
   "country" text NOT NULL,
   "actor_id" uuid NOT NULL,
   "finger_date" date NOT NULL,
   "mime" text NOT NULL,
   "byte_size" integer NOT NULL,
   "sha256" text NOT NULL,
   "path" text NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "expires_at" timestamp with time zone DEFAULT (clock_timestamp() + '00:30:00'::interval) NOT NULL,
   "verified_at" timestamp with time zone,
   CONSTRAINT "finger_uploads_byte_size_check" CHECK (((byte_size >= 1) AND (byte_size <= 4194304))),
   CONSTRAINT "finger_uploads_mime_check" CHECK ((mime = 'application/pdf'::text)),
   CONSTRAINT "finger_uploads_path_key" UNIQUE (path),
   CONSTRAINT "finger_uploads_pkey" PRIMARY KEY (id),
   CONSTRAINT "finger_uploads_sha256_check" CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text))
  );
  ALTER TABLE mofa_private.finger_uploads ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE mofa_private.finger_uploads FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('mofa_private.passengers') IS NULL THEN
  CREATE TABLE mofa_private.passengers (
   "workflow_id" bigint NOT NULL,
   "revision" integer DEFAULT 0 NOT NULL,
   "application_value" text DEFAULT ''::text NOT NULL,
   "application_entered_at" timestamp with time zone,
   "mofa_value" text DEFAULT ''::text NOT NULL,
   "mofa_entered_at" timestamp with time zone,
   "mofa_completed_at" timestamp with time zone,
   "medical_value" text DEFAULT ''::text NOT NULL,
   "medical_entered_at" timestamp with time zone,
   "medical_completed_at" timestamp with time zone,
   "updated_by" uuid NOT NULL,
   "updated_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "passengers_application_value_check" CHECK ((application_value ~ '^[0-9]{0,32}$'::text)),
   CONSTRAINT "passengers_check" CHECK ((((application_value = ''::text) AND (application_entered_at IS NULL)) OR ((application_value <> ''::text) AND (application_entered_at IS NOT NULL)))),
   CONSTRAINT "passengers_check1" CHECK ((((mofa_completed_at IS NULL) AND (((mofa_value = ''::text) AND (mofa_entered_at IS NULL)) OR ((mofa_value <> ''::text) AND (mofa_entered_at IS NOT NULL)))) OR ((mofa_completed_at IS NOT NULL) AND (mofa_value = ''::text) AND (mofa_entered_at IS NOT NULL) AND (mofa_completed_at >= (mofa_entered_at + '00:01:00'::interval))))),
   CONSTRAINT "passengers_check2" CHECK ((((medical_completed_at IS NULL) AND (((medical_value = ''::text) AND (medical_entered_at IS NULL)) OR ((medical_value <> ''::text) AND (medical_entered_at IS NOT NULL)))) OR ((medical_completed_at IS NOT NULL) AND (medical_value = ''::text) AND (medical_entered_at IS NOT NULL) AND (medical_completed_at >= (medical_entered_at + '00:01:00'::interval))))),
   CONSTRAINT "passengers_medical_value_check" CHECK ((medical_value ~ '^[0-9]{0,32}$'::text)),
   CONSTRAINT "passengers_mofa_value_check" CHECK ((mofa_value ~ '^[0-9]{0,32}$'::text)),
   CONSTRAINT "passengers_pkey" PRIMARY KEY (workflow_id),
   CONSTRAINT "passengers_revision_check" CHECK ((revision >= 0))
  );
  ALTER TABLE mofa_private.passengers ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE mofa_private.passengers FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('mofa_private.requests') IS NULL THEN
  CREATE TABLE mofa_private.requests (
   "actor_id" uuid NOT NULL,
   "request_id" uuid NOT NULL,
   "workflow_id" bigint NOT NULL,
   "country" text NOT NULL,
   "expected_revision" integer NOT NULL,
   "field" text NOT NULL,
   "value" text NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "requests_field_check" CHECK ((field = ANY (ARRAY['application'::text, 'mofa'::text, 'medical'::text]))),
   CONSTRAINT "requests_pkey" PRIMARY KEY (actor_id, request_id)
  );
  ALTER TABLE mofa_private.requests ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE mofa_private.requests FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('okala_private.documents') IS NULL THEN
  CREATE TABLE okala_private.documents (
   "id" uuid NOT NULL,
   "upload_id" uuid NOT NULL,
   "group_id" uuid NOT NULL,
   "member_id" uuid,
   "passport_id" bigint,
   "issuance_id" uuid,
   "kind" text NOT NULL,
   "name" text NOT NULL,
   "mime" text NOT NULL,
   "byte_size" integer NOT NULL,
   "sha256" text NOT NULL,
   "path" text NOT NULL,
   "created_by" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "processing_passport_id" uuid,
   CONSTRAINT "documents_passenger_identity_check" CHECK ((((kind = 'group'::text) AND (member_id IS NULL) AND (passport_id IS NULL) AND (processing_passport_id IS NULL)) OR ((kind = ANY (ARRAY['passenger'::text, 'visa'::text])) AND (member_id IS NOT NULL) AND ((((passport_id IS NOT NULL))::integer + ((processing_passport_id IS NOT NULL))::integer) = 1)))),
   CONSTRAINT "documents_path_key" UNIQUE (path),
   CONSTRAINT "documents_pkey" PRIMARY KEY (id),
   CONSTRAINT "documents_upload_id_key" UNIQUE (upload_id)
  );
  ALTER TABLE okala_private.documents ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE okala_private.documents FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('okala_private.groups') IS NULL THEN
  CREATE TABLE okala_private.groups (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "company" text DEFAULT 'ayman'::text NOT NULL,
   "country" text NOT NULL,
   "identity" text NOT NULL,
   "office" text NOT NULL,
   "provider" text NOT NULL,
   "profession" text NOT NULL,
   "visa_number" text NOT NULL,
   "sponsor" text DEFAULT ''::text NOT NULL,
   "capacity" integer NOT NULL,
   "extras" jsonb DEFAULT '{}'::jsonb NOT NULL,
   "revision" integer DEFAULT 1 NOT NULL,
   "archived_at" timestamp with time zone,
   "created_by" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "updated_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "zero_visa_count" integer DEFAULT 0 NOT NULL,
   CONSTRAINT "groups_capacity_check" CHECK (((capacity >= 1) AND (capacity <= 24))),
   CONSTRAINT "groups_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "groups_company_identity_visa_key" UNIQUE (company, identity, visa_number),
   CONSTRAINT "groups_extras_check" CHECK (((jsonb_typeof(extras) = 'object'::text) AND (octet_length((extras)::text) <= 4096))),
   CONSTRAINT "groups_identity_check" CHECK (((length(identity) >= 1) AND (length(identity) <= 200))),
   CONSTRAINT "groups_office_check" CHECK (((length(office) >= 1) AND (length(office) <= 200))),
   CONSTRAINT "groups_pkey" PRIMARY KEY (id),
   CONSTRAINT "groups_profession_check" CHECK (((length(profession) >= 1) AND (length(profession) <= 200))),
   CONSTRAINT "groups_provider_check" CHECK (((length(provider) >= 1) AND (length(provider) <= 200))),
   CONSTRAINT "groups_sponsor_check" CHECK ((length(sponsor) <= 200)),
   CONSTRAINT "groups_visa_number_check" CHECK (((length(visa_number) >= 1) AND (length(visa_number) <= 200))),
   CONSTRAINT "okala_zero_visa_range" CHECK (((zero_visa_count >= 0) AND (zero_visa_count <= capacity))),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE okala_private.groups ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE okala_private.groups FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('okala_private.history') IS NULL THEN
  CREATE TABLE okala_private.history (
   "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
   "group_id" uuid NOT NULL,
   "member_id" uuid,
   "actor_id" uuid,
   "action" text NOT NULL,
   "details" jsonb DEFAULT '{}'::jsonb NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "history_pkey" PRIMARY KEY (id)
  );
  ALTER TABLE okala_private.history ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE okala_private.history FROM PUBLIC,anon,authenticated,service_role;
  EXECUTE 'REVOKE ALL ON SEQUENCE '||pg_get_serial_sequence('okala_private.history','id')||' FROM PUBLIC,anon,authenticated,service_role';
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('okala_private.issuances') IS NULL THEN
  CREATE TABLE okala_private.issuances (
   "id" uuid NOT NULL,
   "member_id" uuid NOT NULL,
   "group_id" uuid NOT NULL,
   "passport_id" bigint,
   "document_id" uuid NOT NULL,
   "issue_date" date NOT NULL,
   "expiry_date" date NOT NULL,
   "candidate_name" text NOT NULL,
   "passport_no" text NOT NULL,
   "group_snapshot" jsonb NOT NULL,
   "created_by" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "processing_passport_id" uuid,
   CONSTRAINT "issuances_check" CHECK ((expiry_date = (issue_date + 90))),
   CONSTRAINT "issuances_document_id_key" UNIQUE (document_id),
   CONSTRAINT "issuances_member_id_key" UNIQUE (member_id),
   CONSTRAINT "issuances_passenger_identity_check" CHECK (((((passport_id IS NOT NULL))::integer + ((processing_passport_id IS NOT NULL))::integer) = 1)),
   CONSTRAINT "issuances_passport_id_key" UNIQUE (passport_id),
   CONSTRAINT "issuances_pkey" PRIMARY KEY (id),
   CONSTRAINT "issuances_processing_passport_key" UNIQUE (processing_passport_id)
  );
  ALTER TABLE okala_private.issuances ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE okala_private.issuances FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('okala_private.members') IS NULL THEN
  CREATE TABLE okala_private.members (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "group_id" uuid NOT NULL,
   "company" text DEFAULT 'ayman'::text NOT NULL,
   "passport_id" bigint,
   "passport_no" text NOT NULL,
   "status" text DEFAULT 'ready'::text NOT NULL,
   "medical_date" date,
   "medical_expiry" date,
   "application_no" text DEFAULT ''::text NOT NULL,
   "notes" text DEFAULT ''::text NOT NULL,
   "revision" integer DEFAULT 1 NOT NULL,
   "archived_at" timestamp with time zone,
   "created_by" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "updated_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "assignment_active" boolean DEFAULT false NOT NULL,
   "processing_passport_id" uuid,
   CONSTRAINT "members_application_no_check" CHECK ((length(application_no) <= 100)),
   CONSTRAINT "members_check" CHECK (((medical_expiry IS NULL) OR (medical_date IS NULL) OR (medical_expiry >= medical_date))),
   CONSTRAINT "members_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "members_notes_check" CHECK ((length(notes) <= 2000)),
   CONSTRAINT "members_passenger_identity_check" CHECK (((((passport_id IS NOT NULL))::integer + ((processing_passport_id IS NOT NULL))::integer) = 1)),
   CONSTRAINT "members_pkey" PRIMARY KEY (id),
   CONSTRAINT "members_status_check" CHECK ((status = ANY (ARRAY['ready'::text, 'send'::text, 'return'::text, 'submit'::text, 'visa issue'::text, 'MP ready'::text, 'MP Done'::text, 'PP Collected'::text, 'PP Delivery'::text, 'Ticket Issued'::text, 'Flight'::text, 'Iqama Issued'::text, 'Kafela Done'::text, 'visa expired'::text]))),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE okala_private.members ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE okala_private.members FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('okala_private.uploads') IS NULL THEN
  CREATE TABLE okala_private.uploads (
   "id" uuid NOT NULL,
   "group_id" uuid NOT NULL,
   "member_id" uuid,
   "passport_id" bigint,
   "country" text NOT NULL,
   "actor_id" uuid NOT NULL,
   "document_id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "issuance_id" uuid,
   "kind" text NOT NULL,
   "name" text NOT NULL,
   "mime" text NOT NULL,
   "byte_size" integer NOT NULL,
   "sha256" text NOT NULL,
   "issue_date" date,
   "passport_no" text,
   "passenger_name" text,
   "path" text NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "expires_at" timestamp with time zone DEFAULT (clock_timestamp() + '00:30:00'::interval) NOT NULL,
   "verified_at" timestamp with time zone,
   "committed_at" timestamp with time zone,
   "processing_passport_id" uuid,
   CONSTRAINT "uploads_byte_size_check" CHECK (((byte_size >= 1) AND (byte_size <= 10485760))),
   CONSTRAINT "uploads_check" CHECK ((((kind = 'group'::text) AND (member_id IS NULL) AND (passport_id IS NULL) AND (processing_passport_id IS NULL) AND (issuance_id IS NULL) AND (issue_date IS NULL)) OR ((kind = 'passenger'::text) AND (member_id IS NOT NULL) AND ((((passport_id IS NOT NULL))::integer + ((processing_passport_id IS NOT NULL))::integer) = 1) AND (issuance_id IS NULL) AND (issue_date IS NULL)) OR ((kind = 'visa'::text) AND (member_id IS NOT NULL) AND ((((passport_id IS NOT NULL))::integer + ((processing_passport_id IS NOT NULL))::integer) = 1) AND (issuance_id IS NOT NULL) AND (issue_date IS NOT NULL) AND (mime = 'application/pdf'::text)))),
   CONSTRAINT "uploads_document_id_key" UNIQUE (document_id),
   CONSTRAINT "uploads_kind_check" CHECK ((kind = ANY (ARRAY['visa'::text, 'group'::text, 'passenger'::text]))),
   CONSTRAINT "uploads_mime_check" CHECK ((mime = ANY (ARRAY['application/pdf'::text, 'image/jpeg'::text, 'image/png'::text, 'image/webp'::text]))),
   CONSTRAINT "uploads_name_check" CHECK (((length(name) >= 1) AND (length(name) <= 200))),
   CONSTRAINT "uploads_path_key" UNIQUE (path),
   CONSTRAINT "uploads_pkey" PRIMARY KEY (id),
   CONSTRAINT "uploads_sha256_check" CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text))
  );
  ALTER TABLE okala_private.uploads ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE okala_private.uploads FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('paid_services_private.audit') IS NULL THEN
  CREATE TABLE paid_services_private.audit (
   "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
   "request_id" uuid NOT NULL,
   "actor" uuid NOT NULL,
   "event" text NOT NULL,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   CONSTRAINT "audit_pkey" PRIMARY KEY (id)
  );
  ALTER TABLE paid_services_private.audit ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE paid_services_private.audit FROM PUBLIC,anon,authenticated,service_role;
  EXECUTE 'REVOKE ALL ON SEQUENCE '||pg_get_serial_sequence('paid_services_private.audit','id')||' FROM PUBLIC,anon,authenticated,service_role';
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('paid_services_private.payments') IS NULL THEN
  CREATE TABLE paid_services_private.payments (
   "request_id" uuid NOT NULL,
   "invoice_id" text NOT NULL,
   "transaction_id" text NOT NULL,
   "payment_method" text NOT NULL,
   "amount" integer NOT NULL,
   "fee_minor" bigint NOT NULL,
   "charged_minor" bigint NOT NULL,
   "verified_by" uuid NOT NULL,
   "verified_at" timestamp with time zone DEFAULT now() NOT NULL,
   CONSTRAINT "payments_check" CHECK ((charged_minor >= ((amount * 100) + fee_minor))),
   CONSTRAINT "payments_fee_minor_check" CHECK ((fee_minor >= 0)),
   CONSTRAINT "payments_invoice_id_key" UNIQUE (invoice_id),
   CONSTRAINT "payments_payment_method_transaction_id_key" UNIQUE (payment_method, transaction_id),
   CONSTRAINT "payments_pkey" PRIMARY KEY (request_id)
  );
  ALTER TABLE paid_services_private.payments ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE paid_services_private.payments FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('paid_services_private.requests') IS NULL THEN
  CREATE TABLE paid_services_private.requests (
   "id" uuid NOT NULL,
   "company" text NOT NULL,
   "service" text NOT NULL,
   "amount" integer NOT NULL,
   "created_by" uuid NOT NULL,
   "passport_id" bigint,
   "candidate_name" text NOT NULL,
   "passport_no" text NOT NULL,
   "document_path" text,
   "payment_state" text DEFAULT 'awaiting_payment'::text NOT NULL,
   "checkout_nonce" uuid,
   "payment_url" text,
   "invoice_id" text,
   "work_state" text DEFAULT 'waiting'::text NOT NULL,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
   CONSTRAINT "requests_check" CHECK ((((service = 'medical'::text) AND (((company = 'alislah'::text) AND (amount = ANY (ARRAY[15000, 20000]))) OR ((company <> 'alislah'::text) AND (amount = 15000)))) OR ((service = 'takamul'::text) AND (amount = 25000)) OR ((service = 'manpower'::text) AND (amount = 7356)) OR ((service = 'mofa_finger'::text) AND (amount = 5000)))),
   CONSTRAINT "requests_check1" CHECK ((((service = 'medical'::text) AND (passport_id IS NULL)) OR ((service <> 'medical'::text) AND (passport_id IS NOT NULL)))),
   CONSTRAINT "requests_check2" CHECK (((work_state = 'waiting'::text) OR (payment_state = 'paid'::text))),
   CONSTRAINT "requests_check3" CHECK (((payment_state <> 'paid'::text) OR ((invoice_id IS NOT NULL) AND (checkout_nonce IS NOT NULL)))),
   CONSTRAINT "requests_company_check" CHECK ((company = ANY (ARRAY['alislah'::text, 'thawabet'::text, 'srp'::text, 'mahmuda'::text, 'ayman'::text]))),
   CONSTRAINT "requests_document_path_key" UNIQUE (document_path),
   CONSTRAINT "requests_payment_state_check" CHECK ((payment_state = ANY (ARRAY['awaiting_payment'::text, 'checkout_creating'::text, 'checkout_ready'::text, 'payment_pending'::text, 'payment_review'::text, 'paid'::text]))),
   CONSTRAINT "requests_pkey" PRIMARY KEY (id),
   CONSTRAINT "requests_service_check" CHECK ((service = ANY (ARRAY['medical'::text, 'takamul'::text, 'manpower'::text, 'mofa_finger'::text]))),
   CONSTRAINT "requests_work_state_check" CHECK ((work_state = ANY (ARRAY['waiting'::text, 'queued'::text, 'in_progress'::text, 'completed'::text]))),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE paid_services_private.requests ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE paid_services_private.requests FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('processing_private.ec_current') IS NULL THEN
  CREATE TABLE processing_private.ec_current (
   "record_id" uuid NOT NULL,
   "document_id" uuid NOT NULL,
   CONSTRAINT "ec_current_document_id_key" UNIQUE (document_id),
   CONSTRAINT "ec_current_pkey" PRIMARY KEY (record_id)
  );
  ALTER TABLE processing_private.ec_current ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE processing_private.ec_current FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('processing_private.ec_documents') IS NULL THEN
  CREATE TABLE processing_private.ec_documents (
   "id" uuid NOT NULL,
   "upload_id" uuid NOT NULL,
   "company" text NOT NULL,
   "country" text NOT NULL,
   "record_id" uuid NOT NULL,
   "processing_passport_id" uuid NOT NULL,
   "passport_no" text NOT NULL,
   "name" text NOT NULL,
   "mime" text NOT NULL,
   "byte_size" integer NOT NULL,
   "sha256" text NOT NULL,
   "path" text NOT NULL,
   "created_by" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "ec_documents_byte_size_check" CHECK (((byte_size >= 1) AND (byte_size <= 10485760))),
   CONSTRAINT "ec_documents_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "ec_documents_mime_check" CHECK ((mime = 'application/pdf'::text)),
   CONSTRAINT "ec_documents_path_key" UNIQUE (path),
   CONSTRAINT "ec_documents_pkey" PRIMARY KEY (id),
   CONSTRAINT "ec_documents_sha256_check" CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text)),
   CONSTRAINT "ec_documents_upload_id_key" UNIQUE (upload_id),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE processing_private.ec_documents ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE processing_private.ec_documents FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('processing_private.ec_uploads') IS NULL THEN
  CREATE TABLE processing_private.ec_uploads (
   "id" uuid NOT NULL,
   "document_id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "company" text DEFAULT 'ayman'::text NOT NULL,
   "country" text NOT NULL,
   "record_id" uuid NOT NULL,
   "processing_passport_id" uuid NOT NULL,
   "passport_no" text NOT NULL,
   "revision" integer NOT NULL,
   "actor_id" uuid NOT NULL,
   "name" text NOT NULL,
   "mime" text NOT NULL,
   "byte_size" integer NOT NULL,
   "sha256" text NOT NULL,
   "path" text NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "expires_at" timestamp with time zone DEFAULT (clock_timestamp() + '00:30:00'::interval) NOT NULL,
   "verified_at" timestamp with time zone,
   "committed_at" timestamp with time zone,
   "result_revision" integer,
   CONSTRAINT "ec_uploads_byte_size_check" CHECK (((byte_size >= 1) AND (byte_size <= 10485760))),
   CONSTRAINT "ec_uploads_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "ec_uploads_document_id_key" UNIQUE (document_id),
   CONSTRAINT "ec_uploads_mime_check" CHECK ((mime = 'application/pdf'::text)),
   CONSTRAINT "ec_uploads_name_check" CHECK (((length(name) >= 1) AND (length(name) <= 200))),
   CONSTRAINT "ec_uploads_path_key" UNIQUE (path),
   CONSTRAINT "ec_uploads_pkey" PRIMARY KEY (id),
   CONSTRAINT "ec_uploads_revision_check" CHECK ((revision > 0)),
   CONSTRAINT "ec_uploads_sha256_check" CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text)),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE processing_private.ec_uploads ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE processing_private.ec_uploads FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('processing_private.manpower') IS NULL THEN
  CREATE TABLE processing_private.manpower (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "company" text DEFAULT 'ayman'::text NOT NULL,
   "country" text NOT NULL,
   "processing_passport_id" uuid NOT NULL,
   "issuance_id" uuid NOT NULL,
   "passport_no" text NOT NULL,
   "status" text DEFAULT 'Not Ready'::text NOT NULL,
   "revision" integer DEFAULT 1 NOT NULL,
   "created_by" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "updated_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "manpower_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "manpower_company_processing_passport_id_key" UNIQUE (company, processing_passport_id),
   CONSTRAINT "manpower_issuance_id_key" UNIQUE (issuance_id),
   CONSTRAINT "manpower_pkey" PRIMARY KEY (id),
   CONSTRAINT "manpower_revision_check" CHECK ((revision > 0)),
   CONSTRAINT "manpower_status_check" CHECK ((status = ANY (ARRAY['Not Ready'::text, 'Ready'::text, 'Processing'::text, 'Done'::text]))),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE processing_private.manpower ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE processing_private.manpower FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('processing_private.manpower_audit') IS NULL THEN
  CREATE TABLE processing_private.manpower_audit (
   "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
   "record_id" uuid NOT NULL,
   "actor_id" uuid NOT NULL,
   "action" text NOT NULL,
   "from_revision" integer,
   "to_revision" integer NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "manpower_audit_pkey" PRIMARY KEY (id)
  );
  ALTER TABLE processing_private.manpower_audit ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE processing_private.manpower_audit FROM PUBLIC,anon,authenticated,service_role;
  EXECUTE 'REVOKE ALL ON SEQUENCE '||pg_get_serial_sequence('processing_private.manpower_audit','id')||' FROM PUBLIC,anon,authenticated,service_role';
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('processing_private.passports') IS NULL THEN
  CREATE TABLE processing_private.passports (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "company" text DEFAULT 'ayman'::text NOT NULL,
   "country" text NOT NULL,
   "name" text NOT NULL,
   "passport_no" text NOT NULL,
   "source_office" text NOT NULL,
   "date_of_birth" date,
   "passport_expiry" date,
   "takamol_trade" text,
   "created_by" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "revision" integer DEFAULT 1 NOT NULL,
   CONSTRAINT "passports_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "passports_company_passport_no_key" UNIQUE (company, passport_no),
   CONSTRAINT "passports_date_of_birth_check" CHECK (((date_of_birth IS NULL) OR (isfinite(date_of_birth) AND (date_of_birth >= '1900-01-01'::date)))),
   CONSTRAINT "passports_name_check" CHECK (((length(btrim(name)) >= 1) AND (length(btrim(name)) <= 200))),
   CONSTRAINT "passports_passport_expiry_check" CHECK (((passport_expiry IS NULL) OR (isfinite(passport_expiry) AND (passport_expiry >= '1900-01-01'::date)))),
   CONSTRAINT "passports_passport_no_check" CHECK (((passport_no = upper(btrim(passport_no))) AND (passport_no ~ '^[A-Z0-9]{4,32}$'::text))),
   CONSTRAINT "passports_pkey" PRIMARY KEY (id),
   CONSTRAINT "passports_revision_check" CHECK ((revision > 0)),
   CONSTRAINT "passports_source_office_check" CHECK (((length(btrim(source_office)) >= 1) AND (length(btrim(source_office)) <= 200))),
   CONSTRAINT "passports_takamol_trade_check" CHECK (((takamol_trade IS NULL) OR ((length(takamol_trade) >= 1) AND (length(takamol_trade) <= 200)))),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE processing_private.passports ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE processing_private.passports FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('public.passport_reader_files') IS NULL THEN
  CREATE TABLE public.passport_reader_files (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "company" text NOT NULL,
   "actor_id" uuid NOT NULL,
   "kind" text NOT NULL,
   "path" text NOT NULL,
   "file_name" text NOT NULL,
   "mime_type" text NOT NULL,
   "byte_size" integer NOT NULL,
   "sha256" text,
   "verified_at" timestamp with time zone,
   "passport_id" bigint,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   "expires_at" timestamp with time zone DEFAULT (now() + '24:00:00'::interval) NOT NULL,
   CONSTRAINT "passport_reader_files_byte_size_check" CHECK (((byte_size >= 1) AND (byte_size <= 5242880))),
   CONSTRAINT "passport_reader_files_check" CHECK (((kind <> 'photo'::text) OR (mime_type <> 'application/pdf'::text))),
   CONSTRAINT "passport_reader_files_check1" CHECK ((path = ((((company || '/'::text) || (actor_id)::text) || '/'::text) || (id)::text))),
   CONSTRAINT "passport_reader_files_company_check" CHECK ((company = ANY (ARRAY['alislah'::text, 'thawabet'::text, 'srp'::text, 'mahmuda'::text, 'ayman'::text]))),
   CONSTRAINT "passport_reader_files_kind_check" CHECK ((kind = ANY (ARRAY['passport'::text, 'photo'::text]))),
   CONSTRAINT "passport_reader_files_mime_type_check" CHECK ((mime_type = ANY (ARRAY['image/jpeg'::text, 'image/png'::text, 'image/webp'::text, 'application/pdf'::text]))),
   CONSTRAINT "passport_reader_files_path_key" UNIQUE (path),
   CONSTRAINT "passport_reader_files_pkey" PRIMARY KEY (id),
   CONSTRAINT "passport_reader_files_sha256_check" CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text)),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE public.passport_reader_files ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE public.passport_reader_files FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('receipt_accounts_private.accounts') IS NULL THEN
  CREATE TABLE receipt_accounts_private.accounts (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "organization_id" uuid NOT NULL,
   "company" text DEFAULT 'ayman'::text NOT NULL,
   "bank_name" text NOT NULL,
   "account_name" text NOT NULL,
   "account_number" text NOT NULL,
   "kind" text NOT NULL,
   "is_mother" boolean DEFAULT false NOT NULL,
   "active" boolean DEFAULT true NOT NULL,
   "opening_minor" bigint NOT NULL,
   "revision" integer DEFAULT 1 NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "created_by" uuid NOT NULL,
   CONSTRAINT "accounts_account_name_check" CHECK (((length(btrim(account_name)) >= 1) AND (length(btrim(account_name)) <= 100))),
   CONSTRAINT "accounts_account_number_check" CHECK (((length(btrim(account_number)) >= 1) AND (length(btrim(account_number)) <= 100))),
   CONSTRAINT "accounts_bank_name_check" CHECK (((length(btrim(bank_name)) >= 1) AND (length(btrim(bank_name)) <= 100))),
   CONSTRAINT "accounts_check" CHECK (((NOT is_mother) OR (active AND (kind = 'BANK'::text)))),
   CONSTRAINT "accounts_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "accounts_kind_check" CHECK ((kind = ANY (ARRAY['BANK'::text, 'MFS'::text, 'CASH'::text]))),
   CONSTRAINT "accounts_opening_minor_check" CHECK (((opening_minor >= 0) AND (opening_minor <= '1000000000000'::bigint))),
   CONSTRAINT "accounts_organization_id_id_key" UNIQUE (organization_id, id),
   CONSTRAINT "accounts_pkey" PRIMARY KEY (id),
   CONSTRAINT "accounts_revision_check" CHECK ((revision > 0)),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE receipt_accounts_private.accounts ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE receipt_accounts_private.accounts FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('receipt_accounts_private.audit') IS NULL THEN
  CREATE TABLE receipt_accounts_private.audit (
   "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
   "organization_id" uuid NOT NULL,
   "actor_id" uuid NOT NULL,
   "request_id" uuid NOT NULL,
   "action" text NOT NULL,
   "details" jsonb NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "audit_pkey" PRIMARY KEY (id)
  );
  ALTER TABLE receipt_accounts_private.audit ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE receipt_accounts_private.audit FROM PUBLIC,anon,authenticated,service_role;
  EXECUTE 'REVOKE ALL ON SEQUENCE '||pg_get_serial_sequence('receipt_accounts_private.audit','id')||' FROM PUBLIC,anon,authenticated,service_role';
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('receipt_accounts_private.config') IS NULL THEN
  CREATE TABLE receipt_accounts_private.config (
   "company" text NOT NULL,
   "organization_id" uuid NOT NULL,
   "enabled" boolean DEFAULT false NOT NULL,
   "activated_at" timestamp with time zone,
   "activated_by" uuid,
   CONSTRAINT "config_check" CHECK (((enabled AND (activated_at IS NOT NULL) AND (activated_by IS NOT NULL)) OR ((NOT enabled) AND (activated_at IS NULL) AND (activated_by IS NULL)))),
   CONSTRAINT "config_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "config_organization_id_key" UNIQUE (organization_id),
   CONSTRAINT "config_pkey" PRIMARY KEY (company),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE receipt_accounts_private.config ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE receipt_accounts_private.config FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('receipt_accounts_private.journal') IS NULL THEN
  CREATE TABLE receipt_accounts_private.journal (
   "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
   "organization_id" uuid NOT NULL,
   "account_id" uuid NOT NULL,
   "amount_minor" bigint NOT NULL,
   "kind" text NOT NULL,
   "receipt_id" bigint,
   "transfer_id" uuid,
   "event_key" text NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "actor_id" uuid NOT NULL,
   CONSTRAINT "journal_amount_minor_check" CHECK ((amount_minor <> 0)),
   CONSTRAINT "journal_event_key_key" UNIQUE (event_key),
   CONSTRAINT "journal_kind_check" CHECK ((kind = ANY (ARRAY['opening'::text, 'opening_adjustment'::text, 'receipt'::text, 'receipt_fee'::text, 'transfer_out'::text, 'transfer_fee'::text, 'transfer_in'::text]))),
   CONSTRAINT "journal_pkey" PRIMARY KEY (id)
  );
  ALTER TABLE receipt_accounts_private.journal ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE receipt_accounts_private.journal FROM PUBLIC,anon,authenticated,service_role;
  EXECUTE 'REVOKE ALL ON SEQUENCE '||pg_get_serial_sequence('receipt_accounts_private.journal','id')||' FROM PUBLIC,anon,authenticated,service_role';
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('receipt_accounts_private.proofs') IS NULL THEN
  CREATE TABLE receipt_accounts_private.proofs (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "organization_id" uuid NOT NULL,
   "actor_id" uuid NOT NULL,
   "request_id" uuid NOT NULL,
   "proof_index" integer NOT NULL,
   "purpose" text NOT NULL,
   "passport_id" bigint,
   "name" text NOT NULL,
   "mime_type" text NOT NULL,
   "byte_size" bigint NOT NULL,
   "sha256" text NOT NULL,
   "path" text NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "verified_at" timestamp with time zone,
   "receipt_id" bigint,
   "transfer_id" uuid,
   CONSTRAINT "proofs_byte_size_check" CHECK (((byte_size >= 1) AND (byte_size <= 4194304))),
   CONSTRAINT "proofs_check" CHECK ((((purpose = 'receipt'::text) AND (passport_id IS NOT NULL) AND (proof_index = 1) AND (transfer_id IS NULL)) OR ((purpose = 'transfer'::text) AND (passport_id IS NULL) AND (receipt_id IS NULL)))),
   CONSTRAINT "proofs_check1" CHECK (((receipt_id IS NULL) OR (verified_at IS NOT NULL))),
   CONSTRAINT "proofs_check2" CHECK (((transfer_id IS NULL) OR (verified_at IS NOT NULL))),
   CONSTRAINT "proofs_mime_type_check" CHECK ((mime_type = ANY (ARRAY['image/jpeg'::text, 'image/png'::text, 'image/webp'::text, 'application/pdf'::text]))),
   CONSTRAINT "proofs_name_check" CHECK (((length(name) >= 1) AND (length(name) <= 150))),
   CONSTRAINT "proofs_organization_id_actor_id_request_id_proof_index_key" UNIQUE (organization_id, actor_id, request_id, proof_index),
   CONSTRAINT "proofs_path_key" UNIQUE (path),
   CONSTRAINT "proofs_pkey" PRIMARY KEY (id),
   CONSTRAINT "proofs_proof_index_check" CHECK (((proof_index >= 1) AND (proof_index <= 9))),
   CONSTRAINT "proofs_purpose_check" CHECK ((purpose = ANY (ARRAY['receipt'::text, 'transfer'::text]))),
   CONSTRAINT "proofs_receipt_id_key" UNIQUE (receipt_id),
   CONSTRAINT "proofs_sha256_check" CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text))
  );
  ALTER TABLE receipt_accounts_private.proofs ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE receipt_accounts_private.proofs FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('receipt_accounts_private.receipt_posts') IS NULL THEN
  CREATE TABLE receipt_accounts_private.receipt_posts (
   "organization_id" uuid NOT NULL,
   "request_id" uuid NOT NULL,
   "receipt_id" bigint NOT NULL,
   "account_id" uuid NOT NULL,
   "gross_minor" bigint NOT NULL,
   "charge_minor" bigint NOT NULL,
   "actor_id" uuid NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "receipt_posts_check" CHECK (((charge_minor >= 0) AND (charge_minor < gross_minor))),
   CONSTRAINT "receipt_posts_gross_minor_check" CHECK ((gross_minor > 0)),
   CONSTRAINT "receipt_posts_pkey" PRIMARY KEY (request_id),
   CONSTRAINT "receipt_posts_receipt_id_key" UNIQUE (receipt_id)
  );
  ALTER TABLE receipt_accounts_private.receipt_posts ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE receipt_accounts_private.receipt_posts FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('receipt_accounts_private.requests') IS NULL THEN
  CREATE TABLE receipt_accounts_private.requests (
   "request_id" uuid NOT NULL,
   "organization_id" uuid NOT NULL,
   "actor_id" uuid NOT NULL,
   "action" text NOT NULL,
   "input" jsonb NOT NULL,
   "result" jsonb NOT NULL,
   "created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   CONSTRAINT "requests_pkey" PRIMARY KEY (request_id)
  );
  ALTER TABLE receipt_accounts_private.requests ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE receipt_accounts_private.requests FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('receipt_accounts_private.transfers') IS NULL THEN
  CREATE TABLE receipt_accounts_private.transfers (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "organization_id" uuid NOT NULL,
   "request_id" uuid NOT NULL,
   "from_account_id" uuid NOT NULL,
   "to_account_id" uuid NOT NULL,
   "from_label" text NOT NULL,
   "to_label" text NOT NULL,
   "amount_minor" bigint NOT NULL,
   "fee_minor" bigint NOT NULL,
   "reference" text NOT NULL,
   "paid_at" timestamp with time zone NOT NULL,
   "state" text DEFAULT 'pending'::text NOT NULL,
   "revision" integer DEFAULT 1 NOT NULL,
   "proof_ids" uuid[] NOT NULL,
   "return_reason" text,
   "submitted_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
   "submitted_by" uuid NOT NULL,
   "submitted_by_name" text NOT NULL,
   "cleared_at" timestamp with time zone,
   "cleared_by" uuid,
   "bank_reference" text,
   CONSTRAINT "transfers_amount_minor_check" CHECK (((amount_minor >= 1) AND (amount_minor <= '1000000000000'::bigint))),
   CONSTRAINT "transfers_check" CHECK ((from_account_id <> to_account_id)),
   CONSTRAINT "transfers_check1" CHECK ((((state = 'cleared'::text) AND (cleared_at IS NOT NULL) AND (cleared_by IS NOT NULL) AND (bank_reference IS NOT NULL)) OR ((state <> 'cleared'::text) AND (cleared_at IS NULL) AND (cleared_by IS NULL) AND (bank_reference IS NULL)))),
   CONSTRAINT "transfers_fee_minor_check" CHECK (((fee_minor >= 0) AND (fee_minor <= '1000000000000'::bigint))),
   CONSTRAINT "transfers_pkey" PRIMARY KEY (id),
   CONSTRAINT "transfers_proof_ids_check" CHECK (((cardinality(proof_ids) >= 1) AND (cardinality(proof_ids) <= 9))),
   CONSTRAINT "transfers_reference_check" CHECK (((length(btrim(reference)) >= 1) AND (length(btrim(reference)) <= 120))),
   CONSTRAINT "transfers_request_id_key" UNIQUE (request_id),
   CONSTRAINT "transfers_revision_check" CHECK ((revision > 0)),
   CONSTRAINT "transfers_state_check" CHECK ((state = ANY (ARRAY['pending'::text, 'returned'::text, 'cleared'::text])))
  );
  ALTER TABLE receipt_accounts_private.transfers ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE receipt_accounts_private.transfers FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('takamol_private.attempts') IS NULL THEN
  CREATE TABLE takamol_private.attempts (
   "job_id" uuid NOT NULL,
   "attempt" integer NOT NULL,
   "exam_date" date NOT NULL,
   "schedule_id" uuid NOT NULL,
   "result" text,
   "result_by" uuid,
   "result_at" timestamp with time zone,
   CONSTRAINT "attempts_attempt_check" CHECK ((attempt > 0)),
   CONSTRAINT "attempts_pkey" PRIMARY KEY (job_id, attempt),
   CONSTRAINT "attempts_result_check" CHECK ((result = ANY (ARRAY['pass'::text, 'fail'::text])))
  );
  ALTER TABLE takamol_private.attempts ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE takamol_private.attempts FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('takamol_private.documents') IS NULL THEN
  CREATE TABLE takamol_private.documents (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "job_id" uuid NOT NULL,
   "kind" text NOT NULL,
   "storage_path" text NOT NULL,
   "sha256" text NOT NULL,
   "mime" text NOT NULL,
   "verified_at" timestamp with time zone NOT NULL,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   CONSTRAINT "documents_finger_pdf_check" CHECK (((kind <> 'finger_schedule'::text) OR (mime = 'application/pdf'::text))),
   CONSTRAINT "documents_id_job_id_key" UNIQUE (id, job_id),
   CONSTRAINT "documents_kind_check" CHECK ((kind = ANY (ARRAY['proof'::text, 'receipt'::text, 'schedule'::text, 'certificate'::text, 'passport'::text, 'photo'::text, 'finger_schedule'::text]))),
   CONSTRAINT "documents_mime_check" CHECK (((mime = ANY (ARRAY['application/pdf'::text, 'image/jpeg'::text, 'image/png'::text])) OR ((kind = 'proof'::text) AND (mime = 'image/webp'::text)))),
   CONSTRAINT "documents_pkey" PRIMARY KEY (id),
   CONSTRAINT "documents_sha256_check" CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text)),
   CONSTRAINT "documents_storage_path_key" UNIQUE (storage_path)
  );
  ALTER TABLE takamol_private.documents ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE takamol_private.documents FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('takamol_private.events') IS NULL THEN
  CREATE TABLE takamol_private.events (
   "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
   "job_id" uuid NOT NULL,
   "revision" integer NOT NULL,
   "actor" uuid NOT NULL,
   "kind" text NOT NULL,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   CONSTRAINT "events_job_id_revision_key" UNIQUE (job_id, revision),
   CONSTRAINT "events_pkey" PRIMARY KEY (id)
  );
  ALTER TABLE takamol_private.events ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE takamol_private.events FROM PUBLIC,anon,authenticated,service_role;
  EXECUTE 'REVOKE ALL ON SEQUENCE '||pg_get_serial_sequence('takamol_private.events','id')||' FROM PUBLIC,anon,authenticated,service_role';
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('takamol_private.jobs') IS NULL THEN
  CREATE TABLE takamol_private.jobs (
   "id" uuid DEFAULT gen_random_uuid() NOT NULL,
   "company" text NOT NULL,
   "passport_id" bigint NOT NULL,
   "stage" text NOT NULL,
   "revision" integer DEFAULT 1 NOT NULL,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
   "attempt" integer DEFAULT 0 NOT NULL,
   "origin" text DEFAULT 'manual'::text NOT NULL,
   CONSTRAINT "jobs_attempt_check" CHECK ((attempt >= 0)),
   CONSTRAINT "jobs_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "jobs_company_passport_id_key" UNIQUE (company, passport_id),
   CONSTRAINT "jobs_id_company_key" UNIQUE (id, company),
   CONSTRAINT "jobs_origin_check" CHECK ((origin = ANY (ARRAY['manual'::text, 'medical_fit'::text]))),
   CONSTRAINT "jobs_pkey" PRIMARY KEY (id),
   CONSTRAINT "jobs_revision_check" CHECK ((revision > 0)),
   CONSTRAINT "jobs_stage_check" CHECK ((stage = ANY (ARRAY['payment_pending'::text, 'verification_pending'::text, 'account_pending'::text, 'schedule_pending'::text, 'exam_pending'::text, 'failed'::text, 'certificate_pending'::text, 'mofa_finger_pending'::text]))),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE takamol_private.jobs ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE takamol_private.jobs FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('takamol_private.uploads') IS NULL THEN
  CREATE TABLE takamol_private.uploads (
   "id" uuid NOT NULL,
   "job_id" uuid NOT NULL,
   "actor" uuid NOT NULL,
   "revision" integer NOT NULL,
   "kind" text NOT NULL,
   "mime" text NOT NULL,
   "byte_size" integer NOT NULL,
   "sha256" text NOT NULL,
   "path" text NOT NULL,
   "expires_at" timestamp with time zone DEFAULT (now() + '00:30:00'::interval) NOT NULL,
   "document_id" uuid,
   CONSTRAINT "uploads_byte_size_check" CHECK (((byte_size >= 1) AND (byte_size <= 10485760))),
   CONSTRAINT "uploads_kind_check" CHECK ((kind = ANY (ARRAY['proof'::text, 'schedule'::text, 'certificate'::text]))),
   CONSTRAINT "uploads_mime_check" CHECK ((mime = ANY (ARRAY['application/pdf'::text, 'image/jpeg'::text, 'image/png'::text]))),
   CONSTRAINT "uploads_path_key" UNIQUE (path),
   CONSTRAINT "uploads_pkey" PRIMARY KEY (id),
   CONSTRAINT "uploads_sha256_check" CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text))
  );
  ALTER TABLE takamol_private.uploads ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE takamol_private.uploads FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('workflow_private.audit') IS NULL THEN
  CREATE TABLE workflow_private.audit (
   "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
   "record_id" bigint NOT NULL,
   "actor_id" uuid,
   "action" text NOT NULL,
   "from_revision" integer,
   "to_revision" integer,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   CONSTRAINT "audit_pkey" PRIMARY KEY (id)
  );
  ALTER TABLE workflow_private.audit ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE workflow_private.audit FROM PUBLIC,anon,authenticated,service_role;
  EXECUTE 'REVOKE ALL ON SEQUENCE '||pg_get_serial_sequence('workflow_private.audit','id')||' FROM PUBLIC,anon,authenticated,service_role';
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF to_regclass('workflow_private.records') IS NULL THEN
  CREATE TABLE workflow_private.records (
   "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
   "company" text DEFAULT 'ayman'::text NOT NULL,
   "country" text NOT NULL,
   "stage" text NOT NULL,
   "passport_id" bigint NOT NULL,
   "payment_id" uuid,
   "candidate_name" text NOT NULL,
   "passport_no" text NOT NULL,
   "staff_name" text,
   "status" text DEFAULT 'Pending'::text NOT NULL,
   "medical_date" date,
   "report_date" date,
   "revision" integer DEFAULT 1 NOT NULL,
   "created_by" uuid,
   "created_at" timestamp with time zone DEFAULT now() NOT NULL,
   "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
   CONSTRAINT "records_check" CHECK ((((stage = 'medical'::text) AND (payment_id IS NOT NULL) AND (status = ANY (ARRAY['Pending'::text, 'FIT'::text]))) OR ((stage = 'manpower'::text) AND (payment_id IS NULL) AND (status = ANY (ARRAY['Pending'::text, 'Not Ready'::text, 'Ready'::text, 'Processing'::text, 'Done'::text]))) OR ((stage <> ALL (ARRAY['medical'::text, 'manpower'::text])) AND (payment_id IS NULL) AND (status = ANY (ARRAY['Pending'::text, 'Processing'::text, 'Done'::text]))))),
   CONSTRAINT "records_company_check" CHECK ((company = 'ayman'::text)),
   CONSTRAINT "records_company_stage_passport_id_key" UNIQUE (company, stage, passport_id),
   CONSTRAINT "records_payment_id_key" UNIQUE (payment_id),
   CONSTRAINT "records_pkey" PRIMARY KEY (id),
   CONSTRAINT "records_stage_check" CHECK ((stage = ANY (ARRAY['medical'::text, 'takamol'::text, 'mofa'::text, 'okala'::text, 'visa'::text, 'manpower'::text]))),
   CONSTRAINT "records_status_check" CHECK ((status = ANY (ARRAY['Pending'::text, 'Not Ready'::text, 'Ready'::text, 'Processing'::text, 'FIT'::text, 'Done'::text]))),
   CONSTRAINT probashlink_destination_company CHECK (company IS NOT NULL AND company='ayman')
  );
  ALTER TABLE workflow_private.records ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE workflow_private.records FROM PUBLIC,anon,authenticated,service_role;
  EXECUTE 'REVOKE ALL ON SEQUENCE '||pg_get_serial_sequence('workflow_private.records','id')||' FROM PUBLIC,anon,authenticated,service_role';
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('manpower_private.ec_current'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE manpower_private.ec_current ADD CONSTRAINT "ec_current_document_id_fkey" FOREIGN KEY (document_id) REFERENCES manpower_private.ec_documents(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('manpower_private.ec_current'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE manpower_private.ec_current ADD CONSTRAINT "ec_current_record_id_fkey" FOREIGN KEY (record_id) REFERENCES workflow_private.records(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('manpower_private.ec_documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE manpower_private.ec_documents ADD CONSTRAINT "ec_documents_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('manpower_private.ec_documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE manpower_private.ec_documents ADD CONSTRAINT "ec_documents_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('manpower_private.ec_documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE manpower_private.ec_documents ADD CONSTRAINT "ec_documents_record_id_fkey" FOREIGN KEY (record_id) REFERENCES workflow_private.records(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('manpower_private.ec_documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE manpower_private.ec_documents ADD CONSTRAINT "ec_documents_upload_id_fkey" FOREIGN KEY (upload_id) REFERENCES manpower_private.ec_uploads(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('manpower_private.ec_uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE manpower_private.ec_uploads ADD CONSTRAINT "ec_uploads_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('manpower_private.ec_uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE manpower_private.ec_uploads ADD CONSTRAINT "ec_uploads_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('manpower_private.ec_uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE manpower_private.ec_uploads ADD CONSTRAINT "ec_uploads_record_id_fkey" FOREIGN KEY (record_id) REFERENCES workflow_private.records(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_entry_private.registration_modes'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_entry_private.registration_modes ADD CONSTRAINT "registration_modes_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id) ON DELETE RESTRICT;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.audit'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.audit ADD CONSTRAINT "audit_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.audit'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.audit ADD CONSTRAINT "audit_payment_id_fkey" FOREIGN KEY (payment_id) REFERENCES medical_payments_private.payments(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.enrollments'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.enrollments ADD CONSTRAINT "enrollments_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.payments'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.payments ADD CONSTRAINT "medical_payment_proof_fk" FOREIGN KEY (proof_id) REFERENCES medical_payments_private.proofs(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.payments'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.payments ADD CONSTRAINT "payments_completed_by_fkey" FOREIGN KEY (completed_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.payments'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.payments ADD CONSTRAINT "payments_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.payments'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.payments ADD CONSTRAINT "payments_photo_file_fkey" FOREIGN KEY (photo_file) REFERENCES public.passport_reader_files(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.proofs'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.proofs ADD CONSTRAINT "proofs_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.proofs'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.proofs ADD CONSTRAINT "proofs_payment_id_fkey" FOREIGN KEY (payment_id) REFERENCES medical_payments_private.payments(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.receipts'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.receipts ADD CONSTRAINT "receipts_confirmed_by_fkey" FOREIGN KEY (confirmed_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.receipts'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.receipts ADD CONSTRAINT "receipts_payment_id_fkey" FOREIGN KEY (payment_id) REFERENCES medical_payments_private.payments(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.receipts'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.receipts ADD CONSTRAINT "receipts_proof_id_fkey" FOREIGN KEY (proof_id) REFERENCES medical_payments_private.proofs(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.requests'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.requests ADD CONSTRAINT "requests_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.requests'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE medical_payments_private.requests ADD CONSTRAINT "requests_payment_id_fkey" FOREIGN KEY (payment_id) REFERENCES medical_payments_private.payments(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.audit'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.audit ADD CONSTRAINT "audit_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.audit'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.audit ADD CONSTRAINT "audit_workflow_id_fkey" FOREIGN KEY (workflow_id) REFERENCES workflow_private.records(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.finger_schedules'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.finger_schedules ADD CONSTRAINT "finger_schedules_document_id_fkey" FOREIGN KEY (document_id) REFERENCES mofa_private.finger_uploads(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.finger_schedules'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.finger_schedules ADD CONSTRAINT "finger_schedules_document_id_job_id_fkey" FOREIGN KEY (document_id, job_id) REFERENCES takamol_private.documents(id, job_id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.finger_schedules'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.finger_schedules ADD CONSTRAINT "finger_schedules_job_id_fkey" FOREIGN KEY (job_id) REFERENCES takamol_private.jobs(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.finger_schedules'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.finger_schedules ADD CONSTRAINT "finger_schedules_uploaded_by_fkey" FOREIGN KEY (uploaded_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.finger_schedules'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.finger_schedules ADD CONSTRAINT "finger_schedules_workflow_id_fkey" FOREIGN KEY (workflow_id) REFERENCES workflow_private.records(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.finger_uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.finger_uploads ADD CONSTRAINT "finger_uploads_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.finger_uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.finger_uploads ADD CONSTRAINT "finger_uploads_job_id_fkey" FOREIGN KEY (job_id) REFERENCES takamol_private.jobs(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.finger_uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.finger_uploads ADD CONSTRAINT "finger_uploads_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.finger_uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.finger_uploads ADD CONSTRAINT "finger_uploads_workflow_id_fkey" FOREIGN KEY (workflow_id) REFERENCES workflow_private.records(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.passengers'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.passengers ADD CONSTRAINT "passengers_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.passengers'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.passengers ADD CONSTRAINT "passengers_workflow_id_fkey" FOREIGN KEY (workflow_id) REFERENCES workflow_private.records(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.requests'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.requests ADD CONSTRAINT "requests_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.requests'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE mofa_private.requests ADD CONSTRAINT "requests_workflow_id_fkey" FOREIGN KEY (workflow_id) REFERENCES workflow_private.records(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.documents ADD CONSTRAINT "documents_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.documents ADD CONSTRAINT "documents_group_id_fkey" FOREIGN KEY (group_id) REFERENCES okala_private.groups(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.documents ADD CONSTRAINT "documents_member_id_fkey" FOREIGN KEY (member_id) REFERENCES okala_private.members(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.documents ADD CONSTRAINT "documents_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.documents ADD CONSTRAINT "documents_processing_passport_id_fkey" FOREIGN KEY (processing_passport_id) REFERENCES processing_private.passports(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.documents ADD CONSTRAINT "documents_upload_id_fkey" FOREIGN KEY (upload_id) REFERENCES okala_private.uploads(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.groups'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.groups ADD CONSTRAINT "groups_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.history'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.history ADD CONSTRAINT "history_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.history'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.history ADD CONSTRAINT "history_group_id_fkey" FOREIGN KEY (group_id) REFERENCES okala_private.groups(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.history'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.history ADD CONSTRAINT "history_member_id_fkey" FOREIGN KEY (member_id) REFERENCES okala_private.members(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.issuances'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.issuances ADD CONSTRAINT "issuances_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.issuances'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.issuances ADD CONSTRAINT "issuances_document_id_fkey" FOREIGN KEY (document_id) REFERENCES okala_private.documents(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.issuances'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.issuances ADD CONSTRAINT "issuances_group_id_fkey" FOREIGN KEY (group_id) REFERENCES okala_private.groups(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.issuances'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.issuances ADD CONSTRAINT "issuances_member_id_fkey" FOREIGN KEY (member_id) REFERENCES okala_private.members(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.issuances'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.issuances ADD CONSTRAINT "issuances_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.issuances'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.issuances ADD CONSTRAINT "issuances_processing_passport_id_fkey" FOREIGN KEY (processing_passport_id) REFERENCES processing_private.passports(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.members'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.members ADD CONSTRAINT "members_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.members'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.members ADD CONSTRAINT "members_group_id_fkey" FOREIGN KEY (group_id) REFERENCES okala_private.groups(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.members'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.members ADD CONSTRAINT "members_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.members'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.members ADD CONSTRAINT "members_processing_passport_id_fkey" FOREIGN KEY (processing_passport_id) REFERENCES processing_private.passports(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.uploads ADD CONSTRAINT "uploads_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.uploads ADD CONSTRAINT "uploads_group_id_fkey" FOREIGN KEY (group_id) REFERENCES okala_private.groups(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.uploads ADD CONSTRAINT "uploads_member_id_fkey" FOREIGN KEY (member_id) REFERENCES okala_private.members(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.uploads ADD CONSTRAINT "uploads_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE okala_private.uploads ADD CONSTRAINT "uploads_processing_passport_id_fkey" FOREIGN KEY (processing_passport_id) REFERENCES processing_private.passports(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('paid_services_private.audit'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE paid_services_private.audit ADD CONSTRAINT "audit_actor_fkey" FOREIGN KEY (actor) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('paid_services_private.audit'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE paid_services_private.audit ADD CONSTRAINT "audit_request_id_fkey" FOREIGN KEY (request_id) REFERENCES paid_services_private.requests(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('paid_services_private.payments'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE paid_services_private.payments ADD CONSTRAINT "payments_request_id_fkey" FOREIGN KEY (request_id) REFERENCES paid_services_private.requests(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('paid_services_private.payments'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE paid_services_private.payments ADD CONSTRAINT "payments_verified_by_fkey" FOREIGN KEY (verified_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('paid_services_private.requests'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE paid_services_private.requests ADD CONSTRAINT "requests_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_current'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.ec_current ADD CONSTRAINT "ec_current_document_id_fkey" FOREIGN KEY (document_id) REFERENCES processing_private.ec_documents(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_current'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.ec_current ADD CONSTRAINT "ec_current_record_id_fkey" FOREIGN KEY (record_id) REFERENCES processing_private.manpower(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.ec_documents ADD CONSTRAINT "ec_documents_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.ec_documents ADD CONSTRAINT "ec_documents_processing_passport_id_fkey" FOREIGN KEY (processing_passport_id) REFERENCES processing_private.passports(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.ec_documents ADD CONSTRAINT "ec_documents_record_id_fkey" FOREIGN KEY (record_id) REFERENCES processing_private.manpower(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.ec_documents ADD CONSTRAINT "ec_documents_upload_id_fkey" FOREIGN KEY (upload_id) REFERENCES processing_private.ec_uploads(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.ec_uploads ADD CONSTRAINT "ec_uploads_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.ec_uploads ADD CONSTRAINT "ec_uploads_processing_passport_id_fkey" FOREIGN KEY (processing_passport_id) REFERENCES processing_private.passports(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.ec_uploads ADD CONSTRAINT "ec_uploads_record_id_fkey" FOREIGN KEY (record_id) REFERENCES processing_private.manpower(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.manpower'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.manpower ADD CONSTRAINT "manpower_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.manpower'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.manpower ADD CONSTRAINT "manpower_issuance_id_fkey" FOREIGN KEY (issuance_id) REFERENCES okala_private.issuances(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.manpower'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.manpower ADD CONSTRAINT "manpower_processing_passport_id_fkey" FOREIGN KEY (processing_passport_id) REFERENCES processing_private.passports(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.manpower_audit'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.manpower_audit ADD CONSTRAINT "manpower_audit_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.manpower_audit'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.manpower_audit ADD CONSTRAINT "manpower_audit_record_id_fkey" FOREIGN KEY (record_id) REFERENCES processing_private.manpower(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.passports'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE processing_private.passports ADD CONSTRAINT "passports_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('public.passport_reader_files'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE public.passport_reader_files ADD CONSTRAINT "passport_reader_files_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.accounts'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE receipt_accounts_private.accounts ADD CONSTRAINT "accounts_company_fkey" FOREIGN KEY (company) REFERENCES receipt_accounts_private.config(company);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.journal'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE receipt_accounts_private.journal ADD CONSTRAINT "journal_organization_id_account_id_fkey" FOREIGN KEY (organization_id, account_id) REFERENCES receipt_accounts_private.accounts(organization_id, id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.journal'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE receipt_accounts_private.journal ADD CONSTRAINT "journal_transfer_id_fkey" FOREIGN KEY (transfer_id) REFERENCES receipt_accounts_private.transfers(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.proofs'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE receipt_accounts_private.proofs ADD CONSTRAINT "proofs_transfer_id_fkey" FOREIGN KEY (transfer_id) REFERENCES receipt_accounts_private.transfers(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.receipt_posts'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE receipt_accounts_private.receipt_posts ADD CONSTRAINT "receipt_posts_organization_id_account_id_fkey" FOREIGN KEY (organization_id, account_id) REFERENCES receipt_accounts_private.accounts(organization_id, id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.transfers'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE receipt_accounts_private.transfers ADD CONSTRAINT "transfers_organization_id_from_account_id_fkey" FOREIGN KEY (organization_id, from_account_id) REFERENCES receipt_accounts_private.accounts(organization_id, id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.transfers'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE receipt_accounts_private.transfers ADD CONSTRAINT "transfers_organization_id_to_account_id_fkey" FOREIGN KEY (organization_id, to_account_id) REFERENCES receipt_accounts_private.accounts(organization_id, id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('takamol_private.attempts'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE takamol_private.attempts ADD CONSTRAINT "attempts_job_id_fkey" FOREIGN KEY (job_id) REFERENCES takamol_private.jobs(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('takamol_private.attempts'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE takamol_private.attempts ADD CONSTRAINT "attempts_result_by_fkey" FOREIGN KEY (result_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('takamol_private.attempts'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE takamol_private.attempts ADD CONSTRAINT "attempts_schedule_id_job_id_fkey" FOREIGN KEY (schedule_id, job_id) REFERENCES takamol_private.documents(id, job_id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('takamol_private.documents'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE takamol_private.documents ADD CONSTRAINT "documents_job_id_fkey" FOREIGN KEY (job_id) REFERENCES takamol_private.jobs(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('takamol_private.events'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE takamol_private.events ADD CONSTRAINT "events_actor_fkey" FOREIGN KEY (actor) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('takamol_private.events'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE takamol_private.events ADD CONSTRAINT "events_job_id_fkey" FOREIGN KEY (job_id) REFERENCES takamol_private.jobs(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('takamol_private.jobs'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE takamol_private.jobs ADD CONSTRAINT "jobs_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('takamol_private.uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE takamol_private.uploads ADD CONSTRAINT "uploads_actor_fkey" FOREIGN KEY (actor) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('takamol_private.uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE takamol_private.uploads ADD CONSTRAINT "uploads_document_id_fkey" FOREIGN KEY (document_id) REFERENCES takamol_private.documents(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('takamol_private.uploads'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE takamol_private.uploads ADD CONSTRAINT "uploads_job_id_fkey" FOREIGN KEY (job_id) REFERENCES takamol_private.jobs(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('workflow_private.audit'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE workflow_private.audit ADD CONSTRAINT "audit_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('workflow_private.audit'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE workflow_private.audit ADD CONSTRAINT "audit_record_id_fkey" FOREIGN KEY (record_id) REFERENCES workflow_private.records(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('workflow_private.records'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE workflow_private.records ADD CONSTRAINT "records_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('workflow_private.records'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE workflow_private.records ADD CONSTRAINT "records_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('workflow_private.records'::regclass,'pg_class') IS NULL THEN
  ALTER TABLE workflow_private.records ADD CONSTRAINT "records_payment_id_fkey" FOREIGN KEY (payment_id) REFERENCES medical_payments_private.payments(id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('manpower_private.ec_uploads'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX manpower_ec_upload_actor_created ON manpower_private.ec_uploads USING btree (actor_id, created_at);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_entry_private.registration_modes'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX medical_exemption_month_idx ON medical_entry_private.registration_modes USING btree (company, registered_month) WHERE (mode = 'already_completed'::text);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.audit'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX medical_audit_payment ON medical_payments_private.audit USING btree (payment_id, id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.payments'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX medical_payment_created_by ON medical_payments_private.payments USING btree (created_by);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.payments'::regclass,'pg_class') IS NULL THEN
  CREATE UNIQUE INDEX medical_payment_proof_unique ON medical_payments_private.payments USING btree (company, proof_sha256) WHERE (proof_sha256 IS NOT NULL);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.payments'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX medical_payment_queue ON medical_payments_private.payments USING btree (state, created_at DESC, id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.payments'::regclass,'pg_class') IS NULL THEN
  CREATE UNIQUE INDEX medical_payment_reference_unique ON medical_payments_private.payments USING btree (company, reference) WHERE (reference IS NOT NULL);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('medical_payments_private.proofs'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX medical_proofs_payment ON medical_payments_private.proofs USING btree (payment_id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('mofa_private.finger_uploads'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX finger_uploads_actor_created ON mofa_private.finger_uploads USING btree (actor_id, created_at);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.documents'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX okala_documents_group ON okala_private.documents USING btree (group_id, member_id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.documents'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX okala_documents_processing_passport ON okala_private.documents USING btree (processing_passport_id) WHERE (processing_passport_id IS NOT NULL);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.groups'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX okala_groups_country ON okala_private.groups USING btree (country, created_at, id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.history'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX okala_history_group_created ON okala_private.history USING btree (group_id, created_at DESC);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.issuances'::regclass,'pg_class') IS NULL THEN
  CREATE UNIQUE INDEX okala_issuances_passport_normalized ON okala_private.issuances USING btree (upper(btrim(passport_no)));
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.members'::regclass,'pg_class') IS NULL THEN
  CREATE UNIQUE INDEX okala_members_active_passport_id ON okala_private.members USING btree (company, passport_id) WHERE assignment_active;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.members'::regclass,'pg_class') IS NULL THEN
  CREATE UNIQUE INDEX okala_members_active_passport_no ON okala_private.members USING btree (company, passport_no) WHERE assignment_active;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.members'::regclass,'pg_class') IS NULL THEN
  CREATE UNIQUE INDEX okala_members_active_passport_normalized ON okala_private.members USING btree (company, upper(btrim(passport_no))) WHERE assignment_active;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.members'::regclass,'pg_class') IS NULL THEN
  CREATE UNIQUE INDEX okala_members_active_processing_passport ON okala_private.members USING btree (company, processing_passport_id) WHERE (assignment_active AND (processing_passport_id IS NOT NULL));
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.members'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX okala_members_group ON okala_private.members USING btree (group_id, id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.members'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX okala_members_processing_passport ON okala_private.members USING btree (processing_passport_id) WHERE (processing_passport_id IS NOT NULL);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.uploads'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX okala_uploads_actor_created ON okala_private.uploads USING btree (actor_id, created_at);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('okala_private.uploads'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX okala_uploads_processing_passport ON okala_private.uploads USING btree (processing_passport_id) WHERE (processing_passport_id IS NOT NULL);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('paid_services_private.requests'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX requests_company_recent ON paid_services_private.requests USING btree (company, created_at DESC);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('paid_services_private.requests'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX requests_creator_recent ON paid_services_private.requests USING btree (company, created_by, created_at DESC);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_documents'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX processing_ec_documents_record ON processing_private.ec_documents USING btree (record_id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_uploads'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX processing_ec_actor_created ON processing_private.ec_uploads USING btree (actor_id, created_at);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.ec_uploads'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX processing_ec_record ON processing_private.ec_uploads USING btree (record_id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.manpower'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX processing_manpower_country_created ON processing_private.manpower USING btree (company, country, created_at, id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('processing_private.manpower_audit'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX processing_manpower_audit_record ON processing_private.manpower_audit USING btree (record_id, id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('public.passport_reader_files'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX passport_reader_files_actor_created ON public.passport_reader_files USING btree (actor_id, created_at DESC);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('public.passport_reader_files'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX passport_reader_files_passport ON public.passport_reader_files USING btree (company, passport_id) WHERE (passport_id IS NOT NULL);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.accounts'::regclass,'pg_class') IS NULL THEN
  CREATE UNIQUE INDEX receipt_accounts_one_mother ON receipt_accounts_private.accounts USING btree (organization_id) WHERE is_mother;
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.accounts'::regclass,'pg_class') IS NULL THEN
  CREATE UNIQUE INDEX receipt_accounts_unique_number ON receipt_accounts_private.accounts USING btree (organization_id, lower(btrim(bank_name)), lower(btrim(account_number)));
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.journal'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX receipt_accounts_journal_balance ON receipt_accounts_private.journal USING btree (organization_id, account_id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.transfers'::regclass,'pg_class') IS NULL THEN
  CREATE INDEX receipt_accounts_transfer_queue ON receipt_accounts_private.transfers USING btree (organization_id, state, submitted_at DESC, id);
 END IF;
END $exec$;
DO $exec$ BEGIN
 IF obj_description('receipt_accounts_private.transfers'::regclass,'pg_class') IS NULL THEN
  CREATE UNIQUE INDEX receipt_accounts_transfer_reference ON receipt_accounts_private.transfers USING btree (organization_id, from_account_id, lower(btrim(reference)));
 END IF;
END $exec$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='medical_entry_private.registration_modes'::regclass AND tgname='medical_entry_mode_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER medical_entry_mode_immutable BEFORE DELETE OR UPDATE ON medical_entry_private.registration_modes FOR EACH ROW EXECUTE FUNCTION medical_entry_private.immutable_mode(); 
 ELSIF sig<>'ea3c9b301126b3416ed8b2a17f28bc53' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT medical_entry_private.registration_modes.medical_entry_mode_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='medical_payments_private.enrollments'::regclass AND tgname='medical_entry_no_exempt_enrollment' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER medical_entry_no_exempt_enrollment BEFORE INSERT OR UPDATE OF company, passport_id ON medical_payments_private.enrollments FOR EACH ROW EXECUTE FUNCTION medical_entry_private.reject_exempt_payment(); 
 ELSIF sig<>'de52ea27e31056825b9009d7d946c87c' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT medical_payments_private.enrollments.medical_entry_no_exempt_enrollment'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='medical_payments_private.payments'::regclass AND tgname='medical_entry_no_exempt_payment' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER medical_entry_no_exempt_payment BEFORE INSERT OR UPDATE OF company, passport_id ON medical_payments_private.payments FOR EACH ROW EXECUTE FUNCTION medical_entry_private.reject_exempt_payment(); 
 ELSIF sig<>'eed522cc5addb6eb1002e51c051ee184' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT medical_payments_private.payments.medical_entry_no_exempt_payment'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='receipt_accounts_private.journal'::regclass AND tgname='journal_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER journal_immutable BEFORE DELETE OR UPDATE ON receipt_accounts_private.journal FOR EACH ROW EXECUTE FUNCTION receipt_accounts_private.immutable(); 
 ELSIF sig<>'78b232680c3dda3164180869dffdeb73' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT receipt_accounts_private.journal.journal_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='receipt_accounts_private.receipt_posts'::regclass AND tgname='receipt_posts_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER receipt_posts_immutable BEFORE DELETE OR UPDATE ON receipt_accounts_private.receipt_posts FOR EACH ROW EXECUTE FUNCTION receipt_accounts_private.immutable(); 
 ELSIF sig<>'b00c3c197e8c26c3732e644afbc2ada9' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT receipt_accounts_private.receipt_posts.receipt_posts_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='receipt_accounts_private.requests'::regclass AND tgname='requests_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER requests_immutable BEFORE DELETE OR UPDATE ON receipt_accounts_private.requests FOR EACH ROW EXECUTE FUNCTION receipt_accounts_private.immutable(); 
 ELSIF sig<>'8dd90c8dc58542c16337e0ba849c72e8' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT receipt_accounts_private.requests.requests_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='receipt_accounts_private.audit'::regclass AND tgname='audit_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER audit_immutable BEFORE DELETE OR UPDATE ON receipt_accounts_private.audit FOR EACH ROW EXECUTE FUNCTION receipt_accounts_private.immutable(); 
 ELSIF sig<>'4b161bf2d5d189743bbcc871149fc10b' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT receipt_accounts_private.audit.audit_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='ayman_private.finance_adjustments'::regclass AND tgname='finance_adjustments_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER finance_adjustments_immutable BEFORE DELETE OR UPDATE ON ayman_private.finance_adjustments FOR EACH ROW EXECUTE FUNCTION ayman_private.finance_append_only(); 
 ELSIF sig<>'0f311663e4ae255fd697918e4598f23c' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT ayman_private.finance_adjustments.finance_adjustments_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='ayman_private.finance_bookings'::regclass AND tgname='finance_bookings_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER finance_bookings_immutable BEFORE DELETE OR UPDATE ON ayman_private.finance_bookings FOR EACH ROW EXECUTE FUNCTION ayman_private.finance_append_only(); 
 ELSIF sig<>'b3c2f739480e92c3e855825b129939ac' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT ayman_private.finance_bookings.finance_bookings_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='ayman_private.finance_costs'::regclass AND tgname='finance_costs_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER finance_costs_immutable BEFORE DELETE OR UPDATE ON ayman_private.finance_costs FOR EACH ROW EXECUTE FUNCTION ayman_private.finance_append_only(); 
 ELSIF sig<>'3f64a0ca747ce6fe026a16e313d05465' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT ayman_private.finance_costs.finance_costs_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='ayman_private.finance_events'::regclass AND tgname='finance_events_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER finance_events_immutable BEFORE DELETE OR UPDATE ON ayman_private.finance_events FOR EACH ROW EXECUTE FUNCTION ayman_private.finance_append_only(); 
 ELSIF sig<>'44ebd6bc3be1b67b846ecf202786e433' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT ayman_private.finance_events.finance_events_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='ayman_private.finance_office_closures'::regclass AND tgname='finance_office_closures_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER finance_office_closures_immutable BEFORE DELETE OR UPDATE ON ayman_private.finance_office_closures FOR EACH ROW EXECUTE FUNCTION ayman_private.finance_append_only(); 
 ELSIF sig<>'34b0121e9e2b932b9e999064bb2cc21a' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT ayman_private.finance_office_closures.finance_office_closures_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='ayman_private.finance_office_costs'::regclass AND tgname='finance_office_costs_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER finance_office_costs_immutable BEFORE DELETE OR UPDATE ON ayman_private.finance_office_costs FOR EACH ROW EXECUTE FUNCTION ayman_private.finance_append_only(); 
 ELSIF sig<>'0c00f28b9500248bd468f0a100db4482' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT ayman_private.finance_office_costs.finance_office_costs_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='ayman_private.finance_policy_versions'::regclass AND tgname='finance_policy_versions_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER finance_policy_versions_immutable BEFORE DELETE OR UPDATE ON ayman_private.finance_policy_versions FOR EACH ROW EXECUTE FUNCTION ayman_private.finance_append_only(); 
 ELSIF sig<>'c964564fa58be931edf02ed12d8dd588' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT ayman_private.finance_policy_versions.finance_policy_versions_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='ayman_private.finance_passports'::regclass AND tgname='finance_snapshot_immutable' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER finance_snapshot_immutable BEFORE UPDATE ON ayman_private.finance_passports FOR EACH ROW EXECUTE FUNCTION ayman_private.finance_snapshot_guard(); 
 ELSIF sig<>'50d5a18cd19e354142a068668629fe46' OR state<>'O' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT ayman_private.finance_passports.finance_snapshot_immutable'; END IF;
END $trigger$;
DO $trigger$ DECLARE sig text; state text; BEGIN
 SELECT md5(pg_get_triggerdef(oid,true)),tgenabled INTO sig,state FROM pg_trigger WHERE tgrelid='ayman_private.comment_jobs'::regclass AND tgname='retain_all_records' AND NOT tgisinternal;
 IF NOT FOUND THEN CREATE TRIGGER retain_all_records BEFORE DELETE OR TRUNCATE ON ayman_private.comment_jobs FOR EACH STATEMENT EXECUTE FUNCTION ayman_private.prevent_comment_deletion(); ALTER TABLE ayman_private.comment_jobs ENABLE ALWAYS TRIGGER retain_all_records;
 ELSIF sig<>'93783c396c8831d4b695c3df0221fcb6' OR state<>'A' THEN RAISE EXCEPTION 'TRIGGER_CONFLICT ayman_private.comment_jobs.retain_all_records'; END IF;
END $trigger$;
DO $close$ BEGIN
 IF has_table_privilege('anon','finance_workspace_private.ksa_parties','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','finance_workspace_private.ksa_parties','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','finance_workspace_private.ksa_parties','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: finance_workspace_private.ksa_parties'; END IF;
 IF obj_description('finance_workspace_private.ksa_parties'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE finance_workspace_private.ksa_parties IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('finance_workspace_private.ksa_parties'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','finance_workspace_private.requests','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','finance_workspace_private.requests','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','finance_workspace_private.requests','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: finance_workspace_private.requests'; END IF;
 IF obj_description('finance_workspace_private.requests'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE finance_workspace_private.requests IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('finance_workspace_private.requests'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','manpower_private.ec_current','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','manpower_private.ec_current','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','manpower_private.ec_current','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: manpower_private.ec_current'; END IF;
 IF obj_description('manpower_private.ec_current'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE manpower_private.ec_current IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('manpower_private.ec_current'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','manpower_private.ec_documents','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','manpower_private.ec_documents','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','manpower_private.ec_documents','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: manpower_private.ec_documents'; END IF;
 IF obj_description('manpower_private.ec_documents'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE manpower_private.ec_documents IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('manpower_private.ec_documents'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','manpower_private.ec_uploads','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','manpower_private.ec_uploads','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','manpower_private.ec_uploads','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: manpower_private.ec_uploads'; END IF;
 IF obj_description('manpower_private.ec_uploads'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE manpower_private.ec_uploads IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('manpower_private.ec_uploads'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','medical_entry_private.registration_context','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','medical_entry_private.registration_context','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','medical_entry_private.registration_context','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: medical_entry_private.registration_context'; END IF;
 IF obj_description('medical_entry_private.registration_context'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE medical_entry_private.registration_context IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('medical_entry_private.registration_context'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','medical_entry_private.registration_modes','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','medical_entry_private.registration_modes','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','medical_entry_private.registration_modes','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: medical_entry_private.registration_modes'; END IF;
 IF obj_description('medical_entry_private.registration_modes'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE medical_entry_private.registration_modes IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('medical_entry_private.registration_modes'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','medical_payments_private.audit','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','medical_payments_private.audit','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','medical_payments_private.audit','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: medical_payments_private.audit'; END IF;
 IF obj_description('medical_payments_private.audit'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE medical_payments_private.audit IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('medical_payments_private.audit'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','medical_payments_private.enrollments','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','medical_payments_private.enrollments','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','medical_payments_private.enrollments','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: medical_payments_private.enrollments'; END IF;
 IF obj_description('medical_payments_private.enrollments'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE medical_payments_private.enrollments IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('medical_payments_private.enrollments'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','medical_payments_private.payments','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','medical_payments_private.payments','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','medical_payments_private.payments','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: medical_payments_private.payments'; END IF;
 IF obj_description('medical_payments_private.payments'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE medical_payments_private.payments IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('medical_payments_private.payments'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','medical_payments_private.proofs','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','medical_payments_private.proofs','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','medical_payments_private.proofs','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: medical_payments_private.proofs'; END IF;
 IF obj_description('medical_payments_private.proofs'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE medical_payments_private.proofs IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('medical_payments_private.proofs'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','medical_payments_private.receipts','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','medical_payments_private.receipts','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','medical_payments_private.receipts','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: medical_payments_private.receipts'; END IF;
 IF obj_description('medical_payments_private.receipts'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE medical_payments_private.receipts IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('medical_payments_private.receipts'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','medical_payments_private.requests','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','medical_payments_private.requests','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','medical_payments_private.requests','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: medical_payments_private.requests'; END IF;
 IF obj_description('medical_payments_private.requests'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE medical_payments_private.requests IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('medical_payments_private.requests'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','mofa_private.audit','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','mofa_private.audit','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','mofa_private.audit','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: mofa_private.audit'; END IF;
 IF obj_description('mofa_private.audit'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE mofa_private.audit IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('mofa_private.audit'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','mofa_private.finger_schedules','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','mofa_private.finger_schedules','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','mofa_private.finger_schedules','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: mofa_private.finger_schedules'; END IF;
 IF obj_description('mofa_private.finger_schedules'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE mofa_private.finger_schedules IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('mofa_private.finger_schedules'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','mofa_private.finger_uploads','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','mofa_private.finger_uploads','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','mofa_private.finger_uploads','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: mofa_private.finger_uploads'; END IF;
 IF obj_description('mofa_private.finger_uploads'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE mofa_private.finger_uploads IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('mofa_private.finger_uploads'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','mofa_private.passengers','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','mofa_private.passengers','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','mofa_private.passengers','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: mofa_private.passengers'; END IF;
 IF obj_description('mofa_private.passengers'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE mofa_private.passengers IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('mofa_private.passengers'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','mofa_private.requests','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','mofa_private.requests','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','mofa_private.requests','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: mofa_private.requests'; END IF;
 IF obj_description('mofa_private.requests'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE mofa_private.requests IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('mofa_private.requests'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','okala_private.documents','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','okala_private.documents','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','okala_private.documents','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: okala_private.documents'; END IF;
 IF obj_description('okala_private.documents'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE okala_private.documents IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('okala_private.documents'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','okala_private.groups','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','okala_private.groups','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','okala_private.groups','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: okala_private.groups'; END IF;
 IF obj_description('okala_private.groups'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE okala_private.groups IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('okala_private.groups'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','okala_private.history','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','okala_private.history','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','okala_private.history','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: okala_private.history'; END IF;
 IF obj_description('okala_private.history'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE okala_private.history IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('okala_private.history'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','okala_private.issuances','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','okala_private.issuances','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','okala_private.issuances','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: okala_private.issuances'; END IF;
 IF obj_description('okala_private.issuances'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE okala_private.issuances IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('okala_private.issuances'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','okala_private.members','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','okala_private.members','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','okala_private.members','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: okala_private.members'; END IF;
 IF obj_description('okala_private.members'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE okala_private.members IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('okala_private.members'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','okala_private.uploads','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','okala_private.uploads','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','okala_private.uploads','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: okala_private.uploads'; END IF;
 IF obj_description('okala_private.uploads'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE okala_private.uploads IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('okala_private.uploads'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','paid_services_private.audit','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','paid_services_private.audit','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','paid_services_private.audit','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: paid_services_private.audit'; END IF;
 IF obj_description('paid_services_private.audit'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE paid_services_private.audit IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('paid_services_private.audit'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','paid_services_private.payments','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','paid_services_private.payments','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','paid_services_private.payments','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: paid_services_private.payments'; END IF;
 IF obj_description('paid_services_private.payments'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE paid_services_private.payments IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('paid_services_private.payments'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','paid_services_private.requests','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','paid_services_private.requests','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','paid_services_private.requests','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: paid_services_private.requests'; END IF;
 IF obj_description('paid_services_private.requests'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE paid_services_private.requests IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('paid_services_private.requests'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','processing_private.ec_current','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','processing_private.ec_current','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','processing_private.ec_current','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: processing_private.ec_current'; END IF;
 IF obj_description('processing_private.ec_current'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE processing_private.ec_current IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('processing_private.ec_current'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','processing_private.ec_documents','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','processing_private.ec_documents','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','processing_private.ec_documents','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: processing_private.ec_documents'; END IF;
 IF obj_description('processing_private.ec_documents'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE processing_private.ec_documents IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('processing_private.ec_documents'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','processing_private.ec_uploads','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','processing_private.ec_uploads','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','processing_private.ec_uploads','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: processing_private.ec_uploads'; END IF;
 IF obj_description('processing_private.ec_uploads'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE processing_private.ec_uploads IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('processing_private.ec_uploads'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','processing_private.manpower','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','processing_private.manpower','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','processing_private.manpower','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: processing_private.manpower'; END IF;
 IF obj_description('processing_private.manpower'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE processing_private.manpower IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('processing_private.manpower'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','processing_private.manpower_audit','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','processing_private.manpower_audit','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','processing_private.manpower_audit','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: processing_private.manpower_audit'; END IF;
 IF obj_description('processing_private.manpower_audit'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE processing_private.manpower_audit IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('processing_private.manpower_audit'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','processing_private.passports','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','processing_private.passports','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','processing_private.passports','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: processing_private.passports'; END IF;
 IF obj_description('processing_private.passports'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE processing_private.passports IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('processing_private.passports'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','public.passport_reader_files','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','public.passport_reader_files','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','public.passport_reader_files','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: public.passport_reader_files'; END IF;
 IF obj_description('public.passport_reader_files'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE public.passport_reader_files IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('public.passport_reader_files'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','receipt_accounts_private.accounts','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','receipt_accounts_private.accounts','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','receipt_accounts_private.accounts','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: receipt_accounts_private.accounts'; END IF;
 IF obj_description('receipt_accounts_private.accounts'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE receipt_accounts_private.accounts IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('receipt_accounts_private.accounts'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','receipt_accounts_private.audit','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','receipt_accounts_private.audit','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','receipt_accounts_private.audit','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: receipt_accounts_private.audit'; END IF;
 IF obj_description('receipt_accounts_private.audit'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE receipt_accounts_private.audit IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('receipt_accounts_private.audit'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','receipt_accounts_private.config','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','receipt_accounts_private.config','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','receipt_accounts_private.config','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: receipt_accounts_private.config'; END IF;
 IF obj_description('receipt_accounts_private.config'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE receipt_accounts_private.config IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('receipt_accounts_private.config'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','receipt_accounts_private.journal','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','receipt_accounts_private.journal','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','receipt_accounts_private.journal','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: receipt_accounts_private.journal'; END IF;
 IF obj_description('receipt_accounts_private.journal'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE receipt_accounts_private.journal IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('receipt_accounts_private.journal'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','receipt_accounts_private.proofs','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','receipt_accounts_private.proofs','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','receipt_accounts_private.proofs','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: receipt_accounts_private.proofs'; END IF;
 IF obj_description('receipt_accounts_private.proofs'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE receipt_accounts_private.proofs IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('receipt_accounts_private.proofs'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','receipt_accounts_private.receipt_posts','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','receipt_accounts_private.receipt_posts','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','receipt_accounts_private.receipt_posts','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: receipt_accounts_private.receipt_posts'; END IF;
 IF obj_description('receipt_accounts_private.receipt_posts'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE receipt_accounts_private.receipt_posts IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('receipt_accounts_private.receipt_posts'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','receipt_accounts_private.requests','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','receipt_accounts_private.requests','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','receipt_accounts_private.requests','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: receipt_accounts_private.requests'; END IF;
 IF obj_description('receipt_accounts_private.requests'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE receipt_accounts_private.requests IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('receipt_accounts_private.requests'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','receipt_accounts_private.transfers','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','receipt_accounts_private.transfers','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','receipt_accounts_private.transfers','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: receipt_accounts_private.transfers'; END IF;
 IF obj_description('receipt_accounts_private.transfers'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE receipt_accounts_private.transfers IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('receipt_accounts_private.transfers'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','takamol_private.attempts','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','takamol_private.attempts','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','takamol_private.attempts','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: takamol_private.attempts'; END IF;
 IF obj_description('takamol_private.attempts'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE takamol_private.attempts IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('takamol_private.attempts'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','takamol_private.documents','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','takamol_private.documents','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','takamol_private.documents','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: takamol_private.documents'; END IF;
 IF obj_description('takamol_private.documents'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE takamol_private.documents IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('takamol_private.documents'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','takamol_private.events','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','takamol_private.events','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','takamol_private.events','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: takamol_private.events'; END IF;
 IF obj_description('takamol_private.events'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE takamol_private.events IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('takamol_private.events'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','takamol_private.jobs','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','takamol_private.jobs','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','takamol_private.jobs','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: takamol_private.jobs'; END IF;
 IF obj_description('takamol_private.jobs'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE takamol_private.jobs IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('takamol_private.jobs'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','takamol_private.uploads','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','takamol_private.uploads','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','takamol_private.uploads','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: takamol_private.uploads'; END IF;
 IF obj_description('takamol_private.uploads'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE takamol_private.uploads IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('takamol_private.uploads'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','workflow_private.audit','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','workflow_private.audit','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','workflow_private.audit','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: workflow_private.audit'; END IF;
 IF obj_description('workflow_private.audit'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE workflow_private.audit IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('workflow_private.audit'::regclass));
 END IF;
END $close$;
DO $close$ BEGIN
 IF has_table_privilege('anon','workflow_private.records','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','workflow_private.records','SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','workflow_private.records','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'UNEXPECTED_MODULE_GRANT: workflow_private.records'; END IF;
 IF obj_description('workflow_private.records'::regclass,'pg_class') IS NULL THEN
  EXECUTE format('COMMENT ON TABLE workflow_private.records IS %L','probashlink:module-20261119:50752e8a176a5b4667e30ab8:'||pg_temp.probash_module_shape_20261119('workflow_private.records'::regclass));
 END IF;
END $close$;
DROP FUNCTION pg_temp.probash_module_shape_20261119(regclass);
COMMIT;

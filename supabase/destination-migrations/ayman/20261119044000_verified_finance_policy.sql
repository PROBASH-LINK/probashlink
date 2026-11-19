-- Provide the protected, company-owned source reference in the same transaction with set_config.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL timezone='UTC';
DO $policy$
DECLARE source jsonb:=nullif(current_setting('probashlink.finance_policy_import',true),'')::jsonb;
 existing jsonb; p ayman_private.finance_policy_versions; s ayman_private.finance_settings;
BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux') THEN RAISE EXCEPTION 'FINANCE_PROJECT_MISMATCH'; END IF;
 LOCK TABLE ayman_private.finance_policy_versions,ayman_private.finance_settings IN SHARE ROW EXCLUSIVE MODE;
 SELECT jsonb_build_object('settings',(SELECT to_jsonb(f) FROM ayman_private.finance_settings f WHERE singleton),
   'policy',(SELECT to_jsonb(v) FROM ayman_private.finance_policy_versions v WHERE v.version=(SELECT policy_version FROM ayman_private.finance_settings WHERE singleton)),
   'effective',(SELECT id FROM ayman_private.finance_current_policy())) INTO existing;
 IF encode(sha256(convert_to(existing::text,'UTF8')),'hex')='91323986fe1a5248de9e9e49bc00484a24de87661f9b63b011c7a3cd87258d9a' AND
   (SELECT count(*) FROM ayman_private.finance_policy_versions)=1 AND (SELECT count(*) FROM ayman_private.finance_settings)=1 THEN RETURN; END IF;
 IF source IS NULL OR encode(sha256(convert_to(source::text,'UTF8')),'hex')<>'91323986fe1a5248de9e9e49bc00484a24de87661f9b63b011c7a3cd87258d9a' OR
 EXISTS(SELECT FROM ayman_private.finance_policy_versions) OR EXISTS(SELECT FROM ayman_private.finance_settings)
 THEN RAISE EXCEPTION 'FINANCE_SOURCE_OR_DESTINATION_CHANGED'; END IF;
 IF EXISTS(SELECT FROM pg_trigger WHERE NOT tgisinternal AND tgenabled<>'D' AND (tgtype::int & 4)<>0 AND tgrelid IN
 ('ayman_private.finance_policy_versions'::regclass,'ayman_private.finance_settings'::regclass)) THEN RAISE EXCEPTION 'FINANCE_POLICY_TRIGGER_REVIEW'; END IF;
 p:=jsonb_populate_record(NULL::ayman_private.finance_policy_versions,source->'policy');
 s:=jsonb_populate_record(NULL::ayman_private.finance_settings,source->'settings');
 IF p.id IS NULL OR p.id IS DISTINCT FROM (source->>'effective')::uuid OR s.policy_version IS DISTINCT FROM p.version OR s.singleton IS NOT TRUE
 OR (p.created_by IS NOT NULL AND NOT EXISTS(SELECT FROM company_binding_private.finance_staff WHERE subject=p.created_by))
 THEN RAISE EXCEPTION 'FINANCE_POLICY_REFERENCES_DIFFER'; END IF;
 INSERT INTO ayman_private.finance_policy_versions SELECT p.*;
 INSERT INTO ayman_private.finance_settings SELECT s.*;
 SELECT jsonb_build_object('settings',(SELECT to_jsonb(f) FROM ayman_private.finance_settings f WHERE singleton),
   'policy',(SELECT to_jsonb(v) FROM ayman_private.finance_policy_versions v WHERE v.id=p.id),
   'effective',(SELECT id FROM ayman_private.finance_current_policy())) INTO existing;
 IF existing IS DISTINCT FROM source THEN RAISE EXCEPTION 'FINANCE_POLICY_READBACK_FAILED'; END IF;
END $policy$;
COMMIT;

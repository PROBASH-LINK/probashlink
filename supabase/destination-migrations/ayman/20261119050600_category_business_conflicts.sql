-- These are final business conflicts. Reserve 40001 for genuine serialization retries.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $migration$
DECLARE target regprocedure:=to_regprocedure('public.company_primary_category_save(uuid,uuid,uuid,text,jsonb)'); definition text; fingerprint text;
BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux') THEN RAISE EXCEPTION 'PROJECT_MISMATCH'; END IF;
 SELECT pg_get_functiondef(oid),md5(prosrc) INTO definition,fingerprint FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole
 AND proacl::text='{postgres=X/postgres,service_role=X/postgres}';
 IF fingerprint='323ee32a6e197872828675668ab6d657' THEN RETURN; END IF;
 IF fingerprint IS DISTINCT FROM 'b3b52fa3d86446eb5d749c3e15693b76' THEN RAISE EXCEPTION 'CATEGORY_EDITOR_DRIFT'; END IF;
 EXECUTE replace(definition,'using errcode=''40001''','using errcode=''PT409''');
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=target) IS DISTINCT FROM '323ee32a6e197872828675668ab6d657' THEN RAISE EXCEPTION 'CATEGORY_EDITOR_POSTFLIGHT'; END IF;
END $migration$;
COMMIT;

-- These are final business conflicts. Reserve 40001 for genuine serialization retries.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $migration$
DECLARE target regprocedure:=to_regprocedure('public.company_primary_category_save(uuid,uuid,uuid,text,jsonb)'); definition text; fingerprint text;
BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') THEN RAISE EXCEPTION 'PROJECT_MISMATCH'; END IF;
 SELECT pg_get_functiondef(oid),md5(prosrc) INTO definition,fingerprint FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole
 AND proacl::text='{postgres=X/postgres,service_role=X/postgres}';
 IF fingerprint='0c45536b4cce48abc3e5cce21b72bb66' THEN RETURN; END IF;
 IF fingerprint IS DISTINCT FROM 'a284dbce41e5b8f60e1e9035f66e19ba' THEN RAISE EXCEPTION 'CATEGORY_EDITOR_DRIFT'; END IF;
 EXECUTE replace(definition,'using errcode=''40001''','using errcode=''PT409''');
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=target) IS DISTINCT FROM '0c45536b4cce48abc3e5cce21b72bb66' THEN RAISE EXCEPTION 'CATEGORY_EDITOR_POSTFLIGHT'; END IF;
END $migration$;
COMMIT;

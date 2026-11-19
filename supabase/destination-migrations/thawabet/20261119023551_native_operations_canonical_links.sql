-- Recognize the exact historical HTTPS origin of an already verified same-record Reader reference.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $install$ DECLARE target regprocedure; definition text; BEGIN
  IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz') THEN RAISE EXCEPTION 'WRONG_DESTINATION_PROJECT'; END IF;
  SELECT to_regprocedure('public.app_operations_passport_page(text,text,integer,text,text,text,bigint)') INTO target;
  IF target IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole AND proacl::text='{postgres=X/postgres}')
  THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_AUTHORIZATION_CHANGED'; END IF;
  IF md5(pg_get_functiondef(target))='e9837b9f550a3ec74cc8777cb6dffe5c' THEN
    definition:=replace(pg_get_functiondef(target),$old$AND (record->>'passport_scan')=($old$,$new$AND (CASE WHEN starts_with(record->>'passport_scan','https://probashlink.com/') THEN substr(record->>'passport_scan',length('https://probashlink.com')+1) ELSE record->>'passport_scan' END)=($new$);
    IF md5(definition)<>'6ea46b8d33b0e6d58c21f7da6311162e' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_PRECONDITION'; END IF;
    EXECUTE definition;
  END IF;
  IF md5(pg_get_functiondef(target))<>'6ea46b8d33b0e6d58c21f7da6311162e' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_DEFINITION_CHANGED'; END IF;
  SELECT to_regprocedure('public.app_operations_passport_attach(text,bigint,uuid,text)') INTO target;
  IF target IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole AND proacl::text='{postgres=X/postgres}')
  THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_AUTHORIZATION_CHANGED'; END IF;
  IF md5(pg_get_functiondef(target))='542df229fd8b4b7a0d72d7468820a5f0' THEN
    definition:=replace(pg_get_functiondef(target),$old$IF previous->>'passport_scan' IS DISTINCT FROM document_path THEN$old$,$new$IF previous->>'passport_scan' IS DISTINCT FROM document_path AND previous->>'passport_scan' IS DISTINCT FROM ('https://probashlink.com'||document_path) THEN$new$);
    IF md5(definition)<>'805968c23a1dd747deb1209e96dd569a' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_PRECONDITION'; END IF;
    EXECUTE definition;
  END IF;
  IF md5(pg_get_functiondef(target))<>'805968c23a1dd747deb1209e96dd569a' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_DEFINITION_CHANGED'; END IF;
END $install$;
COMMIT;

-- Recognize the exact historical HTTPS origin of an already verified same-record Reader reference.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $install$ DECLARE target regprocedure; definition text; BEGIN
  IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux') THEN RAISE EXCEPTION 'WRONG_DESTINATION_PROJECT'; END IF;
  SELECT to_regprocedure('public.app_operations_passport_page(text,text,integer,text,text,text,bigint)') INTO target;
  IF target IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole AND proacl::text='{postgres=X/postgres}')
  THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_AUTHORIZATION_CHANGED'; END IF;
  IF md5(pg_get_functiondef(target))='5a81a51e936dcfc988e9730447733d45' THEN
    definition:=replace(pg_get_functiondef(target),$old$AND (record->>'passport_scan')=($old$,$new$AND (CASE WHEN starts_with(record->>'passport_scan','https://probashlink.com/') THEN substr(record->>'passport_scan',length('https://probashlink.com')+1) ELSE record->>'passport_scan' END)=($new$);
    IF md5(definition)<>'0c61914e1f8acaab0316c9cfca23b48d' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_PRECONDITION'; END IF;
    EXECUTE definition;
  END IF;
  IF md5(pg_get_functiondef(target))<>'0c61914e1f8acaab0316c9cfca23b48d' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_DEFINITION_CHANGED'; END IF;
  SELECT to_regprocedure('public.app_operations_passport_attach(text,bigint,uuid,text)') INTO target;
  IF target IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole AND proacl::text='{postgres=X/postgres}')
  THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_AUTHORIZATION_CHANGED'; END IF;
  IF md5(pg_get_functiondef(target))='45cc73fedc449eda209cf32f6c9f6775' THEN
    definition:=replace(pg_get_functiondef(target),$old$IF previous->>'passport_scan' IS DISTINCT FROM document_path THEN$old$,$new$IF previous->>'passport_scan' IS DISTINCT FROM document_path AND previous->>'passport_scan' IS DISTINCT FROM ('https://probashlink.com'||document_path) THEN$new$);
    IF md5(definition)<>'19d9a1961b6dac77aade3430d81d8ef6' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_PRECONDITION'; END IF;
    EXECUTE definition;
  END IF;
  IF md5(pg_get_functiondef(target))<>'19d9a1961b6dac77aade3430d81d8ef6' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_DEFINITION_CHANGED'; END IF;
END $install$;
COMMIT;

-- Recognize the exact historical HTTPS origin of an already verified same-record Reader reference.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $install$ DECLARE target regprocedure; definition text; BEGIN
  IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='srp' AND project_ref='ubeopzisaiymwguqchvm') THEN RAISE EXCEPTION 'WRONG_DESTINATION_PROJECT'; END IF;
  SELECT to_regprocedure('public.app_operations_passport_page(text,text,integer,text,text,text,bigint)') INTO target;
  IF target IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole AND proacl::text='{postgres=X/postgres}')
  THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_AUTHORIZATION_CHANGED'; END IF;
  IF md5(pg_get_functiondef(target))='0a7fb45153e88017a9698b0e8db846b6' THEN
    definition:=replace(pg_get_functiondef(target),$old$AND (record->>'passport_scan')=($old$,$new$AND (CASE WHEN starts_with(record->>'passport_scan','https://probashlink.com/') THEN substr(record->>'passport_scan',length('https://probashlink.com')+1) ELSE record->>'passport_scan' END)=($new$);
    IF md5(definition)<>'1dd58eca0a033e53e5301df1f3ad41c0' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_PRECONDITION'; END IF;
    EXECUTE definition;
  END IF;
  IF md5(pg_get_functiondef(target))<>'1dd58eca0a033e53e5301df1f3ad41c0' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_DEFINITION_CHANGED'; END IF;
  SELECT to_regprocedure('public.app_operations_passport_attach(text,bigint,uuid,text)') INTO target;
  IF target IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole AND proacl::text='{postgres=X/postgres}')
  THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_AUTHORIZATION_CHANGED'; END IF;
  IF md5(pg_get_functiondef(target))='1a572a595fb959890ec3d004040e3b38' THEN
    definition:=replace(pg_get_functiondef(target),$old$IF previous->>'passport_scan' IS DISTINCT FROM document_path THEN$old$,$new$IF previous->>'passport_scan' IS DISTINCT FROM document_path AND previous->>'passport_scan' IS DISTINCT FROM ('https://probashlink.com'||document_path) THEN$new$);
    IF md5(definition)<>'1489f6fc36df4e77ca1469acf74b9d12' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_PRECONDITION'; END IF;
    EXECUTE definition;
  END IF;
  IF md5(pg_get_functiondef(target))<>'1489f6fc36df4e77ca1469acf74b9d12' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_DEFINITION_CHANGED'; END IF;
END $install$;
COMMIT;

-- Recognize the exact historical HTTPS origin of an already verified same-record Reader reference.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $install$ DECLARE target regprocedure; definition text; BEGIN
  IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') THEN RAISE EXCEPTION 'WRONG_DESTINATION_PROJECT'; END IF;
  SELECT to_regprocedure('public.app_operations_passport_page(text,text,integer,text,text,text,bigint)') INTO target;
  IF target IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole AND proacl::text='{postgres=X/postgres}')
  THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_AUTHORIZATION_CHANGED'; END IF;
  IF md5(pg_get_functiondef(target))='bfcc3a6b7d97940a1a568f50c9b694cb' THEN
    definition:=replace(pg_get_functiondef(target),$old$AND (record->>'passport_scan')=($old$,$new$AND (CASE WHEN starts_with(record->>'passport_scan','https://probashlink.com/') THEN substr(record->>'passport_scan',length('https://probashlink.com')+1) ELSE record->>'passport_scan' END)=($new$);
    IF md5(definition)<>'484ff85fff5ef590e06d3fc9670e2d58' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_PRECONDITION'; END IF;
    EXECUTE definition;
  END IF;
  IF md5(pg_get_functiondef(target))<>'484ff85fff5ef590e06d3fc9670e2d58' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_DEFINITION_CHANGED'; END IF;
  SELECT to_regprocedure('public.app_operations_passport_attach(text,bigint,uuid,text)') INTO target;
  IF target IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=target AND proowner='postgres'::regrole AND proacl::text='{postgres=X/postgres}')
  THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_AUTHORIZATION_CHANGED'; END IF;
  IF md5(pg_get_functiondef(target))='ee79567c563f4adf43132373c15c39bb' THEN
    definition:=replace(pg_get_functiondef(target),$old$IF previous->>'passport_scan' IS DISTINCT FROM document_path THEN$old$,$new$IF previous->>'passport_scan' IS DISTINCT FROM document_path AND previous->>'passport_scan' IS DISTINCT FROM ('https://probashlink.com'||document_path) THEN$new$);
    IF md5(definition)<>'775d228b974dd6c6bbbf9693e9dfeff3' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_PRECONDITION'; END IF;
    EXECUTE definition;
  END IF;
  IF md5(pg_get_functiondef(target))<>'775d228b974dd6c6bbbf9693e9dfeff3' THEN RAISE EXCEPTION 'OPERATIONS_CANONICAL_LINK_DEFINITION_CHANGED'; END IF;
END $install$;
COMMIT;

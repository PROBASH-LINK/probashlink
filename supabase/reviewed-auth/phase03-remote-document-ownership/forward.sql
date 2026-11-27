BEGIN TRANSACTION ISOLATION LEVEL SERIALIZABLE;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DO $precondition$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid='legacy_documents_private.binding_allowed(legacy_documents_private.bindings)'::regprocedure
   AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
   AND encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')='cf45c3d390f9f2118fe8168750389feb66c8fcbc5e0485b9d80ed8396ff9a735')
 OR NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid='public.app_legacy_document_access(text,text)'::regprocedure
   AND encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')='4bab44e345d1aa02a26f67800f17a59e29eb05219ad533a905e9b9469e3b8af1')
 OR NOT EXISTS(SELECT FROM pg_class c JOIN pg_constraint k ON k.conrelid=c.oid
   WHERE c.oid='public.app_record_ownership'::regclass AND c.relowner='postgres'::regrole AND c.relrowsecurity
   AND k.contype='p' AND k.convalidated AND pg_get_constraintdef(k.oid)='PRIMARY KEY (table_name, record_id)') THEN
  RAISE EXCEPTION 'remote document ownership contract differs from review';
 END IF;
END $precondition$;
CREATE OR REPLACE FUNCTION legacy_documents_private.binding_allowed(b legacy_documents_private.bindings)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a jsonb;
BEGIN
 IF NOT coalesce(legacy_documents_private.record_allowed(b.company,b.record_type,b.record_id,false),false) THEN RETURN false;END IF;
 IF b.bucket='remote_docs' THEN
  IF b.company IS DISTINCT FROM 'alislah' OR b.record_type IS DISTINCT FROM 'remote-staff' THEN RETURN false;END IF;
  a:=public.app_paid_service_context(b.company);
  IF a->>'role' IS DISTINCT FROM 'Admin' THEN RETURN false;END IF;
  RETURN EXISTS(SELECT FROM public.app_record_ownership ow
   WHERE ow.table_name='remote_staff_list' AND ow.record_id=b.record_id::text
   AND ow.verified_at IS NOT NULL AND ow.organization_id::text=a->>'organization_id');
 END IF;
 -- A receipt staged against a passport must not widen receipt read permission
 -- to everyone who can view that passport.
 IF b.bucket='receipts' THEN a:=public.app_paid_service_context(b.company);RETURN a->>'role' IN ('Admin','HR');END IF;
 RETURN true;
END $function$;
DO $precondition$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid='legacy_documents_private.binding_allowed(legacy_documents_private.bindings)'::regprocedure
   AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}'
   AND encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')='ad468e0053520c647ce4dd2450c2b26643b6905b6e597e6e8a5f058f8af7a504')
 OR NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid='public.app_legacy_document_access(text,text)'::regprocedure
   AND encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')='4bab44e345d1aa02a26f67800f17a59e29eb05219ad533a905e9b9469e3b8af1')
 OR NOT EXISTS(SELECT FROM pg_class c JOIN pg_constraint k ON k.conrelid=c.oid
   WHERE c.oid='public.app_record_ownership'::regclass AND c.relowner='postgres'::regrole AND c.relrowsecurity
   AND k.contype='p' AND k.convalidated AND pg_get_constraintdef(k.oid)='PRIMARY KEY (table_name, record_id)') THEN
  RAISE EXCEPTION 'remote document ownership contract differs from review';
 END IF;
END $precondition$;
COMMIT;

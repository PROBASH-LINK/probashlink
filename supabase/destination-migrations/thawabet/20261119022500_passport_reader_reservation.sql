-- Closed preparation. Runtime EXECUTE requires independently verified native identity and revocation.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $target$ BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz')
 THEN RAISE EXCEPTION 'WRONG_DESTINATION_PROJECT'; END IF;
END $target$;
CREATE TABLE company_binding_private.reader_upload_request (
 subject uuid NOT NULL REFERENCES auth.users(id),
 request_id uuid NOT NULL,
 file_id uuid NOT NULL UNIQUE REFERENCES public.passport_reader_files(id),
 PRIMARY KEY (subject,request_id)
);
ALTER TABLE company_binding_private.reader_upload_request ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON company_binding_private.reader_upload_request FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.app_passport_reader_reserve(p_company text,p_kind text,p_mime text,p_size integer,p_name text,p_request_id uuid,p_sha256 text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $reserve$
DECLARE
 subject_id uuid:=auth.uid();
 binding jsonb;
 actor jsonb;
 ticket jsonb;
 existing public.passport_reader_files%ROWTYPE;
BEGIN
 IF subject_id IS NULL OR p_company IS DISTINCT FROM 'thawabet' OR NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz') THEN
  RAISE EXCEPTION 'PASSPORT_READER_ACCESS_DENIED' USING ERRCODE='42501';
 END IF;
 binding:=public.company_business_binding(p_company);
 IF binding IS NULL OR binding->>'subject' IS DISTINCT FROM subject_id::text OR binding->>'company' IS DISTINCT FROM p_company
    OR binding->>'project_ref' IS DISTINCT FROM 'yuiwevtkskpnadgxshoz' THEN RAISE EXCEPTION 'PASSPORT_READER_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 -- This native RPC enforces active actor, company-specific register role, and onboarding.
 actor:=app_private.passport_reader_can_register(p_company);
 IF actor->>'company' IS DISTINCT FROM p_company OR coalesce(actor->>'role','') NOT IN ('Admin','HR','Operations')
    OR (p_company='thawabet' AND actor->>'role'<>'Operations') THEN
  RAISE EXCEPTION 'PASSPORT_READER_ACCESS_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_sha256 IS NULL OR p_sha256 !~ '^[a-f0-9]{64}$' OR p_request_id IS NULL THEN
  RAISE EXCEPTION 'INVALID_PASSPORT' USING ERRCODE='22023';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(subject_id::text||':'||p_request_id::text,0));
 SELECT f.* INTO existing FROM company_binding_private.reader_upload_request r
 JOIN public.passport_reader_files f ON f.id=r.file_id WHERE r.subject=subject_id AND r.request_id=p_request_id;
 IF FOUND THEN
  IF existing.actor_id IS DISTINCT FROM subject_id OR existing.company IS DISTINCT FROM p_company OR existing.kind IS DISTINCT FROM p_kind
    OR existing.mime_type IS DISTINCT FROM p_mime OR existing.file_name IS DISTINCT FROM p_name OR existing.byte_size IS DISTINCT FROM p_size
    OR existing.sha256 IS DISTINCT FROM p_sha256 THEN RAISE EXCEPTION 'REQUEST_CONFLICT' USING ERRCODE='PT409'; END IF;
  IF existing.passport_id IS NOT NULL OR existing.expires_at<=now() THEN RAISE EXCEPTION 'PASSPORT_FILE_EXPIRED' USING ERRCODE='PT409'; END IF;
  RETURN jsonb_build_object('company',existing.company,'id',existing.id,'path',existing.path);
 END IF;
 ticket:=public.app_passport_reader_upload(p_company,p_kind,p_mime,p_size,p_name);
 UPDATE public.passport_reader_files SET sha256=p_sha256 WHERE id=(ticket->>'id')::uuid AND company=p_company AND actor_id=subject_id
   AND passport_id IS NULL AND sha256 IS NULL AND path=ticket->>'path' AND path=p_company||'/'||subject_id::text||'/'||id::text RETURNING * INTO STRICT existing;
 INSERT INTO company_binding_private.reader_upload_request(subject,request_id,file_id) VALUES(subject_id,p_request_id,existing.id);
 RETURN ticket;
END $reserve$;
REVOKE ALL ON FUNCTION public.app_passport_reader_reserve(text,text,text,integer,text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;

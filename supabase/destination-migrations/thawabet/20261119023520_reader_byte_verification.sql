-- Server-only verification following a fresh authorized file read and actual private-byte validation.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $project$ BEGIN
 IF NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz')
 OR to_regclass('company_binding_private.reader_upload_request') IS NULL THEN RAISE EXCEPTION 'WRONG_DESTINATION_PROJECT'; END IF;
END $project$;
CREATE FUNCTION public.company_reader_verify_bytes(p_company text,p_actor uuid,p_file uuid,p_path text,p_mime text,p_size integer,p_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $verify$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR p_company IS DISTINCT FROM 'thawabet'
 OR NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz')
 THEN RAISE EXCEPTION 'PASSPORT_READER_SERVICE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_actor IS NULL OR p_file IS NULL OR p_hash IS NULL OR p_hash !~ '^[a-f0-9]{64}$' OR
    p_path IS DISTINCT FROM p_company||'/'||p_actor::text||'/'||p_file::text THEN RETURN false; END IF;
 UPDATE public.passport_reader_files f SET verified_at=coalesce(f.verified_at,now())
 FROM company_binding_private.reader_upload_request r
 WHERE r.file_id=p_file AND r.subject=p_actor AND f.id=r.file_id AND f.actor_id=p_actor
 AND f.company=p_company AND f.path=p_path AND f.mime_type=p_mime AND f.byte_size=p_size
 AND f.sha256=p_hash AND f.passport_id IS NULL AND f.expires_at>now();
 RETURN FOUND;
END $verify$;
REVOKE ALL ON FUNCTION public.company_reader_verify_bytes(text,uuid,uuid,text,text,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.company_reader_verify_bytes(text,uuid,uuid,text,text,integer,text) TO service_role;
COMMIT;

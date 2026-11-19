BEGIN;

-- Links new agency upload requests to the existing Central reader drafts.
-- Older registered files and drafts keep their existing identities.
CREATE SCHEMA central_passport_reader_private;
REVOKE ALL ON SCHEMA central_passport_reader_private FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA central_passport_reader_private TO service_role;

CREATE TABLE central_passport_reader_private.upload_requests (
  actor_id uuid NOT NULL REFERENCES auth.users(id),
  request_id uuid NOT NULL,
  file_id uuid NOT NULL UNIQUE REFERENCES public.passport_reader_files(id) ON DELETE CASCADE,
  expected_sha256 text NOT NULL CHECK (expected_sha256 ~ '^[a-f0-9]{64}$'),
  PRIMARY KEY (actor_id, request_id)
);
ALTER TABLE central_passport_reader_private.upload_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON central_passport_reader_private.upload_requests FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.probashlink_passport_reader_reserve(
  p_company text, p_kind text, p_mime text, p_size integer, p_name text, p_request_id uuid, p_sha256 text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  subject uuid := auth.uid();
  actor jsonb;
  reservation central_passport_reader_private.upload_requests%ROWTYPE;
  file public.passport_reader_files%ROWTYPE;
  ticket jsonb;
BEGIN
  IF subject IS NULL OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'
     OR p_company IS NULL OR p_company NOT IN ('thawabet','srp','mahmuda','ayman') THEN
    RAISE EXCEPTION 'PASSPORT_READER_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  actor := app_private.passport_reader_can_register(p_company);
  IF actor->>'company' IS DISTINCT FROM p_company OR coalesce(actor->>'role','') NOT IN ('Admin','HR','Operations')
     OR (p_company='thawabet' AND actor->>'role'<>'Operations') THEN
    RAISE EXCEPTION 'PASSPORT_READER_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  IF p_request_id IS NULL OR p_sha256 IS NULL OR p_sha256 !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'INVALID_PASSPORT' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(subject::text || ':' || p_request_id::text, 0));
  SELECT * INTO reservation FROM central_passport_reader_private.upload_requests
    WHERE actor_id=subject AND request_id=p_request_id;
  IF FOUND THEN
    SELECT * INTO STRICT file FROM public.passport_reader_files WHERE id=reservation.file_id;
    IF file.company IS DISTINCT FROM p_company OR file.actor_id IS DISTINCT FROM subject
       OR file.kind IS DISTINCT FROM p_kind OR file.mime_type IS DISTINCT FROM p_mime
       OR file.byte_size IS DISTINCT FROM p_size OR file.file_name IS DISTINCT FROM p_name
       OR reservation.expected_sha256 IS DISTINCT FROM p_sha256 THEN
      RAISE EXCEPTION 'REQUEST_CONFLICT' USING ERRCODE='PT409';
    END IF;
    IF file.passport_id IS NOT NULL OR file.expires_at <= now() THEN
      RAISE EXCEPTION 'PASSPORT_FILE_EXPIRED' USING ERRCODE='PT409';
    END IF;
  ELSE
    -- Preserves the source upload's file constraints and per-user rate limit.
    ticket := public.app_passport_reader_upload(p_company,p_kind,p_mime,p_size,p_name);
    SELECT * INTO STRICT file FROM public.passport_reader_files
      WHERE id=(ticket->>'id')::uuid AND company=p_company AND actor_id=subject
        AND passport_id IS NULL AND verified_at IS NULL AND sha256 IS NULL;
    INSERT INTO central_passport_reader_private.upload_requests(actor_id,request_id,file_id,expected_sha256)
      VALUES (subject,p_request_id,file.id,p_sha256);
  END IF;
  IF file.path IS DISTINCT FROM p_company||'/'||subject::text||'/'||file.id::text THEN
    RAISE EXCEPTION 'PASSPORT_FILE_REQUIRED' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object('company',p_company,'id',file.id,'path',file.path);
END $$;
REVOKE ALL ON FUNCTION public.probashlink_passport_reader_reserve(text,text,text,integer,text,uuid,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.probashlink_passport_reader_reserve(text,text,text,integer,text,uuid,text)
  TO authenticated;

-- Only the backend that actually downloads, decodes and hashes the reserved bytes may attest them.
CREATE FUNCTION public.probashlink_passport_reader_verify(
  p_company text, p_actor uuid, p_file uuid, p_path text, p_mime text, p_size integer, p_hash text
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_actor IS NULL OR p_file IS NULL OR p_company IS NULL OR p_company NOT IN ('thawabet','srp','mahmuda','ayman')
     OR p_hash IS NULL OR p_hash !~ '^[a-f0-9]{64}$'
     OR p_path IS DISTINCT FROM p_company||'/'||p_actor::text||'/'||p_file::text THEN RETURN false; END IF;
  UPDATE public.passport_reader_files f
    SET verified_at=coalesce(f.verified_at,now()), sha256=p_hash
    FROM central_passport_reader_private.upload_requests r
    WHERE r.file_id=p_file AND r.actor_id=p_actor AND r.expected_sha256=p_hash
      AND f.id=r.file_id AND f.actor_id=p_actor AND f.company=p_company AND f.path=p_path
      AND f.mime_type=p_mime AND f.byte_size=p_size AND (f.sha256 IS NULL OR f.sha256=p_hash)
      AND f.passport_id IS NULL AND f.expires_at>now();
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.probashlink_passport_reader_verify(text,uuid,uuid,text,text,integer,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON central_passport_reader_private.upload_requests TO service_role;
GRANT EXECUTE ON FUNCTION public.probashlink_passport_reader_verify(text,uuid,uuid,text,text,integer,text)
  TO service_role;
COMMIT;

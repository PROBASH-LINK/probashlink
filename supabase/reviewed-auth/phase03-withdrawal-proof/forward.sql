-- Reviewed local package; install only against the verified Central project and approved release.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = pg_catalog;

DO $preflight$
BEGIN
  IF current_user <> 'postgres' OR NOT EXISTS (SELECT FROM storage.buckets WHERE id='payment_proofs' AND public IS FALSE)
     OR NOT EXISTS (SELECT FROM pg_class WHERE oid='storage.objects'::regclass AND relrowsecurity)
     OR NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
       AND policyname='pl_signed_gateway_payment_proofs'
       AND encode(sha256(convert_to(jsonb_build_array(policyname,permissive,roles,cmd,qual,with_check)::text,'UTF8')),'hex')
           ='b51088f57eaabd78412b7031e88fc6b8ceea67db8046083183af0cf9bb2396bf')
     OR NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.app_record_ownership'::regclass AND contype='p'
       AND convalidated AND pg_get_constraintdef(oid)='PRIMARY KEY (table_name, record_id)')
     OR EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.interview_list'::regclass AND NOT tgisinternal
       AND tgenabled <> 'D' AND tgtype::integer & 16 <> 0)
     OR EXISTS (SELECT FROM storage.objects WHERE bucket_id='payment_proofs' AND name LIKE 'sec03/alislah/interview/%')
     OR EXISTS (SELECT FROM legacy_documents_private.bindings WHERE bucket='payment_proofs' AND object_name LIKE 'sec03/alislah/interview/%')
  THEN RAISE EXCEPTION 'WITHDRAWAL_PROOF_PREFLIGHT_FAILED'; END IF;
END $preflight$;

-- Never let the older signer accept an association imported for the new namespace.
ALTER TABLE legacy_documents_private.bindings ADD CONSTRAINT phase03_separate_withdrawal_proofs
  CHECK (bucket <> 'payment_proofs' OR object_name NOT LIKE 'sec03/alislah/interview/%');

-- Reservation is recorded before the server uploads any bytes. A pending or expired object therefore
-- has an attributable record but no reader. Replacements retain all earlier associations and files.
CREATE TABLE legacy_documents_private.withdrawal_proof_versions (
  request_id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  record_id bigint NOT NULL CHECK (record_id>0),
  actor_id uuid NOT NULL,
  name text NOT NULL UNIQUE,
  extension text NOT NULL CHECK (extension IN ('pdf','png','jpg')),
  byte_length integer NOT NULL CHECK (byte_length BETWEEN 1 AND 4194304),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  predecessor_sha256 text NOT NULL CHECK (predecessor_sha256 ~ '^[0-9a-f]{64}$'),
  previous_name text,
  reserved_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  committed_at timestamptz,
  stored_object_id uuid,
  CHECK ((committed_at IS NULL) = (stored_object_id IS NULL))
);
CREATE INDEX phase03_proof_actor_time ON legacy_documents_private.withdrawal_proof_versions(actor_id,reserved_at);
CREATE INDEX phase03_proof_record_time ON legacy_documents_private.withdrawal_proof_versions(organization_id,record_id,reserved_at);
ALTER TABLE legacy_documents_private.withdrawal_proof_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON legacy_documents_private.withdrawal_proof_versions FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION legacy_documents_private.phase03_proof_url(p_name text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
  SELECT 'https://probashlink.com/api/legacy-documents?bucket=payment_proofs&name=' || replace(p_name,'/','%2F')
$$;

CREATE FUNCTION legacy_documents_private.phase03_proof_actor(p_org uuid,p_record bigint,p_write boolean) RETURNS uuid
LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); a jsonb;
BEGIN
  IF actor IS NULL OR p_org IS NULL OR p_record IS NULL OR p_record<=0
     OR app_private.session_is_active() IS NOT TRUE OR app_private.employee_account_ready(actor) IS NOT TRUE THEN
    RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  a:=app_private.workspace_actor();
  IF a->>'organization_id' IS DISTINCT FROM p_org::text OR nullif(a->>'role','') IS NULL
     OR (p_write AND a->>'role'<>'Admin')
     OR NOT EXISTS (SELECT FROM app_private.legacy_workspace_scope l JOIN public.app_organizations o ON o.id=l.organization_id
       WHERE l.organization_id=p_org AND o.active)
     OR NOT EXISTS (SELECT FROM public.app_memberships m WHERE m.organization_id=p_org AND m.user_id=actor AND m.active
       AND m.verified_at IS NOT NULL AND m.portal='management' AND m.legacy_table='staff_list' AND 'portal.management'=ANY(m.permissions))
     OR NOT EXISTS (SELECT FROM public.app_record_ownership m WHERE m.table_name='interview_list' AND m.record_id=p_record::text
       AND m.organization_id=p_org AND m.verified_at IS NOT NULL
       AND (a->>'role' IN ('Admin','HR') OR m.assigned_user_id=actor))
     OR legacy_documents_private.record_allowed('alislah','interview',p_record,false) IS NOT TRUE
     OR NOT EXISTS (SELECT FROM storage.buckets WHERE id='payment_proofs' AND public IS FALSE)
     OR NOT EXISTS (SELECT FROM public.interview_list WHERE id=p_record AND result IN ('PASSED','Commission Cleared'))
  THEN RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
  RETURN actor;
END $$;

-- Resolve an old reference only through one existing association to this very parent. Unknown data
-- stays in place for review. No signed URL, raw legacy reference or PII is copied into the journal.
CREATE FUNCTION legacy_documents_private.phase03_previous_proof(p_record bigint,p_ref text) RETURNS text
LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE prior text;
BEGIN
  IF nullif(p_ref,'') IS NULL THEN RETURN NULL; END IF;
  SELECT v.name INTO prior FROM legacy_documents_private.withdrawal_proof_versions v
    WHERE v.record_id=p_record AND v.committed_at IS NOT NULL AND legacy_documents_private.phase03_proof_url(v.name)=p_ref;
  IF FOUND THEN RETURN prior; END IF;
  SELECT min(b.object_name) INTO prior FROM legacy_documents_private.bindings b
    JOIN storage.objects o ON o.bucket_id=b.bucket AND o.name=b.object_name
    WHERE b.bucket='payment_proofs' AND b.company='alislah' AND b.record_type='interview' AND b.record_id=p_record
      AND b.source IN ('linked','historical')
      AND (SELECT count(*) FROM legacy_documents_private.bindings x WHERE x.bucket=b.bucket AND x.object_name=b.object_name)=1
      AND (p_ref=legacy_documents_private.phase03_proof_url(b.object_name) OR
        p_ref='https://probashlink.com/api/legacy-documents?bucket=payment_proofs&name='||b.object_name OR
        EXISTS (SELECT FROM unnest(ARRAY['https://qxuxaymcsrjpzjserwzd.supabase.co','https://api.alislahint.com','https://api.probashlink.com']) h(base)
          WHERE p_ref=h.base||'/storage/v1/object/public/payment_proofs/'||b.object_name))
    HAVING count(*)=1;
  IF prior IS NULL THEN RAISE EXCEPTION 'DOCUMENT_ASSOCIATION_REVIEW_REQUIRED' USING ERRCODE='40001'; END IF;
  RETURN prior;
END $$;

CREATE FUNCTION legacy_documents_private.phase03_proof_result(v legacy_documents_private.withdrawal_proof_versions) RETURNS jsonb
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
  SELECT jsonb_build_object('requestId',v.request_id,'company','alislah','bucket','payment_proofs','name',v.name,
    'state',CASE WHEN v.committed_at IS NULL THEN 'reserved' ELSE 'committed' END)
$$;

CREATE FUNCTION legacy_documents_private.phase03_proof_object_matches(v legacy_documents_private.withdrawal_proof_versions,s storage.objects)
RETURNS boolean LANGUAGE sql STABLE STRICT SET search_path='' AS $$
  SELECT s.bucket_id='payment_proofs' AND s.name=v.name AND s.archived_at IS NULL AND s.is_delete_marker IS NOT TRUE
    AND s.metadata->>'size'=v.byte_length::text AND s.metadata->>'mimetype'=
      CASE v.extension WHEN 'pdf' THEN 'application/pdf' WHEN 'jpg' THEN 'image/jpeg' ELSE 'image/png' END
    AND s.user_metadata->>'phase03_sha256'=v.content_sha256 AND s.user_metadata->>'phase03_request_id'=v.request_id::text
$$;

CREATE FUNCTION public.phase03_withdrawal_proof_reserve(
  p_organization_id uuid,p_record_id bigint,p_request_id uuid,p_expected_sha256 text,p_extension text,p_bytes integer,p_sha256 text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid:=legacy_documents_private.phase03_proof_actor(p_organization_id,p_record_id,true);
  v legacy_documents_private.withdrawal_proof_versions%ROWTYPE;
  current_ref text; prior text;
BEGIN
  IF p_request_id IS NULL OR p_extension IS NULL OR p_extension NOT IN ('pdf','jpg','png')
     OR p_bytes IS NULL OR p_bytes NOT BETWEEN 1 AND 4194304 OR p_sha256 IS NULL OR p_sha256 !~ '^[0-9a-f]{64}$'
     OR p_expected_sha256 IS NULL OR p_expected_sha256 !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'INVALID_DOCUMENT' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('phase03-proof:'||actor::text,0));
  SELECT payment_proof_url INTO STRICT current_ref FROM public.interview_list WHERE id=p_record_id FOR UPDATE;
  PERFORM legacy_documents_private.phase03_proof_actor(p_organization_id,p_record_id,true);
  SELECT * INTO v FROM legacy_documents_private.withdrawal_proof_versions WHERE request_id=p_request_id;
  IF FOUND THEN
    IF (v.actor_id,v.organization_id,v.record_id,v.extension,v.byte_length,v.content_sha256,v.predecessor_sha256)
       IS DISTINCT FROM (actor,p_organization_id,p_record_id,p_extension,p_bytes,p_sha256,p_expected_sha256) THEN
      RAISE EXCEPTION 'DOCUMENT_REQUEST_CONFLICT' USING ERRCODE='40001';
    END IF;
    IF v.committed_at IS NOT NULL AND current_ref=legacy_documents_private.phase03_proof_url(v.name) THEN
      RETURN legacy_documents_private.phase03_proof_result(v);
    END IF;
    IF v.committed_at IS NOT NULL OR v.reserved_at<=statement_timestamp()-interval '15 minutes' THEN
      RAISE EXCEPTION 'DOCUMENT_RESERVATION_STALE' USING ERRCODE='40001';
    END IF;
  END IF;
  IF encode(sha256(convert_to(coalesce(current_ref,''),'UTF8')),'hex')<>p_expected_sha256 THEN
    RAISE EXCEPTION 'DOCUMENT_REFERENCE_CHANGED' USING ERRCODE='40001';
  END IF;
  IF v.request_id IS NOT NULL THEN RETURN legacy_documents_private.phase03_proof_result(v); END IF;
  IF (SELECT count(*) FROM legacy_documents_private.withdrawal_proof_versions WHERE actor_id=actor
      AND reserved_at>statement_timestamp()-interval '1 hour')>=60 THEN RAISE EXCEPTION 'DOCUMENT_UPLOAD_LIMIT' USING ERRCODE='54000'; END IF;
  prior:=legacy_documents_private.phase03_previous_proof(p_record_id,current_ref);
  INSERT INTO legacy_documents_private.withdrawal_proof_versions
    (request_id,organization_id,record_id,actor_id,name,extension,byte_length,content_sha256,predecessor_sha256,previous_name)
  VALUES (p_request_id,p_organization_id,p_record_id,actor,
    'sec03/alislah/interview/'||p_record_id||'/'||gen_random_uuid()||'.'||p_extension,p_extension,p_bytes,p_sha256,p_expected_sha256,prior)
  RETURNING * INTO v;
  RETURN legacy_documents_private.phase03_proof_result(v);
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'DOCUMENT_REQUEST_CONFLICT' USING ERRCODE='40001';
END $$;

CREATE FUNCTION public.phase03_withdrawal_proof_commit(p_organization_id uuid,p_record_id bigint,p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid:=legacy_documents_private.phase03_proof_actor(p_organization_id,p_record_id,true);
  v legacy_documents_private.withdrawal_proof_versions%ROWTYPE; current_ref text; object_id uuid;
BEGIN
  SELECT payment_proof_url INTO STRICT current_ref FROM public.interview_list WHERE id=p_record_id FOR UPDATE;
  SELECT * INTO v FROM legacy_documents_private.withdrawal_proof_versions
    WHERE request_id=p_request_id AND organization_id=p_organization_id AND record_id=p_record_id AND actor_id=actor FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
  -- Lock the existing authorization links through the document pointer change. A prior committed
  -- revocation is seen even if this caller spent time uploading or waiting on the parent.
  PERFORM 1 FROM public.app_memberships m JOIN public.app_organizations o ON o.id=m.organization_id
    WHERE m.organization_id=p_organization_id AND m.user_id=actor AND m.active AND m.verified_at IS NOT NULL
      AND m.portal='management' AND m.legacy_table='staff_list' AND 'portal.management'=ANY(m.permissions) AND o.active FOR SHARE OF m,o;
  IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.app_record_ownership WHERE table_name='interview_list' AND record_id=p_record_id::text
    AND organization_id=p_organization_id AND verified_at IS NOT NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
  PERFORM legacy_documents_private.phase03_proof_actor(p_organization_id,p_record_id,true);
  IF v.committed_at IS NOT NULL THEN
    IF current_ref IS DISTINCT FROM legacy_documents_private.phase03_proof_url(v.name) THEN
      RAISE EXCEPTION 'DOCUMENT_REFERENCE_CHANGED' USING ERRCODE='40001';
    END IF;
    RETURN legacy_documents_private.phase03_proof_result(v);
  END IF;
  IF v.reserved_at<=statement_timestamp()-interval '15 minutes'
     OR encode(sha256(convert_to(coalesce(current_ref,''),'UTF8')),'hex')<>v.predecessor_sha256
     OR legacy_documents_private.phase03_previous_proof(p_record_id,current_ref) IS DISTINCT FROM v.previous_name THEN
    RAISE EXCEPTION 'DOCUMENT_REFERENCE_CHANGED' USING ERRCODE='40001';
  END IF;
  SELECT s.id INTO object_id FROM storage.objects s WHERE s.bucket_id='payment_proofs' AND s.name=v.name
    AND legacy_documents_private.phase03_proof_object_matches(v,s) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENT_UPLOAD_NOT_CONFIRMED' USING ERRCODE='55000'; END IF;
  IF EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.interview_list'::regclass AND NOT tgisinternal
       AND tgenabled<>'D' AND tgtype::integer & 16 <> 0) THEN
    RAISE EXCEPTION 'DOCUMENT_PARENT_CONTRACT_CHANGED' USING ERRCODE='55000';
  END IF;
  UPDATE public.interview_list SET payment_proof_url=legacy_documents_private.phase03_proof_url(v.name)
    WHERE id=p_record_id AND payment_proof_url IS NOT DISTINCT FROM current_ref AND result IN ('PASSED','Commission Cleared');
  IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENT_REFERENCE_CHANGED' USING ERRCODE='40001'; END IF;
  UPDATE legacy_documents_private.withdrawal_proof_versions SET committed_at=statement_timestamp(),stored_object_id=object_id
    WHERE request_id=p_request_id RETURNING * INTO v;
  RETURN legacy_documents_private.phase03_proof_result(v);
END $$;

CREATE FUNCTION public.phase03_withdrawal_proof_access(p_name text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v legacy_documents_private.withdrawal_proof_versions%ROWTYPE;
BEGIN
  SELECT x.* INTO v FROM legacy_documents_private.withdrawal_proof_versions x
    JOIN public.interview_list i ON i.id=x.record_id AND i.payment_proof_url=legacy_documents_private.phase03_proof_url(x.name)
    JOIN storage.objects s ON s.id=x.stored_object_id AND s.bucket_id='payment_proofs' AND s.name=x.name
    WHERE x.name=p_name AND x.committed_at IS NOT NULL AND legacy_documents_private.phase03_proof_object_matches(x,s);
  IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
  PERFORM legacy_documents_private.phase03_proof_actor(v.organization_id,v.record_id,false);
  RETURN jsonb_build_object('company','alislah','bucket','payment_proofs','name',v.name);
END $$;

REVOKE ALL ON FUNCTION legacy_documents_private.phase03_proof_url(text),legacy_documents_private.phase03_proof_actor(uuid,bigint,boolean),
 legacy_documents_private.phase03_previous_proof(bigint,text),legacy_documents_private.phase03_proof_result(legacy_documents_private.withdrawal_proof_versions),
 legacy_documents_private.phase03_proof_object_matches(legacy_documents_private.withdrawal_proof_versions,storage.objects)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.phase03_withdrawal_proof_reserve(uuid,bigint,uuid,text,text,integer,text),
 public.phase03_withdrawal_proof_commit(uuid,bigint,uuid),public.phase03_withdrawal_proof_access(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase03_withdrawal_proof_reserve(uuid,bigint,uuid,text,text,integer,text),
 public.phase03_withdrawal_proof_commit(uuid,bigint,uuid),public.phase03_withdrawal_proof_access(text) TO authenticated;
-- An unexpected grant from a project-wide default ACL must abort the entire installation.
DO $acl$
BEGIN
  IF EXISTS (SELECT FROM pg_catalog.pg_proc p
      CROSS JOIN LATERAL pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a
      WHERE p.pronamespace IN ('legacy_documents_private'::regnamespace,'public'::regnamespace)
        AND p.proname ~ '^phase03_(withdrawal_proof_|proof_|previous_proof$)' AND a.grantee<>p.proowner
        AND (p.pronamespace<>'public'::regnamespace OR a.grantee<>'authenticated'::regrole::oid OR a.is_grantable))
     OR EXISTS (SELECT FROM pg_catalog.pg_class c
      CROSS JOIN LATERAL pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) a
      WHERE c.oid='legacy_documents_private.withdrawal_proof_versions'::regclass AND a.grantee<>c.relowner)
  THEN RAISE EXCEPTION 'WITHDRAWAL_PROOF_UNEXPECTED_GRANTS'; END IF;
END $acl$;
COMMIT;

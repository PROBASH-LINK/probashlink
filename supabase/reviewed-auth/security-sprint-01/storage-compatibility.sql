-- Local review candidate. Requires remote-staff.sql and the verified legacy
-- source relations. This script installs neither Storage policies nor bucket flags.
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.agent_list') IS NULL THEN
    RAISE EXCEPTION 'LEGACY_SOURCE_UNAVAILABLE: public.agent_list';
  END IF;
  PERFORM id, full_name, status FROM public.agent_list LIMIT 0;
END;
$$;

CREATE FUNCTION public.app_withdrawal_proof_reserve(p_organization_id uuid, p_record_id bigint, p_extension text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE object_name text;
BEGIN
  PERFORM app_private.remote_staff_admin(p_organization_id);
  IF NOT coalesce(p_extension IN ('pdf','jpg','png'), false) OR coalesce(p_record_id, 0) <= 0 THEN
    RAISE EXCEPTION 'INVALID_DOCUMENT' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.interview_list WHERE id = p_record_id AND result = 'PASSED') OR
     NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'payment_proofs' AND public IS FALSE) THEN
    RAISE EXCEPTION 'DOCUMENT_UPLOAD_DENIED' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('legacy-document-upload:' || auth.uid()::text, 0));
  IF (SELECT count(*) FROM legacy_documents_private.bindings
      WHERE created_by = auth.uid() AND source = 'reserved' AND created_at > now() - interval '1 hour') >= 60 THEN
    RAISE EXCEPTION 'DOCUMENT_UPLOAD_LIMIT' USING ERRCODE = '54000';
  END IF;
  object_name := 'sec01/alislah/interview/' || p_record_id || '/' || gen_random_uuid() || '.' || p_extension;
  INSERT INTO legacy_documents_private.bindings(bucket,object_name,company,record_type,record_id,purpose,created_by,source)
    VALUES('payment_proofs',object_name,'alislah','interview',p_record_id,'commission-proof',auth.uid(),'reserved');
  RETURN jsonb_build_object('bucket','payment_proofs','name',object_name,'company','alislah');
END;
$$;
REVOKE ALL ON FUNCTION public.app_withdrawal_proof_reserve(uuid,bigint,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_withdrawal_proof_reserve(uuid,bigint,text) TO authenticated;

CREATE TABLE legacy_documents_private.agent_passport_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  agent_id text NOT NULL,
  object_name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  committed_record_id bigint
);
ALTER TABLE legacy_documents_private.agent_passport_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON legacy_documents_private.agent_passport_drafts FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION legacy_documents_private.agent_passport_actor(p_organization_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE agent record;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(app_private.session_is_active(), false) THEN
    RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;
  SELECT a.id::text AS id, a.full_name AS name INTO agent
    FROM public.app_memberships m
    JOIN app_private.legacy_workspace_scope scope ON scope.organization_id = m.organization_id
    JOIN public.app_organizations o ON o.id = m.organization_id AND o.active
    JOIN public.agent_list a ON a.id::text = m.legacy_id
    WHERE m.user_id = auth.uid() AND m.organization_id = p_organization_id AND m.active
      AND m.verified_at IS NOT NULL AND m.portal = 'agent' AND m.legacy_table = 'agent_list'
      AND 'portal.agent' = ANY(m.permissions) AND lower(a.status) IN ('active','approved')
      AND nullif(btrim(a.full_name), '') IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object('id',agent.id,'name',agent.name);
END;
$$;
REVOKE ALL ON FUNCTION legacy_documents_private.agent_passport_actor(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.app_agent_passport_draft_reserve(p_organization_id uuid, p_extension text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  agent jsonb;
  draft_id uuid := gen_random_uuid();
  path text;
BEGIN
  agent := legacy_documents_private.agent_passport_actor(p_organization_id);
  IF NOT coalesce(p_extension IN ('pdf','jpg','png'), false) THEN
    RAISE EXCEPTION 'INVALID_DOCUMENT' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'tickets' AND public IS FALSE) THEN
    RAISE EXCEPTION 'DOCUMENT_UPLOAD_DENIED' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('agent-passport-draft:' || auth.uid()::text, 0));
  IF (SELECT count(*) FROM legacy_documents_private.agent_passport_drafts
      WHERE owner_id = auth.uid() AND created_at > now() - interval '1 hour') >= 60 THEN
    RAISE EXCEPTION 'DOCUMENT_UPLOAD_LIMIT' USING ERRCODE = '54000';
  END IF;
  path := 'sec01/alislah/passport-draft/' || draft_id || '.' || p_extension;
  INSERT INTO legacy_documents_private.agent_passport_drafts(id,organization_id,owner_id,agent_id,object_name)
    VALUES (draft_id,p_organization_id,auth.uid(),agent->>'id',path);
  RETURN jsonb_build_object('id',draft_id,'objectName',path);
END;
$$;
REVOKE ALL ON FUNCTION public.app_agent_passport_draft_reserve(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_agent_passport_draft_reserve(uuid,text) TO authenticated;

CREATE FUNCTION public.app_agent_passport_draft_commit(
  p_organization_id uuid, p_draft uuid, p_name text, p_passport_number text, p_country text, p_category text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  agent jsonb;
  draft legacy_documents_private.agent_passport_drafts%ROWTYPE;
  passport_number text;
  rate_text text;
  package_amount numeric;
  record_id bigint;
BEGIN
  agent := legacy_documents_private.agent_passport_actor(p_organization_id);
  SELECT * INTO draft FROM legacy_documents_private.agent_passport_drafts
    WHERE id = p_draft AND owner_id = auth.uid() AND organization_id = p_organization_id
      AND agent_id = agent->>'id' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE = '42501'; END IF;
  IF draft.committed_record_id IS NOT NULL THEN
    RETURN jsonb_build_object('recordId', draft.committed_record_id);
  END IF;
  IF draft.created_at <= now() - interval '30 minutes' OR NOT EXISTS (
     SELECT 1 FROM storage.objects o JOIN storage.buckets b ON b.id = o.bucket_id AND b.public IS FALSE
     WHERE o.bucket_id = 'tickets' AND o.name = draft.object_name
  ) THEN RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE = '42501'; END IF;

  passport_number := upper(btrim(p_passport_number));
  IF NOT coalesce(length(btrim(p_name)) BETWEEN 1 AND 150 AND length(passport_number) BETWEEN 1 AND 64
    AND length(btrim(p_country)) BETWEEN 1 AND 100 AND length(btrim(p_category)) BETWEEN 1 AND 150
    AND p_name !~ '[[:cntrl:]]' AND passport_number !~ '[[:cntrl:]]'
    AND p_country !~ '[[:cntrl:]]' AND p_category !~ '[[:cntrl:]]', false) THEN
    RAISE EXCEPTION 'INVALID_DOCUMENT' USING ERRCODE = '22023';
  END IF;
  SELECT replace(min(rate), ',', '') INTO rate_text FROM public.work_categories
    WHERE country = btrim(p_country) AND trade = btrim(p_category) HAVING count(*) = 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_CATEGORY' USING ERRCODE = '22023'; END IF;
  package_amount := coalesce((substring(rate_text FROM '^\s*([+-]?[0-9]+(?:\.[0-9]+)?)'))::numeric, 0);
  PERFORM pg_advisory_xact_lock(hashtextextended('alislah:passport:' || passport_number, 0));
  IF EXISTS (SELECT 1 FROM public.passport_list p WHERE upper(p.passport_no) = passport_number) THEN
    RAISE EXCEPTION 'DOCUMENT_RECORD_CONFLICT' USING ERRCODE = '23505';
  END IF;
  INSERT INTO public.passport_list(name,passport_no,country,category,staff,status,date,passport_scan,amount,due)
  VALUES (btrim(p_name),passport_number,btrim(p_country),btrim(p_category),agent->>'name','Pending',
    (now() AT TIME ZONE 'UTC')::date,'https://probashlink.com/api/legacy-documents?bucket=tickets&name=' || draft.object_name,
    package_amount,package_amount) RETURNING id INTO record_id;
  INSERT INTO legacy_documents_private.bindings(bucket,object_name,company,record_type,record_id,purpose,created_by,source)
  VALUES ('tickets',draft.object_name,'alislah','passport',record_id,'passport-scan',auth.uid(),'linked');
  UPDATE legacy_documents_private.agent_passport_drafts SET committed_record_id = record_id WHERE id = p_draft;
  RETURN jsonb_build_object('recordId',record_id);
END;
$$;
REVOKE ALL ON FUNCTION public.app_agent_passport_draft_commit(uuid,uuid,text,text,text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_agent_passport_draft_commit(uuid,uuid,text,text,text,text) TO authenticated;

CREATE FUNCTION public.app_agent_passport_document_access(p_organization_id uuid, p_object_name text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE agent jsonb;
BEGIN
  agent := legacy_documents_private.agent_passport_actor(p_organization_id);
  IF NOT EXISTS (
    SELECT 1 FROM legacy_documents_private.agent_passport_drafts d
    JOIN public.passport_list p ON p.id = d.committed_record_id
    JOIN legacy_documents_private.bindings b ON b.bucket = 'tickets' AND b.object_name = d.object_name
      AND b.company = 'alislah' AND b.record_type = 'passport' AND b.record_id = p.id
    WHERE d.organization_id = p_organization_id AND d.owner_id = auth.uid() AND d.agent_id = agent->>'id'
      AND d.object_name = p_object_name AND p.staff = agent->>'name'
      AND p.passport_scan = 'https://probashlink.com/api/legacy-documents?bucket=tickets&name=' || d.object_name
      AND 1 = (SELECT count(*) FROM legacy_documents_private.bindings x
               WHERE x.bucket = 'tickets' AND x.object_name = d.object_name)
  ) THEN RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object('bucket','tickets','name',p_object_name);
END;
$$;
REVOKE ALL ON FUNCTION public.app_agent_passport_document_access(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_agent_passport_document_access(uuid,text) TO authenticated;
COMMIT;

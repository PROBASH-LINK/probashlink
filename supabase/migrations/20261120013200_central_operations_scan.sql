BEGIN;

-- Only the inspected Central implementations may back these new writes.
DO $preflight$
DECLARE prerequisite record;
BEGIN
  FOR prerequisite IN SELECT * FROM (VALUES
    ('public.app_operations_passport_page(text,text,integer,text,text,text,bigint)','9f33463cc1375a3485e657a5e70d3ef1'),
    ('public.app_operations_register_passport(text,uuid,jsonb)','077a9d00c98b66f30f81321c86e904aa'),
    ('app_private.operations_actor(text)','f448d73713b48cf1d745ac35a9e76af7'),
    ('app_private.passport_reader_can_read(text,bigint)','b00d18976ed48f9f14fb8e5829fc9828'),
    ('app_private.passport_reader_can_register(text)','71658dcfb4d37f6154466e26f88fe2c6'),
    ('public.app_passport_reader_file(text,uuid,boolean)','b21aa5536b31d1d3104dbd50a9a56978'),
    ('public.app_operations_registration_options(text)','07bbd5a70c02ccfcb8a2c40a24b27205')
  ) AS required(signature, definition_hash) LOOP
    IF md5(pg_get_functiondef(to_regprocedure(prerequisite.signature))) IS DISTINCT FROM prerequisite.definition_hash THEN
      RAISE EXCEPTION 'CENTRAL_OPERATIONS_DEPENDENCY_CHANGED %',prerequisite.signature USING ERRCODE='55000';
    END IF;
  END LOOP;
END $preflight$;

-- Activation is a separate decision for each authoritative company passport register.
-- An empty table grants no company scan or registration writes.
CREATE TABLE central_passport_reader_private.operations_authority (
  company text PRIMARY KEY CHECK (company IN ('thawabet','srp','mahmuda','ayman')),
  allow_registration boolean NOT NULL DEFAULT false
);
ALTER TABLE central_passport_reader_private.operations_authority ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON central_passport_reader_private.operations_authority FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.app_operations_attachment_capabilities(p_company text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor jsonb;
  options jsonb;
  registration_enabled boolean;
  denial jsonb := jsonb_build_object('company',p_company,'scan',false,'registration',false);
BEGIN
  IF p_company IS NULL OR p_company NOT IN ('thawabet','srp','mahmuda','ayman')
     OR auth.uid() IS NULL OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1' THEN
    RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  actor := app_private.operations_actor(p_company);
  IF actor->>'company' IS DISTINCT FROM p_company THEN
    RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  SELECT allow_registration INTO registration_enabled FROM central_passport_reader_private.operations_authority WHERE company=p_company;
  IF NOT FOUND OR NOT EXISTS (SELECT FROM storage.buckets WHERE id='passport-reader-private' AND public IS FALSE)
     OR NOT has_function_privilege('authenticated','public.probashlink_passport_reader_reserve(text,text,text,integer,text,uuid,text)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.probashlink_passport_reader_verify(text,uuid,uuid,text,text,integer,text)','EXECUTE')
     OR has_function_privilege('anon','public.probashlink_passport_reader_verify(text,uuid,uuid,text,text,integer,text)','EXECUTE')
     OR has_function_privilege('authenticated','public.probashlink_passport_reader_verify(text,uuid,uuid,text,text,integer,text)','EXECUTE') THEN
    RETURN denial;
  END IF;
  -- Preserve the existing registration payment guard, including the unknown-config case.
  IF registration_enabled AND EXISTS (
     SELECT FROM central_services_private.company_config WHERE company=p_company AND enforcement_enabled IS FALSE) THEN
    options := public.app_operations_registration_options(p_company);
    registration_enabled := options->>'company'=p_company AND jsonb_array_length(options->'staffs')>0
      AND jsonb_array_length(options->'categories')>0;
  ELSE
    registration_enabled := false;
  END IF;
  RETURN jsonb_build_object('company',p_company,'scan',true,'registration',coalesce(registration_enabled,false));
END $$;

CREATE FUNCTION public.app_operations_passport_attach(p_company text,p_id bigint,p_file uuid,p_expected text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid := auth.uid();
  doc public.passport_reader_files%ROWTYPE;
  previous jsonb;
  current_version text;
  link text;
  stored_link text;
BEGIN
  IF public.app_operations_attachment_capabilities(p_company)->'scan' IS DISTINCT FROM 'true'::jsonb THEN
    RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM central_passport_reader_private.operations_authority WHERE company=p_company FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
  IF p_id IS NULL OR p_id<=0 OR p_file IS NULL OR coalesce(p_expected,'')!~'^[a-f0-9]{32}$' THEN
    RAISE EXCEPTION 'INVALID_PASSPORT_EDIT' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('operations-passport-profile:'||p_company||':'||p_id::text,0));
  -- Only the four schemas authorized by capabilities can reach this identifier.
  EXECUTE format('SELECT jsonb_build_array(name,passport_no,mobile,staff,passport_scan) FROM %I.passport_list WHERE id=$1 FOR UPDATE',p_company)
    INTO previous USING p_id;
  IF previous IS NULL OR app_private.passport_reader_can_read(p_company,p_id) IS NOT TRUE THEN
    RAISE EXCEPTION 'PASSPORT_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  SELECT f.* INTO doc FROM public.passport_reader_files f
    JOIN central_passport_reader_private.upload_requests r ON r.file_id=f.id AND r.actor_id=f.actor_id AND r.expected_sha256=f.sha256
    WHERE f.id=p_file AND f.company=p_company AND f.actor_id=actor AND f.kind='passport'
      AND f.path=p_company||'/'||actor::text||'/'||p_file::text
      AND f.verified_at IS NOT NULL AND f.sha256~'^[a-f0-9]{64}$' AND f.byte_size BETWEEN 1 AND 5242880
      AND f.mime_type IN ('image/jpeg','image/png','image/webp','application/pdf') FOR UPDATE OF f;
  IF NOT FOUND OR (doc.passport_id IS NOT NULL AND doc.passport_id<>p_id) THEN
    RAISE EXCEPTION 'PASSPORT_FILE_REQUIRED' USING ERRCODE='42501';
  END IF;
  link := '/api/passport-reader/document/'||p_file::text||'.'||CASE doc.mime_type WHEN 'image/jpeg' THEN 'jpg'
    WHEN 'image/png' THEN 'png' WHEN 'image/webp' THEN 'webp' ELSE 'pdf' END||'?company='||p_company;
  current_version := md5(previous::text);
  IF doc.passport_id IS NULL THEN
    IF doc.expires_at IS NULL OR doc.expires_at<=now() THEN RAISE EXCEPTION 'PASSPORT_FILE_EXPIRED' USING ERRCODE='PT409'; END IF;
    PERFORM public.app_passport_reader_file(p_company,p_file,false);
    IF current_version<>p_expected THEN RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='PT409'; END IF;
    UPDATE public.passport_reader_files SET passport_id=p_id WHERE id=p_file;
    EXECUTE format('UPDATE %I.passport_list SET passport_scan=$2 WHERE id=$1 RETURNING passport_scan',p_company)
      INTO stored_link USING p_id,link;
    IF stored_link IS DISTINCT FROM link AND stored_link IS DISTINCT FROM 'https://probashlink.com'||link THEN
      RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='PT409';
    END IF;
    INSERT INTO app_private.operations_work_audit(company,actor_id,passport_id,field,previous_value,new_value)
      VALUES (p_company,actor,p_id,'passport_scan',md5(coalesce(previous->>4,'')),md5(stored_link));
    current_version := md5(jsonb_set(previous,'{4}',to_jsonb(stored_link))::text);
  ELSE
    PERFORM public.app_passport_reader_file(p_company,p_file,true);
    IF previous->>4 IS DISTINCT FROM link AND previous->>4 IS DISTINCT FROM 'https://probashlink.com'||link THEN
      RAISE EXCEPTION 'RECORD_CHANGED' USING ERRCODE='PT409';
    END IF;
  END IF;
  RETURN jsonb_build_object('company',p_company,'id',p_id,'status','saved','fileId',p_file,
    'document',link,'editVersion',current_version);
END $$;

CREATE FUNCTION public.app_operations_register_with_scan(p_company text,p_request_id uuid,p_input jsonb,p_file uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid := auth.uid();
  stored app_private.operations_passport_requests%ROWTYPE;
  registration jsonb;
  page jsonb;
  attachment jsonb;
  pid bigint;
BEGIN
  IF public.app_operations_attachment_capabilities(p_company)->'registration' IS DISTINCT FROM 'true'::jsonb THEN
    RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM central_passport_reader_private.operations_authority WHERE company=p_company AND allow_registration FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'OPERATIONS_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
  IF p_request_id IS NULL OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'INVALID_PASSPORT' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('operations-passport-request:'||actor::text||':'||p_request_id::text,0));
  SELECT * INTO stored FROM app_private.operations_passport_requests q WHERE q.actor=auth.uid() AND q.request_id=p_request_id;
  IF FOUND THEN
    IF stored.company IS DISTINCT FROM p_company OR stored.input IS DISTINCT FROM p_input OR
       stored.result->>'fileId' IS DISTINCT FROM p_file::text THEN
      RAISE EXCEPTION 'REQUEST_CONFLICT' USING ERRCODE='PT409';
    END IF;
    registration := stored.result;
  ELSE
    -- The native registration owns agency pricing, staff choice, audit and any commission.
    registration := public.app_operations_register_passport(p_company,p_request_id,p_input);
  END IF;
  pid := (registration->>'id')::bigint;
  IF registration->>'company' IS DISTINCT FROM p_company OR pid IS NULL OR pid<1 THEN
    RAISE EXCEPTION 'OPERATIONS_REGISTRATION_RECEIPT_MISMATCH' USING ERRCODE='55000';
  END IF;
  -- The same authorized entry accepts the existing form's optional scanner field.
  IF p_file IS NULL THEN RETURN registration; END IF;
  page := public.app_operations_passport_page(p_company,'record',0,'','All','',pid);
  attachment := public.app_operations_passport_attach(p_company,pid,p_file,page#>>'{passport,editVersion}');
  IF stored.result IS NOT NULL THEN RETURN stored.result; END IF;
  registration := registration||attachment;
  UPDATE app_private.operations_passport_requests q SET result=registration WHERE q.actor=auth.uid() AND q.request_id=p_request_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'OPERATIONS_REGISTRATION_RECEIPT_MISMATCH' USING ERRCODE='55000'; END IF;
  RETURN registration;
END $$;

REVOKE ALL ON FUNCTION public.app_operations_attachment_capabilities(text),
  public.app_operations_passport_attach(text,bigint,uuid,text),public.app_operations_register_with_scan(text,uuid,jsonb,uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_operations_attachment_capabilities(text),
  public.app_operations_passport_attach(text,bigint,uuid,text),public.app_operations_register_with_scan(text,uuid,jsonb,uuid)
  TO authenticated;
COMMIT;

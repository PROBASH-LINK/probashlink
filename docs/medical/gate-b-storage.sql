-- Local candidate, after gate-b-authority.sql. Run atomically with a reviewed
-- DDL operator. No legacy bucket, object, revision, grant or ledger is changed.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
CREATE SCHEMA medical_storage;
REVOKE ALL ON SCHEMA medical_storage FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES ('medical-collection-private','medical-collection-private',false,6291456,
        ARRAY['image/jpeg','image/png','image/webp','application/pdf']);
CREATE POLICY medical_collection_private_guard ON storage.objects AS RESTRICTIVE
FOR ALL TO PUBLIC USING (bucket_id <> 'medical-collection-private')
WITH CHECK (bucket_id <> 'medical-collection-private');

CREATE TABLE medical_storage.capture (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company text NOT NULL, order_id uuid NOT NULL,
  actor uuid NOT NULL, session_id uuid NOT NULL, assignment uuid NOT NULL, base integer NOT NULL CHECK(base>=0),
  expires timestamptz NOT NULL DEFAULT (clock_timestamp()+interval '5 minutes'), used boolean NOT NULL DEFAULT false,
  FOREIGN KEY(company,order_id) REFERENCES medical_authority.order_binding(company,order_id)
);
CREATE TABLE medical_storage.document (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company text NOT NULL, order_id uuid NOT NULL,
  actor uuid NOT NULL, session_id uuid NOT NULL, assignment uuid NOT NULL, request_key uuid NOT NULL, UNIQUE(actor,request_key),
  slot text NOT NULL CHECK(slot IN ('passport_scan','passport_size_photo','guided_camera_photo')),
  source text NOT NULL CHECK(source IN ('upload','gallery','camera')),
  capture uuid UNIQUE REFERENCES medical_storage.capture(id),
  CHECK ((slot='guided_camera_photo')=(source IN ('gallery','camera')) AND (source='camera')=(capture IS NOT NULL)),
  mime text NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/webp','application/pdf')),
  CHECK ((mime <> 'application/pdf' OR slot='passport_scan') AND (source <> 'camera' OR mime='image/jpeg')),
  bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 6291456), digest text NOT NULL CHECK(digest ~ '^[0-9a-f]{64}$'),
  released_to uuid,
  base integer NOT NULL CHECK(base>=0), verdict text CHECK(verdict IN ('clean','quarantined')),
  current_revision boolean NOT NULL DEFAULT false, finalized boolean NOT NULL DEFAULT false,
  CHECK(NOT current_revision OR (finalized AND verdict IS NOT NULL)),
  expires timestamptz NOT NULL DEFAULT(clock_timestamp()+interval '10 minutes'),
  FOREIGN KEY(company,order_id) REFERENCES medical_authority.order_binding(company,order_id)
);
CREATE UNIQUE INDEX medical_storage_current_slot ON medical_storage.document(company,order_id,slot) WHERE current_revision;
CREATE UNIQUE INDEX medical_storage_revision ON medical_storage.document(company,order_id,slot,base) WHERE finalized;
CREATE TABLE medical_storage.ticket (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document uuid NOT NULL REFERENCES medical_storage.document,
  actor uuid NOT NULL, session_id uuid NOT NULL, expires timestamptz NOT NULL DEFAULT(clock_timestamp()+interval '45 seconds'),
  used boolean NOT NULL DEFAULT false
);
CREATE TABLE medical_storage.audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, document uuid NOT NULL REFERENCES medical_storage.document,
  actor uuid, action text NOT NULL CHECK(action IN ('reserved','screened','finalized','issued','read','customer_released')),
  CHECK((actor IS NULL)=(action='screened')),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE medical_storage.capture ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_storage.document ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_storage.ticket ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_storage.audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA medical_storage FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA medical_storage FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.medical_storage_capture(c text,o uuid,b integer) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=medical_authority.actor(); assn uuid:=medical_authority.assignment_id(c,o); ticket uuid;
BEGIN
  IF a IS NULL OR assn IS NULL OR b IS DISTINCT FROM COALESCE((SELECT base+1 FROM medical_storage.document
    WHERE company=c AND order_id=o AND slot='guided_camera_photo' AND current_revision),0) THEN RAISE insufficient_privilege; END IF;
  INSERT INTO medical_storage.capture(company,order_id,actor,session_id,assignment,base) VALUES(c,o,a,(auth.jwt()->>'session_id')::uuid,assn,b) RETURNING id INTO ticket;
  RETURN ticket;
END $$;

CREATE FUNCTION public.medical_storage_reserve(c text,o uuid,k text,b integer,src text,cap uuid,mt text,
                                              n integer,h text,req uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=medical_authority.actor(); assn uuid:=medical_authority.assignment_id(c,o); d medical_storage.document;
BEGIN
  IF a IS NULL OR assn IS NULL OR req IS NULL THEN RAISE insufficient_privilege; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(a::text||req::text,0));
  SELECT * INTO d FROM medical_storage.document WHERE actor=a AND request_key=req;
  IF FOUND THEN
    IF (d.company,d.order_id,d.slot,d.base,d.source,d.capture,d.mime,d.bytes,d.digest,d.assignment,d.session_id)
      IS DISTINCT FROM (c,o,k,b,src,cap,mt,n,h,assn,(auth.jwt()->>'session_id')::uuid) OR (NOT d.finalized AND d.expires<=clock_timestamp()) THEN RAISE insufficient_privilege; END IF;
    RETURN d.id;
  END IF;
  IF b IS DISTINCT FROM COALESCE((SELECT base+1 FROM medical_storage.document WHERE company=c AND order_id=o AND slot=k AND current_revision),0)
    THEN RAISE EXCEPTION 'REVISION_CONFLICT' USING ERRCODE='40001'; END IF;
  IF src='camera' THEN
    UPDATE medical_storage.capture SET used=true WHERE id=cap AND company=c AND order_id=o AND actor=a AND assignment=assn
      AND session_id::text=auth.jwt()->>'session_id' AND base=b AND NOT used AND expires>clock_timestamp();
    IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  END IF;
  INSERT INTO medical_storage.document(company,order_id,actor,session_id,assignment,request_key,slot,source,capture,mime,bytes,digest,base)
    VALUES(c,o,a,(auth.jwt()->>'session_id')::uuid,assn,req,k,src,cap,mt,n,h,b) RETURNING * INTO d;
  INSERT INTO medical_storage.audit(document,actor,action) VALUES(d.id,a,'reserved');
  RETURN d.id;
END $$;

-- Only the trusted private-object broker can attest a verdict for digest-checked bytes.
CREATE FUNCTION public.medical_storage_screen(did uuid,h text,result text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d medical_storage.document;
BEGIN
  SELECT * INTO STRICT d FROM medical_storage.document WHERE id=did AND digest=h FOR UPDATE;
  IF result IS NULL OR result NOT IN ('clean','quarantined') THEN RAISE insufficient_privilege; END IF;
  IF d.verdict IS NOT NULL THEN
    IF result=d.verdict THEN RETURN; END IF;
    RAISE insufficient_privilege;
  END IF;
  IF d.expires<=clock_timestamp() OR NOT EXISTS (SELECT 1 FROM storage.objects
    WHERE bucket_id='medical-collection-private' AND name=d.id::text) THEN RAISE insufficient_privilege; END IF;
  UPDATE medical_storage.document SET verdict=result WHERE id=did;
  INSERT INTO medical_storage.audit(document,actor,action) VALUES(did,NULL,'screened');
END $$;

CREATE FUNCTION public.medical_storage_finish(did uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=medical_authority.actor(); d medical_storage.document;
BEGIN
  SELECT * INTO STRICT d FROM medical_storage.document WHERE id=did AND actor=a AND session_id::text=auth.jwt()->>'session_id' FOR UPDATE;
  IF medical_authority.assignment_id(d.company,d.order_id) IS DISTINCT FROM d.assignment
    OR d.verdict IS NULL THEN RAISE insufficient_privilege; END IF;
  IF d.finalized THEN RETURN d.verdict; END IF;
  IF d.expires<=clock_timestamp() THEN RAISE insufficient_privilege; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(d.company||d.order_id::text||d.slot,0));
  IF d.base<>COALESCE((SELECT base+1 FROM medical_storage.document WHERE company=d.company AND order_id=d.order_id
    AND slot=d.slot AND current_revision),0) THEN RAISE EXCEPTION 'REVISION_CONFLICT' USING ERRCODE='40001'; END IF;
  UPDATE medical_storage.document SET current_revision=false WHERE company=d.company AND order_id=d.order_id AND slot=d.slot AND current_revision;
  UPDATE medical_storage.document SET current_revision=true,finalized=true WHERE id=d.id;
  INSERT INTO medical_storage.audit(document,actor,action) VALUES(did,a,'finalized');
  RETURN d.verdict;
END $$;

CREATE FUNCTION medical_storage.can_read(d medical_storage.document) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT d.current_revision AND d.verdict='clean' AND medical_authority.actor() IS NOT NULL AND (
    (d.released_to=medical_authority.actor() AND medical_authority.allowed(d.company,d.order_id,'customer'))
    OR (d.actor=medical_authority.actor() AND d.assignment=medical_authority.assignment_id(d.company,d.order_id))
    OR medical_authority.allowed(d.company,d.order_id,'reviewer'))
$$;

-- Independent reviewer must have opened this exact clean revision. Customer
-- ownership alone allows no document bytes before explicit release.
CREATE FUNCTION public.medical_storage_release(c text,o uuid,k text,rev integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d medical_storage.document; a uuid:=medical_authority.actor(); recipient uuid;
BEGIN
  IF medical_authority.allowed(c,o,'reviewer') IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
  SELECT * INTO d FROM medical_storage.document WHERE company=c AND order_id=o AND slot=k
    AND base=rev-1 AND current_revision AND verdict='clean' FOR UPDATE;
  IF NOT FOUND OR d.actor=a OR NOT EXISTS(SELECT FROM medical_storage.audit WHERE document=d.id AND actor=a AND action='read') THEN
    RAISE insufficient_privilege;
  END IF;
  SELECT customer INTO STRICT recipient FROM medical_authority.order_binding WHERE company=c AND order_id=o;
  IF d.released_to IS NULL THEN
    UPDATE medical_storage.document SET released_to=recipient WHERE id=d.id;
    INSERT INTO medical_storage.audit(document,actor,action) VALUES(d.id,a,'customer_released');
  END IF;
  RETURN true;
END $$;

CREATE FUNCTION public.medical_storage_ticket(c text,o uuid,k text,rev integer) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d medical_storage.document; token uuid; a uuid:=medical_authority.actor();
BEGIN
  SELECT * INTO d FROM medical_storage.document WHERE company=c AND order_id=o AND slot=k AND base=rev-1 AND current_revision;
  IF NOT FOUND OR medical_storage.can_read(d) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
  INSERT INTO medical_storage.ticket(document,actor,session_id) VALUES(d.id,a,(auth.jwt()->>'session_id')::uuid) RETURNING id INTO token;
  INSERT INTO medical_storage.audit(document,actor,action) VALUES(d.id,a,'issued');
  RETURN token;
END $$;

-- The broker preloads bytes once, then redeems and audits immediately before serving.
CREATE FUNCTION public.medical_storage_open(token uuid,redeem boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t medical_storage.ticket; d medical_storage.document; a uuid:=medical_authority.actor();
BEGIN
  SELECT * INTO t FROM medical_storage.ticket WHERE id=token AND actor=a AND session_id::text=auth.jwt()->>'session_id' AND NOT used AND expires>clock_timestamp() FOR UPDATE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  SELECT * INTO STRICT d FROM medical_storage.document WHERE id=t.document FOR SHARE;
  IF medical_storage.can_read(d) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
  IF redeem IS TRUE THEN
    UPDATE medical_storage.ticket SET used=true WHERE id=token;
    INSERT INTO medical_storage.audit(document,actor,action) VALUES(d.id,a,'read');
  END IF;
  RETURN jsonb_build_object('id',d.id,'digest',d.digest,'bytes',d.bytes,'mime',d.mime);
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA medical_storage FROM PUBLIC,anon,authenticated,service_role;
DO $$
DECLARE f regprocedure;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.medical_storage_capture(text,uuid,integer)'::regprocedure,
    'public.medical_storage_reserve(text,uuid,text,integer,text,uuid,text,integer,text,uuid)'::regprocedure,
    'public.medical_storage_finish(uuid)'::regprocedure,'public.medical_storage_release(text,uuid,text,integer)'::regprocedure,'public.medical_storage_ticket(text,uuid,text,integer)'::regprocedure,
    'public.medical_storage_open(uuid,boolean)'::regprocedure,'public.medical_storage_screen(uuid,text,text)'::regprocedure] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',f);
    IF f='public.medical_storage_screen(uuid,text,text)'::regprocedure THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f);
    ELSE EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f); END IF;
  END LOOP;
END $$;
COMMIT;

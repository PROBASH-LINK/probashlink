BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';

-- gate-b-authority.sql
SET LOCAL search_path=pg_catalog,public;
-- Central only. New grants/bindings are empty. Run only after independent hosted approval.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

CREATE SCHEMA medical_authority;
REVOKE ALL ON SCHEMA medical_authority FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE medical_authority.tenant (
  company text PRIMARY KEY REFERENCES central_services_private.company_config(company),
  tenant_key uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()
);
INSERT INTO medical_authority.tenant(company)
SELECT c.company FROM central_services_private.company_config c
JOIN lead_routing.agency a ON a.id=c.company
WHERE c.company IN ('alislah','ayman','mahmuda','srp','thawabet');
DO $$ BEGIN
  IF (SELECT count(*) FROM medical_authority.tenant)<>5 THEN
    RAISE EXCEPTION 'CENTRAL_MEDICAL_COMPANY_CATALOG_DRIFT';
  END IF;
END $$;

CREATE TABLE medical_authority.order_binding (
  company text NOT NULL REFERENCES medical_authority.tenant,
  order_id uuid NOT NULL,
  customer uuid NOT NULL REFERENCES customer_private.accounts(user_id),
  cycle integer NOT NULL,
  display_id text GENERATED ALWAYS AS ('MED-' || order_id::text) STORED UNIQUE,
  -- Independent opaque verification reference from enrollment; never a phone, passport or invite.
  evidence_id uuid NOT NULL UNIQUE,
  PRIMARY KEY(company,order_id),
  FOREIGN KEY(company,order_id) REFERENCES central_services_private.orders(company,id)
);
CREATE INDEX order_customer ON medical_authority.order_binding(company,customer);
CREATE FUNCTION medical_authority.validate_binding() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP<>'INSERT' THEN
    RAISE EXCEPTION 'Order ownership is immutable' USING ERRCODE='23514';
  END IF;
  PERFORM 1 FROM customer_private.accounts WHERE user_id=NEW.customer AND company=NEW.company AND active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unverified customer binding' USING ERRCODE='23514'; END IF;
  PERFORM 1 FROM central_services_private.orders WHERE company=NEW.company AND id=NEW.order_id
    AND service='medical' AND is_current AND cycle=NEW.cycle FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid Medical order binding' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER validate_binding BEFORE INSERT OR UPDATE OR DELETE ON medical_authority.order_binding
FOR EACH ROW EXECUTE FUNCTION medical_authority.validate_binding();

CREATE TABLE medical_authority.institution (
  company text NOT NULL REFERENCES medical_authority.tenant,
  id uuid NOT NULL,
  evidence_id uuid NOT NULL UNIQUE,
  revoked_at timestamptz,
  PRIMARY KEY(company,id)
);
CREATE TABLE medical_authority.partner_member (
  company text NOT NULL, institution uuid NOT NULL,
  subject uuid NOT NULL REFERENCES auth.users(id),
  expires_at timestamptz NOT NULL, revoked_at timestamptz,
  evidence_id uuid NOT NULL UNIQUE,
  PRIMARY KEY(company,institution,subject),
  FOREIGN KEY(company,institution) REFERENCES medical_authority.institution(company,id)
);
CREATE INDEX partner_subject ON medical_authority.partner_member(company,subject);
CREATE TABLE medical_authority.assignment (
  company text NOT NULL, order_id uuid NOT NULL, id uuid PRIMARY KEY,
  institution uuid NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz,
  FOREIGN KEY(company,order_id) REFERENCES medical_authority.order_binding,
  FOREIGN KEY(company,institution) REFERENCES medical_authority.institution(company,id)
);
CREATE UNIQUE INDEX active_order_assignment ON medical_authority.assignment(company,order_id) WHERE revoked_at IS NULL;
CREATE INDEX assigned_institution ON medical_authority.assignment(company,institution);
CREATE TABLE medical_authority.manager (
  singleton boolean PRIMARY KEY CHECK(singleton),
  subject uuid NOT NULL REFERENCES auth.users(id)
);
CREATE TABLE medical_authority.staff_grant (
  company text NOT NULL REFERENCES medical_authority.tenant,
  subject uuid NOT NULL REFERENCES auth.users(id),
  purpose text NOT NULL CHECK (purpose IN ('manager','reviewer','maker','checker','poster')),
  evidence_id uuid NOT NULL UNIQUE, expires_at timestamptz NOT NULL, revoked_at timestamptz,
  PRIMARY KEY(company,subject,purpose)
);

-- Supabase verifies the JWT signature; the subject/session must still exist on every call.
-- S11's employee-onboarding checks apply independently to staff; customers/partners do not join staff.
CREATE FUNCTION medical_authority.actor() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT u.id FROM auth.users u JOIN auth.sessions s ON s.user_id=u.id
  WHERE u.id=auth.uid() AND s.id::text=auth.jwt()->>'session_id'
    AND auth.jwt()->>'role'='authenticated' AND auth.jwt()->>'aal' IN ('aal1','aal2')
    AND CASE WHEN auth.jwt()->>'exp' ~ '^[0-9]{1,12}$'
         THEN (auth.jwt()->>'exp')::bigint > extract(epoch FROM statement_timestamp()) ELSE false END
    AND u.confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND u.is_anonymous IS FALSE
    AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
    AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
$$;

CREATE FUNCTION medical_authority.current_order(p_company text,p_order uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS (SELECT FROM central_services_private.orders o JOIN medical_authority.order_binding b
   ON (o.company,o.id,o.cycle)=(b.company,b.order_id,b.cycle)
   WHERE b.company=p_company AND b.order_id=p_order AND o.service='medical' AND o.is_current)
$$;

CREATE FUNCTION medical_authority.assignment_id(p_company text,p_order uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT a.id FROM medical_authority.assignment a
 JOIN medical_authority.institution i ON (i.company,i.id)=(a.company,a.institution)
 JOIN medical_authority.partner_member m ON (m.company,m.institution)=(i.company,i.id)
 WHERE a.company=p_company AND a.order_id=p_order AND m.subject=medical_authority.actor()
   AND medical_authority.current_order(p_company,p_order) AND a.revoked_at IS NULL
   AND a.expires_at>statement_timestamp() AND i.revoked_at IS NULL
   AND m.revoked_at IS NULL AND m.expires_at>statement_timestamp()
$$;

-- Revalidate a previously recorded actor's current grants at posting. This function
-- takes an explicit subject, so no direct client execution is granted.
CREATE FUNCTION medical_authority.has_staff(p_company text,p_subject uuid,p_purpose text) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT EXISTS (
    SELECT FROM medical_authority.staff_grant g JOIN app_private.s11_agency_grants a
      ON a.user_id=g.subject AND a.agency_id=g.company
    JOIN app_private.s11_role_grants r ON (r.user_id,r.role)=(a.user_id,a.role)
    WHERE g.company=p_company AND g.subject=p_subject AND g.purpose=p_purpose
      AND g.revoked_at IS NULL AND g.expires_at>statement_timestamp()
      AND EXISTS (SELECT FROM auth.users u WHERE u.id=p_subject AND u.confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND u.is_anonymous IS FALSE AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp()))
      AND a.state='active' AND r.state='active'
      AND (a.expires_at IS NULL OR a.expires_at>statement_timestamp())
      AND (r.expires_at IS NULL OR r.expires_at>statement_timestamp())
      AND ((p_purpose='manager' AND a.role IN ('central_admin','agency_admin','operations_staff')
            AND EXISTS (SELECT FROM medical_authority.manager WHERE subject=p_subject))
        OR (p_purpose='reviewer' AND a.role IN ('central_admin','agency_admin','operations_staff'))
        OR (p_purpose IN ('maker','checker','poster') AND a.role IN ('central_admin','agency_admin','finance_staff'))));
$$;

CREATE FUNCTION medical_authority.allowed(p_company text,p_order uuid,p_purpose text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE who uuid := medical_authority.actor();
BEGIN
  IF who IS NULL OR NOT medical_authority.current_order(p_company,p_order) THEN RETURN false; END IF;
  IF p_purpose='customer' THEN
    RETURN EXISTS (SELECT FROM medical_authority.order_binding b JOIN customer_private.accounts a
      ON (a.company,a.user_id)=(b.company,b.customer)
      WHERE b.company=p_company AND b.order_id=p_order AND a.user_id=who AND a.active);
  ELSIF p_purpose='partner' THEN
    RETURN medical_authority.assignment_id(p_company,p_order) IS NOT NULL;
  END IF;
  IF app_private.s11_actor() IS DISTINCT FROM who THEN RETURN false; END IF;
  IF p_purpose='master' THEN RETURN app_private.s11_master(who) IS TRUE; END IF;
  RETURN medical_authority.has_staff(p_company,who,p_purpose);
END $$;

ALTER TABLE medical_authority.tenant ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_authority.order_binding ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_authority.institution ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_authority.partner_member ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_authority.assignment ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_authority.manager ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_authority.staff_grant ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA medical_authority FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA medical_authority FROM PUBLIC,anon,authenticated,service_role;

-- Only this narrow caller-bound projection is exposed. Never project contact or clinical details.
CREATE FUNCTION public.medical_order_scope(p_company text,p_order uuid,p_purpose text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT display_id FROM medical_authority.order_binding WHERE company=p_company AND order_id=p_order
   AND medical_authority.allowed(p_company,p_order,p_purpose)
$$;
REVOKE ALL ON FUNCTION public.medical_order_scope(text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.medical_order_scope(text,uuid,text) TO authenticated;

-- document-revision-proposal.sql
SET LOCAL search_path=pg_catalog,public;
-- Disposable PostgreSQL fixture and review proposal. Join the verified
-- Central order/assignment and short-lived Auth policy before hosted use.
CREATE SCHEMA medical_documents_review;
REVOKE ALL ON SCHEMA medical_documents_review FROM PUBLIC;

CREATE TABLE medical_documents_review.task (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL UNIQUE,
  organization uuid NOT NULL,
  sector text NOT NULL CHECK (sector = 'medical'),
  customer uuid NOT NULL,
  partner uuid NOT NULL,
  assigned boolean NOT NULL,
  fee_minor integer NOT NULL CHECK (fee_minor BETWEEN 0 AND 50000),
  completed_at timestamptz
);
CREATE TABLE medical_documents_review.reviewer (
  task_id uuid NOT NULL REFERENCES medical_documents_review.task,
  principal uuid NOT NULL,
  purpose text NOT NULL CHECK (purpose = 'document_review'),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY(task_id,principal)
);
CREATE TABLE medical_documents_review.revision (
  task_id uuid NOT NULL REFERENCES medical_documents_review.task,
  kind text NOT NULL CHECK (kind IN ('passport_scan','passport_size_photo','guided_camera_photo')),
  revision integer NOT NULL CHECK (revision > 0),
  uploader uuid NOT NULL,
  is_current boolean NOT NULL,
  state text NOT NULL CHECK (state IN ('uploaded','checking','verification_pending','quarantined','verified','rejected','replacement_required','superseded')),
  capture_session uuid,
  -- Existing direct-camera rows retain their original capture_session. Gallery
  -- intake must be explicitly selected by the trusted writer and cannot carry
  -- a camera attestation. Both paths enter the same independent review.
  gallery_selected boolean NOT NULL DEFAULT false,
  acquisition_source text GENERATED ALWAYS AS (CASE
    WHEN gallery_selected THEN 'gallery' WHEN capture_session IS NOT NULL THEN 'guided_camera'
    ELSE 'upload' END) STORED,
  CHECK ((kind='guided_camera_photo')=(gallery_selected OR capture_session IS NOT NULL)),
  CHECK (NOT gallery_selected OR capture_session IS NULL),
  -- Opaque object references live in a separate private gateway mapping.
  PRIMARY KEY(task_id,kind,revision)
);
-- Replacement appends a revision. Updates may change review or current-revision
-- status, while identity and original camera/gallery provenance stay fixed.
CREATE FUNCTION medical_documents_review.preserve_provenance() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF (NEW.task_id,NEW.kind,NEW.revision,NEW.uploader,NEW.capture_session,NEW.gallery_selected)
    IS DISTINCT FROM (OLD.task_id,OLD.kind,OLD.revision,OLD.uploader,OLD.capture_session,OLD.gallery_selected)
    THEN RAISE EXCEPTION 'DOCUMENT_PROVENANCE_IMMUTABLE' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER preserve_document_provenance BEFORE UPDATE OF task_id,kind,revision,uploader,capture_session,gallery_selected
ON medical_documents_review.revision FOR EACH ROW EXECUTE FUNCTION medical_documents_review.preserve_provenance();
CREATE UNIQUE INDEX one_current_medical_document
ON medical_documents_review.revision(task_id,kind) WHERE is_current;
CREATE TABLE medical_documents_review.payable (
  task_id uuid PRIMARY KEY REFERENCES medical_documents_review.task,
  amount_minor integer NOT NULL CHECK (amount_minor BETWEEN 0 AND 50000),
  created_at timestamptz NOT NULL
);
CREATE TABLE medical_documents_review.outbox (
  task_id uuid NOT NULL REFERENCES medical_documents_review.task,
  kind text NOT NULL,
  recorded_at timestamptz NOT NULL,
  PRIMARY KEY(task_id,kind)
);

ALTER TABLE medical_documents_review.task ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_documents_review.reviewer ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_documents_review.revision ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_documents_review.payable ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_documents_review.outbox ENABLE ROW LEVEL SECURITY;

CREATE POLICY document_reviewer_own_grant ON medical_documents_review.reviewer
FOR SELECT TO authenticated USING (principal = (SELECT auth.uid()) AND expires_at > now());
CREATE POLICY medical_document_task_scope ON medical_documents_review.task
FOR SELECT TO authenticated USING (
  customer = (SELECT auth.uid())
  OR (assigned AND partner = (SELECT auth.uid()))
  OR EXISTS (SELECT 1 FROM medical_documents_review.reviewer g
             WHERE g.task_id = id AND g.principal = (SELECT auth.uid())
               AND g.purpose = 'document_review' AND g.expires_at > now())
);
CREATE POLICY medical_document_revision_scope ON medical_documents_review.revision
FOR SELECT TO authenticated USING (
  is_current AND EXISTS (SELECT 1 FROM medical_documents_review.task t WHERE t.id = task_id
    AND ((t.assigned AND t.partner = (SELECT auth.uid())) OR EXISTS (
      SELECT 1 FROM medical_documents_review.reviewer g WHERE g.task_id = t.id
        AND g.principal = (SELECT auth.uid()) AND g.expires_at > now())))
);

-- Service-side reservation pattern. This review function has no public grant.
-- Call after a separate reviewer has redeemed access to this exact revision
-- and the server validated the evidence and assignment in the same transaction.
CREATE FUNCTION medical_documents_review.verify_current(
  ref uuid, doc_kind text, doc_revision integer, review_by uuid
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  t medical_documents_review.task%ROWTYPE;
  observed timestamptz := clock_timestamp();
BEGIN
  SELECT * INTO t FROM medical_documents_review.task WHERE id = ref FOR UPDATE;
  IF NOT FOUND OR NOT t.assigned OR NOT EXISTS (
    SELECT 1 FROM medical_documents_review.reviewer WHERE task_id = ref AND principal = review_by AND expires_at > observed
  ) THEN RETURN false; END IF;
  UPDATE medical_documents_review.revision SET state = 'verified'
    WHERE task_id = ref AND kind = doc_kind AND revision = doc_revision
      AND is_current AND uploader <> review_by AND state = 'verification_pending';
  IF NOT FOUND THEN RETURN false; END IF;
  IF (SELECT count(*) FROM medical_documents_review.revision
      WHERE task_id = ref AND is_current AND state = 'verified') = 3 THEN
    UPDATE medical_documents_review.task SET completed_at = COALESCE(completed_at, observed) WHERE id = ref;
    INSERT INTO medical_documents_review.payable VALUES(ref,t.fee_minor,observed) ON CONFLICT DO NOTHING;
    INSERT INTO medical_documents_review.outbox VALUES(ref,'collection_completed',observed) ON CONFLICT DO NOTHING;
  END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION medical_documents_review.verify_current(uuid,text,integer,uuid) FROM PUBLIC;

-- gate-b-storage.sql
SET LOCAL search_path=pg_catalog,public;
-- Local candidate, after gate-b-authority.sql. Run atomically with a reviewed
-- DDL operator. No legacy bucket, object, revision, grant or ledger is changed.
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

-- gate-b-finance-source.sql
SET LOCAL search_path=pg_catalog,public;
-- Apply after gate-b-authority and document-revision, before payment-settlement.
SET LOCAL lock_timeout='2s';
CREATE ROLE medical_finance_evidence NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE SCHEMA medical_finance_source;
REVOKE ALL ON SCHEMA medical_finance_source FROM PUBLIC,anon,authenticated,service_role;

-- A FK target for the accepted review schema. Values are derived exclusively
-- from the canonical compound key and its Medical tenant, never caller input.
CREATE TABLE medical_finance_source.order_authority (
  order_id text PRIMARY KEY, org uuid NOT NULL, sector text NOT NULL CHECK(sector='medical'),
  customer uuid NOT NULL, active_partner uuid, company text NOT NULL, central_order uuid NOT NULL,
  UNIQUE(order_id,org,sector), UNIQUE(company,central_order),
  FOREIGN KEY(company,central_order) REFERENCES medical_authority.order_binding(company,order_id)
);
CREATE FUNCTION medical_finance_source.bind_order() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  INSERT INTO medical_finance_source.order_authority(order_id,org,sector,customer,company,central_order)
    SELECT NEW.display_id,t.tenant_key,'medical',NEW.customer,NEW.company,NEW.order_id
    FROM medical_authority.tenant t WHERE t.company=NEW.company;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER finance_order_binding AFTER INSERT ON medical_authority.order_binding
FOR EACH ROW EXECUTE FUNCTION medical_finance_source.bind_order();
INSERT INTO medical_finance_source.order_authority(order_id,org,sector,customer,company,central_order)
SELECT b.display_id,t.tenant_key,'medical',b.customer,b.company,b.order_id
FROM medical_authority.order_binding b JOIN medical_authority.tenant t USING(company);

CREATE TABLE medical_finance_source.verified_payment (
  provider text NOT NULL,event_key text NOT NULL,transaction_key text NOT NULL,
  order_id text NOT NULL,org uuid NOT NULL,sector text NOT NULL CHECK(sector='medical'),
  currency text NOT NULL CHECK(currency='BDT'),amount_minor bigint NOT NULL CHECK(amount_minor>0),
  verified boolean NOT NULL CHECK(verified),central_id bigint NOT NULL,
  PRIMARY KEY(provider,event_key),
  FOREIGN KEY(order_id,org,sector) REFERENCES medical_finance_source.order_authority(order_id,org,sector)
);
-- Independent business acceptance is tied to exact privately screened bytes.
CREATE TABLE medical_finance_source.document_acceptance (
  document uuid PRIMARY KEY REFERENCES medical_storage.document,
  task uuid NOT NULL REFERENCES medical_documents_review.task,
  reviewer uuid NOT NULL REFERENCES auth.users, reviewed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE medical_finance_source.document_acceptance ENABLE ROW LEVEL SECURITY;
-- Institution is the beneficiary. Individual members receive access only through
-- the live order/assignment check in the final finance package.
CREATE VIEW medical_finance_source.collection_payable WITH (security_barrier=true) AS
SELECT o.order_id,o.org,o.sector,'BDT'::text currency,'medical_document_collection'::text purpose,
  'PAY-'||t.id::text payable_ref,'DOC-'||o.order_id task_id,a.institution partner,p.amount_minor,
  t.assigned AND t.completed_at IS NOT NULL AND a.revoked_at IS NULL AND a.expires_at>now()
    AND i.revoked_at IS NULL AS eligible,
  (SELECT count(*) FROM medical_finance_source.document_acceptance e JOIN medical_storage.document d ON d.id=e.document
   WHERE e.task=t.id AND (d.company,d.order_id,d.assignment)=(a.company,a.order_id,a.id)
     AND d.current_revision AND d.finalized AND d.verdict='clean')<>3 AS on_hold
FROM medical_finance_source.order_authority o
JOIN medical_documents_review.task t ON t.order_id=o.central_order AND t.organization=o.org AND t.customer=o.customer
JOIN medical_documents_review.payable p ON p.task_id=t.id AND p.amount_minor=t.fee_minor
JOIN medical_authority.assignment a ON a.company=o.company AND a.order_id=o.central_order AND a.institution=t.partner AND a.revoked_at IS NULL
JOIN medical_authority.institution i ON i.company=a.company AND i.id=a.institution;

ALTER TABLE medical_finance_source.order_authority ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_finance_source.verified_payment ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA medical_finance_source FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA medical_finance_source FROM PUBLIC,anon,authenticated,service_role;

-- payment-settlement-proposal.sql
SET LOCAL search_path=pg_catalog,public;
-- Sprint 26 review proposal. Only the disposable PostgreSQL test supplies the
-- medical_finance_source contract. This is deliberately outside migrations.
-- Canonical order IDs retain their MED- prefix. Amounts are integer BDT poisha.
-- Production prerequisites: genuine Auth subject, active sector/org grants,
-- verified provider signature and account, a Medical-capable Central receipt
-- and posting adapter, and the original Sprint 25 task/payable provenance.
-- In Central, app_private.s18_post_receipt calls public.s15_staff_receipt_create,
-- which calls public.app_receipt_accounts_create and verifies public.money_receipts
-- plus app_private.s15_posted_requests. That path requires a recruiting passport,
-- active CASH account, Visa Payment and a partial amount strictly below due.
-- A Medical adapter requires separate review. Never substitute a passport ID or
-- synthesize a native receipt. All read models named medical_finance_source.* in
-- this proposal are trusted attestations; clients have no privileges on them.
-- Scope rollback: withdraw the new role/function grants and disable adapters.
-- Preserve original Central evidence, historical links, approvals and postings.
-- Current due = quote - downward credits - original receipt. A posted refund
-- reduces billed and net received equally. One refund can reference a receipt.
CREATE SCHEMA medical_finance_review;
REVOKE ALL ON SCHEMA medical_finance_review FROM PUBLIC;
SET LOCAL search_path = medical_finance_review, pg_catalog;

CREATE TABLE price_version (
  org uuid NOT NULL, version text NOT NULL CHECK (btrim(version) <> ''),
  currency text NOT NULL CHECK (currency='BDT'), package_minor bigint NOT NULL CHECK (package_minor BETWEEN 1 AND 100000000000),
  estimated_medical_minor bigint NOT NULL CHECK (estimated_medical_minor>=0),
  estimated_appointment_minor bigint NOT NULL CHECK (estimated_appointment_minor>=0),
  CHECK (estimated_medical_minor + estimated_appointment_minor <= package_minor),
  PRIMARY KEY (org,version)
);
CREATE TABLE order_terms (
  order_id text PRIMARY KEY, org uuid NOT NULL, sector text NOT NULL CHECK (sector='medical'),
  version text NOT NULL, UNIQUE (order_id,org),
  FOREIGN KEY (org,version) REFERENCES price_version,
  FOREIGN KEY (order_id,org,sector) REFERENCES medical_finance_source.order_authority(order_id,org,sector)
);
CREATE TABLE purpose_grant (
  org uuid NOT NULL, principal uuid NOT NULL, sector text NOT NULL CHECK (sector='medical'),
  purpose text NOT NULL CHECK (purpose IN ('customer','partner','report','make','check','post')),
  expires_at timestamptz NOT NULL, PRIMARY KEY (org,principal,purpose)
);
CREATE TABLE receipt_link (
  central_id bigint PRIMARY KEY CHECK (central_id>0), org uuid NOT NULL, order_id text NOT NULL UNIQUE,
  amount_minor bigint NOT NULL CHECK (amount_minor>0), currency text NOT NULL CHECK (currency='BDT'),
  provider text NOT NULL CHECK (btrim(provider)<>''), transaction_key text NOT NULL CHECK (btrim(transaction_key)<>''), UNIQUE (provider,transaction_key),
  FOREIGN KEY (order_id,org) REFERENCES order_terms(order_id,org),
  FOREIGN KEY (central_id) REFERENCES public.money_receipts(id)
);
CREATE TABLE provider_event (
  provider text NOT NULL, event_key text NOT NULL CHECK (btrim(event_key)<>''), central_id bigint NOT NULL REFERENCES receipt_link,
  PRIMARY KEY (provider,event_key)
);
CREATE TABLE payable_link (
  payable_ref text PRIMARY KEY, task_id text NOT NULL UNIQUE, org uuid NOT NULL,
  order_id text NOT NULL UNIQUE, partner uuid NOT NULL, amount_minor bigint NOT NULL CHECK (amount_minor BETWEEN 0 AND 50000),
  currency text NOT NULL CHECK (currency='BDT'), FOREIGN KEY (order_id,org) REFERENCES order_terms(order_id,org)
);
CREATE TABLE request (
  id uuid PRIMARY KEY, order_id text NOT NULL, org uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('medical_expense','appointment_expense','settlement','refund','adjustment')),
  source_ref text NOT NULL CHECK (source_ref ~ '^[a-zA-Z0-9_.:-]{1,128}$'),
  reason text NOT NULL CHECK (reason ~ '^[a-z][a-z0-9_]{2,63}$'),
  amount_minor bigint NOT NULL CHECK (amount_minor BETWEEN 1 AND 100000000000),
  maker uuid NOT NULL, checker uuid, poster uuid,
  state text NOT NULL CHECK (state IN ('proposed','approved','rejected','posted')),
  created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz, posted_at timestamptz,
  CHECK (maker IS DISTINCT FROM checker AND maker IS DISTINCT FROM poster),
  CHECK (poster IS NULL OR poster IS DISTINCT FROM checker),
  CHECK ((state='proposed')=(checker IS NULL) AND (state='posted')=(poster IS NOT NULL)),
  FOREIGN KEY (order_id,org) REFERENCES order_terms(order_id,org)
);
CREATE INDEX request_order_state ON request(order_id,state,kind);
CREATE UNIQUE INDEX active_source_once ON request(org,kind,source_ref)
WHERE state<>'rejected';
CREATE TABLE journal_link (
  request_id uuid PRIMARY KEY REFERENCES request, central_post_ref text NOT NULL UNIQUE,
  posted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE audit (
  request_id uuid NOT NULL REFERENCES request, action text NOT NULL,
  principal uuid NOT NULL, observed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (request_id,action)
);

CREATE FUNCTION immutable() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN RAISE EXCEPTION 'IMMUTABLE_FINANCE_EVIDENCE' USING ERRCODE='23514'; END $$;
DO $$
DECLARE rel text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['price_version','order_terms','receipt_link','provider_event','payable_link','journal_link','audit'] LOOP
    EXECUTE format('CREATE TRIGGER immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION medical_finance_review.immutable()',rel);
  END LOOP;
  FOREACH rel IN ARRAY ARRAY['price_version','order_terms','purpose_grant','receipt_link','provider_event','payable_link','request','journal_link','audit'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',rel);
  END LOOP;
END $$;

-- Principals and source subjects are resolved by the server. Definer helpers
-- live in this private schema and cannot reveal another subject's grant.
CREATE FUNCTION has_purpose(p_org uuid,p_purpose text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(SELECT FROM medical_finance_review.purpose_grant
    WHERE org=p_org AND principal=(SELECT auth.uid()) AND sector='medical'
      AND purpose=p_purpose AND expires_at>statement_timestamp())
$$;
CREATE FUNCTION visible(p_order text,p_org uuid,p_audience text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS (SELECT FROM medical_finance_source.order_authority a
    WHERE a.order_id=p_order AND a.org=p_org AND a.sector='medical'
      AND CASE p_audience
        WHEN 'customer' THEN a.customer=(SELECT auth.uid()) AND medical_finance_review.has_purpose(a.org,'customer')
        WHEN 'partner' THEN a.active_partner=(SELECT auth.uid()) AND medical_finance_review.has_purpose(a.org,'partner')
        WHEN 'report' THEN medical_finance_review.has_purpose(a.org,'report')
        ELSE false END)
$$;
CREATE POLICY receipt_read ON receipt_link FOR SELECT TO authenticated USING (
  medical_finance_review.visible(order_id,org,'customer') OR medical_finance_review.visible(order_id,org,'report')
);
CREATE POLICY payable_read ON payable_link FOR SELECT TO authenticated USING (
  (partner=(SELECT auth.uid()) AND medical_finance_review.visible(order_id,org,'partner'))
  OR medical_finance_review.visible(order_id,org,'report')
);
CREATE POLICY request_read ON request FOR SELECT TO authenticated USING (medical_finance_review.visible(order_id,org,'report'));

-- Coordinate hosted grant revocation with verification and posting.
CREATE FUNCTION require_grant(p_org uuid,p_principal uuid,p_purpose text) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  PERFORM 1 FROM medical_finance_review.purpose_grant g WHERE g.org=p_org AND g.sector='medical'
    AND g.principal=p_principal AND g.purpose=p_purpose AND g.expires_at>clock_timestamp() FOR SHARE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
END $$;

-- Only an independently authenticated evidence adapter may call these two
-- functions. It supplies identifiers; verified terms come from source relations.
CREATE FUNCTION admit_payment(p_provider text,p_event text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE e medical_finance_source.verified_payment; r medical_finance_review.receipt_link;
  receipt_amount numeric; quote bigint; credits bigint; seen bigint;
BEGIN
  SELECT * INTO e FROM medical_finance_source.verified_payment
    WHERE provider=p_provider AND event_key=p_event AND sector='medical' AND currency='BDT' AND verified IS TRUE FOR SHARE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  SELECT p.package_minor INTO quote FROM medical_finance_review.order_terms t JOIN medical_finance_review.price_version p
    ON (p.org,p.version)=(t.org,t.version) WHERE (t.order_id,t.org)=(e.order_id,e.org) FOR UPDATE OF t;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  -- Protected bridge vouches for sector, order, org, provider and native row;
  -- verify the actual Central identity, status and major/minor conversion here.
  SELECT m.amount INTO receipt_amount FROM public.money_receipts m WHERE m.id=e.central_id AND m.status='Approved' FOR SHARE;
  IF NOT FOUND OR receipt_amount*100 IS DISTINCT FROM e.amount_minor::numeric OR e.amount_minor<=0
    THEN RAISE EXCEPTION 'RECEIPT_BINDING_UNCONFIRMED' USING ERRCODE='23514'; END IF;
  SELECT * INTO r FROM medical_finance_review.receipt_link WHERE provider=p_provider AND transaction_key=e.transaction_key;
  IF FOUND THEN
    IF (r.central_id,r.order_id,r.org,r.amount_minor) IS DISTINCT FROM (e.central_id,e.order_id,e.org,e.amount_minor)
      THEN RAISE EXCEPTION 'TRANSACTION_CONFLICT' USING ERRCODE='23514'; END IF;
  ELSE
    SELECT coalesce(sum(amount_minor),0) INTO credits FROM medical_finance_review.request
      WHERE order_id=e.order_id AND kind='adjustment' AND state='posted';
    IF e.amount_minor<>quote-credits THEN RAISE EXCEPTION 'AMOUNT_NOT_REMAINING_DUE' USING ERRCODE='23514'; END IF;
    INSERT INTO medical_finance_review.receipt_link VALUES(e.central_id,e.org,e.order_id,e.amount_minor,e.currency,p_provider,e.transaction_key);
  END IF;
  INSERT INTO medical_finance_review.provider_event VALUES(p_provider,p_event,e.central_id) ON CONFLICT DO NOTHING;
  SELECT central_id INTO seen FROM medical_finance_review.provider_event WHERE (provider,event_key)=(p_provider,p_event);
  IF seen IS DISTINCT FROM e.central_id THEN RAISE EXCEPTION 'EVENT_CONFLICT' USING ERRCODE='23514'; END IF;
  RETURN e.central_id;
END $$;

CREATE FUNCTION bind_payable(p_order text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s medical_finance_source.collection_payable; old medical_finance_review.payable_link;
BEGIN
  PERFORM 1 FROM medical_finance_review.order_terms WHERE order_id=p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  SELECT p.* INTO s FROM medical_finance_source.collection_payable p JOIN medical_finance_review.order_terms t
    ON (t.order_id,t.org)=(p.order_id,p.org)
    WHERE p.order_id=p_order AND p.sector='medical' AND p.currency='BDT' AND p.eligible AND NOT p.on_hold
      AND p.purpose='medical_document_collection' AND p.task_id='DOC-'||p.order_id AND p.amount_minor BETWEEN 0 AND 50000 FOR SHARE OF p;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  INSERT INTO medical_finance_review.payable_link VALUES(s.payable_ref,s.task_id,s.org,s.order_id,s.partner,s.amount_minor,s.currency)
    ON CONFLICT (order_id) DO NOTHING;
  SELECT * INTO STRICT old FROM medical_finance_review.payable_link WHERE order_id=p_order;
  IF (old.payable_ref,old.task_id,old.partner,old.amount_minor) IS DISTINCT FROM (s.payable_ref,s.task_id,s.partner,s.amount_minor)
    THEN RAISE EXCEPTION 'PAYABLE_SOURCE_CHANGED' USING ERRCODE='23514'; END IF;
  RETURN old.payable_ref;
END $$;

-- Revalidate terms in both the proposal and explicit posting transactions.
CREATE FUNCTION check_terms(r medical_finance_review.request) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE original bigint; received bigint; credits bigint; quote bigint; expenses bigint; bound_payable text;
BEGIN
  SELECT p.package_minor INTO STRICT quote FROM medical_finance_review.order_terms t JOIN medical_finance_review.price_version p
    ON (p.org,p.version)=(t.org,t.version) WHERE (t.order_id,t.org)=(r.order_id,r.org) FOR UPDATE OF t;
  IF r.kind='refund' THEN
    SELECT amount_minor INTO original FROM medical_finance_review.receipt_link
      WHERE order_id=r.order_id AND org=r.org AND central_id::text=r.source_ref;
    IF original IS NULL OR r.amount_minor>original THEN RAISE EXCEPTION 'INVALID_REFUND' USING ERRCODE='23514'; END IF;
  ELSIF r.kind='adjustment' THEN
    SELECT coalesce(sum(amount_minor),0) INTO received FROM medical_finance_review.receipt_link WHERE order_id=r.order_id;
    SELECT coalesce(sum(amount_minor),0) INTO credits FROM medical_finance_review.request
      WHERE order_id=r.order_id AND kind='adjustment' AND state='posted';
    IF r.amount_minor>quote-credits-received THEN RAISE EXCEPTION 'CREDIT_EXCEEDS_DUE' USING ERRCODE='23514'; END IF;
  ELSIF r.kind='settlement' THEN
    bound_payable:=medical_finance_review.bind_payable(r.order_id);
    IF bound_payable IS DISTINCT FROM r.source_ref
      OR NOT EXISTS (SELECT FROM medical_finance_review.payable_link
        WHERE org=r.org AND order_id=r.order_id AND payable_ref=r.source_ref AND amount_minor=r.amount_minor)
      THEN RAISE EXCEPTION 'INVALID_SETTLEMENT' USING ERRCODE='23514'; END IF;
  ELSE
    SELECT coalesce(sum(amount_minor),0) INTO expenses FROM medical_finance_review.request
      WHERE order_id=r.order_id AND kind=r.kind AND state='posted';
    IF expenses+r.amount_minor>100000000000 THEN RAISE EXCEPTION 'EXPENSE_LIMIT' USING ERRCODE='23514'; END IF;
  END IF;
END $$;

CREATE FUNCTION submit(p_id uuid,p_org uuid,p_order text,p_kind text,p_source text,p_amount bigint,p_reason text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE who uuid:=auth.uid(); old medical_finance_review.request; supplied boolean;
BEGIN
  PERFORM medical_finance_review.require_grant(p_org,who,'make');
  PERFORM 1 FROM medical_finance_review.order_terms WHERE (order_id,org)=(p_order,p_org) FOR UPDATE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  INSERT INTO medical_finance_review.request(id,org,order_id,kind,source_ref,amount_minor,reason,maker,state)
    VALUES(p_id,p_org,p_order,p_kind,p_source,p_amount,p_reason,who,'proposed') ON CONFLICT(id) DO NOTHING;
  supplied:=FOUND;
  SELECT * INTO STRICT old FROM medical_finance_review.request WHERE id=p_id;
  IF (old.org,old.order_id,old.kind,old.source_ref,old.amount_minor,old.reason,old.maker) IS DISTINCT FROM
     (p_org,p_order,p_kind,p_source,p_amount,p_reason,who) THEN RAISE insufficient_privilege; END IF;
  IF supplied THEN PERFORM medical_finance_review.check_terms(old); END IF;
  INSERT INTO medical_finance_review.audit VALUES(p_id,'proposed',who,now()) ON CONFLICT DO NOTHING;
  RETURN p_id;
END $$;

CREATE FUNCTION decide(p_id uuid,p_approve boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE who uuid:=auth.uid(); r medical_finance_review.request; target text;
BEGIN
  IF p_approve IS NULL THEN RAISE invalid_parameter_value; END IF;
  target:=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END;
  SELECT * INTO r FROM medical_finance_review.request WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR who IS NULL OR r.maker=who THEN RAISE insufficient_privilege; END IF;
  PERFORM medical_finance_review.require_grant(r.org,who,'check');
  PERFORM medical_finance_review.require_grant(r.org,r.maker,'make');
  IF r.checker=who AND (r.state=target OR (r.state='posted' AND p_approve)) THEN RETURN r.state; END IF;
  IF r.state<>'proposed' THEN RAISE EXCEPTION 'DECISION_CONFLICT' USING ERRCODE='23514'; END IF;
  UPDATE medical_finance_review.request SET state=target,checker=who,decided_at=now() WHERE id=p_id;
  INSERT INTO medical_finance_review.audit VALUES(p_id,target,who,now());
  RETURN target;
END $$;

CREATE FUNCTION post(p_id uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE who uuid:=auth.uid(); r medical_finance_review.request; native_ref text;
BEGIN
  SELECT * INTO r FROM medical_finance_review.request WHERE id=p_id;
  IF NOT FOUND OR who IS NULL THEN RAISE insufficient_privilege; END IF;
  PERFORM medical_finance_review.require_grant(r.org,who,'post');
  -- All payment/credit/settlement operations take the order lock before the request.
  PERFORM 1 FROM medical_finance_review.order_terms WHERE (order_id,org)=(r.order_id,r.org) FOR UPDATE;
  SELECT * INTO STRICT r FROM medical_finance_review.request WHERE id=p_id FOR UPDATE;
  IF r.checker IS NULL OR who IN (r.maker,r.checker) OR r.state NOT IN ('approved','posted') THEN RAISE insufficient_privilege; END IF;
  PERFORM medical_finance_review.require_grant(r.org,r.maker,'make');
  PERFORM medical_finance_review.require_grant(r.org,r.checker,'check');
  IF r.state='posted' THEN
    IF who<>r.poster THEN RAISE insufficient_privilege; END IF;
    SELECT central_post_ref INTO STRICT native_ref FROM medical_finance_review.journal_link WHERE request_id=p_id;
    RETURN native_ref;
  END IF;
  IF EXISTS (SELECT FROM medical_finance_review.request WHERE org=r.org AND kind=r.kind AND source_ref=r.source_ref AND state='posted')
    THEN RAISE EXCEPTION 'SOURCE_ALREADY_POSTED' USING ERRCODE='23514'; END IF;
  PERFORM medical_finance_review.check_terms(r);
  -- Contract: Central atomically validates/documents these exact approved terms,
  -- three actors and native idempotency key, then returns the committed entry
  -- reference. Only the disposable test implements this port. No external I/O.
  native_ref:=medical_finance_source.post_approved(r.id,r.org,r.order_id,r.kind,r.source_ref,r.amount_minor,r.maker,r.checker,who);
  IF nullif(btrim(native_ref),'') IS NULL THEN RAISE EXCEPTION 'NO_CENTRAL_POST' USING ERRCODE='23514'; END IF;
  INSERT INTO medical_finance_review.journal_link VALUES(r.id,native_ref,now());
  UPDATE medical_finance_review.request SET state='posted',poster=who,posted_at=now() WHERE id=p_id;
  INSERT INTO medical_finance_review.audit VALUES(p_id,'posted',who,now());
  RETURN native_ref;
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA medical_finance_review FROM PUBLIC,authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA medical_finance_review FROM PUBLIC,authenticated;
GRANT USAGE ON SCHEMA medical_finance_review TO authenticated,medical_finance_evidence;
GRANT SELECT (central_id,org,order_id,amount_minor,currency) ON receipt_link TO authenticated;
GRANT SELECT (payable_ref,task_id,org,order_id,partner,amount_minor,currency) ON payable_link TO authenticated;
GRANT SELECT (id,order_id,org,kind,source_ref,reason,amount_minor,state,created_at,decided_at,posted_at) ON request TO authenticated;
GRANT EXECUTE ON FUNCTION has_purpose(uuid,text),visible(text,uuid,text),submit(uuid,uuid,text,text,text,bigint,text),
  decide(uuid,boolean),post(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION admit_payment(text,text),bind_payable(text) TO medical_finance_evidence;

-- gate-b-finance-writer.sql
SET LOCAL search_path=pg_catalog,public;
-- Controlled, disconnected candidate. No account, actor, merchant, host key or grant is seeded.
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';

CREATE TABLE medical_finance_source.merchant (
  company text PRIMARY KEY REFERENCES medical_authority.tenant, merchant text NOT NULL UNIQUE CHECK(merchant ~ '^[a-z0-9_-]{1,64}$'),
  native_org uuid NOT NULL, account uuid NOT NULL, evidence_actor uuid NOT NULL REFERENCES auth.users,
  enabled boolean NOT NULL DEFAULT false,
  FOREIGN KEY(native_org,account) REFERENCES receipt_accounts_private.accounts(organization_id,id)
);
CREATE TABLE medical_finance_source.intent (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company text NOT NULL,central_order uuid NOT NULL,
  customer uuid NOT NULL,merchant text NOT NULL,amount_minor bigint NOT NULL CHECK(amount_minor BETWEEN 1 AND 100000000000),
  expires_at timestamptz NOT NULL,UNIQUE(company,central_order,merchant),
  FOREIGN KEY(company,central_order) REFERENCES medical_authority.order_binding(company,order_id)
);
CREATE TABLE medical_finance_source.disbursement (
  request_id uuid PRIMARY KEY REFERENCES medical_finance_review.request,merchant text NOT NULL,
  external_ref text NOT NULL CHECK(external_ref ~ '^[a-zA-Z0-9_.:-]{1,128}$'),
  amount_minor bigint NOT NULL CHECK(amount_minor>0),UNIQUE(merchant,external_ref)
);
ALTER TABLE medical_finance_source.merchant ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_finance_source.intent ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_finance_source.disbursement ENABLE ROW LEVEL SECURITY;

-- Native chart is AL ISLAH-only today. Refuse all mismatched accounts explicitly,
-- even if multiple agencies share an ordinary app_organizations UUID.
CREATE FUNCTION medical_finance_source.account_for(p_company text) RETURNS medical_finance_source.merchant
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE m medical_finance_source.merchant;
BEGIN
  SELECT * INTO STRICT m FROM medical_finance_source.merchant WHERE company=p_company AND enabled;
  PERFORM pg_advisory_xact_lock(hashtextextended(m.native_org::text,0));
  SELECT b.* INTO m FROM medical_finance_source.merchant b
  JOIN receipt_accounts_private.config c ON c.company=b.company AND c.organization_id=b.native_org AND c.enabled
  JOIN receipt_accounts_private.accounts a ON a.id=b.account AND a.organization_id=c.organization_id
    AND a.company=c.company AND a.active AND a.kind IN ('BANK','MFS')
  WHERE b.company=p_company AND b.enabled FOR SHARE OF b,c,a;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  RETURN m;
END $$;

CREATE OR REPLACE FUNCTION medical_finance_review.visible(p_order text,p_org uuid,p_audience text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(SELECT FROM medical_finance_source.order_authority o
    WHERE (o.order_id,o.org)=(p_order,p_org) AND CASE p_audience
    WHEN 'customer' THEN medical_authority.allowed(o.company,o.central_order,'customer')
    WHEN 'partner' THEN medical_authority.allowed(o.company,o.central_order,'partner')
    WHEN 'report' THEN medical_authority.allowed(o.company,o.central_order,'manager') OR medical_authority.allowed(o.company,o.central_order,'master')
    ELSE false END)
$$;
CREATE FUNCTION medical_finance_review.payable_visible(p_order text,p_org uuid,p_institution uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(SELECT FROM medical_finance_source.order_authority o JOIN medical_authority.assignment a
    ON a.id=medical_authority.assignment_id(o.company,o.central_order)
    WHERE (o.order_id,o.org)=(p_order,p_org) AND a.institution=p_institution)
$$;
DROP POLICY payable_read ON medical_finance_review.payable_link;
CREATE POLICY payable_read ON medical_finance_review.payable_link FOR SELECT TO authenticated USING (
  medical_finance_review.visible(order_id,org,'report') OR medical_finance_review.payable_visible(order_id,org,partner)
);

CREATE OR REPLACE FUNCTION medical_finance_review.require_grant(p_org uuid,p_principal uuid,p_purpose text) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE purpose_name text:=CASE p_purpose WHEN 'make' THEN 'maker' WHEN 'check' THEN 'checker' WHEN 'post' THEN 'poster' END;
BEGIN
  IF medical_authority.actor() IS NULL OR app_private.s11_actor() IS DISTINCT FROM medical_authority.actor()
    THEN RAISE insufficient_privilege; END IF;
  PERFORM 1 FROM medical_authority.tenant t JOIN medical_authority.staff_grant g ON g.company=t.company
    JOIN app_private.s11_agency_grants a ON (a.agency_id,a.user_id)=(g.company,g.subject)
    JOIN app_private.s11_role_grants r ON (r.user_id,r.role)=(a.user_id,a.role)
    WHERE t.tenant_key=p_org AND g.subject=p_principal AND g.purpose=purpose_name AND a.state='active' AND r.state='active'
      AND medical_authority.has_staff(g.company,p_principal,purpose_name) FOR SHARE OF g,a,r;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
END $$;

CREATE FUNCTION medical_finance_source.guard_request_order() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE o medical_finance_source.order_authority; purpose text;
BEGIN
  SELECT * INTO STRICT o FROM medical_finance_source.order_authority WHERE (order_id,org)=(NEW.order_id,NEW.org);
  purpose:=CASE NEW.state WHEN 'proposed' THEN 'maker' WHEN 'approved' THEN 'checker' WHEN 'rejected' THEN 'checker' WHEN 'posted' THEN 'poster' END;
  PERFORM 1 FROM central_services_private.orders c JOIN medical_authority.order_binding b ON (b.company,b.order_id,b.cycle)=(c.company,c.id,c.cycle)
    WHERE (c.company,c.id)=(o.company,o.central_order) AND c.service='medical' AND c.is_current AND NOT c.held FOR SHARE OF c;
  IF NOT FOUND OR NOT medical_authority.allowed(o.company,o.central_order,purpose) THEN RAISE insufficient_privilege; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER current_order_required BEFORE INSERT OR UPDATE ON medical_finance_review.request
FOR EACH ROW EXECUTE FUNCTION medical_finance_source.guard_request_order();

-- Preserve every accepted legacy journal type. Verify the old domain before replacing its check.
DO $$
DECLARE definition text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO STRICT definition FROM pg_constraint
    WHERE conrelid='receipt_accounts_private.journal'::regclass AND conname='journal_kind_check' AND convalidated;
  IF encode(sha256(convert_to(definition,'UTF8')),'hex') <> 'ff3854e4ce921f6046570c5106d9b5b8033229b592870138e441a27ac8b739fc' THEN
    RAISE EXCEPTION 'NATIVE_JOURNAL_SCHEMA_DRIFT'; END IF;
END $$;
ALTER TABLE receipt_accounts_private.journal DROP CONSTRAINT journal_kind_check,
  ADD CONSTRAINT journal_kind_check CHECK (kind IN ('opening','opening_adjustment','receipt','receipt_fee','transfer_fee','transfer_in','transfer_out',
    'medical_expense','medical_appointment_expense','medical_settlement','medical_refund')) NOT VALID;

ALTER TABLE public.money_receipts ADD COLUMN medical_payment_intent uuid;
-- Old office policies remain in force on legacy rows. Medical receipt projections
-- must pass the independent order-level RLS on receipt_link.
CREATE POLICY medical_receipt_isolation ON public.money_receipts AS RESTRICTIVE TO authenticated,anon
USING (medical_payment_intent IS NULL) WITH CHECK (medical_payment_intent IS NULL);
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.money_receipts'::regclass AND tgname='map_receipt_workspace'
    AND tgfoid='app_private.map_receipt_workspace()'::regprocedure AND tgtype=5 AND tgqual IS NULL AND tgenabled='O')
    THEN RAISE EXCEPTION 'NATIVE_RECEIPT_TRIGGER_DRIFT'; END IF;
END $$;
DROP TRIGGER map_receipt_workspace ON public.money_receipts;
CREATE TRIGGER map_receipt_workspace AFTER INSERT ON public.money_receipts FOR EACH ROW
WHEN (NEW.medical_payment_intent IS NULL) EXECUTE FUNCTION app_private.map_receipt_workspace();

-- Read-only Central catalog captured the full definitions of both affected legacy
-- reports. Preserve their ownership/ACLs and every other check. The Master reader
-- pins the daily definition, so advance that pin in the same transaction.
DO $report_compat$
DECLARE daily regprocedure:='public.app_alislah_daily_operations(uuid,date,date,text)'::regprocedure;
  master_reader regprocedure:='public.master_company_finance_receipts(text,text)'::regprocedure;
  a text:=pg_get_functiondef(daily); b text:=pg_get_functiondef(master_reader);
BEGIN
  IF encode(sha256(convert_to(a,'UTF8')),'hex')<>'913551094972ba654d9f6427d3ebdca172811db4135a3d61dc2890a14a6c35f5' OR encode(sha256(convert_to(b,'UTF8')),'hex')<>'3f0eb9e606152932204712e73b2f0022a8f53c6b7019d49400cc1bf638bc86b9' THEN
    RAISE EXCEPTION 'LEGACY_RECEIPT_READER_DRIFT'; END IF;
  a:=replace(a,'from public.money_receipts r where r.status=','from public.money_receipts r where r.medical_payment_intent is null and r.status=');
  a:=replace(a,E'from public.money_receipts\n  where status=',E'from public.money_receipts\n  where medical_payment_intent is null and status=');
  b:=replace(b,'913551094972ba654d9f6427d3ebdca172811db4135a3d61dc2890a14a6c35f5','ce89929ca5cec33d4ee24196affc444684ac2cf0f558d9d17ea1a9ce1be3c291');
  b:=replace(b,'SELECT FROM public.money_receipts r WHERE ','SELECT FROM public.money_receipts r WHERE r.medical_payment_intent IS NULL AND ');
  b:=replace(b,'ownership_filter := $own$ WHERE EXISTS','ownership_filter := $own$ WHERE r.medical_payment_intent IS NULL AND EXISTS');
  IF encode(sha256(convert_to(a,'UTF8')),'hex')<>'ce89929ca5cec33d4ee24196affc444684ac2cf0f558d9d17ea1a9ce1be3c291' OR encode(sha256(convert_to(b,'UTF8')),'hex')<>'4e608146f8a19659ad03cc21a875567c4fe54e159b29085e3c2382cd5e144942' THEN
    RAISE EXCEPTION 'UNEXPECTED_RECEIPT_READER_PATCH'; END IF;
  EXECUTE a;
  EXECUTE b;
END $report_compat$;
CREATE FUNCTION medical_finance_source.readers_ready() RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT count(*)=2 FROM (VALUES
    (to_regprocedure('public.app_alislah_daily_operations(uuid,date,date,text)'),'ce89929ca5cec33d4ee24196affc444684ac2cf0f558d9d17ea1a9ce1be3c291'),
    (to_regprocedure('public.master_company_finance_receipts(text,text)'),'4e608146f8a19659ad03cc21a875567c4fe54e159b29085e3c2382cd5e144942')
  ) approved(routine,digest) JOIN pg_proc p ON p.oid=approved.routine
    AND encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')=approved.digest
$$;

CREATE FUNCTION medical_finance_source.protect_receipt() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='UPDATE' AND (OLD.medical_payment_intent IS NOT NULL OR NEW.medical_payment_intent IS NOT NULL) THEN
    RAISE EXCEPTION 'IMMUTABLE_MEDICAL_RECEIPT'; END IF;
  IF NEW.medical_payment_intent IS NOT NULL THEN
    IF current_user::regrole::oid IS DISTINCT FROM (SELECT proowner FROM pg_proc WHERE oid=
      'medical_finance_source.capture(uuid,text,text,text,text,bigint)'::regprocedure)
      OR NEW.passport_id IS NOT NULL OR NEW.status IS DISTINCT FROM 'Approved'
      OR NOT EXISTS (SELECT FROM medical_finance_source.intent i WHERE i.id=NEW.medical_payment_intent
        AND i.amount_minor=NEW.amount*100) THEN RAISE insufficient_privilege; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_medical_receipt BEFORE INSERT OR UPDATE ON public.money_receipts FOR EACH ROW
EXECUTE FUNCTION medical_finance_source.protect_receipt();

-- Call for Pay Now using a server-generated/reused intent UUID. Pay Later
-- retains the canonical order and its immutable quote without creating a receipt.
CREATE FUNCTION medical_finance_source.open_intent(p_company text,p_order uuid,p_id uuid) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m medical_finance_source.merchant; amount bigint; previous medical_finance_source.intent;
BEGIN
  IF NOT medical_authority.allowed(p_company,p_order,'customer') THEN RAISE insufficient_privilege; END IF;
  m:=medical_finance_source.account_for(p_company);
  INSERT INTO medical_finance_review.order_terms(order_id,org,sector,version)
    SELECT o.order_id,o.org,'medical',v.version FROM medical_finance_source.order_authority o
      JOIN central_services_private.orders c ON (c.company,c.id)=(o.company,o.central_order)
      JOIN medical_finance_review.price_version v ON v.org=o.org AND v.version='central-'||c.rate_id::text
        AND v.currency=c.currency AND v.package_minor=c.amount_minor
    WHERE c.company=p_company AND c.id=p_order AND c.payment_state='not_submitted' AND NOT c.held
    ON CONFLICT(order_id) DO NOTHING;
  IF NOT EXISTS(SELECT FROM central_services_private.orders c JOIN medical_finance_review.order_terms t ON t.order_id='MED-'||c.id::text
    JOIN medical_finance_review.price_version v ON (v.org,v.version)=(t.org,t.version) AND v.version='central-'||c.rate_id::text
    WHERE c.company=p_company AND c.id=p_order AND c.payment_state='not_submitted' AND NOT c.held
      AND c.amount_minor=v.package_minor AND c.currency=v.currency) THEN RAISE insufficient_privilege; END IF;
  SELECT v.package_minor-coalesce((SELECT sum(r.amount_minor) FROM medical_finance_review.request r
    WHERE r.order_id=t.order_id AND r.kind='adjustment' AND r.state='posted'),0)
    INTO STRICT amount FROM medical_finance_review.order_terms t JOIN medical_finance_review.price_version v
    ON (v.org,v.version)=(t.org,t.version) WHERE t.order_id='MED-'||p_order::text
    AND NOT EXISTS(SELECT FROM medical_finance_review.receipt_link l WHERE l.order_id=t.order_id) FOR UPDATE OF t;
  INSERT INTO medical_finance_source.intent(id,company,central_order,customer,merchant,amount_minor,expires_at)
    VALUES(p_id,p_company,p_order,medical_authority.actor(),m.merchant,amount,now()+interval '30 minutes') ON CONFLICT(id) DO NOTHING;
  SELECT * INTO STRICT previous FROM medical_finance_source.intent WHERE id=p_id;
  IF (previous.company,previous.central_order,previous.customer,previous.merchant,previous.amount_minor)
    IS DISTINCT FROM (p_company,p_order,medical_authority.actor(),m.merchant,amount) OR previous.expires_at<=now()
    THEN RAISE insufficient_privilege; END IF;
  RETURN amount;
END $$;

CREATE FUNCTION medical_finance_source.capture(p_intent uuid,p_merchant text,p_invoice text,p_transaction text,p_currency text,p_minor bigint)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i medical_finance_source.intent; m medical_finance_source.merchant; o medical_finance_source.order_authority;
  previous medical_finance_source.verified_payment; receipt bigint; seq bigint;
BEGIN
  SELECT * INTO STRICT i FROM medical_finance_source.intent WHERE id=p_intent FOR UPDATE;
  IF (i.merchant,i.amount_minor,'BDT'::text) IS DISTINCT FROM (p_merchant,p_minor,p_currency)
    OR p_invoice IS NULL OR p_invoice !~ '^[a-zA-Z0-9_-]{1,128}$'
    OR p_transaction IS NULL OR p_transaction !~ '^[a-zA-Z0-9_.:-]{1,128}$' THEN RAISE insufficient_privilege; END IF;
  IF NOT medical_finance_source.readers_ready() THEN RAISE EXCEPTION 'MEDICAL_RECEIPT_READER_DRIFT'; END IF;
  m:=medical_finance_source.account_for(i.company);
  IF m.merchant<>i.merchant THEN RAISE insufficient_privilege; END IF;
  -- Match the legacy receipt allocation lock and serialize native chart postings.
  PERFORM pg_advisory_xact_lock(hashtextextended(m.native_org::text,0));
  SELECT * INTO STRICT o FROM medical_finance_source.order_authority
    WHERE company=i.company AND central_order=i.central_order AND customer=i.customer;
  SELECT * INTO previous FROM medical_finance_source.verified_payment WHERE provider=p_merchant AND event_key=p_invoice;
  IF FOUND THEN
    IF (previous.transaction_key,previous.order_id,previous.amount_minor) IS DISTINCT FROM (p_transaction,o.order_id,p_minor)
      OR NOT EXISTS(SELECT FROM public.money_receipts WHERE id=previous.central_id AND medical_payment_intent=p_intent)
      THEN RAISE EXCEPTION 'CAPTURE_CONFLICT' USING ERRCODE='23514'; END IF;
    RETURN previous.central_id;
  END IF;
  IF i.expires_at<=now() OR NOT medical_authority.current_order(i.company,i.central_order)
    OR EXISTS(SELECT FROM medical_finance_source.verified_payment WHERE provider=p_merchant AND transaction_key=p_transaction)
    OR EXISTS(SELECT FROM public.money_receipts WHERE transaction_id=p_transaction) THEN
    RAISE EXCEPTION 'CAPTURE_RECONCILIATION_REQUIRED' USING ERRCODE='23514'; END IF;
  PERFORM 1 FROM central_services_private.orders c JOIN medical_authority.order_binding b
    ON (b.company,b.order_id,b.cycle)=(c.company,c.id,c.cycle)
    WHERE c.id=i.central_order AND c.company=i.company AND c.is_current AND c.service='medical' AND NOT c.held AND c.payment_state='not_submitted' FOR UPDATE OF c;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  SELECT greatest(1000,coalesce(max(substring(voucher_no FROM 4)::bigint),1000))+1 INTO seq
    FROM public.money_receipts WHERE voucher_no ~ '^MR-[0-9]{1,15}$';
  INSERT INTO public.money_receipts(voucher_no,date,method,purpose,gross_amount,charge_amount,amount,transaction_id,status,medical_payment_intent)
    VALUES('MR-'||seq,(now() AT TIME ZONE 'Asia/Dhaka')::date,'Online','Medical Fee',p_minor/100.0,0,p_minor/100.0,p_transaction,'Approved',p_intent)
    RETURNING id INTO receipt;
  INSERT INTO receipt_accounts_private.receipt_posts(organization_id,request_id,receipt_id,account_id,gross_minor,charge_minor,actor_id)
    VALUES(m.native_org,p_intent,receipt,m.account,p_minor,0,m.evidence_actor);
  INSERT INTO receipt_accounts_private.journal(organization_id,account_id,amount_minor,kind,receipt_id,event_key,actor_id)
    VALUES(m.native_org,m.account,p_minor,'receipt',receipt,'receipt:'||receipt||':gross',m.evidence_actor);
  INSERT INTO medical_finance_source.verified_payment VALUES(p_merchant,p_invoice,p_transaction,o.order_id,o.org,'medical','BDT',p_minor,true,receipt);
  PERFORM medical_finance_review.admit_payment(p_merchant,p_invoice);
  INSERT INTO central_services_private.payment_evidence(order_id,company,reference_normalized,amount_minor,verified_by)
    VALUES(i.central_order,i.company,upper(p_transaction),p_minor,m.evidence_actor);
  UPDATE central_services_private.orders SET payment_state='approved',payment_method=NULL,payment_reference=p_transaction,
    submitted_at=now(),approved_at=now(),approved_by=m.evidence_actor,evidence_reference='MR-'||seq,
    revision=revision+1,updated_at=now() WHERE company=i.company AND id=i.central_order;
  INSERT INTO receipt_accounts_private.audit(organization_id,actor_id,request_id,action,details)
    VALUES(m.native_org,m.evidence_actor,p_intent,'medical_receipt',jsonb_build_object('receiptId',receipt,'order',o.central_order,'company',o.company));
  RETURN receipt;
END $$;

CREATE FUNCTION medical_finance_source.open_collection(p_company text,p_order uuid,p_minor integer) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b medical_finance_source.order_authority; a medical_authority.assignment; task medical_documents_review.task;
BEGIN
  IF NOT medical_authority.allowed(p_company,p_order,'manager') OR p_minor NOT BETWEEN 0 AND 50000 THEN RAISE insufficient_privilege; END IF;
  SELECT * INTO STRICT b FROM medical_finance_source.order_authority WHERE company=p_company AND central_order=p_order;
  SELECT * INTO STRICT a FROM medical_authority.assignment WHERE company=p_company AND order_id=p_order
    AND revoked_at IS NULL AND expires_at>now() FOR SHARE;
  INSERT INTO medical_documents_review.task(id,order_id,organization,sector,customer,partner,assigned,fee_minor)
    VALUES(a.id,p_order,b.org,'medical',b.customer,a.institution,true,p_minor) ON CONFLICT(order_id) DO NOTHING;
  SELECT * INTO STRICT task FROM medical_documents_review.task WHERE order_id=p_order;
  IF (task.id,task.partner,task.fee_minor) IS DISTINCT FROM (a.id,a.institution,p_minor) THEN
    RAISE EXCEPTION 'COLLECTION_REASSIGNMENT_REVIEW_REQUIRED'; END IF;
  RETURN task.id;
END $$;

CREATE FUNCTION medical_finance_source.review_document(p_document uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d medical_storage.document; reviewer uuid:=medical_authority.actor(); t medical_documents_review.task;
BEGIN
  SELECT * INTO STRICT d FROM medical_storage.document WHERE id=p_document FOR SHARE;
  IF d.actor=reviewer OR NOT medical_authority.allowed(d.company,d.order_id,'reviewer')
    OR NOT (d.current_revision AND d.finalized) OR d.verdict IS DISTINCT FROM 'clean'
    OR NOT EXISTS (SELECT FROM medical_storage.audit WHERE document=d.id AND actor=reviewer AND action='read')
    THEN RAISE insufficient_privilege; END IF;
  SELECT t0.* INTO STRICT t FROM medical_documents_review.task t0 JOIN medical_authority.assignment a ON a.id=t0.id
    JOIN medical_authority.institution i ON (i.company,i.id)=(a.company,a.institution)
    WHERE a.id=d.assignment AND (a.company,a.order_id)=(d.company,d.order_id) AND t0.partner=i.id
    AND a.revoked_at IS NULL AND a.expires_at>now() AND i.revoked_at IS NULL AND t0.assigned FOR UPDATE OF t0;
  INSERT INTO medical_finance_source.document_acceptance(document,task,reviewer) VALUES(d.id,t.id,reviewer) ON CONFLICT(document) DO NOTHING;
  IF (SELECT count(*) FROM medical_finance_source.document_acceptance e JOIN medical_storage.document c ON c.id=e.document
     WHERE e.task=t.id AND (c.company,c.order_id,c.assignment)=(d.company,d.order_id,d.assignment)
       AND c.finalized AND c.current_revision AND c.verdict='clean')=3 THEN
    UPDATE medical_documents_review.task SET completed_at=coalesce(completed_at,now()) WHERE id=t.id;
    INSERT INTO medical_documents_review.payable VALUES(t.id,t.fee_minor,now()) ON CONFLICT(task_id) DO NOTHING;
  END IF;
END $$;

-- Evidence worker records completed external disbursement, distinct from the
-- independent human journal posting. No provider refund/transfer is initiated.
CREATE FUNCTION medical_finance_source.confirm_disbursement(p_request uuid,p_merchant text,p_reference text,p_currency text,p_minor bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r medical_finance_review.request; company_name text; m medical_finance_source.merchant; previous medical_finance_source.disbursement;
BEGIN
  SELECT * INTO STRICT r FROM medical_finance_review.request WHERE id=p_request FOR SHARE;
  SELECT company INTO STRICT company_name FROM medical_finance_source.order_authority WHERE (order_id,org)=(r.order_id,r.org);
  m:=medical_finance_source.account_for(company_name);
  IF (p_merchant,p_currency,p_minor) IS DISTINCT FROM (m.merchant,'BDT'::text,r.amount_minor)
    OR r.state NOT IN ('approved','posted') OR r.kind='adjustment' THEN RAISE insufficient_privilege; END IF;
  INSERT INTO medical_finance_source.disbursement VALUES(r.id,p_merchant,p_reference,p_minor) ON CONFLICT(request_id) DO NOTHING;
  SELECT * INTO STRICT previous FROM medical_finance_source.disbursement WHERE request_id=r.id;
  IF (previous.merchant,previous.external_ref,previous.amount_minor) IS DISTINCT FROM (p_merchant,p_reference,p_minor)
    THEN RAISE EXCEPTION 'DISBURSEMENT_CONFLICT'; END IF;
END $$;

CREATE FUNCTION medical_finance_source.post_approved(p_id uuid,p_org uuid,p_order text,p_kind text,p_source text,p_minor bigint,
  p_maker uuid,p_checker uuid,p_poster uuid) RETURNS text LANGUAGE plpgsql SET search_path='' AS $$
DECLARE o medical_finance_source.order_authority; m medical_finance_source.merchant; entry bigint; action_name text;
BEGIN
  SELECT * INTO STRICT o FROM medical_finance_source.order_authority WHERE (order_id,org)=(p_order,p_org);
  IF p_poster IS DISTINCT FROM medical_authority.actor() OR NOT medical_authority.allowed(o.company,o.central_order,'poster')
    OR NOT EXISTS (SELECT FROM medical_finance_review.request r WHERE (r.id,r.org,r.order_id,r.kind,r.source_ref,r.amount_minor,r.maker,r.checker,r.state)
      =(p_id,p_org,p_order,p_kind,p_source,p_minor,p_maker,p_checker,'approved'))
    THEN RAISE insufficient_privilege; END IF;
  m:=medical_finance_source.account_for(o.company);
  PERFORM pg_advisory_xact_lock(hashtextextended(m.native_org::text,0));
  IF p_kind='settlement' THEN
    -- Same locks as Storage finalization. Re-read the three current, accepted
    -- revisions after serializing against replacement racing the financial post.
    PERFORM pg_advisory_xact_lock(hashtextextended(o.company||o.central_order::text||k.slot,0))
      FROM (VALUES ('guided_camera_photo'),('passport_scan'),('passport_size_photo')) k(slot) ORDER BY k.slot;
    IF medical_finance_review.bind_payable(p_order) IS DISTINCT FROM p_source THEN RAISE insufficient_privilege; END IF;
  END IF;
  IF p_kind='adjustment' THEN
    -- Credit reduces billed principal. No cash enters/leaves the collection account.
    INSERT INTO receipt_accounts_private.audit(organization_id,actor_id,request_id,action,details)
      VALUES(m.native_org,p_poster,p_id,'medical_credit',jsonb_build_object('amountMinor',p_minor,'order',o.central_order,'company',o.company))
      RETURNING id INTO entry;
    RETURN 'central.audit.'||entry;
  END IF;
  IF NOT EXISTS (SELECT FROM medical_finance_source.disbursement d WHERE d.request_id=p_id AND d.merchant=m.merchant
    AND d.amount_minor=p_minor) OR receipt_accounts_private.balance(m.native_org,m.account)<p_minor THEN
    RAISE EXCEPTION 'UNCONFIRMED_NATIVE_DISBURSEMENT' USING ERRCODE='23514'; END IF;
  action_name:=CASE p_kind WHEN 'medical_expense' THEN 'medical_expense' WHEN 'appointment_expense' THEN 'medical_appointment_expense'
    WHEN 'refund' THEN 'medical_refund' WHEN 'settlement' THEN 'medical_settlement' END;
  INSERT INTO receipt_accounts_private.journal(organization_id,account_id,amount_minor,kind,event_key,actor_id)
    VALUES(m.native_org,m.account,-p_minor,action_name,'medical:'||p_id,p_poster) RETURNING id INTO entry;
  INSERT INTO receipt_accounts_private.audit(organization_id,actor_id,request_id,action,details)
    VALUES(m.native_org,p_poster,p_id,action_name,jsonb_build_object('entry',entry,'order',o.central_order,'company',o.company));
  IF p_kind='refund' AND EXISTS (SELECT FROM medical_finance_review.receipt_link l
      WHERE l.order_id=p_order AND l.org=p_org AND l.central_id::text=p_source AND l.amount_minor=p_minor) THEN
    UPDATE central_services_private.orders SET payment_state='refunded',revision=revision+1,updated_at=now()
      WHERE company=o.company AND id=o.central_order AND payment_state='approved';
    IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_NATIVE_REFUND_STATE'; END IF;
  END IF;
  RETURN 'central.journal.'||entry;
END $$;

-- Explicit private grants. The worker may attest evidence, never post on behalf
-- of a human or create an intent. No worker role membership is provisioned here.
REVOKE ALL ON ALL TABLES IN SCHEMA medical_finance_source FROM PUBLIC,anon,authenticated,service_role,medical_finance_evidence;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA medical_finance_source FROM PUBLIC,anon,authenticated,service_role,medical_finance_evidence;
REVOKE ALL ON FUNCTION medical_finance_review.payable_visible(text,uuid,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION medical_finance_review.payable_visible(text,uuid,uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION medical_finance_review.has_purpose(uuid,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION medical_finance_review.admit_payment(text,text),medical_finance_review.bind_payable(text) FROM medical_finance_evidence;
GRANT USAGE ON SCHEMA medical_finance_source TO authenticated,medical_finance_evidence;
GRANT EXECUTE ON FUNCTION medical_finance_source.open_intent(text,uuid,uuid),medical_finance_source.open_collection(text,uuid,integer),
  medical_finance_source.review_document(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION medical_finance_source.capture(uuid,text,text,text,text,bigint),
  medical_finance_source.confirm_disbursement(uuid,text,text,text,bigint) TO medical_finance_evidence;

COMMIT;

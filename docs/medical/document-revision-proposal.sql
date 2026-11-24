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

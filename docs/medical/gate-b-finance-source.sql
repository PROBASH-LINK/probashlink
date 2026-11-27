-- Apply after gate-b-authority and document-revision, before payment-settlement.
BEGIN;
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
COMMIT;

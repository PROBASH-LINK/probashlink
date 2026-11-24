-- Review and disposable PostgreSQL tests only. Integrate with the existing
-- medical order, organization and partner authority before any hosted use.
CREATE SCHEMA medical_assignment_review;
REVOKE ALL ON SCHEMA medical_assignment_review FROM PUBLIC;

CREATE TABLE medical_assignment_review.eligible_order (
  id uuid PRIMARY KEY,
  organization uuid NOT NULL,
  eligible boolean NOT NULL
);
CREATE TABLE medical_assignment_review.partner_capacity (
  id uuid PRIMARY KEY,
  eligible boolean NOT NULL,
  capacity integer NOT NULL CHECK (capacity >= 0)
);
CREATE TABLE medical_assignment_review.offer (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES medical_assignment_review.eligible_order,
  partner_id uuid NOT NULL REFERENCES medical_assignment_review.partner_capacity,
  state text NOT NULL CHECK (state IN ('offered', 'confirmed', 'in_progress', 'declined', 'expired', 'cancelled', 'closed')),
  expires_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX one_active_medical_offer
ON medical_assignment_review.offer(order_id) WHERE state IN ('offered','confirmed','in_progress');
CREATE INDEX medical_capacity_active_offers
ON medical_assignment_review.offer(partner_id) WHERE state IN ('offered','confirmed','in_progress');
CREATE TABLE medical_assignment_review.request (
  order_id uuid NOT NULL REFERENCES medical_assignment_review.eligible_order,
  key uuid NOT NULL,
  partner_id uuid NOT NULL REFERENCES medical_assignment_review.partner_capacity,
  offer_id uuid NOT NULL REFERENCES medical_assignment_review.offer,
  PRIMARY KEY (order_id,key)
);
CREATE TABLE medical_assignment_review.outbox (
  offer_id uuid NOT NULL REFERENCES medical_assignment_review.offer,
  kind text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (offer_id,kind)
);

ALTER TABLE medical_assignment_review.eligible_order ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_assignment_review.partner_capacity ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_assignment_review.offer ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_assignment_review.request ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_assignment_review.outbox ENABLE ROW LEVEL SECURITY;

-- Review worker adapter placeholder. The caller must resolve real authorization,
-- consent, verified capability and feasibility before proposing an offer.
-- Hold the order row before locking the partner row. Critical mutations and
-- expiration/release in the hosted adapter must use this same lock order.
CREATE FUNCTION medical_assignment_review.reserve(
  order_ref uuid, partner_ref uuid, retry_key uuid, offer_ref uuid, until_at timestamptz
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  order_eligible boolean;
  partner_limit integer;
  reservation record;
BEGIN
  SELECT eligible INTO order_eligible
    FROM medical_assignment_review.eligible_order WHERE id = order_ref FOR UPDATE;
  IF order_eligible IS DISTINCT FROM true THEN RETURN NULL; END IF;
  SELECT partner_id, offer_id INTO reservation
    FROM medical_assignment_review.request WHERE order_id = order_ref AND key = retry_key;
  IF FOUND THEN
    IF reservation.partner_id <> partner_ref THEN RAISE EXCEPTION 'Conflicting assignment retry'; END IF;
    RETURN reservation.offer_id;
  END IF;
  IF until_at <= clock_timestamp() OR EXISTS (
    SELECT 1 FROM medical_assignment_review.offer WHERE order_id = order_ref AND state IN ('offered','confirmed','in_progress')
  ) THEN RETURN NULL; END IF;
  SELECT capacity INTO partner_limit
    FROM medical_assignment_review.partner_capacity WHERE id = partner_ref AND eligible FOR UPDATE;
  IF partner_limit IS NULL OR (
    SELECT count(*) FROM medical_assignment_review.offer WHERE partner_id = partner_ref AND state IN ('offered','confirmed','in_progress')
  ) >= partner_limit THEN RETURN NULL; END IF;
  INSERT INTO medical_assignment_review.offer VALUES (offer_ref, order_ref, partner_ref, 'offered', until_at);
  INSERT INTO medical_assignment_review.request VALUES (order_ref, retry_key, partner_ref, offer_ref);
  INSERT INTO medical_assignment_review.outbox(offer_id,kind) VALUES(offer_ref,'partner_offered');
  RETURN offer_ref;
END;
$$;
REVOKE ALL ON FUNCTION medical_assignment_review.reserve(uuid,uuid,uuid,uuid,timestamptz) FROM PUBLIC;

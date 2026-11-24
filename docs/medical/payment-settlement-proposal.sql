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
BEGIN;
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
COMMIT;

-- Controlled, disconnected candidate. No account, actor, merchant, host key or grant is seeded.
BEGIN;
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

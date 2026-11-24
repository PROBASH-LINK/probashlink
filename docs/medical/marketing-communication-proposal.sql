-- Sprint 28 review proposal, for an isolated fixture only. No hosted migration.
-- The application demo owns no delivery credentials and this schema has no send,
-- publication, budget-spend, financial posting or medical-result operation.
--
-- Required private adapters, supplied ONLY by the disposable test:
--   * auth.uid(), verified current organization/Medical sector/purpose grants;
--   * verified Central inquiry/consent, contact and deduplicated business-event
--     references. Bind to the exact agency, official account and sector after
--     checking lead_routing.marketplace_inquiry, marketplace_consent,
--     official_meta_thread and official_meta_event. Never infer ownership from
--     a number, name, message or campaign. Ambiguous contacts stay separate.
--   * Sprint 26 medical_finance_source.order_authority (MED- order, current
--     owner/assigned partner). Verified Finance, Partner, Assignment, Document,
--     complaint and geography sources attest only opaque references and enums.
--   * Template registry with event, purpose, language, version and lifecycle;
--     matching, independently authorized app_private.s18_tasks/s18_history
--     approval and central audit mapping. Fixture approval is never Meta approval.
--   * Authenticated callback intake verifies account, signature and freshness
--     before attesting an immutable receipt. This SQL consumes only synthetic
--     receipts. Source adapters and their role memberships are private to the
--     server, never writable by authenticated clients. All exported functions
--     need separate scope review before any hosted grant or exposure.
-- Canonical consent updates and assignment changes serialize against the locked
-- adapter rows. Where a hosted view cannot support row locks, the adapter must
-- lock the underlying canonical rows in the same transaction. Revocation:
-- disable adapters / withdraw grants, preserving authoritative records and audit.
BEGIN;
CREATE SCHEMA medical_marketing_review;
REVOKE ALL ON SCHEMA medical_marketing_review FROM PUBLIC,anon,authenticated,service_role,medical_marketing_fixture_worker;
SET LOCAL search_path = medical_marketing_review, pg_catalog;

CREATE TYPE campaign_stream AS ENUM ('customer','partner');
CREATE TABLE campaign (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org uuid NOT NULL, stream campaign_stream NOT NULL,
  maker uuid NOT NULL, reviewer uuid, workflow_id uuid UNIQUE,
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','submitted','approved','rejected')),
  proposed_minor bigint NOT NULL CHECK (proposed_minor BETWEEN 0 AND 100000000000),
  CHECK ((state IN ('approved','rejected')) = (reviewer IS NOT NULL)),
  CHECK ((reviewer IS NULL) = (workflow_id IS NULL)), CHECK (reviewer <> maker),
  UNIQUE (org,stream,id)
);
CREATE TABLE lead (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org uuid NOT NULL, stream campaign_stream NOT NULL,
  verified_subject uuid, order_id text, sector text NOT NULL DEFAULT 'medical' CHECK (sector='medical'),
  UNIQUE (org,stream,id), UNIQUE (org,stream,verified_subject),
  CHECK (order_id IS NULL OR (stream='customer' AND verified_subject IS NOT NULL)),
  FOREIGN KEY (order_id,org,sector) REFERENCES medical_finance_source.order_authority(order_id,org,sector)
);
CREATE TABLE attribution (
  org uuid NOT NULL, stream campaign_stream NOT NULL, inquiry uuid NOT NULL, lead_id uuid NOT NULL,
  campaign_id uuid, district text NOT NULL, source text NOT NULL,
  PRIMARY KEY (org,inquiry),
  FOREIGN KEY (org,stream,lead_id) REFERENCES lead(org,stream,id),
  FOREIGN KEY (org,stream,campaign_id) REFERENCES campaign(org,stream,id)
);
CREATE INDEX attribution_campaign ON attribution(org,campaign_id);
CREATE TABLE outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org uuid NOT NULL, sector text NOT NULL CHECK (sector='medical'),
  event_id uuid NOT NULL, event_kind text NOT NULL, record_ref text NOT NULL, occurrence_version text NOT NULL, recipient uuid NOT NULL,
  template_id uuid NOT NULL, state text NOT NULL CHECK (state IN ('queued','retry','accepted','delivered','read','failed','held')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0), last_attempt_at timestamptz,
  UNIQUE (org,event_id), UNIQUE (org,event_kind,record_ref,occurrence_version,recipient),
  FOREIGN KEY (org,sector,event_id) REFERENCES medical_marketing_source.business_event(org,sector,id),
  FOREIGN KEY (org,sector,template_id) REFERENCES medical_marketing_source.template(org,sector,id)
);
CREATE INDEX outbox_frequency ON outbox(org,recipient,last_attempt_at) WHERE last_attempt_at IS NOT NULL;
CREATE TABLE callback_link (
  org uuid NOT NULL, receipt_id uuid NOT NULL, event_id uuid NOT NULL, PRIMARY KEY (org,receipt_id),
  FOREIGN KEY (org,event_id) REFERENCES outbox(org,event_id)
);
CREATE TABLE audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, org uuid NOT NULL, entity uuid NOT NULL,
  action text NOT NULL, actor uuid, source_ref uuid, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (actor IS NOT NULL OR source_ref IS NOT NULL)
);
CREATE INDEX audit_entity ON audit(org,entity,id);

CREATE FUNCTION immutable() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN RAISE EXCEPTION 'immutable evidence' USING ERRCODE='23514'; END $$;
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON audit FOR EACH STATEMENT EXECUTE FUNCTION immutable();
CREATE TRIGGER callback_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON callback_link FOR EACH STATEMENT EXECUTE FUNCTION immutable();
CREATE TRIGGER attribution_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON attribution FOR EACH STATEMENT EXECUTE FUNCTION immutable();

CREATE FUNCTION has_purpose(o uuid, p text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS (SELECT FROM medical_marketing_source.authority g WHERE g.org=o AND g.sector='medical'
    AND g.subject=(SELECT auth.uid()) AND g.purpose=p AND g.expires_at>statement_timestamp())
$$;
CREATE FUNCTION require_purpose(o uuid, p text) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  PERFORM FROM medical_marketing_source.authority g WHERE g.org=o AND g.sector='medical'
    AND g.subject=(SELECT auth.uid()) AND g.purpose=p AND g.expires_at>clock_timestamp() FOR SHARE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
END $$;
ALTER TABLE campaign ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead ENABLE ROW LEVEL SECURITY;
ALTER TABLE attribution ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE callback_link ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY campaign_read ON campaign FOR SELECT TO authenticated USING (has_purpose(org,'plan') OR has_purpose(org,'approve'));
CREATE POLICY lead_read ON lead FOR SELECT TO authenticated USING (has_purpose(org,'leads'));
CREATE POLICY attribution_read ON attribution FOR SELECT TO authenticated USING (has_purpose(org,'leads'));
CREATE POLICY outbox_read ON outbox FOR SELECT TO authenticated USING (has_purpose(org,'communications_review'));
CREATE POLICY audit_read ON audit FOR SELECT TO authenticated USING (has_purpose(org,'audit'));

CREATE FUNCTION draft_campaign(o uuid,s campaign_stream,budget bigint) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result uuid;
BEGIN
  PERFORM medical_marketing_review.require_purpose(o,'plan');
  INSERT INTO medical_marketing_review.campaign(org,stream,maker,proposed_minor) VALUES(o,s,auth.uid(),budget) RETURNING id INTO result;
  INSERT INTO medical_marketing_review.audit(org,entity,action,actor) VALUES(o,result,'draft',auth.uid());
  RETURN result;
END $$;
CREATE FUNCTION campaign_action(o uuid,c uuid,action text,workflow uuid DEFAULT NULL) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item medical_marketing_review.campaign;
BEGIN
  IF action NOT IN ('submitted','approved','rejected') OR action IS NULL THEN RAISE invalid_parameter_value; END IF;
  PERFORM medical_marketing_review.require_purpose(o,CASE WHEN action='submitted' THEN 'plan' ELSE 'approve' END);
  SELECT * INTO STRICT item FROM medical_marketing_review.campaign WHERE org=o AND id=c FOR UPDATE;
  IF action='submitted' THEN
    IF item.maker<>auth.uid() OR item.state<>'draft' OR workflow IS NOT NULL THEN RAISE insufficient_privilege; END IF;
    UPDATE medical_marketing_review.campaign SET state=action WHERE id=c;
  ELSE
    IF item.maker=auth.uid() OR item.state<>'submitted' THEN RAISE insufficient_privilege; END IF;
    PERFORM FROM medical_marketing_source.campaign_decision d WHERE d.org=o AND d.sector='medical' AND d.campaign_id=c
      AND d.id=workflow AND d.reviewer=auth.uid() AND d.decision=action FOR SHARE;
    IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
    UPDATE medical_marketing_review.campaign SET state=action,reviewer=auth.uid(),workflow_id=workflow WHERE id=c;
  END IF;
  INSERT INTO medical_marketing_review.audit(org,entity,action,actor,source_ref) VALUES(o,c,action,auth.uid(),workflow);
  RETURN action;
END $$;

CREATE FUNCTION record_lead(o uuid,inquiry_id uuid,campaign_ref uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE src medical_marketing_source.inquiry; prior medical_marketing_review.attribution; result uuid; s medical_marketing_review.campaign_stream;
BEGIN
  PERFORM medical_marketing_review.require_purpose(o,'leads');
  SELECT * INTO STRICT src FROM medical_marketing_source.inquiry WHERE org=o AND sector='medical' AND id=inquiry_id FOR SHARE;
  s:=src.stream::medical_marketing_review.campaign_stream;
  IF campaign_ref IS NOT NULL AND campaign_ref IS DISTINCT FROM src.attributed_campaign THEN
    RAISE invalid_parameter_value;
  END IF;
  campaign_ref:=src.attributed_campaign;
  -- Reliable scoped identity serializes separate inquiries; unbound inquiries
  -- serialize only their own replay and can never absorb a different person.
  PERFORM pg_advisory_xact_lock(hashtextextended(o::text||s::text||coalesce(src.verified_subject,src.id)::text,28));
  SELECT * INTO prior FROM medical_marketing_review.attribution WHERE org=o AND inquiry=inquiry_id;
  IF FOUND THEN
    IF prior.campaign_id IS DISTINCT FROM campaign_ref THEN RAISE invalid_parameter_value; END IF;
    RETURN prior.lead_id;
  END IF;
  IF campaign_ref IS NOT NULL THEN
    PERFORM FROM medical_marketing_review.campaign WHERE org=o AND id=campaign_ref AND stream=s;
    IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  END IF;
  SELECT id INTO result FROM medical_marketing_review.lead WHERE org=o AND stream=s AND verified_subject=src.verified_subject;
  IF result IS NULL THEN
    INSERT INTO medical_marketing_review.lead(org,stream,verified_subject) VALUES(o,s,src.verified_subject) RETURNING id INTO result;
  END IF;
  INSERT INTO medical_marketing_review.attribution(org,stream,inquiry,lead_id,campaign_id,district,source)
    VALUES(o,s,src.id,result,campaign_ref,src.district,src.source);
  INSERT INTO medical_marketing_review.audit(org,entity,action,actor,source_ref) VALUES(o,result,'inquiry_linked',auth.uid(),src.id);
  RETURN result;
END $$;
CREATE FUNCTION link_order(o uuid,lead_ref uuid,order_ref text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item medical_marketing_review.lead;
BEGIN
  PERFORM medical_marketing_review.require_purpose(o,'leads');
  SELECT * INTO STRICT item FROM medical_marketing_review.lead WHERE org=o AND id=lead_ref FOR UPDATE;
  PERFORM FROM medical_finance_source.order_authority a WHERE a.org=o AND a.sector='medical' AND a.order_id=order_ref
    AND a.customer=item.verified_subject AND item.stream='customer' FOR SHARE;
  IF NOT FOUND OR (item.order_id IS NOT NULL AND item.order_id<>order_ref) THEN RAISE insufficient_privilege; END IF;
  IF item.order_id IS NULL THEN
    UPDATE medical_marketing_review.lead SET order_id=order_ref WHERE id=lead_ref;
    INSERT INTO medical_marketing_review.audit(org,entity,action,actor) VALUES(o,lead_ref,'order_linked',auth.uid());
  END IF;
END $$;

-- Closed catalogue mirrors communication-policy.ts. Source adapters map each
-- kind only to its authoritative business occurrence and permitted recipient.
-- Publication/processing/result/OTP notices have no entry or execution path.
CREATE TABLE event_rule (
  kind text PRIMARY KEY, audience text NOT NULL CHECK (audience IN ('customer','partner','manager')),
  category text NOT NULL CHECK (category IN ('utility','marketing')), requires_order boolean NOT NULL
);
INSERT INTO event_rule VALUES
  ('customer_inquiry','customer','utility',false), ('customer_followup','customer','marketing',false),
  ('partner_recruitment','partner','marketing',false), ('order_confirmed','customer','utility',true),
  ('payment_reminder','customer','utility',true), ('payment_verified','customer','utility',true),
  ('money_receipt_available','customer','utility',true), ('payment_refunded','customer','utility',true),
  ('balance_adjusted','customer','utility',true), ('partner_application','partner','utility',false),
  ('partner_approval','partner','utility',false), ('new_assignment_offer','partner','utility',true),
  ('assignment_confirmed','partner','utility',true), ('document_progress','customer','utility',true),
  ('document_task_started','partner','utility',true), ('missing_document_reminder','partner','utility',true),
  ('document_correction_required','partner','utility',true), ('document_collection_completed','partner','utility',true),
  ('partner_payable_eligibility','partner','utility',true), ('customer_support','customer','utility',false),
  ('complaint_escalation','manager','utility',false), ('manager_escalation','manager','utility',false);
ALTER TABLE event_rule ENABLE ROW LEVEL SECURITY;

-- Evaluate recipient, current assignment, opt-out and template together on
-- enqueue AND each actual simulation. No message body or medical data stored.
CREATE FUNCTION eligible(o uuid,e uuid,t uuid) RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $$
DECLARE src medical_marketing_source.business_event; rule medical_marketing_review.event_rule;
  permission medical_marketing_source.recipient_permission; tpl medical_marketing_source.template;
BEGIN
  SELECT * INTO src FROM medical_marketing_source.business_event WHERE org=o AND sector='medical' AND id=e AND synthetic AND verified FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT * INTO rule FROM medical_marketing_review.event_rule WHERE kind=src.kind AND audience=src.audience;
  IF NOT FOUND THEN RETURN false; END IF;
  IF src.order_id IS NOT NULL THEN
    PERFORM FROM medical_finance_source.order_authority a WHERE a.org=o AND a.sector='medical' AND a.order_id=src.order_id
      AND CASE rule.audience WHEN 'customer' THEN a.customer=src.recipient WHEN 'partner' THEN a.active_partner=src.recipient ELSE true END FOR SHARE;
    IF NOT FOUND THEN RETURN false; END IF;
  ELSIF rule.requires_order THEN RETURN false;
  END IF;
  IF rule.audience='manager' THEN
    PERFORM FROM medical_marketing_source.authority g WHERE g.org=o AND g.sector='medical'
      AND g.subject=src.recipient AND g.purpose='communications_review' AND g.expires_at>clock_timestamp() FOR SHARE;
    IF NOT FOUND THEN RETURN false; END IF;
  END IF;
  SELECT * INTO tpl FROM medical_marketing_source.template WHERE org=o AND sector='medical' AND id=t
    AND kind=src.kind AND category=rule.category AND language='bn' AND version>0 AND active
    AND name='fixture_medical_'||src.kind AND local_approval='simulated_approved' AND provider_approval='unverified'
    AND variables=ARRAY['portalPath']::text[] FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT * INTO permission FROM medical_marketing_source.recipient_permission WHERE org=o AND sector='medical'
    AND recipient=src.recipient FOR SHARE;
  RETURN FOUND AND NOT permission.opted_out AND
    CASE rule.category WHEN 'marketing' THEN permission.marketing ELSE permission.service END;
END $$;
CREATE FUNCTION enqueue(o uuid,e uuid,t uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE src medical_marketing_source.business_event; prior medical_marketing_review.outbox; result uuid; status text;
BEGIN
  SELECT * INTO STRICT src FROM medical_marketing_source.business_event WHERE org=o AND sector='medical' AND id=e AND synthetic AND verified FOR SHARE;
  PERFORM FROM medical_marketing_review.event_rule WHERE kind=src.kind AND audience=src.audience;
  IF NOT FOUND THEN RAISE invalid_parameter_value; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(o::text||e::text,29));
  SELECT * INTO prior FROM medical_marketing_review.outbox WHERE org=o AND event_id=e;
  IF FOUND THEN
    IF prior.template_id<>t OR t IS NULL THEN RAISE invalid_parameter_value; END IF;
    RETURN prior.id;
  END IF;
  status:=CASE WHEN medical_marketing_review.eligible(o,e,t) THEN 'queued' ELSE 'held' END;
  INSERT INTO medical_marketing_review.outbox(org,sector,event_id,event_kind,record_ref,occurrence_version,recipient,template_id,state)
    VALUES(o,'medical',e,src.kind,src.record_ref,src.occurrence_version,src.recipient,t,status) RETURNING id INTO result;
  INSERT INTO medical_marketing_review.audit(org,entity,action,source_ref) VALUES(o,result,status,e);
  RETURN result;
END $$;

-- A deterministic attempt ID represents one local attempt: an unchanged retry
-- of the operation returns its original result and never consumes another slot.
CREATE TABLE attempt (
  org uuid NOT NULL, event_id uuid NOT NULL, attempt_id uuid NOT NULL, result text NOT NULL,
  simulated_success boolean NOT NULL, PRIMARY KEY(org,event_id,attempt_id),
  FOREIGN KEY (org,event_id) REFERENCES outbox(org,event_id)
);
ALTER TABLE attempt ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER attempt_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON attempt FOR EACH STATEMENT EXECUTE FUNCTION immutable();
CREATE FUNCTION simulate_attempt(o uuid,e uuid,k uuid,success boolean) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item medical_marketing_review.outbox; policy medical_marketing_source.worker_policy;
  prior medical_marketing_review.attempt; status text; count_now integer;
BEGIN
  SELECT * INTO STRICT item FROM medical_marketing_review.outbox WHERE org=o AND event_id=e FOR UPDATE;
  SELECT * INTO prior FROM medical_marketing_review.attempt WHERE org=o AND event_id=e AND attempt_id=k;
  IF FOUND THEN
    IF prior.simulated_success IS DISTINCT FROM success THEN RAISE invalid_parameter_value; END IF;
    RETURN prior.result;
  END IF;
  IF item.state NOT IN ('queued','retry') THEN RETURN item.state; END IF;
  SELECT * INTO STRICT policy FROM medical_marketing_source.worker_policy WHERE org=o AND sector='medical' FOR SHARE;
  PERFORM pg_advisory_xact_lock(hashtextextended(o::text||item.recipient::text,30));
  count_now:=item.attempts;
  IF medical_marketing_review.eligible(o,e,item.template_id) IS NOT TRUE THEN status:='held';
  ELSIF count_now>=policy.max_attempts THEN status:='failed';
  ELSIF (SELECT count(*) FROM medical_marketing_review.outbox b WHERE b.org=o AND b.recipient=item.recipient
    AND b.event_id<>e AND b.last_attempt_at>=clock_timestamp()-interval '24 hours') >= policy.daily_limit THEN status:='retry';
  ELSE
    count_now:=count_now+1;
    status:=CASE WHEN success THEN 'accepted' WHEN count_now>=policy.max_attempts THEN 'failed' ELSE 'retry' END;
  END IF;
  UPDATE medical_marketing_review.outbox SET state=status,attempts=count_now,
    last_attempt_at=CASE WHEN count_now>item.attempts THEN clock_timestamp() ELSE item.last_attempt_at END WHERE id=item.id;
  INSERT INTO medical_marketing_review.attempt VALUES(o,e,k,status,success);
  INSERT INTO medical_marketing_review.audit(org,entity,action,source_ref) VALUES(o,item.id,status,k);
  RETURN status;
END $$;

-- Read-only attested input is already bound to one source account and business
-- occurrence. Replayed or out-of-order statuses cannot fabricate delivery.
CREATE FUNCTION apply_receipt(o uuid,receipt uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE src medical_marketing_source.delivery_receipt; item medical_marketing_review.outbox;
BEGIN
  SELECT * INTO STRICT src FROM medical_marketing_source.delivery_receipt WHERE org=o AND sector='medical'
    AND id=receipt AND synthetic AND verified AND status IN ('delivered','read') FOR SHARE;
  SELECT * INTO STRICT item FROM medical_marketing_review.outbox WHERE org=o AND event_id=src.event_id FOR UPDATE;
  IF item.state NOT IN ('accepted','delivered','read') THEN RAISE invalid_parameter_value; END IF;
  INSERT INTO medical_marketing_review.callback_link VALUES(o,receipt,src.event_id) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN
    PERFORM FROM medical_marketing_review.callback_link WHERE org=o AND receipt_id=receipt AND event_id=src.event_id;
    IF NOT FOUND THEN RAISE invalid_parameter_value; END IF;
    RETURN item.state;
  END IF;
  IF item.state='accepted' OR (item.state='delivered' AND src.status='read') THEN
    UPDATE medical_marketing_review.outbox SET state=src.status WHERE id=item.id;
    item.state:=src.status;
  END IF;
  INSERT INTO medical_marketing_review.audit(org,entity,action,source_ref) VALUES(o,item.id,'receipt_'||src.status,receipt);
  RETURN item.state;
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA medical_marketing_review FROM PUBLIC,anon,authenticated,service_role,medical_marketing_fixture_worker;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA medical_marketing_review FROM PUBLIC,anon,authenticated,service_role,medical_marketing_fixture_worker;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA medical_marketing_review FROM PUBLIC,anon,authenticated,service_role,medical_marketing_fixture_worker;
GRANT USAGE ON SCHEMA medical_marketing_review TO authenticated,medical_marketing_fixture_worker;
GRANT SELECT ON campaign,lead,attribution,outbox,audit TO authenticated;
GRANT EXECUTE ON FUNCTION has_purpose(uuid,text),draft_campaign(uuid,campaign_stream,bigint),
  campaign_action(uuid,uuid,text,uuid),record_lead(uuid,uuid,uuid),link_order(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION enqueue(uuid,uuid,uuid),simulate_attempt(uuid,uuid,uuid,boolean),
  apply_receipt(uuid,uuid) TO medical_marketing_fixture_worker;
COMMIT;

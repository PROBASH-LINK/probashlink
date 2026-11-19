-- Central-only, empty approval registry. Existing read access cannot authorize a decision.
BEGIN;
SET LOCAL search_path = pg_catalog, lead_routing;
CREATE TABLE lead_routing.inquiry_reviewer (
  organization_id uuid NOT NULL REFERENCES public.app_organizations(id),
  subject uuid NOT NULL REFERENCES auth.users(id),
  valid_until timestamptz NOT NULL,
  PRIMARY KEY(organization_id, subject)
);
CREATE TABLE lead_routing.inquiry_review (
  request_id uuid PRIMARY KEY, organization_id uuid NOT NULL, actor uuid NOT NULL,
  action text NOT NULL CHECK(action IN ('retry','resolve','consent')),
  source_id bigint NOT NULL REFERENCES conversation(id), target_id bigint NOT NULL REFERENCES conversation(id),
  account text NOT NULL, evidence text, source_event text, evidence_source_id bigint REFERENCES conversation(id),
  chosen_option uuid REFERENCES intake_choice(id), previous_preference text, confirmed_preference text,
  recorded_at timestamptz NOT NULL DEFAULT now(), result jsonb NOT NULL,
  FOREIGN KEY(account,evidence) REFERENCES event(account,provider_event),
  UNIQUE(account,evidence)
);
CREATE INDEX inquiry_review_source ON inquiry_review(source_id,recorded_at);
ALTER TABLE inquiry_reviewer ENABLE ROW LEVEL SECURITY;
ALTER TABLE inquiry_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON inquiry_reviewer,inquiry_review FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION lead_routing.require_inquiry_reviewer(p_org uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path=pg_catalog,lead_routing AS $scope$
DECLARE actor_id uuid:=auth.uid(); acct constant text:='1316430438228100';
BEGIN
  IF actor_id IS NULL OR p_org IS NULL OR coalesce(auth.jwt()->>'aal','') NOT IN ('aal1','aal2')
    OR app_private.session_is_active() IS NOT TRUE OR app_private.master_identity(actor_id,p_org) IS NOT TRUE
    OR NOT EXISTS (SELECT FROM master_read_control WHERE account=acct AND organization_id=p_org)
    OR NOT EXISTS (SELECT FROM inquiry_reviewer WHERE organization_id=p_org AND subject=actor_id AND valid_until>statement_timestamp())
    THEN RAISE EXCEPTION 'REVIEW_AUTHORITY_REQUIRED' USING ERRCODE='42501'; END IF;
  RETURN actor_id;
END;
$scope$;
REVOKE ALL ON FUNCTION lead_routing.require_inquiry_reviewer(uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Prevalidated evidence only. The decision performs the full checks again under lock.
CREATE FUNCTION public.app_master_inquiry_review_evidence(p_org uuid,p_source bigint,p_after text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,lead_routing AS $evidence$
DECLARE result jsonb; src conversation%rowtype;
BEGIN
  PERFORM lead_routing.require_inquiry_reviewer(p_org);
  IF p_source IS NULL OR p_source<=0 OR (p_after IS NOT NULL AND length(p_after) NOT BETWEEN 1 AND 500)
    THEN RAISE EXCEPTION 'INVALID_REVIEW' USING ERRCODE='22023'; END IF;
  SELECT * INTO src FROM conversation WHERE account='1316430438228100' AND id=p_source AND staff IS NULL AND closed_at IS NULL;
  IF NOT FOUND OR src.kind NOT IN ('clarification','inquiry') THEN RAISE EXCEPTION 'REVIEW_STATE_CHANGED' USING ERRCODE='55000'; END IF;
  WITH eligible AS (
    SELECT proof.provider_event AS evidence,proof.occurred_at,op.topic,op.preferred_agency,
      CASE WHEN op.consent_only THEN 'consent' ELSE 'resolve' END AS action
    FROM event original JOIN ingress_identity owner_id USING(account,provider_event)
    JOIN peer_lane lane ON (lane.account,lane.peer_key)=(owner_id.account,owner_id.peer_key)
    JOIN ingress_identity proof_id ON (proof_id.account,proof_id.peer_key)=(lane.account,lane.peer_key)
    JOIN message proof ON (proof.account,proof.provider_event)=(proof_id.account,proof_id.provider_event)
    JOIN event pe ON (pe.account,pe.provider_event)=(proof.account,proof.provider_event)
    JOIN conversation hold ON hold.id=pe.conversation
    JOIN intake_choice op ON op.enabled AND op.customer_text=proof.content->>'text'
      AND op.ad_id=coalesce(proof.content#>>'{routing,source}','')
    WHERE original.account=src.account AND original.conversation=src.id AND owner_id.peer_key=src.peer_key AND lane.lane='central'
      AND hold.id<>src.id AND hold.account=src.account AND hold.peer_key=src.peer_key AND hold.closed_at IS NULL AND hold.kind='clarification'
      AND proof.content#>>'{routing,replyTo}'=original.provider_event AND proof.content->>'type'='text'
      AND proof.status='pending' AND proof.attempts=0 AND coalesce(proof.content#>>'{routing,uncertain}','false')='false'
      AND ((src.kind='clarification' AND NOT op.consent_only) OR
        (src.kind='inquiry' AND op.consent_only AND src.pending_reason='preferred_agency_unavailable_consent_required'
         AND op.campaign=src.campaign AND op.topic=src.topic AND original.provider_event=src.origin_event))
      AND (p_after IS NULL OR proof.provider_event>p_after)
    ORDER BY proof.provider_event LIMIT 26
  ), page AS (SELECT * FROM eligible ORDER BY evidence LIMIT 25)
  SELECT jsonb_build_object('evidence',coalesce(jsonb_agg(to_jsonb(page) ORDER BY evidence),'[]'::jsonb),
    'next',CASE WHEN (SELECT count(*) FROM eligible)>25 THEN max(evidence) END)
    INTO result FROM page;
  RETURN result;
END;
$evidence$;
REVOKE ALL ON FUNCTION public.app_master_inquiry_review_evidence(uuid,bigint,text) FROM PUBLIC,anon,service_role,authenticated;
GRANT EXECUTE ON FUNCTION public.app_master_inquiry_review_evidence(uuid,bigint,text) TO authenticated;

CREATE FUNCTION public.app_master_review_inquiry(p_org uuid, p_request uuid, p_action text,
    p_source bigint, p_evidence text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,lead_routing AS $review$
DECLARE
  actor_id uuid; acct constant text := '1316430438228100';
  src conversation%rowtype; held conversation%rowtype; option intake_choice%rowtype;
  accepted inquiry_review%rowtype; msg message%rowtype; original message%rowtype;
  target bigint; existing_target bigint; ik text; result jsonb; chosen uuid;
BEGIN
  actor_id:=lead_routing.require_inquiry_reviewer(p_org);
  IF p_request IS NULL OR p_source IS NULL OR p_source<=0 OR p_action IS NULL
    OR p_action NOT IN ('retry','resolve','consent')
    OR (p_action='retry')<>(p_evidence IS NULL)
    OR (p_evidence IS NOT NULL AND length(p_evidence) NOT BETWEEN 1 AND 500)
    THEN RAISE EXCEPTION 'INVALID_REVIEW' USING ERRCODE='22023'; END IF;
  -- Same order as intake/assignment. All decisions for this channel serialize on this row.
  PERFORM FROM lead_routing.cursor WHERE account=acct FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROUTING_UNAVAILABLE'; END IF;
  SELECT * INTO accepted FROM inquiry_review WHERE request_id=p_request;
  IF FOUND THEN
    IF (accepted.organization_id,accepted.actor,accepted.action,accepted.source_id,accepted.evidence)
      IS DISTINCT FROM (p_org,actor_id,p_action,p_source,p_evidence) THEN
      RAISE EXCEPTION 'REVIEW_REQUEST_CONFLICT' USING ERRCODE='23505'; END IF;
    RETURN accepted.result;
  END IF;
  SELECT * INTO src FROM conversation WHERE account=acct AND id=p_source AND closed_at IS NULL FOR UPDATE;
  IF NOT FOUND OR src.staff IS NOT NULL OR src.agency IS NOT NULL
    OR (p_action='resolve' AND (src.kind<>'clarification' OR src.pending_reason='customer_consent_review_required'))
    OR (p_action<>'resolve' AND src.kind<>'inquiry')
    THEN RAISE EXCEPTION 'REVIEW_STATE_CHANGED' USING ERRCODE='55000'; END IF;

  target:=src.id;
  IF p_action='retry' THEN
    -- Eligibility is re-read. assign_pending enforces the original preference and campaign.
    PERFORM lead_routing.assign_pending(target,acct);
  ELSE
    IF EXISTS (SELECT FROM inquiry_review WHERE account=acct AND evidence=p_evidence) THEN
      RAISE EXCEPTION 'EVIDENCE_ALREADY_USED' USING ERRCODE='23505'; END IF;
    SELECT c.* INTO held FROM event e JOIN conversation c ON c.id=e.conversation
      JOIN ingress_identity i ON (i.account,i.provider_event)=(e.account,e.provider_event)
      JOIN peer_lane l ON (l.account,l.peer_key)=(i.account,i.peer_key)
      WHERE e.account=acct AND e.provider_event=p_evidence AND l.lane='central'
        AND i.peer_key=src.peer_key AND c.peer_key=src.peer_key AND c.account=acct
        AND c.closed_at IS NULL AND c.kind='clarification' AND c.id<>src.id FOR UPDATE OF c;
    IF NOT FOUND THEN RAISE EXCEPTION 'SIGNED_SAME_INQUIRY_PROOF_REQUIRED' USING ERRCODE='22023'; END IF;

    SELECT m.* INTO STRICT msg FROM message m WHERE m.account=acct AND m.provider_event=p_evidence FOR UPDATE;
    -- The confirming customer message must quote the source event explicitly. Matching a phone,
    -- staff assertion or unquoted choice never releases an attachment into an agency inbox.
    SELECT m.* INTO original FROM message m JOIN event e USING(account,provider_event)
      JOIN ingress_identity i USING(account,provider_event)
      WHERE m.account=acct AND e.conversation=src.id AND i.peer_key=src.peer_key
        AND e.provider_event=msg.content#>>'{routing,replyTo}' FOR UPDATE OF m;
    IF NOT FOUND OR msg.status<>'pending' OR msg.attempts<>0 OR msg.occurred_at<original.occurred_at
      OR msg.content->>'type' IS DISTINCT FROM 'text' OR coalesce(msg.content#>>'{routing,uncertain}','false')<>'false'
      OR (p_action='consent' AND original.provider_event IS DISTINCT FROM src.origin_event)
      OR (p_action='resolve' AND (original.status<>'pending' OR original.attempts<>0))
      OR 1<>(SELECT count(*) FROM event WHERE conversation=held.id)
      OR (p_action='resolve' AND 1<>(SELECT count(*) FROM event WHERE conversation=src.id))
      THEN RAISE EXCEPTION 'CUSTOMER_REPLY_PROOF_REQUIRED' USING ERRCODE='22023'; END IF;
    SELECT * INTO option FROM intake_choice
      WHERE enabled AND consent_only=(p_action='consent') AND ad_id=coalesce(msg.content#>>'{routing,source}','')
        AND md5(customer_text)=md5(msg.content->>'text') AND customer_text=msg.content->>'text';
    IF NOT FOUND THEN RAISE EXCEPTION 'APPROVED_CHOICE_REQUIRED' USING ERRCODE='22023'; END IF;
    chosen:=option.id;
    ik:=encode(sha256(convert_to(jsonb_build_array(option.campaign,option.topic,option.preferred_agency)::text,'UTF8')),'hex');
    SELECT c.id INTO existing_target FROM conversation c WHERE c.account=acct AND c.peer_key=src.peer_key
      AND c.closed_at IS NULL AND c.kind='inquiry' AND
      (c.inquiry_key=ik OR EXISTS(SELECT FROM inquiry_alias al WHERE al.account=acct AND al.peer_key=src.peer_key
        AND al.inquiry_key=ik AND al.conversation=c.id)) FOR UPDATE OF c;
    IF p_action='consent' THEN
      IF src.preferred_agency IS NULL OR option.preferred_agency IS NULL OR option.preferred_agency=src.preferred_agency
        OR src.campaign IS DISTINCT FROM option.campaign OR src.topic IS DISTINCT FROM option.topic
        OR src.pending_reason IS DISTINCT FROM 'preferred_agency_unavailable_consent_required'
        OR existing_target IS NOT NULL
        OR EXISTS(SELECT FROM inquiry_review r JOIN message m ON (m.account,m.provider_event)=(r.account,r.evidence)
          WHERE r.source_id=src.id AND r.action='consent' AND m.occurred_at>=msg.occurred_at)
        THEN RAISE EXCEPTION 'PREFERENCE_CHANGE_CONFLICT' USING ERRCODE='55000'; END IF;
      -- Keep the original key so a retry through the old campaign still finds this inquiry.
      -- An alias from any prior decision is preserved for review.
      INSERT INTO inquiry_alias(account,peer_key,inquiry_key,conversation) VALUES(acct,src.peer_key,ik,src.id)
        ON CONFLICT(account,peer_key,inquiry_key) DO NOTHING;
      IF NOT FOUND THEN RAISE EXCEPTION 'PREFERENCE_CHANGE_CONFLICT' USING ERRCODE='55000'; END IF;
      UPDATE conversation SET preferred_agency=option.preferred_agency WHERE id=src.id;
      PERFORM lead_routing.assign_pending(target,acct);
    ELSE
      target:=existing_target;
      IF target IS NULL THEN
        IF EXISTS (SELECT FROM conversation c WHERE c.account=acct AND c.peer_key=src.peer_key
          AND c.closed_at IS NULL AND c.kind='inquiry' AND c.topic=option.topic) THEN
          RAISE EXCEPTION 'CONTEXT_OR_PREFERENCE_CONFLICT' USING ERRCODE='55000'; END IF;
        INSERT INTO conversation(account,peer_key,kind,inquiry_key,campaign,topic,preferred_agency,origin_event)
          VALUES(acct,src.peer_key,'inquiry',ik,option.campaign,option.topic,option.preferred_agency,p_evidence)
          RETURNING id INTO target;
        PERFORM lead_routing.assign_pending(target,acct);
      ELSIF EXISTS (SELECT FROM conversation c WHERE c.id=target AND c.preferred_agency IS DISTINCT FROM option.preferred_agency) THEN
        -- Old-key followups retain ownership; do not disclose a centrally held item to a newly preferred agency.
        RAISE EXCEPTION 'PREFERENCE_CHANGE_CONFLICT' USING ERRCODE='55000';
      END IF;
      UPDATE event SET conversation=target WHERE account=acct AND provider_event=original.provider_event AND conversation=src.id;
      UPDATE conversation SET closed_at=now() WHERE id=src.id;
    END IF;
    UPDATE event SET conversation=target WHERE account=acct AND provider_event=p_evidence AND conversation=held.id;
    UPDATE conversation SET closed_at=now() WHERE id=held.id;
    INSERT INTO audit(conversation,version,decision,actor) VALUES(held.id,0,'customer_confirmation_reviewed',actor_id::text);
  END IF;
  SELECT jsonb_build_object('lead',id::text,'version',version::text,'state',CASE WHEN staff IS NULL THEN coalesce(pending_reason,'unassigned') ELSE 'assigned' END)
    INTO STRICT result FROM conversation WHERE id=target;
  INSERT INTO inquiry_review(request_id,organization_id,actor,action,source_id,target_id,account,evidence,source_event,
    evidence_source_id,chosen_option,previous_preference,confirmed_preference,result)
    VALUES(p_request,p_org,actor_id,p_action,src.id,target,acct,p_evidence,original.provider_event,held.id,chosen,
      src.preferred_agency,option.preferred_agency,result);
  INSERT INTO audit(conversation,version,agency,staff,decision,actor)
    SELECT id,version,agency,staff,'master_review_'||p_action,actor_id::text FROM conversation WHERE id=target;
  IF p_action='resolve' THEN INSERT INTO audit(conversation,version,decision,actor) VALUES(src.id,0,'clarification_resolved',actor_id::text); END IF;
  RETURN result;
END;
$review$;
REVOKE ALL ON FUNCTION public.app_master_review_inquiry(uuid,uuid,text,bigint,text) FROM PUBLIC,anon,service_role,authenticated;
GRANT EXECUTE ON FUNCTION public.app_master_review_inquiry(uuid,uuid,text,bigint,text) TO authenticated;
COMMIT;

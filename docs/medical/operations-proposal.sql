-- Sprint 29 review proposal. Run only in the disposable PostgreSQL fixture.
-- This is not a hosted migration. The runtime preview uses a separate local store.
-- Canonical adapters required before considering any rollout:
--   medical_ops_source.actor: verified Auth principal, active Medical org, one
--   accountable primary manager, eligible backup or Master oversight grant.
--   medical_ops_source.backup_decision: reviewed, scoped
--   Central Workflow evidence (app_private.s18_tasks/s18_history), with exact
--   actor, revision, effective dates and independent review. Administrative
--   action here never creates an Auth role or changes a Central grant.
--   medical_ops_source.signal: verified, redacted S23 Partner, S24 assignment,
--   S25 document, S26 Central Finance, S28 marketing/communication/complaint
--   and security/continuity references. Each real occurrence has one stable
--   source key, one severity floor, time and association to its genuine org.
--   Duplicate envelopes use that same occurrence. Sprint 27 results are deferred.
--   medical_ops_source.resolution / confirmation: verified new evidence from
--   the authoritative source and, where required, authenticated confirmation of
--   the specific resolution by the same complainant. No free text is evidence.
-- Production adapters must lock their underlying canonical rows and prevent
-- client writes. Bind aggregate and drill-down reads to separately authorized
-- existing S24/S25/S26 projections and compact S17 audit/S28 notice adapters.
-- No sender, finance posting, clinical decision or role assignment exists here.
-- Withdrawal of a proposed adapter or grant preserves all historical evidence.
BEGIN;
CREATE SCHEMA medical_ops_review;
REVOKE ALL ON SCHEMA medical_ops_review FROM PUBLIC,anon,authenticated,service_role,medical_ops_fixture_worker;
SET LOCAL search_path=medical_ops_review,pg_catalog;

CREATE TABLE delegation (
  id uuid PRIMARY KEY, org uuid NOT NULL, subject uuid NOT NULL, scope text NOT NULL CHECK(scope IN ('work','exceptions')),
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(isfinite(ends_at) AND ends_at>starts_at),
  issuer uuid NOT NULL CHECK(issuer<>subject), revoked_at timestamptz
);
CREATE INDEX delegation_subject_scope ON delegation(org,subject,scope,ends_at) WHERE revoked_at IS NULL;
CREATE TABLE issue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org uuid NOT NULL, sector text NOT NULL CHECK(sector='medical'),
  source_id uuid NOT NULL, source_key uuid NOT NULL, record_ref uuid NOT NULL, related_order text,
  domain text NOT NULL CHECK(domain IN ('work','exceptions')),
  category text NOT NULL CHECK(category IN ('assignment','capacity','documents','payment','complaint','communication','routine','security')),
  level smallint NOT NULL CHECK(level BETWEEN 1 AND 3),
  state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','claimed','escalated','resolved','auto_resolved')),
  assignee uuid, claim_grant uuid REFERENCES delegation(id), assignee_role text CHECK(assignee_role IN ('manager','master','backup')), opened_at timestamptz NOT NULL, due_at timestamptz, resolution_id uuid, confirmed_by_ref uuid,
  CHECK ((state IN ('resolved','auto_resolved'))=(resolution_id IS NOT NULL)), CHECK(state<>'claimed' OR assignee IS NOT NULL), CHECK(category<>'security' OR level=3),
  CHECK((assignee IS NULL)=(assignee_role IS NULL)), CHECK((claim_grant IS NOT NULL)=(assignee_role IS NOT DISTINCT FROM 'backup')),
  UNIQUE(org,source_id), UNIQUE(org,source_key), UNIQUE(org,id),
  FOREIGN KEY(org,sector,source_id) REFERENCES medical_ops_source.signal(org,sector,id),
  FOREIGN KEY(related_order,org,sector) REFERENCES medical_finance_source.order_authority(order_id,org,sector)
);
CREATE INDEX issue_queue ON issue(org,domain,level,due_at) WHERE state NOT IN ('resolved','auto_resolved');
CREATE TABLE notice (
  org uuid NOT NULL, issue_id uuid NOT NULL, level smallint NOT NULL CHECK(level IN (2,3)),
  destination text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(org,issue_id,level), FOREIGN KEY(org,issue_id) REFERENCES issue(org,id),
  CHECK(destination=CASE level WHEN 3 THEN '/admin/medical' ELSE '/medical/operations' END)
);
CREATE TABLE policy_proposal (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org uuid NOT NULL, family text NOT NULL CHECK(family IN
   ('deadline_minutes','reminder_minutes','exception_escalation_count','partner_capacity','marketing_customer_percent','compensation_limit_minor','package_price_minor','notification_interval_minutes','delegation_minutes')),
  -- Values are review-only. No engineering default, automatic spending or change to payouts.
  value integer NOT NULL CHECK(value>=0), base_version integer NOT NULL CHECK(base_version>=0),
  reason text NOT NULL CHECK(reason IN ('operational_review','coverage_change','owner_review')),
  maker uuid NOT NULL, proposed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  version integer GENERATED ALWAYS AS (base_version+1) STORED,
  state text NOT NULL DEFAULT 'proposed' CHECK(state='proposed'),
  UNIQUE(org,family,base_version),
  CHECK(family<>'marketing_customer_percent' OR value<=100), CHECK(family<>'compensation_limit_minor' OR value<=50000)
);
-- Canonical active policy and effective dates stay under Central change control.
-- No accepted proposal here can change an active deadline, price, grant or payment.
CREATE TABLE audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, org uuid NOT NULL, domain text NOT NULL,
  entity uuid NOT NULL, action text NOT NULL, actor uuid, evidence uuid, at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK(actor IS NOT NULL OR evidence IS NOT NULL)
);
CREATE INDEX audit_history ON audit(org,entity,id);
CREATE TABLE command_result (
  org uuid, actor uuid, key uuid, request jsonb NOT NULL, result text NOT NULL, PRIMARY KEY(org,actor,key)
);
CREATE FUNCTION immutable() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN RAISE EXCEPTION 'immutable operations history' USING ERRCODE='23514'; END $$;
CREATE TRIGGER locked_proposal BEFORE UPDATE OR DELETE OR TRUNCATE ON policy_proposal FOR EACH STATEMENT EXECUTE FUNCTION immutable();
CREATE TRIGGER locked_audit BEFORE UPDATE OR DELETE OR TRUNCATE ON audit FOR EACH STATEMENT EXECUTE FUNCTION immutable();
CREATE TRIGGER locked_notice BEFORE UPDATE OR DELETE OR TRUNCATE ON notice FOR EACH STATEMENT EXECUTE FUNCTION immutable();
CREATE TRIGGER locked_command BEFORE UPDATE OR DELETE OR TRUNCATE ON command_result FOR EACH STATEMENT EXECUTE FUNCTION immutable();
ALTER TABLE delegation ENABLE ROW LEVEL SECURITY;
ALTER TABLE issue ENABLE ROW LEVEL SECURITY;
ALTER TABLE notice ENABLE ROW LEVEL SECURITY;
ALTER TABLE policy_proposal ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE command_result ENABLE ROW LEVEL SECURITY;

-- Auth subject and current canonical role are resolved on every read. In
-- particular, a delegation supplies neither a base identity nor Master scope.
CREATE FUNCTION active_backup(o uuid,p uuid,d text) RETURNS uuid LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT b.id FROM medical_ops_review.delegation b JOIN medical_ops_source.backup_decision w
   ON w.org=b.org AND w.sector='medical' AND w.id=b.id AND w.verified AND w.scope=b.scope
     AND w.subject=b.subject AND w.issuer=b.issuer AND w.starts_at=b.starts_at AND w.ends_at=b.ends_at
   JOIN medical_ops_source.actor a ON a.org=b.org AND a.sector='medical' AND a.subject=b.subject AND a.role='backup'
   WHERE b.org=o AND b.subject=p AND b.scope=d AND b.revoked_at IS NULL
     AND b.starts_at<=statement_timestamp() AND b.ends_at>statement_timestamp() AND a.expires_at>statement_timestamp()
   ORDER BY b.starts_at DESC,b.id LIMIT 1
$$;
CREATE FUNCTION actor_role(o uuid,d text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT a.role FROM medical_ops_source.actor a WHERE a.org=o AND a.sector='medical'
  AND a.subject=(SELECT auth.uid()) AND a.expires_at>statement_timestamp()
  AND CASE a.role
    WHEN 'master' THEN d IN ('work','exceptions','oversight','policy','delegation')
    WHEN 'manager' THEN a.primary_manager AND d IN ('work','exceptions')
    WHEN 'backup' THEN d IN ('work','exceptions') AND medical_ops_review.active_backup(o,a.subject,d) IS NOT NULL
    ELSE false END
$$;
CREATE FUNCTION require_actor(o uuid,d text) RETURNS text LANGUAGE plpgsql SET search_path='' AS $$
DECLARE r text;
BEGIN
  SELECT a.role INTO r FROM medical_ops_source.actor a WHERE a.org=o AND a.sector='medical'
    AND a.subject=auth.uid() AND a.expires_at>clock_timestamp() FOR SHARE;
  IF r='backup' THEN
    PERFORM FROM medical_ops_review.delegation b JOIN medical_ops_source.backup_decision w
      ON w.org=b.org AND w.sector='medical' AND w.id=b.id AND w.verified
      WHERE b.org=o AND b.subject=auth.uid() AND b.scope=d
      AND b.revoked_at IS NULL AND b.starts_at<=clock_timestamp() AND b.ends_at>clock_timestamp() FOR SHARE;
    IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  END IF;
  IF r IS NULL OR medical_ops_review.actor_role(o,d) IS NULL THEN RAISE insufficient_privilege; END IF;
  RETURN r;
END $$;
CREATE FUNCTION visible_issue(o uuid,d text,l integer,s text,assigned uuid,g uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE medical_ops_review.actor_role(o,'exceptions')
   WHEN 'master' THEN true WHEN 'manager' THEN l<3
   WHEN 'backup' THEN l=2 AND d='exceptions' AND (s='open' OR
     (s='claimed' AND assigned=(SELECT auth.uid()) AND g=medical_ops_review.active_backup(o,auth.uid(),'exceptions')))
   ELSE false END
$$;
CREATE FUNCTION visible_audit(o uuid,d text,e uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT FROM medical_ops_review.audit a WHERE a.org=o AND a.domain=d AND a.entity=e) AND
   CASE medical_ops_review.actor_role(o,d) WHEN 'master' THEN true WHEN 'manager' THEN NOT EXISTS
     (SELECT FROM medical_ops_review.issue i WHERE i.org=o AND i.id=e AND i.level=3) ELSE false END
$$;
CREATE FUNCTION critical_count(o uuid) RETURNS bigint LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF coalesce(medical_ops_review.actor_role(o,'exceptions'),'') NOT IN ('manager','master') THEN RAISE insufficient_privilege; END IF;
  RETURN (SELECT count(*) FROM medical_ops_review.issue i WHERE i.org=o AND i.level=3 AND i.state NOT IN ('resolved','auto_resolved'));
END $$;
CREATE POLICY issue_read ON issue FOR SELECT TO authenticated USING (visible_issue(org,domain,level,state,assignee,claim_grant));
CREATE POLICY notice_read ON notice FOR SELECT TO authenticated USING (
  (level=3 AND actor_role(org,'oversight')='master') OR (level=2 AND actor_role(org,'exceptions') IN ('manager','master') AND EXISTS
    (SELECT FROM issue i WHERE i.org=notice.org AND i.id=notice.issue_id)));
CREATE POLICY delegation_read ON delegation FOR SELECT TO authenticated USING (actor_role(org,'delegation')='master');
CREATE POLICY policy_read ON policy_proposal FOR SELECT TO authenticated USING(actor_role(org,'policy') IS NOT NULL);
CREATE POLICY audit_read ON audit FOR SELECT TO authenticated USING(visible_audit(org,domain,entity));

CREATE FUNCTION delegate(o uuid,approval uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d medical_ops_source.backup_decision;
BEGIN
  PERFORM medical_ops_review.require_actor(o,'delegation');
  SELECT * INTO STRICT d FROM medical_ops_source.backup_decision WHERE org=o AND sector='medical' AND id=approval
    AND verified AND issuer=auth.uid() AND subject<>auth.uid() AND ends_at>clock_timestamp() FOR SHARE;
  PERFORM FROM medical_ops_source.actor a WHERE a.org=o AND a.sector='medical' AND a.subject=d.subject
    AND a.role='backup' AND a.expires_at>=d.ends_at FOR SHARE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  INSERT INTO medical_ops_review.delegation(id,org,subject,scope,starts_at,ends_at,issuer)
    VALUES(d.id,o,d.subject,d.scope,d.starts_at,d.ends_at,d.issuer) ON CONFLICT DO NOTHING;
  IF FOUND THEN INSERT INTO medical_ops_review.audit(org,domain,entity,action,actor,evidence)
    VALUES(o,'delegation',d.id,'delegated',auth.uid(),d.id); END IF;
  RETURN d.id;
END $$;
CREATE FUNCTION revoke_delegation(o uuid,approval uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM medical_ops_review.require_actor(o,'delegation');
  UPDATE medical_ops_review.delegation SET revoked_at=clock_timestamp() WHERE org=o AND id=approval AND revoked_at IS NULL;
  IF FOUND THEN INSERT INTO medical_ops_review.audit(org,domain,entity,action,actor)
    VALUES(o,'delegation',approval,'revoked',auth.uid()); END IF;
END $$;

CREATE FUNCTION emit_notice(o uuid,i uuid,l integer) RETURNS void LANGUAGE sql SET search_path='' AS $$
  INSERT INTO medical_ops_review.notice(org,issue_id,level,destination)
    SELECT o,i,l,CASE WHEN l=3 THEN '/admin/medical' ELSE '/medical/operations' END
    WHERE l IN (2,3) ON CONFLICT DO NOTHING
$$;
CREATE FUNCTION admit(o uuid,source uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s medical_ops_source.signal; row_id uuid;
BEGIN
  SELECT * INTO STRICT s FROM medical_ops_source.signal WHERE org=o AND sector='medical' AND id=source AND verified FOR SHARE;
  INSERT INTO medical_ops_review.issue(org,sector,source_id,source_key,record_ref,related_order,domain,category,level,opened_at,due_at)
    VALUES(o,'medical',s.id,s.occurrence,s.record_ref,s.order_id,s.domain,s.category,s.level,s.observed_at,s.due_at)
    ON CONFLICT DO NOTHING RETURNING id INTO row_id;
  IF row_id IS NULL THEN
    SELECT id INTO STRICT row_id FROM medical_ops_review.issue WHERE org=o AND source_key=s.occurrence AND source_id=s.id;
  ELSE
    INSERT INTO medical_ops_review.audit(org,domain,entity,action,evidence) VALUES(o,s.domain,row_id,'opened',s.id);
    PERFORM medical_ops_review.emit_notice(o,row_id,s.level);
  END IF;
  RETURN row_id;
END $$;

CREATE FUNCTION finish(o uuid,i uuid,proof uuid,confirmation uuid) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE item medical_ops_review.issue; s medical_ops_source.signal; r medical_ops_source.resolution;
BEGIN
  SELECT * INTO STRICT item FROM medical_ops_review.issue WHERE org=o AND id=i FOR UPDATE;
  SELECT * INTO STRICT s FROM medical_ops_source.signal WHERE org=o AND sector='medical' AND id=item.source_id FOR SHARE;
  SELECT * INTO r FROM medical_ops_source.resolution WHERE org=o AND sector='medical' AND id=proof AND id<>item.source_id
    AND source_id=s.id AND verified AND proves_recovery AND observed_at>=s.observed_at FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'distinct scoped resolution evidence required' USING ERRCODE='23514'; END IF;
  IF s.confirmation_required THEN
    PERFORM FROM medical_ops_source.confirmation c WHERE c.org=o AND c.sector='medical' AND c.id=confirmation
      AND c.id<>r.id AND c.source_id=s.id AND c.resolution_id=r.id AND c.subject=s.complainant
      AND c.verified AND c.confirmed_at>=r.observed_at FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'complainant confirmation required' USING ERRCODE='23514'; END IF;
  ELSIF confirmation IS NOT NULL THEN RAISE invalid_parameter_value; END IF;
  UPDATE medical_ops_review.issue SET state=CASE WHEN item.level=1 THEN 'auto_resolved' ELSE 'resolved' END,resolution_id=r.id,confirmed_by_ref=confirmation WHERE id=i;
END $$;

CREATE FUNCTION routine(o uuid,i uuid,proof uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item medical_ops_review.issue;
BEGIN
  SELECT * INTO STRICT item FROM medical_ops_review.issue WHERE org=o AND id=i FOR UPDATE;
  IF item.level<>1 THEN RAISE insufficient_privilege; END IF;
  IF item.state='auto_resolved' THEN
    IF proof IS DISTINCT FROM item.resolution_id THEN RAISE invalid_parameter_value; END IF;
    RETURN item.state;
  END IF;
  PERFORM medical_ops_review.finish(o,i,proof,NULL);
  INSERT INTO medical_ops_review.audit(org,domain,entity,action,evidence) VALUES(o,item.domain,i,'routine_resolved',proof);
  RETURN 'auto_resolved';
END $$;

CREATE FUNCTION action(o uuid,i uuid,k uuid,act text,proof uuid DEFAULT NULL,confirmation uuid DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item medical_ops_review.issue; q jsonb; prior medical_ops_review.command_result; r text; audit_action text:=act;
BEGIN
  IF act IS NULL OR act NOT IN ('claim','escalate','resolve') OR k IS NULL
    OR (act<>'resolve' AND (proof IS NOT NULL OR confirmation IS NOT NULL)) THEN RAISE invalid_parameter_value; END IF;
  -- No case existence oracle across organizations or scopes. A denied action
  -- gives the same error for inaccessible, foreign and missing references.
  SELECT * INTO item FROM medical_ops_review.issue WHERE org=o AND id=i;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  r:=medical_ops_review.require_actor(o,'exceptions');
  PERFORM pg_advisory_xact_lock(hashtextextended(o::text||auth.uid()::text||k::text,29));
  q:=jsonb_build_array(i,act,proof,confirmation);
  SELECT * INTO prior FROM medical_ops_review.command_result WHERE org=o AND actor=auth.uid() AND key=k;
  IF FOUND THEN
    IF q IS DISTINCT FROM prior.request THEN RAISE invalid_parameter_value; END IF;
    RETURN prior.result;
  END IF;
  SELECT * INTO STRICT item FROM medical_ops_review.issue WHERE org=o AND id=i FOR UPDATE;
  IF item.level=1 OR item.state IN ('resolved','auto_resolved') OR (item.level=3 AND r<>'master')
    OR (r='backup' AND (item.level<>2 OR act='escalate')) THEN RAISE insufficient_privilege; END IF;
  IF act='claim' THEN
    IF item.state='claimed' AND item.level=2 AND item.assignee_role='backup' AND r IN ('manager','master')
      AND medical_ops_review.active_backup(o,item.assignee,'exceptions') IS DISTINCT FROM item.claim_grant THEN
      audit_action:='expired_backup_claim_recovered';
    ELSIF item.state NOT IN ('open','escalated') THEN RAISE invalid_parameter_value; END IF;
    UPDATE medical_ops_review.issue SET state='claimed',assignee=auth.uid(),assignee_role=r,
      claim_grant=CASE WHEN r='backup' THEN medical_ops_review.active_backup(o,auth.uid(),'exceptions') END WHERE id=i RETURNING * INTO item;
  ELSIF act='escalate' THEN
    IF item.level<>2 OR item.state<>'claimed' OR item.assignee IS DISTINCT FROM auth.uid() THEN RAISE insufficient_privilege; END IF;
    UPDATE medical_ops_review.issue SET level=level+1,state='escalated',assignee=NULL,assignee_role=NULL,claim_grant=NULL WHERE id=i RETURNING * INTO item;
    PERFORM medical_ops_review.emit_notice(o,i,item.level);
  ELSE
    IF item.state<>'claimed' OR item.assignee IS DISTINCT FROM auth.uid() OR
      (r='backup' AND medical_ops_review.active_backup(o,auth.uid(),'exceptions') IS DISTINCT FROM item.claim_grant)
    THEN RAISE insufficient_privilege; END IF;
    PERFORM medical_ops_review.finish(o,i,proof,confirmation);
    item.state:='resolved';
  END IF;
  INSERT INTO medical_ops_review.audit(org,domain,entity,action,actor,evidence) VALUES(o,item.domain,i,audit_action,auth.uid(),proof);
  INSERT INTO medical_ops_review.command_result VALUES(o,auth.uid(),k,q,item.state);
  RETURN item.state;
END $$;

CREATE FUNCTION propose(o uuid,f text,v integer,base integer,reason_code text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE latest integer; result uuid;
BEGIN
  PERFORM medical_ops_review.require_actor(o,'policy');
  PERFORM pg_advisory_xact_lock(hashtextextended(o::text||f,31));
  SELECT coalesce(max(version),0) INTO latest FROM medical_ops_review.policy_proposal WHERE org=o AND family=f;
  IF latest IS DISTINCT FROM base THEN RAISE invalid_parameter_value; END IF;
  INSERT INTO medical_ops_review.policy_proposal(org,family,value,base_version,reason,maker)
    VALUES(o,f,v,base,reason_code,auth.uid()) RETURNING id INTO result;
  INSERT INTO medical_ops_review.audit(org,domain,entity,action,actor) VALUES(o,'policy',result,'proposed',auth.uid());
  RETURN result;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA medical_ops_review FROM PUBLIC,anon,authenticated,service_role,medical_ops_fixture_worker;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA medical_ops_review FROM PUBLIC,anon,authenticated,service_role,medical_ops_fixture_worker;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA medical_ops_review FROM PUBLIC,anon,authenticated,service_role,medical_ops_fixture_worker;
GRANT USAGE ON SCHEMA medical_ops_review TO authenticated,medical_ops_fixture_worker;
GRANT SELECT ON issue,notice,delegation,policy_proposal,audit TO authenticated;
GRANT EXECUTE ON FUNCTION actor_role(uuid,text),visible_issue(uuid,text,integer,text,uuid,uuid),
  visible_audit(uuid,text,uuid),critical_count(uuid),delegate(uuid,uuid),revoke_delegation(uuid,uuid),
  action(uuid,uuid,uuid,text,uuid,uuid),propose(uuid,text,integer,integer,text) TO authenticated;
GRANT EXECUTE ON FUNCTION admit(uuid,uuid),routine(uuid,uuid,uuid) TO medical_ops_fixture_worker;
COMMIT;

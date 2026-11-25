-- Central only. New grants/bindings are empty. Run only after independent hosted approval.
BEGIN;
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
COMMIT;

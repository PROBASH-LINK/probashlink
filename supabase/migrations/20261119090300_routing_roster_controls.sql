-- Central only. The existing directory controls own these ADS and membership values.
-- Re-check them at allocation time, even when a previously reviewed roster is still fresh.
BEGIN;
SET LOCAL search_path = pg_catalog;
ALTER TABLE lead_routing.staff ADD COLUMN IF NOT EXISTS allocation_policy_until timestamptz;
CREATE FUNCTION lead_routing.current_staff_can_receive(p_agency text, p_staff text, p_subject uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path = pg_catalog AS $controls$
DECLARE eligible boolean;
BEGIN
  IF EXISTS (
    SELECT FROM lead_routing.staff s WHERE s.agency = p_agency AND s.id = p_staff
      AND s.allocation_policy_until <= statement_timestamp()
  ) OR NOT EXISTS (
    SELECT FROM auth.users u WHERE u.id = p_subject AND u.confirmed_at IS NOT NULL
      AND u.deleted_at IS NULL AND u.is_anonymous IS FALSE
      AND (u.banned_until IS NULL OR u.banned_until <= statement_timestamp())
  ) OR EXISTS (
    SELECT FROM app_private.employee_deletions d WHERE d.company = p_agency AND d.staff_id::text = p_staff
  ) OR EXISTS (
    SELECT FROM app_private.employee_transfers t WHERE t.company = p_agency AND t.staff_id::text = p_staff
  ) THEN RETURN false; END IF;

  IF p_agency = 'alislah' THEN
    RETURN EXISTS (
      SELECT FROM public.staff_list s
      JOIN public.app_memberships m ON m.legacy_table = 'staff_list' AND m.legacy_id::text = s.id::text
      JOIN public.app_organizations o ON o.id = m.organization_id AND o.active
      WHERE s.id::text = p_staff AND s.on_ad IS TRUE AND s.role = 'Staff'
        AND m.user_id = p_subject AND m.active AND m.verified_at IS NOT NULL
        AND m.portal = 'management' AND 'portal.management' = ANY(m.permissions)
        AND 1 = (SELECT count(*) FROM public.app_memberships reverse_map
          WHERE reverse_map.organization_id = o.id AND reverse_map.legacy_table = 'staff_list'
            AND reverse_map.legacy_id::text = p_staff AND reverse_map.active)
    );
  END IF;

  IF NOT EXISTS (SELECT FROM lead_routing.agency WHERE id = p_agency)
    OR to_regclass(format('%I.staff_list', p_agency)) IS NULL
    OR to_regclass(format('%I.memberships', p_agency || '_private')) IS NULL
  THEN RETURN false; END IF;
  -- Schema identifiers come from the private registry. Subject and Staff ID remain bound parameters.
  EXECUTE format(
    'SELECT EXISTS (
       SELECT FROM %1$I.staff_list s JOIN %2$I.memberships m ON m.staff_id = s.id
       WHERE s.id::text = $1 AND s.role = ''Staff'' AND s.on_ad IS TRUE
         AND m.auth_user_id = $2 AND m.access_role = ''staff'' AND m.active
         AND m.verified_at IS NOT NULL AND m.verified_by IS NOT NULL
         AND 1 = (SELECT count(*) FROM %2$I.memberships x WHERE x.staff_id = s.id AND x.active)
     )', p_agency, p_agency || '_private'
  ) INTO eligible USING p_staff, p_subject;
  RETURN eligible;
END;
$controls$;
REVOKE ALL ON FUNCTION lead_routing.current_staff_can_receive(text,text,uuid)
FROM PUBLIC, anon, authenticated, service_role;

-- Preserve the existing view's OID and columns, including any predicates installed by
-- preceding versions. The source condition only narrows the reviewed candidate set.
DO $install$
DECLARE prior text := pg_get_viewdef('lead_routing.eligible_staff'::regclass, false);
BEGIN
  EXECUTE 'CREATE VIEW lead_routing.roster_before_source_controls AS ' || prior;
  EXECUTE 'CREATE OR REPLACE VIEW lead_routing.eligible_staff AS SELECT s.* FROM ('
    || rtrim(prior, E'; \n\t') || ') s WHERE lead_routing.current_staff_can_receive(s.agency,s.id,s.auth_user_id)';
END $install$;
REVOKE ALL ON lead_routing.roster_before_source_controls FROM PUBLIC, anon, authenticated, service_role;
COMMIT;

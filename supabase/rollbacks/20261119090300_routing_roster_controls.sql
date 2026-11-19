-- Run only after routing intake and operators have been paused, under the local recovery procedure.
-- Reject rollback while agency allocation can proceed. Keep installed policy evidence for recovery.
BEGIN;
SET LOCAL search_path = pg_catalog;
DO $rollback$
BEGIN
  IF EXISTS (SELECT FROM lead_routing.agency WHERE approved AND receiving) THEN
    RAISE EXCEPTION 'Pause agency receiving before rolling back routing controls';
  END IF;
  EXECUTE 'CREATE OR REPLACE VIEW lead_routing.eligible_staff AS '
    || pg_get_viewdef('lead_routing.roster_before_source_controls'::regclass, false);
END $rollback$;
DROP VIEW lead_routing.roster_before_source_controls;
DROP FUNCTION lead_routing.current_staff_can_receive(text,text,uuid);
-- Retain allocation_policy_until and reviewed values, including for subsequent re-application.
COMMIT;

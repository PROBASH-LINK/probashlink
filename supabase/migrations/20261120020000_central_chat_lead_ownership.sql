-- Central only. Replace the existing internal assignment routines in-place.
-- No historical scan/backfill. Existing grants, callers and notification semantics are retained.
BEGIN;
DO $migration$
DECLARE
  agency text;
  private_schema text;
  observed text;
  revised text;
  prior_hashes constant jsonb := '{"ayman":"4d82c854d069b0bed3736a42dff5025d","mahmuda":"53c76c958a13c7a8679f8749c67728f9","srp":"beaa9155401261cf2da55fdfd33ccd13","thawabet":"fe24b96862a50cf022d1001ce41fa3a0"}'::jsonb;
BEGIN
  FOREACH agency IN ARRAY ARRAY['ayman','mahmuda','srp','thawabet'] LOOP
    private_schema := agency || '_private';
    SELECT md5(prosrc) INTO STRICT observed FROM pg_catalog.pg_proc
    WHERE oid = format('%I.assign_conversation(uuid)', private_schema)::regprocedure;

    revised := format($body$
DECLARE
  chat %1$I.conversations%%ROWTYPE;
  historical_owner text;
  staff_id bigint;
  staff_username text;
  staff_subject uuid;
  last_staff bigint;
BEGIN
  SELECT * INTO chat FROM %1$I.conversations WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR chat.assigned_staff IS NOT NULL THEN RETURN; END IF;

  -- Different chats can share one Lead. Resolve the Lead again after obtaining its lock.
  IF chat.lead_id IS NOT NULL THEN
    SELECT assigned_to INTO historical_owner FROM %2$I.leads WHERE id = chat.lead_id FOR UPDATE;
    IF NOT FOUND THEN
      UPDATE %1$I.conversations SET assignment_issue = 'EXISTING_LEAD_ASSIGNEE_CONFLICT'
        WHERE id = p_id AND assignment_issue IS DISTINCT FROM 'EXISTING_LEAD_ASSIGNEE_CONFLICT';
      RETURN;
    END IF;
  END IF;

  IF nullif(historical_owner, '') IS NULL THEN
    SELECT last_staff_id INTO STRICT last_staff FROM %1$I.assignment_cursor WHERE singleton FOR UPDATE;
  END IF;

  SELECT s.id, s.username, m.auth_user_id INTO staff_id, staff_username, staff_subject
  FROM %1$I.memberships m
  JOIN %2$I.staff_list s ON s.id = m.staff_id
  JOIN auth.users u ON u.id = m.auth_user_id
  WHERE m.active AND m.verified_at IS NOT NULL AND m.verified_by IS NOT NULL
    AND u.deleted_at IS NULL AND u.is_anonymous IS FALSE AND app_private.employee_account_ready(m.auth_user_id)
    AND nullif(btrim(s.username), '') IS NOT NULL
    AND NOT EXISTS (SELECT FROM %2$I.staff_list other WHERE other.id <> s.id
      AND lower(btrim(other.username)) = lower(btrim(s.username)))
    AND CASE WHEN nullif(historical_owner, '') IS NOT NULL
             THEN s.username = historical_owner
             ELSE s.on_ad IS TRUE AND app_private.staff_assignment_eligible(%3$L, s.id) END
  ORDER BY CASE WHEN s.id > coalesce(last_staff, 0) THEN 0 ELSE 1 END, s.id
  LIMIT 1 FOR SHARE OF s, m, u;

  IF staff_id IS NULL THEN
    IF nullif(historical_owner, '') IS NOT NULL THEN
      UPDATE %1$I.conversations SET assignment_issue='STAFF_SETUP_REQUIRED'
        WHERE id=p_id AND assignment_issue IS DISTINCT FROM 'STAFF_SETUP_REQUIRED';
    ELSE
      UPDATE %1$I.conversations SET assignment_issue='NO_ACTIVE_COMPANY_STAFF'
        WHERE id=p_id AND assignment_issue IS DISTINCT FROM 'NO_ACTIVE_COMPANY_STAFF';
    END IF;
    RETURN;
  END IF;

  IF nullif(historical_owner, '') IS NOT NULL THEN
    UPDATE %1$I.conversations SET assigned_staff=staff_username, assigned_at=now(),
      assignment_source='existing_lead', assignment_issue=NULL WHERE id=p_id;
    RETURN;
  END IF;

  UPDATE %1$I.assignment_cursor SET last_staff_id=staff_id WHERE singleton;
  IF chat.lead_id IS NOT NULL THEN
    UPDATE %2$I.leads SET assigned_to=staff_username WHERE id=chat.lead_id;
  END IF;
  UPDATE %1$I.conversations SET assigned_staff=staff_username, assigned_at=now(),
    assignment_source='round_robin', assignment_issue=NULL WHERE id=p_id;
  INSERT INTO %1$I.staff_notifications(user_id,conversation_id,kind)
    VALUES(staff_subject,p_id,'assigned') ON CONFLICT DO NOTHING;
END
$body$, private_schema, agency, agency);

    IF observed = md5(revised) THEN CONTINUE; END IF;
    IF observed IS DISTINCT FROM prior_hashes->>agency THEN
      RAISE EXCEPTION 'Review changed current assignment routine for %', agency;
    END IF;
    EXECUTE format('CREATE OR REPLACE FUNCTION %I.assign_conversation(p_id uuid) RETURNS void
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO %L AS %L', private_schema, '', revised);
  END LOOP;
END
$migration$;
COMMIT;

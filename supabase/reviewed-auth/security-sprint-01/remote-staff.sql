-- Local review candidate. Apply only after every relation has been verified in the
-- target environment and the owner has approved the production database change.
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.interview_list') IS NULL THEN
    RAISE EXCEPTION 'LEGACY_SOURCE_UNAVAILABLE: public.interview_list';
  END IF;
  PERFORM id, result, staff_ref, name, passport, mobile, country, job, payment_proof_url
    FROM public.interview_list LIMIT 0;
END;
$$;

CREATE TABLE app_private.remote_staff_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('approve', 'medical-fit', 'clear-commission')),
  record_id bigint NOT NULL,
  recipient_id integer,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sending', 'accepted', 'unknown', 'skipped')),
  reason text,
  provider_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  resolved_at timestamptz,
  UNIQUE (organization_id, action, record_id)
);
ALTER TABLE app_private.remote_staff_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.remote_staff_notifications FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION app_private.remote_staff_admin(p_organization_id uuid)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE a jsonb;
BEGIN
  a := app_private.workspace_actor();
  IF auth.uid() IS NULL
     OR NOT coalesce(app_private.session_is_active(), false)
     OR NOT coalesce(app_private.employee_account_ready(auth.uid()), false)
     OR a->>'role' IS DISTINCT FROM 'Admin'
     OR a->>'organization_id' IS DISTINCT FROM p_organization_id::text THEN
    RAISE EXCEPTION 'RESOURCE_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION app_private.remote_staff_admin(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.app_remote_staff_action(
  p_organization_id uuid, p_action text, p_record_id bigint, p_leader text, p_proof_name text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  event app_private.remote_staff_notifications%ROWTYPE;
  target record;
  recipient integer;
  leader text;
  passport_number text;
  job_rate numeric := 0;
BEGIN
  PERFORM app_private.remote_staff_admin(p_organization_id);
  IF p_action IS NULL OR p_action NOT IN ('approve','medical-fit','clear-commission')
     OR coalesce(p_record_id, 0) <= 0 THEN
    RAISE EXCEPTION 'INVALID_ACTION' USING ERRCODE = '22023';
  END IF;

  -- The AL ISLAH tables are scoped by the verified legacy organization. Lock
  -- an existing record before testing its status or creating the unique event.
  IF p_action = 'approve' THEN
    SELECT id, status, team_leader INTO target
    FROM public.remote_staff_list WHERE id = p_record_id FOR UPDATE;
  ELSE
    SELECT id, result, staff_ref, name, passport, mobile, country, job INTO target
    FROM public.interview_list WHERE id = p_record_id FOR UPDATE;
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'RESOURCE_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO event FROM app_private.remote_staff_notifications
    WHERE organization_id = p_organization_id AND action = p_action AND record_id = p_record_id;
  IF FOUND THEN
    IF p_action = 'approve' AND target.team_leader IS DISTINCT FROM btrim(p_leader) THEN
      RAISE EXCEPTION 'REMOTE_STAFF_ACTION_CONFLICT' USING ERRCODE = 'P0002';
    END IF;
    RETURN jsonb_build_object('eventId', event.id, 'state', event.state);
  END IF;

  IF p_action = 'approve' THEN
    IF target.status IS DISTINCT FROM 'Pending' THEN
      RAISE EXCEPTION 'REMOTE_STAFF_ACTION_CONFLICT' USING ERRCODE = 'P0002';
    END IF;
    SELECT min(s.name) INTO leader FROM public.staff_list s
      WHERE s.name = btrim(p_leader) AND nullif(btrim(s.name), '') IS NOT NULL HAVING count(*) = 1;
    IF leader IS NULL THEN RAISE EXCEPTION 'INVALID_TEAM_LEADER' USING ERRCODE = '22023'; END IF;
    UPDATE public.remote_staff_list SET status = 'Approved', team_leader = leader WHERE id = p_record_id;
    recipient := target.id;
  ELSE
    -- An ambiguous name, unapproved staff member or missing recipient can
    -- never authorize a send. The business workflow can still complete.
    SELECT min(s.id), min(nullif(btrim(s.team_leader), '')) INTO recipient, leader
      FROM public.remote_staff_list s
      WHERE lower(btrim(s.full_name)) = lower(btrim(target.staff_ref))
      HAVING count(*) = 1 AND bool_and(s.status = 'Approved');

    IF p_action = 'medical-fit' THEN
      IF target.result IS DISTINCT FROM 'Sent to HQ' THEN
        RAISE EXCEPTION 'REMOTE_STAFF_ACTION_CONFLICT' USING ERRCODE = 'P0002';
      END IF;
      SELECT coalesce((substring(min(rate) FROM '^\s*([+-]?[0-9]+(?:\.[0-9]+)?)'))::numeric, 0)
        INTO job_rate FROM public.work_categories
        WHERE country = target.country AND trade = target.job HAVING count(*) = 1;
      job_rate := coalesce(job_rate, 0);
      passport_number := coalesce(nullif(target.passport, ''), 'NOPASS-' || upper(left(gen_random_uuid()::text, 8)));
      PERFORM pg_advisory_xact_lock(hashtextextended('alislah:passport:' || upper(passport_number), 0));
      IF NOT EXISTS (SELECT 1 FROM public.passport_list WHERE passport_no = passport_number) THEN
        INSERT INTO public.passport_list
          (unique_id, name, passport_no, mobile, category, staff, date, amount, paid, due, status, medical_status)
        VALUES
          ((1000 + floor(random()*9000)::integer)::text, target.name, passport_number, target.mobile, target.job,
           coalesce(leader, 'Admin/HQ'), (now() AT TIME ZONE 'UTC')::date, job_rate, 0, job_rate, 'Active', 'FIT');
      END IF;
      UPDATE public.interview_list SET result = 'PASSED' WHERE id = p_record_id;
    ELSE
      IF target.result IS DISTINCT FROM 'PASSED' THEN
        RAISE EXCEPTION 'REMOTE_STAFF_ACTION_CONFLICT' USING ERRCODE = 'P0002';
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM legacy_documents_private.bindings b
        JOIN storage.objects o ON o.bucket_id = b.bucket AND o.name = b.object_name
        JOIN storage.buckets k ON k.id = b.bucket AND k.public IS FALSE
        WHERE b.bucket = 'payment_proofs' AND b.object_name = p_proof_name
          AND b.company = 'alislah' AND b.record_type = 'interview' AND b.record_id = p_record_id
          AND b.purpose = 'commission-proof' AND b.source = 'reserved' AND b.created_by = auth.uid()
          AND b.object_name ~ ('^sec01/alislah/interview/' || p_record_id || '/[0-9a-f-]{36}\.(pdf|jpg|png)$')
      ) THEN
        RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE = '42501';
      END IF;
      UPDATE public.interview_list SET result = 'Commission Cleared',
        payment_proof_url = 'https://probashlink.com/api/legacy-documents?bucket=payment_proofs&name=' || p_proof_name
        WHERE id = p_record_id;
      UPDATE legacy_documents_private.bindings SET source = 'linked'
        WHERE bucket = 'payment_proofs' AND object_name = p_proof_name AND company = 'alislah'
          AND record_type = 'interview' AND record_id = p_record_id AND created_by = auth.uid();
    END IF;
  END IF;

  INSERT INTO app_private.remote_staff_notifications(organization_id, actor_id, action, record_id, recipient_id)
  VALUES (p_organization_id, auth.uid(), p_action, p_record_id, recipient)
  RETURNING * INTO event;
  RETURN jsonb_build_object('eventId', event.id, 'state', event.state);
END;
$$;
REVOKE ALL ON FUNCTION public.app_remote_staff_action(uuid,text,bigint,text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_remote_staff_action(uuid,text,bigint,text,text) TO authenticated;

CREATE FUNCTION public.app_remote_staff_claim_notification(p_event uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  event app_private.remote_staff_notifications%ROWTYPE;
  result jsonb;
BEGIN
  UPDATE app_private.remote_staff_notifications SET state = 'sending', claimed_at = now()
    WHERE id = p_event AND state = 'pending' RETURNING * INTO event;
  IF NOT FOUND THEN RETURN NULL; END IF;

  IF event.action = 'approve' THEN
    SELECT jsonb_build_object('action', event.action, 'phone', coalesce(nullif(btrim(s.whatsapp_number), ''), s.mobile_number),
        'staffName', s.full_name, 'leader', s.team_leader) INTO result
      FROM public.remote_staff_list s WHERE s.id = event.recipient_id AND s.status = 'Approved';
  ELSE
    SELECT jsonb_build_object('action', event.action, 'phone', s.whatsapp_number, 'staffName', s.full_name,
        'candidateName', i.name, 'passport', i.passport) INTO result
      FROM public.interview_list i
      JOIN public.remote_staff_list s ON s.id = event.recipient_id AND s.status = 'Approved'
        AND lower(btrim(s.full_name)) = lower(btrim(i.staff_ref))
      WHERE i.id = event.record_id
        AND ((event.action = 'medical-fit' AND i.result IN ('PASSED','Withdraw Requested','Commission Cleared'))
          OR (event.action = 'clear-commission' AND i.result = 'Commission Cleared'))
        AND 1 = (SELECT count(*) FROM public.remote_staff_list d
                 WHERE lower(btrim(d.full_name)) = lower(btrim(s.full_name)));
  END IF;
  RETURN coalesce(result, jsonb_build_object('action', event.action, 'phone', NULL, 'staffName', ''));
END;
$$;
REVOKE ALL ON FUNCTION public.app_remote_staff_claim_notification(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_remote_staff_claim_notification(uuid) TO service_role;

CREATE FUNCTION public.app_remote_staff_settle_notification(p_event uuid, p_state text, p_reason text, p_provider_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT coalesce(CASE p_state
    WHEN 'accepted' THEN p_reason = 'PROVIDER_ACCEPTED' AND p_provider_id ~ '^ultramsg:[0-9]{1,32}$'
    WHEN 'unknown' THEN p_reason = 'PROVIDER_OUTCOME_UNKNOWN' AND p_provider_id IS NULL
    WHEN 'skipped' THEN p_reason = 'RECIPIENT_UNAVAILABLE' AND p_provider_id IS NULL
    ELSE false END, false) THEN RAISE EXCEPTION 'INVALID_NOTIFICATION_OUTCOME' USING ERRCODE = '22023'; END IF;
  UPDATE app_private.remote_staff_notifications
    SET state = p_state, reason = p_reason, provider_id = p_provider_id, resolved_at = now()
    WHERE id = p_event AND state = 'sending';
END;
$$;
REVOKE ALL ON FUNCTION public.app_remote_staff_settle_notification(uuid,text,text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_remote_staff_settle_notification(uuid,text,text,text) TO service_role;
COMMIT;

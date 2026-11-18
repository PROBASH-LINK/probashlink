BEGIN;
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') OR
 to_regprocedure('public.app_mahmuda_finance_command(uuid,text,jsonb,bigint)') IS NULL THEN RAISE EXCEPTION 'FINANCE_PROJECT_NOT_READY'; END IF;
END $$;
CREATE FUNCTION public.company_finance_dispatch(p_authority jsonb,p_operation text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $dispatch$
DECLARE
 actor uuid:=(p_authority->>'subject')::uuid;
 issued timestamptz:=(p_authority->>'issued_at')::timestamptz;
 binding company_binding_private.finance_staff;
 result jsonb;
BEGIN
 IF p_authority->>'company' IS DISTINCT FROM 'mahmuda' OR actor IS NULL OR issued IS NULL OR NOT isfinite(issued)
 OR issued<clock_timestamp()-interval '30 seconds' OR issued>clock_timestamp()+interval '2 seconds'
 OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR p_input ? 'p_actor'
 THEN RAISE EXCEPTION 'COMPANY_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO binding FROM company_binding_private.finance_staff s WHERE s.subject=actor AND s.active
 AND s.central_staff=(p_authority->>'central_staff')::bigint AND s.access_role=p_authority->>'role'
 AND p_authority ? 'master_org' AND s.master_org IS NOT DISTINCT FROM (p_authority->>'master_org')::uuid FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'COMPANY_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 IF p_operation='command' AND binding.access_role='operations' AND coalesce(p_input->>'p_action','') NOT IN
  ('create_service','submit_manual_payment','submit_payment','record_medical_booking','record_takamul_booking','record_training_completion','record_service_completion')
 THEN RAISE EXCEPTION 'OPERATIONS_SERVICE_ONLY' USING ERRCODE='42501'; END IF;
 INSERT INTO company_binding_private.finance_request VALUES(pg_current_xact_id(),actor);
 CASE p_operation
 WHEN 'read' THEN result:=public.app_mahmuda_finance_read((p_input->>'p_passport_id')::bigint);
 WHEN 'command' THEN result:=public.app_mahmuda_finance_command((p_input->>'p_request_id')::uuid,p_input->>'p_action',p_input->'p_payload',(p_input->>'p_expected_revision')::bigint);
 WHEN 'checkout_binding' THEN result:=public.app_mahmuda_finance_checkout_binding(actor,(p_input->>'p_service_id')::uuid);
 WHEN 'checkout_claim' THEN result:=public.app_mahmuda_finance_checkout_claim(actor,(p_input->>'p_service_id')::uuid,(p_input->>'p_request_id')::uuid);
 WHEN 'checkout_pending' THEN result:=public.app_mahmuda_finance_checkout_pending(actor,(p_input->>'p_service_id')::uuid,(p_input->>'p_invoice_id')::text);
 WHEN 'checkout_ready_bound' THEN result:=public.app_mahmuda_finance_checkout_ready_bound(actor,(p_input->>'p_service_id')::uuid,(p_input->>'p_nonce')::uuid,(p_input->>'p_url')::text);
 WHEN 'checkout_rejected' THEN result:=public.app_mahmuda_finance_checkout_rejected(actor,(p_input->>'p_service_id')::uuid,(p_input->>'p_nonce')::uuid,(p_input->>'p_reason')::text);
 WHEN 'checkout_settle' THEN result:=public.app_mahmuda_finance_checkout_settle(actor,(p_input->>'p_service_id')::uuid,(p_input->>'p_nonce')::uuid,p_input->'p_payment');
 WHEN 'document_commit' THEN result:=public.app_mahmuda_finance_document_commit(actor,(p_input->>'p_service_id')::uuid,(p_input->>'p_document_id')::uuid,(p_input->>'p_sha256')::text);
 WHEN 'document_read' THEN result:=public.app_mahmuda_finance_document_read(actor,(p_input->>'p_service_id')::uuid,(p_input->>'p_document_id')::uuid);
 WHEN 'document_reserve' THEN result:=public.app_mahmuda_finance_document_reserve(actor,(p_input->>'p_service_id')::uuid,(p_input->>'p_request_id')::uuid,(p_input->>'p_mime')::text,(p_input->>'p_size')::bigint,(p_input->>'p_sha256')::text,coalesce((p_input->>'p_kind')::text,'payment_slip'));
 ELSE RAISE EXCEPTION 'INVALID_FINANCE_OPERATION' USING ERRCODE='22023';
 END CASE;
 DELETE FROM company_binding_private.finance_request WHERE transaction_id=pg_current_xact_id();
 RETURN result;
END $dispatch$;
REVOKE ALL ON FUNCTION public.company_finance_dispatch(jsonb,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.company_finance_dispatch(jsonb,text,jsonb) TO service_role;
COMMIT;

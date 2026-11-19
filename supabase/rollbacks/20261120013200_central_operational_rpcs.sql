-- Run on the verified Central target after switching the website back to read-only.
-- Each installation is transactional. Revoke access to the installed subset while
-- retaining all records, file bindings, agency activation state and audit history.
BEGIN;
DO $rollback$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT * FROM (VALUES
      ('public.app_operations_attachment_capabilities(text)', 'authenticated'),
      ('public.app_operations_passport_attach(text,bigint,uuid,text)', 'authenticated'),
      ('public.app_operations_register_with_scan(text,uuid,jsonb,uuid)', 'authenticated'),
      ('public.probashlink_passport_reader_reserve(text,text,text,integer,text,uuid,text)', 'authenticated'),
      ('public.probashlink_finance_document(text,uuid,uuid)', 'authenticated'),
      ('public.probashlink_staff_account(text,boolean,text,text)', 'authenticated'),
      ('public.probashlink_passport_reader_verify(text,uuid,uuid,text,text,integer,text)', 'service_role')
    ) AS endpoints(signature, grantee)
  LOOP
    IF to_regprocedure(target.signature) IS NOT NULL THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM %I', target.signature, target.grantee);
    END IF;
  END LOOP;

  -- The reservation migration creates this schema and its table in the same
  -- transaction as the verification interface. Reverse its support grants too.
  IF to_regprocedure('public.probashlink_passport_reader_verify(text,uuid,uuid,text,text,integer,text)') IS NOT NULL THEN
    REVOKE SELECT ON central_passport_reader_private.upload_requests FROM service_role;
    REVOKE USAGE ON SCHEMA central_passport_reader_private FROM service_role;
  END IF;
END $rollback$;
COMMIT;

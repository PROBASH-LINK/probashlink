-- Central caller authorization and the original per-passport finance decision protect each document.
BEGIN;
CREATE FUNCTION public.probashlink_finance_document(p_company text,p_service uuid,p_document uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  subject uuid := auth.uid();
  caller jsonb;
  document_record jsonb;
BEGIN
  IF subject IS NULL OR p_company IS NULL OR p_company NOT IN ('mahmuda','ayman')
     OR p_service IS NULL OR p_document IS NULL THEN
    RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  caller := public.company_finance_caller(p_company);
  IF caller->>'company' IS DISTINCT FROM p_company OR caller->>'subject' IS DISTINCT FROM subject::text THEN
    RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  -- The closed allowlist above selects exactly one agency schema. Both the service and the
  -- document must match within it, even when the same IDs exist in the other agency.
  EXECUTE format(
    'SELECT jsonb_build_object(''id'',d.id,''bucket'',$4,''path'',d.path,''mime'',d.mime,''size'',d.size,''sha256'',d.sha256)
     FROM %1$I.finance_documents d JOIN %1$I.finance_services s ON s.id=d.service_id
     WHERE d.id=$1 AND s.id=$2 AND d.ready AND %1$I.finance_can_view($3,s.passport_id) IS TRUE',
    p_company||'_private')
  INTO document_record USING p_document,p_service,subject,p_company||'-finance-documents';
  IF document_record IS NULL THEN
    RAISE EXCEPTION 'DOCUMENT_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  RETURN document_record;
END $$;
REVOKE ALL ON FUNCTION public.probashlink_finance_document(text,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.probashlink_finance_document(text,uuid,uuid) TO authenticated;
COMMIT;

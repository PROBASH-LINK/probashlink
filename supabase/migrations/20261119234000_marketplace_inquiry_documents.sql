-- A signed-in assignee may see document metadata on the exact owned inquiry.
-- An inbound document does not confer ownership of a passport, ledger or storage object.
BEGIN;
CREATE INDEX marketplace_documents_event_conversation ON lead_routing.event(conversation);
CREATE FUNCTION public.app_marketplace_inquiry_documents(p_agency text,p_id bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  result jsonb;
BEGIN
  IF p_id IS NULL OR p_id<=0 OR NOT EXISTS (
    SELECT FROM public.app_marketplace_staff_scope(p_agency,p_id,NULL) s
    WHERE s.id=p_id::text AND s.agency=p_agency
  ) THEN RAISE EXCEPTION 'ASSIGNED_STAFF_REQUIRED' USING ERRCODE='42501'; END IF;
  WITH recent AS MATERIALIZED (
    SELECT m.occurred_at,m.provider_event,nullif(left(btrim(regexp_replace(
      regexp_replace(coalesce(m.content#>>'{media,filename}',''), '^.*[/\\]', ''),
      '[[:cntrl:]]', '', 'g')),160),'') AS filename
    FROM lead_routing.event e JOIN lead_routing.message m USING(account,provider_event)
    JOIN lead_routing.conversation c ON c.id=e.conversation AND c.account=e.account AND c.agency=p_agency
    WHERE e.conversation=p_id AND m.content->>'type'='document' AND jsonb_typeof(m.content->'media')='object'
    ORDER BY m.occurred_at DESC,m.provider_event DESC LIMIT 51
  ), displayed AS (SELECT * FROM recent ORDER BY occurred_at DESC,provider_event DESC LIMIT 50)
  SELECT jsonb_build_object('agency',p_agency,'inquiry',p_id::text,'more',(SELECT count(*)>50 FROM recent),
    'documents',coalesce((SELECT jsonb_agg(jsonb_build_object('filename',filename,'receivedAt',occurred_at)
      ORDER BY occurred_at DESC,provider_event DESC) FROM displayed),'[]'::jsonb)) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.app_marketplace_inquiry_documents(text,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_marketplace_inquiry_documents(text,bigint) TO authenticated;
COMMIT;

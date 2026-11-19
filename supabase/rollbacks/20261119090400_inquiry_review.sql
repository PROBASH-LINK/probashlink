-- Disable the app gate and drain in-flight review requests before restricting these routines.
-- Keep the full decision journal, all original messages, destination acknowledgements and assignments.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.app_master_review_inquiry(uuid,uuid,text,bigint,text),
  public.app_master_inquiry_review_evidence(uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
UPDATE lead_routing.inquiry_reviewer SET valid_until=statement_timestamp()
  WHERE valid_until>statement_timestamp();
COMMIT;

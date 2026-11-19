-- Central, operational pause. Keep the signed ingress broker and both legacy-send and peer-lane guards running.
-- See the release recovery procedure. Run only in the independently verified central project.
BEGIN;
SET LOCAL lock_timeout='10s';
DO $pause$
BEGIN
  -- Same order as the public broker. Wait for already admitted routing transactions to complete.
  UPDATE lead_routing.ingress_control SET allocation_paused=true WHERE account='1316430438228100';
  IF NOT FOUND THEN RAISE EXCEPTION 'Expected central routing account missing'; END IF;
  PERFORM FROM lead_routing.cursor WHERE account='1316430438228100' FOR UPDATE;
END
$pause$;
-- Keep acknowledgements and provider receipts executable so already admitted work can finish.
REVOKE EXECUTE ON FUNCTION public.routing_worker_claim(),
  public.app_routing_begin_reply(bigint,uuid,bigint,uuid,text,text),
  public.routing_private_media(uuid,text,bigint,bigint,text),
  public.app_master_review_inquiry(uuid,uuid,text,bigint,text),
  public.app_master_inquiry_review_evidence(uuid,bigint,text)
FROM PUBLIC,anon,authenticated,service_role;
COMMIT;

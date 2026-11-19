-- Destination, after the central pause and drain. Pin both expected identities in this SQL session first.
-- Use independently verified values for probashlink.expected_agency and probashlink.expected_project.
BEGIN;
SET LOCAL lock_timeout='10s';
DO $binding$
BEGIN
  IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE agency=current_setting('probashlink.expected_agency',true)
      AND project_ref=current_setting('probashlink.expected_project',true)) THEN
    RAISE EXCEPTION 'Destination identity not confirmed';
  END IF;
END
$binding$;
REVOKE EXECUTE ON FUNCTION public.routing_visible_media(text,text,uuid,bigint,bigint,text),
  public.routing_staff_request_reply(uuid,text,bigint,bigint,uuid,text),
  public.routing_verified_reply(text,text,bigint,bigint,uuid,uuid),
  public.routing_worker_receive(text,text,text,bigint,text,bigint,text,timestamptz,text,text)
FROM PUBLIC,anon,authenticated,service_role;
COMMIT;

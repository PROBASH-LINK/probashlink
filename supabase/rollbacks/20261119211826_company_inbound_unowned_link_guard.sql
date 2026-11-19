-- Restore the existing Central customer chat intake contract, preserving its ACL and company scope.
BEGIN;
DO $change$
DECLARE
  target constant regprocedure := 'ai_private.customer_chat_ingest(text,uuid,uuid,boolean,text)'::regprocedure;
  linked constant text := $anchor$  execute format('select to_jsonb(l) from %I.leads l where id=$1 for update',ds) into l using (c->>'lead_id')::bigint;$anchor$;
  matched constant text := $anchor$  execute format('select to_jsonb(l) from %I.leads l where %s=$1 order by case when nullif(btrim(assigned_to),'''') is not null then 0 else 1 end,created_at desc,id desc limit 1 for update',ds,mobile_predicate) into l using phone;$anchor$;
  guard constant text := $guard$
  -- A pre-existing Lead without a recorded owner requires a human ownership decision.
  -- Replaying this intake must not select different owners for chats linked to or matching that Lead.
  IF p_company IN ('thawabet','srp','mahmuda','ayman') AND l IS NOT NULL
     AND nullif(btrim(l->>'assigned_to'),'') IS NULL THEN
   IF c->>'assignment_issue' IS DISTINCT FROM 'EXISTING_LEAD_ASSIGNEE_CONFLICT' THEN
    PERFORM ai_private.customer_chat_update(p_company,p_id,'{"assignment_issue":"EXISTING_LEAD_ASSIGNEE_CONFLICT"}');
   END IF;
   RETURN '{"review":true}'::jsonb;
  END IF;$guard$;
  ddl text;
  observed text;
BEGIN
  SELECT pg_get_functiondef(oid), md5(prosrc) INTO STRICT ddl, observed
  FROM pg_proc WHERE oid = target;
  IF observed = 'ced659946995f9362ca0c118e8454706' THEN RETURN; END IF;
  IF observed IS DISTINCT FROM '66325ef6db015eb24603fe9a6e059ad8' THEN
    RAISE EXCEPTION 'Customer chat intake changed; review this migration against its current definition';
  END IF;
  EXECUTE replace(replace(ddl, linked || guard, linked), matched || guard, matched);
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = target) IS DISTINCT FROM 'ced659946995f9362ca0c118e8454706' THEN
    RAISE EXCEPTION 'Unexpected customer chat intake definition after migration';
  END IF;
END
$change$;
COMMIT;

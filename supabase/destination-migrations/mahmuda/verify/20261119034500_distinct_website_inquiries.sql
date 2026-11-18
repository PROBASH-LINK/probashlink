WITH expected(signature,fingerprint,grants) AS (VALUES ('ai_private.customer_chat_ingest(text,uuid,uuid,boolean,text)','cc3eaeb4f8038196e646c642367cea12','{postgres=X/postgres}'),
('public.app_mahmuda_website_intake(uuid,text,text,text,text,boolean,text)','398890d824b6864f46d7667d64049b3a','{postgres=X/postgres}'),
('public.company_owned_website_intake(text,text,uuid,text,text,text,text,boolean,text)','c02250b2b72e171cf6b7b986c19c18d7','{postgres=X/postgres,service_role=X/postgres}'))
SELECT signature,EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') AS project_matches,md5(pg_get_functiondef(p.oid)) IS NOT DISTINCT FROM fingerprint AS definition_matches,
 p.proacl::text IS NOT DISTINCT FROM grants AND p.proowner IS NOT DISTINCT FROM 'postgres'::regrole::oid AS grants_match,
 EXISTS(SELECT FROM pg_attribute WHERE attrelid='mahmuda_private.website_intake_requests'::regclass AND attname='visitor_hash' AND atttypid='text'::regtype AND NOT attnotnull AND NOT atthasdef AND NOT attisdropped) AS visitor_column FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature) ORDER BY signature;

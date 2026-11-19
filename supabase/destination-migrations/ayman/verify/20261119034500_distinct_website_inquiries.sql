WITH expected(signature,fingerprint,grants) AS (VALUES ('ai_private.customer_chat_ingest(text,uuid,uuid,boolean,text)','32e884a3dc9ab02745eae0ebaa83bad4','{postgres=X/postgres}'),
('public.app_ayman_website_intake(uuid,text,text,text,text,boolean,text)','43ec1721978dd81459e2e9fd7522a858','{postgres=X/postgres}'),
('public.company_owned_website_intake(text,text,uuid,text,text,text,text,boolean,text)','534d632083eed450331d5947ddbfcc8f','{postgres=X/postgres,service_role=X/postgres}'))
SELECT signature,EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux') AS project_matches,md5(pg_get_functiondef(p.oid)) IS NOT DISTINCT FROM fingerprint AS definition_matches,
 p.proacl::text IS NOT DISTINCT FROM grants AND p.proowner IS NOT DISTINCT FROM 'postgres'::regrole::oid AS grants_match,
 EXISTS(SELECT FROM pg_attribute WHERE attrelid='ayman_private.website_intake_requests'::regclass AND attname='visitor_hash' AND atttypid='text'::regtype AND NOT attnotnull AND NOT atthasdef AND NOT attisdropped) AS visitor_column FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature) ORDER BY signature;

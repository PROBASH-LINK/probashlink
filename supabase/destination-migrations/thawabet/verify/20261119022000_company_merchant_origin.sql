-- Read-only metadata. No merchant keys, origins or customer information.
SELECT 'thawabet' AS company, EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz') AS project_verified,
 md5(pg_get_functiondef(to_regprocedure('public.company_payment_merchant(text,text)')))='ebde016212fe9d54bed080a5f06d63c5' AS metadata_exact,
 has_function_privilege('service_role','public.company_payment_merchant(text,text)','EXECUTE') AS service_read,
 NOT has_function_privilege('authenticated','public.company_payment_merchant(text,text)','EXECUTE') AND NOT has_function_privilege('anon','public.company_payment_merchant(text,text)','EXECUTE') AS browser_denied,
 (SELECT count(*) FROM company_binding_private.payment_merchant) AS configured_modules;

-- Read-only metadata. No merchant keys, origins or customer information.
SELECT 'mahmuda' AS company, EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') AS project_verified,
 md5(pg_get_functiondef(to_regprocedure('public.company_payment_merchant(text,text)')))='7473812f1f815bc563a09a82bf310ece' AS metadata_exact,
 has_function_privilege('service_role','public.company_payment_merchant(text,text)','EXECUTE') AS service_read,
 NOT has_function_privilege('authenticated','public.company_payment_merchant(text,text)','EXECUTE') AND NOT has_function_privilege('anon','public.company_payment_merchant(text,text)','EXECUTE') AS browser_denied,
 (SELECT count(*) FROM company_binding_private.payment_merchant) AS configured_modules;

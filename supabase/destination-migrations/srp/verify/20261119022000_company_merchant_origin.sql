-- Read-only metadata. No merchant keys, origins or customer information.
SELECT 'srp' AS company, EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='srp' AND project_ref='ubeopzisaiymwguqchvm') AS project_verified,
 md5(pg_get_functiondef(to_regprocedure('public.company_payment_merchant(text,text)')))='536edc971522e2387689b94af4e74762' AS metadata_exact,
 has_function_privilege('service_role','public.company_payment_merchant(text,text)','EXECUTE') AS service_read,
 NOT has_function_privilege('authenticated','public.company_payment_merchant(text,text)','EXECUTE') AND NOT has_function_privilege('anon','public.company_payment_merchant(text,text)','EXECUTE') AS browser_denied,
 (SELECT count(*) FROM company_binding_private.payment_merchant) AS configured_modules;

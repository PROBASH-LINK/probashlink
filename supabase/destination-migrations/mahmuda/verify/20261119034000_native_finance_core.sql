WITH expected(signature, fingerprint, grants) AS (
 VALUES ('mahmuda_private.finance_current_policy()','70876c6ff7ada3224dd8580d5349ef41','{postgres=X/postgres}'),
        ('mahmuda_private.finance_enabled()','e76385fd83891e2fdae7b7b5d8c2ae24','{postgres=X/postgres}'),
        ('mahmuda_private.finance_terms(bigint)','a2e19d246bf9ba56beaa18196f9de2ff','{postgres=X/postgres}'),
        ('mahmuda_private.finance_base_paid(bigint)','b77e916b02acd4edbb3c2bdfea540a46','{postgres=X/postgres}'),
        ('mahmuda_private.finance_check_payment_reference(text, uuid, bigint)','5547d2f28c01c0fab1f349d94f0d5bd5','{postgres=X/postgres}'),
        ('mahmuda_private.finance_event(text, bigint, uuid, text, text, numeric, uuid, text, timestamp with time zone)','24d8f8a3daccb20ba4a82db86f80d899','{postgres=X/postgres}'),
        ('mahmuda_private.finance_present_service(mahmuda_private.finance_services)','d6b097daf49a1870e7eb6ac5e5d7bd3f','{postgres=X/postgres}'),
        ('mahmuda_private.finance_private_summary_v1(bigint)','7db638648f053b89893f955ca98b03bc','{postgres=X/postgres}'),
        ('mahmuda_private.finance_private_summary(bigint)','9cad869824421466e19129502961fa16','{postgres=X/postgres}'),
        ('mahmuda_private.finance_project_legacy(jsonb, boolean)','8c4c64b266187cdd548c8537d4b8e4ce','{postgres=X/postgres}'),
        ('mahmuda_private.finance_proof(text)','0beec8145d8b3c66fb3a330d13af4c82','{postgres=X/postgres}'),
        ('mahmuda_private.finance_sync(bigint, uuid)','29924286dc1d3fa83185ca82e5f18042','{postgres=X/postgres}'),
        ('public.app_mahmuda_public_pricing()','e5cc2e85d11cc9ccaaddd4173c5d9df6','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres}')
)
SELECT signature, EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') AS project_matches,
 md5(pg_get_functiondef(p.oid)) IS NOT DISTINCT FROM e.fingerprint AS definition_matches,
 p.proowner IS NOT DISTINCT FROM 'postgres'::regrole::oid AS owner_matches,
 p.proacl::text IS NOT DISTINCT FROM grants AS grants_match
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
ORDER BY signature;

WITH expected(signature, fingerprint, grants) AS (
 VALUES ('ayman_private.finance_current_policy()','28742a0a0366b2c8bc2191d282d83fc0','{postgres=X/postgres}'),
        ('ayman_private.finance_enabled()','cd3faa3d769d6c38373109a26a3f65a7','{postgres=X/postgres}'),
        ('ayman_private.finance_terms(bigint)','6f23e67ee54662e990665f2e54003ee0','{postgres=X/postgres}'),
        ('ayman_private.finance_base_paid(bigint)','c6aaad89b2da31464042052aaedbb48e','{postgres=X/postgres}'),
        ('ayman_private.finance_check_payment_reference(text, uuid, bigint)','43405b782eb70e2d51f0284a90a6cd28','{postgres=X/postgres}'),
        ('ayman_private.finance_event(text, bigint, uuid, text, text, numeric, uuid, text, timestamp with time zone)','bba335a9bb0dddde5173591ce03afea7','{postgres=X/postgres}'),
        ('ayman_private.finance_present_service(ayman_private.finance_services)','4db2ce2daf001a0b4301b70ea8b98b5b','{postgres=X/postgres}'),
        ('ayman_private.finance_private_summary_v1(bigint)','9827f62c98c3a035ef97e45526224e23','{postgres=X/postgres}'),
        ('ayman_private.finance_private_summary(bigint)','d12638fa517f2974c01d63174dbb7f8c','{postgres=X/postgres}'),
        ('ayman_private.finance_project_legacy(jsonb, boolean)','54e138bd59ed1f5dc7094d32341814a4','{postgres=X/postgres}'),
        ('ayman_private.finance_proof(text)','f9b9381d23f20c8d455ee36596b038c6','{postgres=X/postgres}'),
        ('ayman_private.finance_sync(bigint, uuid)','672535bf0568fb4548d7d512fc0872df','{postgres=X/postgres}'),
        ('public.app_ayman_public_pricing()','cf88cd3f298c163116bc2f953e7f7d88','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres}')
)
SELECT signature, EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux') AS project_matches,
 md5(pg_get_functiondef(p.oid)) IS NOT DISTINCT FROM e.fingerprint AS definition_matches,
 p.proowner IS NOT DISTINCT FROM 'postgres'::regrole::oid AS owner_matches,
 p.proacl::text IS NOT DISTINCT FROM grants AS grants_match
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
ORDER BY signature;

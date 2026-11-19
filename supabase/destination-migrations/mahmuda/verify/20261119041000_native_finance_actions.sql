WITH expected(signature, fingerprint) AS (VALUES
 ('mahmuda_private.finance_server_service(uuid, uuid)','4c9ca21b1cf1eb5081b7cf992558cdf6'),
 ('mahmuda_private.finance_office_summary(uuid, bigint)','bde81f92dcbec8deb419e984ff894c57'),
 ('mahmuda_private.finance_read_v1(bigint)','01559a0d990c36e876154ba01d00640c'),
 ('mahmuda_private.finance_command_v1(uuid, text, jsonb, bigint)','07b58e4b4d664b6465d0f5d7691eb9f9'),
 ('public.app_mahmuda_finance_checkout_binding(uuid, uuid)','a4a42bb735e1e09e0058e2cce23dc959'),
 ('public.app_mahmuda_finance_checkout_claim(uuid, uuid, uuid)','ef92c0c6007fb4a34109d37a26ee5389'),
 ('public.app_mahmuda_finance_checkout_pending(uuid, uuid, text)','e035853f124b884239964a981c9da9b8'),
 ('public.app_mahmuda_finance_checkout_ready_bound(uuid, uuid, uuid, text)','9860928235731992ad199c3040dab00e'),
 ('public.app_mahmuda_finance_checkout_rejected(uuid, uuid, uuid, text)','9a01d9bde24a3ab8cc12ef917940c187'),
 ('public.app_mahmuda_finance_checkout_settle(uuid, uuid, uuid, jsonb)','e39c1d378cf5e1108d9b5497c03b535b'),
 ('public.app_mahmuda_finance_command(uuid, text, jsonb, bigint)','cacd6a9871f89388429da5c2f9ce19d8'),
 ('public.app_mahmuda_finance_document_commit(uuid, uuid, uuid, text)','ec9b175b9e346aa6586d00733970547c'),
 ('public.app_mahmuda_finance_document_read(uuid, uuid, uuid)','67d0d1e975c1be3a36bbeeb8440b71a3'),
 ('public.app_mahmuda_finance_document_reserve(uuid, uuid, uuid, text, bigint, text, text)','014f50be22870bb8642699719079cb13'),
 ('public.app_mahmuda_finance_read(bigint)','9d6fe55af14fac60af4835d36aab27f9'))
SELECT signature, EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') AS project_matches,
 md5(pg_get_functiondef(p.oid)) IS NOT DISTINCT FROM e.fingerprint AS definition_matches,
 p.proowner IS NOT DISTINCT FROM 'postgres'::regrole::oid AS owner_matches,
 p.proacl::text IS NOT DISTINCT FROM '{postgres=X/postgres}' AS closed_grants
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
ORDER BY signature;

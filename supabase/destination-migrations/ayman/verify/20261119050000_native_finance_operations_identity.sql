WITH expected(signature, fingerprint) AS (VALUES
 ('ayman_private.finance_server_service(uuid, uuid)','dbdd3837c20f2ab9ba2e7c91f09929b9'),
 ('ayman_private.finance_office_summary(uuid, bigint)','e137997527263571f662f42001076c4b'),
 ('ayman_private.finance_read_v1(bigint)','d9261ac74607c421eb9137df73a7939e'),
 ('ayman_private.finance_command_v1(uuid, text, jsonb, bigint)','3616a1b3de312ae1b3ff20171b667be2'),
 ('public.app_ayman_finance_checkout_binding(uuid, uuid)','51f5fff6bb15e689ec80b63daee4cb5e'),
 ('public.app_ayman_finance_checkout_claim(uuid, uuid, uuid)','9854ceba4905b4cce532b0b83a0e32e3'),
 ('public.app_ayman_finance_checkout_pending(uuid, uuid, text)','928e52d2260f643e2b0e27c9ddefefbd'),
 ('public.app_ayman_finance_checkout_ready_bound(uuid, uuid, uuid, text)','0b4219ded6e5170d4dc1a9579d094cc0'),
 ('public.app_ayman_finance_checkout_rejected(uuid, uuid, uuid, text)','0a6fa7ad1ce37e42f12bf2ff9cb72f80'),
 ('public.app_ayman_finance_checkout_settle(uuid, uuid, uuid, jsonb)','d8f499967a9cc67e4131a1b918729434'),
 ('public.app_ayman_finance_command(uuid, text, jsonb, bigint)','db89aa53c089b33c15ba4b8e6a215c97'),
 ('public.app_ayman_finance_document_commit(uuid, uuid, uuid, text)','9f3d5ac6236ebb0df46d01941527e7da'),
 ('public.app_ayman_finance_document_read(uuid, uuid, uuid)','a6b9cac6582d0d9c4c6ed1f527c23547'),
 ('public.app_ayman_finance_document_reserve(uuid, uuid, uuid, text, bigint, text, text)','b639c2b50df10bef0ae6e91e7d86a285'),
 ('public.app_ayman_finance_read(bigint)','1655517cae643cfbb459f60209d20b02'))
SELECT signature, EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux') AS project_matches,
 md5(pg_get_functiondef(p.oid)) IS NOT DISTINCT FROM e.fingerprint AS definition_matches,
 p.proowner IS NOT DISTINCT FROM 'postgres'::regrole::oid AS owner_matches,
 p.proacl::text IS NOT DISTINCT FROM '{postgres=X/postgres}' AS closed_grants
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
ORDER BY signature;

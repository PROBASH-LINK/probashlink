-- PROTECTED REVERSAL REHEARSAL for thawabet. Ends in ROLLBACK. See TABLE-PROJECTION-RECOVERY.md.
-- Generated from a reviewed, metadata-only paired catalog export by project_tables.py.
-- Browser project thawabet / yuiwevtkskpnadgxshoz. The transaction aborts on a wrong project or unknown baseline.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '3s';
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM lead_inbox.installation
     WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz')
  THEN RAISE EXCEPTION 'Destination project binding mismatch: thawabet'; END IF;
END $guard$;
CREATE TEMP TABLE business_expected(ns text,obj text,kind text,prior text,desired text,
   PRIMARY KEY(ns,obj)) ON COMMIT DROP;
INSERT INTO pg_temp.business_expected VALUES
('thawabet', 'activity_logs', 'r', NULL, 'cdf75da59eca46f817e2e98403e0b3d0'),
('thawabet', 'activity_logs_id_seq', 'S', NULL, '0e75e15ac0939e94085705cf1c07f495'),
('thawabet', 'daily_settlements', 'r', NULL, '8d957f6b53d5aa5b4b731052a977a880'),
('thawabet', 'daily_settlements_id_seq', 'S', NULL, 'a59bda60c73f6d0bac915dd6bdcf705c'),
('thawabet', 'leads', 'r', NULL, '09072e99fcb400951eac4eaf40556def'),
('thawabet', 'leads_id_seq', 'S', NULL, 'eeb3c2d5dd17383da0f19858e844e4c5'),
('thawabet', 'money_receipts', 'r', NULL, '751d871f88eeceb87ab955536bb268ac'),
('thawabet', 'money_receipts_id_seq', 'S', NULL, '6c126ccde41ffe1bf7715e0a9da84d87'),
('thawabet', 'office_expenses', 'r', NULL, '7e327246daa8b001643bcb9e2d05f5e9'),
('thawabet', 'office_expenses_id_seq', 'S', NULL, 'eb27ac7151ce226a480da866d615301f'),
('thawabet', 'passport_costs', 'r', NULL, 'f356aad7d8152d34086f72565b193a25'),
('thawabet', 'passport_costs_id_seq', 'S', NULL, '75bf1f3f1f4bdc910144de14c2cd94c2'),
('thawabet', 'passport_list', 'r', NULL, 'fa324768156ffa6813eaf699d8d0eba8'),
('thawabet', 'passport_list_id_seq', 'S', NULL, '6f6e23f48fda5fb658a1f781d8329841'),
('thawabet', 'rider_tasks', 'r', NULL, 'f2e7614d3df0b182c38598b3b2ac6ac8'),
('thawabet', 'rider_tasks_id_seq', 'S', NULL, '783cc631abfed328efbefa7e775b4aa5'),
('thawabet', 'staff_commissions', 'r', NULL, '8baa506e5d447f8beb8a22427593be8a'),
('thawabet', 'staff_commissions_id_seq', 'S', NULL, '40decb0a06c79bd89809fd6bbfc2272a'),
('thawabet', 'staff_list', 'r', NULL, '78c9238aaccd96ecca30ad0902e16be6'),
('thawabet', 'staff_list_id_seq', 'S', NULL, 'e408b50cf5bb5a35af59fc5a21cd82a1'),
('thawabet', 'staff_transactions', 'r', NULL, '071d3b41587c5ee53a9c725564ea40ec'),
('thawabet', 'staff_transactions_id_seq', 'S', NULL, 'f45c3f43e3645593f16789123caa276c'),
('thawabet', 'work_categories', 'r', NULL, '18481967d2a880b060631892ebbd532b'),
('thawabet', 'work_categories_id_seq', 'S', NULL, 'ab5022b5285c9ff1976e89537de26d7b'),
('thawabet_private', 'access_audit', 'r', NULL, '423d4a6db32aac24349b4ec689825844'),
('thawabet_private', 'access_audit_id_seq', 'S', NULL, 'e0b41f826bd24dec7e197ef20ef24f6b'),
('thawabet_private', 'after_ksa_list', 'r', NULL, '16628aac6291c7b922799e7750ea937e'),
('thawabet_private', 'after_ksa_list_id_seq', 'S', NULL, '9c839a57509554abaf466b969dfde08f'),
('thawabet_private', 'ai_jobs', 'r', NULL, 'ca0b01503582a61ea129269e64e0fea5'),
('thawabet_private', 'ai_knowledge', 'r', NULL, '3f19cc9a93739a074cfe993284a1d5fa'),
('thawabet_private', 'ai_settings', 'r', NULL, '295871925591cd3826a1db7701e62af6'),
('thawabet_private', 'ai_voice_artifacts', 'r', NULL, '6f11a2e557fa3bfdd7398d1a12f3fe39'),
('thawabet_private', 'ai_voice_settings', 'r', NULL, '38d6535fd894427de3777c400328c81a'),
('thawabet_private', 'assignment_cursor', 'r', NULL, '109fdd07da980003c875cdb02c14eb53'),
('thawabet_private', 'channel_accounts', 'r', NULL, '47eca72e92d0b7fe9bff6fd8516a4a94'),
('thawabet_private', 'chat_requests', 'r', NULL, '5803740ef000f0d57b62113d824a189d'),
('thawabet_private', 'conversations', 'r', NULL, '3d19795cded3eeaec712524a7ec023fa'),
('thawabet_private', 'customer_work', 'r', NULL, '19dc96ca886ff4fce7a9ba56ae8accc5'),
('thawabet_private', 'debt_account', 'r', NULL, '3cbe4862515e08237bb2a588c3eaffcf'),
('thawabet_private', 'debt_repayments', 'r', NULL, 'e9b0f67325201fc14410089905dfec4a'),
('thawabet_private', 'delivery_ledger', 'r', NULL, '641d9cf69fa05643277d14adb352f4ba'),
('thawabet_private', 'deposit_money', 'r', NULL, '465b77681c1a249172cca2770f3d52f6'),
('thawabet_private', 'deposit_money_id_seq', 'S', NULL, 'f3d63ccf88da2b5daab47ab047455259'),
('thawabet_private', 'due_payment_ledger', 'r', NULL, 'a047beac3044df16dccafcc50b26354a'),
('thawabet_private', 'due_payment_ledger_id_seq', 'S', NULL, '0d1a6d2481e3486f704b443ccbb25ed4'),
('thawabet_private', 'ksa_assignee_payments', 'r', NULL, 'd1ef311e2484c36e584d94f337088811'),
('thawabet_private', 'ksa_assignee_payments_id_seq', 'S', NULL, '46a328882e31821d5aa843f9dd89839b'),
('thawabet_private', 'ksa_assignee_rates', 'r', NULL, '0da256763ce9dfb46ffedfb1873a77ad'),
('thawabet_private', 'ksa_assignee_rates_id_seq', 'S', NULL, 'f5db9021c609ff072b59d9faa8ea3b51'),
('thawabet_private', 'lead_call_logs', 'r', NULL, 'b0499c9b909737ec44f09b845b02332c'),
('thawabet_private', 'lead_call_logs_id_seq', 'S', NULL, '07bc27c48703babc06478580ca0805b3'),
('thawabet_private', 'lead_details', 'r', NULL, '9e95cf2b57b8c6e9cd4b317c6583d854'),
('thawabet_private', 'master_ai_audit', 'r', NULL, 'd5fa2a16b1613b6e5831a5c7406d2713'),
('thawabet_private', 'media_uploads', 'r', NULL, 'fd12ad48c887457c1d67a220278a3cf5'),
('thawabet_private', 'memberships', 'r', NULL, 'd9d639d121789428ffc6dd0fcd9c3b47'),
('thawabet_private', 'message_reactions', 'r', NULL, '83f5bedbf606b9aca9f6833f10e1c4f1'),
('thawabet_private', 'messages', 'r', NULL, 'c81b73eb63922245155b69fd20516a7c'),
('thawabet_private', 'notices', 'r', NULL, '4d7bb108946d09668ec662470fe682f6'),
('thawabet_private', 'notices_id_seq', 'S', NULL, '2342726e015698dc86f7c8baafa3ef14'),
('thawabet_private', 'operation_ledger', 'r', NULL, 'e861f66810ddd4d68233d0420537017f'),
('thawabet_private', 'passport_documents', 'r', NULL, 'a4a8aaab36b79d2bbf435489c0d2692b'),
('thawabet_private', 'passport_documents_id_seq', 'S', NULL, '6a846ef6f614e96ba2eba2d175e8a11f'),
('thawabet_private', 'passport_return_list', 'r', NULL, '8f1e5cb509b16c1b48e5bbcaadcdecd5'),
('thawabet_private', 'passport_return_list_id_seq', 'S', NULL, '028d726f1e1de3c07aa35fa992747eaa'),
('thawabet_private', 'passport_work_details', 'r', NULL, 'fea0ee421021a0c5e834cdfaff193488'),
('thawabet_private', 'processing_offices', 'r', NULL, '3e82ed108c8e4b49180d4845f383a254'),
('thawabet_private', 'processing_offices_id_seq', 'S', NULL, '1daa3ed399f6dfd2c30afcf9345b2038'),
('thawabet_private', 'receipt_documents', 'r', NULL, '5733b9c5ccf6c59d6c8dcdbad2f34098'),
('thawabet_private', 'receipt_number', 'S', NULL, 'a9a00ccd45875330f2027c09ed0ca27c'),
('thawabet_private', 'receipt_requests', 'r', NULL, '3c5bfd9c9527422f039ede3c3fb33390'),
('thawabet_private', 'staff_group_messages', 'r', NULL, '518a82f739cdb924c80206150d2a1f4a'),
('thawabet_private', 'staff_group_messages_sequence_id_seq', 'S', NULL, 'af044c7541dff43d834880c71cc574fa'),
('thawabet_private', 'staff_group_reactions', 'r', NULL, '1a77d602c24d6f21a13e293b0702a2ab'),
('thawabet_private', 'staff_group_reads', 'r', NULL, '671c876b438734dc70d50a68471e46a3'),
('thawabet_private', 'staff_notifications', 'r', NULL, '11e8ab075f17d1ce0c0b873b6d75e7d8'),
('thawabet_private', 'takamol_categories', 'r', NULL, 'fda810b2db2add21c106551de96cd2fd'),
('thawabet_private', 'takamol_categories_id_seq', 'S', NULL, '504cc58133b0beb1799b6019f1d72348'),
('thawabet_private', 'webhook_events', 'r', NULL, 'd5089c9c40c0c045081159545c04005c'),
('thawabet_private', 'whatsapp_call_actions', 'r', NULL, '564050a125188313c452bde6bc742915'),
('thawabet_private', 'whatsapp_call_config', 'r', NULL, '9a9320770801b82ee5cb4964653e4f86'),
('thawabet_private', 'whatsapp_call_events', 'r', NULL, 'd8aa35d5001825115ba64c42587f9665'),
('thawabet_private', 'whatsapp_call_sessions', 'r', NULL, '6f5de57dce22e432d787db1acbbf97f8');
CREATE TEMP VIEW business_actual AS
WITH catalog AS (
WITH scope AS (
 SELECT c.*, ns.nspname AS schema_name, am.amname AS access_method
 FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
 LEFT JOIN pg_am am ON am.oid=c.relam
 WHERE ns.nspname IN ('thawabet', 'thawabet_private')
 AND c.relkind IN ('r','p','S','f','v','m')
)
SELECT c.schema_name, c.relname AS object_name, c.relkind::text AS kind,
 jsonb_build_object(
 'rls',c.relrowsecurity,'force_rls',c.relforcerowsecurity,'persistence',c.relpersistence,
 'options',c.reloptions,'access_method',c.access_method,'partition',c.relispartition,
 'tablespace', (SELECT spcname FROM pg_tablespace WHERE oid=c.reltablespace),
 'parents',(SELECT jsonb_agg(inhparent::regclass::text ORDER BY inhseqno) FROM pg_inherits WHERE inhrelid=c.oid),
 'columns',(SELECT jsonb_agg(jsonb_build_object(
   'name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'type_schema',tn.nspname,'type_kind',t.typtype,
   'not_null',a.attnotnull,'default',pg_get_expr(d.adbin,d.adrelid,false),'identity',a.attidentity,
   'generated',a.attgenerated,'collation',CASE WHEN a.attcollation<>t.typcollation THEN a.attcollation::regcollation::text END,
   'inherited',a.attinhcount,'local',a.attislocal) ORDER BY a.attnum)
   FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid JOIN pg_namespace tn ON tn.oid=t.typnamespace
   LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
   WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped AND c.relkind IN ('r','p')),
 'constraints',(SELECT jsonb_agg(jsonb_build_object(
   'name',co.conname,'kind',co.contype,'definition',pg_get_constraintdef(co.oid,false),
   'validated',co.convalidated,'parent',co.conparentid<>0,'foreign_table',NULLIF(co.confrelid,0)::regclass::text,
   'index_name',CASE WHEN co.contype IN ('p','u','x') THEN ci.relname END) ORDER BY co.conname)
   FROM pg_constraint co LEFT JOIN pg_class ci ON ci.oid=co.conindid WHERE co.conrelid=c.oid),
 'indexes',(SELECT jsonb_agg(jsonb_build_object(
   'name',ic.relname,'definition',pg_get_indexdef(i.indexrelid,0,false),'valid',i.indisvalid,'ready',i.indisready,
   'replica',i.indisreplident,'clustered',i.indisclustered,'constraint',k.conname) ORDER BY ic.relname)
   FROM pg_index i JOIN pg_class ic ON ic.oid=i.indexrelid LEFT JOIN pg_constraint k
   ON k.conrelid=c.oid AND k.conindid=i.indexrelid AND k.contype IN ('p','u','x') WHERE i.indrelid=c.oid),
 'replica_identity',c.relreplident,
 'policies',(SELECT jsonb_agg(polname ORDER BY polname) FROM pg_policy WHERE polrelid=c.oid),
 'user_triggers',(SELECT jsonb_agg(tgname ORDER BY tgname) FROM pg_trigger WHERE tgrelid=c.oid AND NOT tgisinternal),
 'sequence',(SELECT jsonb_build_object('type',format_type(s.seqtypid,NULL),'start',s.seqstart::text,
   'increment',s.seqincrement::text,'min',s.seqmin::text,'max',s.seqmax::text,'cache',s.seqcache::text,'cycle',s.seqcycle,
   'ownership',(SELECT jsonb_build_object('schema',tn.nspname,'table',p.relname,'column',a.attname,'dependency',d.deptype)
    FROM pg_depend d JOIN pg_class p ON p.oid=d.refobjid JOIN pg_namespace tn ON tn.oid=p.relnamespace
    JOIN pg_attribute a ON a.attrelid=p.oid AND a.attnum=d.refobjsubid
    WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.refclassid='pg_class'::regclass AND d.deptype IN ('a','i')))
   FROM pg_sequence s WHERE s.seqrelid=c.oid),
 'schema_types',(SELECT jsonb_agg(jsonb_build_object('name',t.typname,'kind',t.typtype,
   'labels',(SELECT jsonb_agg(enumlabel ORDER BY enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid)) ORDER BY t.typname)
   FROM pg_type t WHERE t.typnamespace=c.relnamespace AND t.typtype IN ('e','d','r','m') AND t.typelem=0)
 ) AS definition
FROM scope c ORDER BY c.schema_name,c.relkind,c.relname
)
SELECT schema_name AS ns, object_name AS obj,kind,md5((definition - 'user_triggers' - 'policies')::text) AS sig FROM catalog;
DO $reverse$
DECLARE at_baseline boolean; mismatched text; used boolean; r record;
BEGIN

  SELECT NOT EXISTS (SELECT FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
    WHERE a.sig IS DISTINCT FROM e.prior OR (a.kind IS NOT NULL AND a.kind<>e.kind)) INTO at_baseline;
  IF at_baseline THEN RETURN; END IF;

  SELECT string_agg(e.ns||'.'||e.obj, ', ' ORDER BY e.ns,e.obj) INTO mismatched
  FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
  WHERE a.sig IS DISTINCT FROM e.desired OR a.kind IS DISTINCT FROM e.kind;
  IF mismatched IS NOT NULL THEN RAISE EXCEPTION 'Reversal held on catalog drift: %',mismatched; END IF;
  LOCK TABLE "thawabet"."activity_logs", "thawabet"."daily_settlements", "thawabet"."leads", "thawabet"."money_receipts", "thawabet"."office_expenses", "thawabet"."passport_costs", "thawabet"."passport_list", "thawabet"."rider_tasks", "thawabet"."staff_commissions", "thawabet"."staff_list", "thawabet"."staff_transactions", "thawabet"."work_categories", "thawabet_private"."access_audit", "thawabet_private"."after_ksa_list", "thawabet_private"."ai_jobs", "thawabet_private"."ai_knowledge", "thawabet_private"."ai_settings", "thawabet_private"."ai_voice_artifacts", "thawabet_private"."ai_voice_settings", "thawabet_private"."assignment_cursor", "thawabet_private"."channel_accounts", "thawabet_private"."chat_requests", "thawabet_private"."conversations", "thawabet_private"."customer_work", "thawabet_private"."debt_account", "thawabet_private"."debt_repayments", "thawabet_private"."delivery_ledger", "thawabet_private"."deposit_money", "thawabet_private"."due_payment_ledger", "thawabet_private"."ksa_assignee_payments", "thawabet_private"."ksa_assignee_rates", "thawabet_private"."lead_call_logs", "thawabet_private"."lead_details", "thawabet_private"."master_ai_audit", "thawabet_private"."media_uploads", "thawabet_private"."memberships", "thawabet_private"."message_reactions", "thawabet_private"."messages", "thawabet_private"."notices", "thawabet_private"."operation_ledger", "thawabet_private"."passport_documents", "thawabet_private"."passport_return_list", "thawabet_private"."passport_work_details", "thawabet_private"."processing_offices", "thawabet_private"."receipt_documents", "thawabet_private"."receipt_requests", "thawabet_private"."staff_group_messages", "thawabet_private"."staff_group_reactions", "thawabet_private"."staff_group_reads", "thawabet_private"."staff_notifications", "thawabet_private"."takamol_categories", "thawabet_private"."webhook_events", "thawabet_private"."whatsapp_call_actions", "thawabet_private"."whatsapp_call_config", "thawabet_private"."whatsapp_call_events", "thawabet_private"."whatsapp_call_sessions" IN ACCESS EXCLUSIVE MODE NOWAIT;

  SELECT string_agg(e.ns||'.'||e.obj, ', ' ORDER BY e.ns,e.obj) INTO mismatched
  FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
  WHERE a.sig IS DISTINCT FROM e.desired OR a.kind IS DISTINCT FROM e.kind;
  IF mismatched IS NOT NULL THEN RAISE EXCEPTION 'Reversal held on catalog drift: %',mismatched; END IF;

  IF EXISTS (SELECT FROM pg_temp.business_expected e JOIN pg_namespace n ON n.nspname=e.ns
    JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.obj
    WHERE EXISTS (SELECT FROM aclexplode(c.relacl) a WHERE a.grantee<>c.relowner)
       OR EXISTS (SELECT FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal)
       OR EXISTS (SELECT FROM pg_policy p WHERE p.polrelid=c.oid)
       OR EXISTS (SELECT FROM pg_publication_rel p WHERE p.prrelid=c.oid))
  THEN RAISE EXCEPTION 'Reversal held: downstream grants, triggers, policies or publication membership'; END IF;
  FOR r IN SELECT e.ns,e.obj,e.kind,s.seqstart,s.seqcache FROM pg_temp.business_expected e
       JOIN pg_namespace n ON n.nspname=e.ns JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.obj
       LEFT JOIN pg_sequence s ON s.seqrelid=c.oid ORDER BY e.ns,e.obj
  LOOP
    IF r.kind='r' THEN
      EXECUTE format('SELECT EXISTS (SELECT FROM %I.%I LIMIT 1)',r.ns,r.obj) INTO used;
    ELSE
      -- Serialize direct sequence users as well as table writers until the transaction finishes.
      EXECUTE format('ALTER SEQUENCE %I.%I CACHE %s',r.ns,r.obj,r.seqcache);
      EXECUTE format('SELECT is_called OR last_value<>$1 FROM %I.%I',r.ns,r.obj) INTO used USING r.seqstart;
    END IF;
    IF used THEN RAISE EXCEPTION 'Reversal held: rows or sequence activity in %.%',r.ns,r.obj; END IF;
  END LOOP;
  DROP TABLE "thawabet"."activity_logs", "thawabet"."daily_settlements", "thawabet"."leads", "thawabet"."money_receipts", "thawabet"."office_expenses", "thawabet"."passport_costs", "thawabet"."passport_list", "thawabet"."rider_tasks", "thawabet"."staff_commissions", "thawabet"."staff_list", "thawabet"."staff_transactions", "thawabet"."work_categories", "thawabet_private"."access_audit", "thawabet_private"."after_ksa_list", "thawabet_private"."ai_jobs", "thawabet_private"."ai_knowledge", "thawabet_private"."ai_settings", "thawabet_private"."ai_voice_artifacts", "thawabet_private"."ai_voice_settings", "thawabet_private"."assignment_cursor", "thawabet_private"."channel_accounts", "thawabet_private"."chat_requests", "thawabet_private"."conversations", "thawabet_private"."customer_work", "thawabet_private"."debt_account", "thawabet_private"."debt_repayments", "thawabet_private"."delivery_ledger", "thawabet_private"."deposit_money", "thawabet_private"."due_payment_ledger", "thawabet_private"."ksa_assignee_payments", "thawabet_private"."ksa_assignee_rates", "thawabet_private"."lead_call_logs", "thawabet_private"."lead_details", "thawabet_private"."master_ai_audit", "thawabet_private"."media_uploads", "thawabet_private"."memberships", "thawabet_private"."message_reactions", "thawabet_private"."messages", "thawabet_private"."notices", "thawabet_private"."operation_ledger", "thawabet_private"."passport_documents", "thawabet_private"."passport_return_list", "thawabet_private"."passport_work_details", "thawabet_private"."processing_offices", "thawabet_private"."receipt_documents", "thawabet_private"."receipt_requests", "thawabet_private"."staff_group_messages", "thawabet_private"."staff_group_reactions", "thawabet_private"."staff_group_reads", "thawabet_private"."staff_notifications", "thawabet_private"."takamol_categories", "thawabet_private"."webhook_events", "thawabet_private"."whatsapp_call_actions", "thawabet_private"."whatsapp_call_config", "thawabet_private"."whatsapp_call_events", "thawabet_private"."whatsapp_call_sessions" RESTRICT;
  DROP SEQUENCE "thawabet_private"."receipt_number" RESTRICT;

  SELECT NOT EXISTS (SELECT FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
    WHERE a.sig IS DISTINCT FROM e.prior OR (a.kind IS NOT NULL AND a.kind<>e.kind)) INTO at_baseline;
  IF NOT at_baseline THEN RAISE EXCEPTION 'Reversal failed structural baseline check'; END IF;
END $reverse$;
DROP VIEW pg_temp.business_actual;
ROLLBACK;

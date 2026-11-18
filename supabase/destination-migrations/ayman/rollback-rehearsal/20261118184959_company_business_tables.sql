-- PROTECTED REVERSAL REHEARSAL for ayman. Ends in ROLLBACK. See TABLE-PROJECTION-RECOVERY.md.
-- Generated from a reviewed, metadata-only paired catalog export by project_tables.py.
-- Browser project ayman / xwrkcgiqbeksczvwqgux. The transaction aborts on a wrong project or unknown baseline.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '3s';
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM lead_inbox.installation
     WHERE singleton AND agency='ayman' AND project_ref='xwrkcgiqbeksczvwqgux')
  THEN RAISE EXCEPTION 'Destination project binding mismatch: ayman'; END IF;
END $guard$;
CREATE TEMP TABLE business_expected(ns text,obj text,kind text,prior text,desired text,
   PRIMARY KEY(ns,obj)) ON COMMIT DROP;
INSERT INTO pg_temp.business_expected VALUES
('ayman', 'activity_logs', 'r', NULL, '7470de742dd86761029d6b951629f2b2'),
('ayman', 'activity_logs_id_seq', 'S', NULL, '4c988ce36ff2e0473007f54bf3a17019'),
('ayman', 'daily_settlements', 'r', NULL, '82a25cf577beb83afb47dc7703a7b40d'),
('ayman', 'daily_settlements_id_seq', 'S', NULL, 'd0a5d57bb7dbd6808aefd8fd1cf61450'),
('ayman', 'leads', 'r', NULL, 'd690aacedce496e3cc89019679ed0fd4'),
('ayman', 'leads_id_seq', 'S', NULL, 'bc4415b0d8efec6e21170601166a5c12'),
('ayman', 'money_receipts', 'r', NULL, 'fd6c23d4f15409a73d5b1002d9169c02'),
('ayman', 'money_receipts_id_seq', 'S', NULL, '3baebba13528948b93f8a1e6cfb3697e'),
('ayman', 'office_expenses', 'r', NULL, '464e3d86919720498eb147a0aaf39007'),
('ayman', 'office_expenses_id_seq', 'S', NULL, 'c0c2c551d55ee80a5906c371cb3c8317'),
('ayman', 'passport_costs', 'r', NULL, '1a1818e020403c1168e4596f4ba30335'),
('ayman', 'passport_costs_id_seq', 'S', NULL, '1816df4073894ab9d996074db5047fe0'),
('ayman', 'passport_list', 'r', NULL, '0a509f76fd29965aeed489df57832662'),
('ayman', 'passport_list_id_seq', 'S', NULL, '4071125c4c580afba971a68a81f133fd'),
('ayman', 'rider_tasks', 'r', NULL, '77ea58a0cad9668fa9c09b5463e97664'),
('ayman', 'rider_tasks_id_seq', 'S', NULL, 'a48b772eb7f26423a08404f0a71cb23b'),
('ayman', 'staff_commissions', 'r', NULL, '2d9b8647199d3f231e83d6b04e90f4e7'),
('ayman', 'staff_commissions_id_seq', 'S', NULL, '938d0c6882039d4349cfd7e7e8830155'),
('ayman', 'staff_list', 'r', NULL, 'bca816a470d72aab222d6966fcae1d56'),
('ayman', 'staff_list_id_seq', 'S', NULL, 'a8bf3bf02eb54d47cb7824530e3f45c1'),
('ayman', 'staff_transactions', 'r', NULL, '1b2aa7528e05db054c0e13823de3788a'),
('ayman', 'staff_transactions_id_seq', 'S', NULL, 'dc49e8b96330485b9a0da1b22a2bb90b'),
('ayman', 'work_categories', 'r', NULL, '39faba370a3080a9870fe9f1ea255a5f'),
('ayman', 'work_categories_id_seq', 'S', NULL, 'a9a00ccd45875330f2027c09ed0ca27c'),
('ayman_private', 'access_audit', 'r', NULL, '0cbb4c10d316b0957e1046bfc8d34f3c'),
('ayman_private', 'access_audit_id_seq', 'S', NULL, 'ccac2a75b6014c4fe6477a6c7def4445'),
('ayman_private', 'after_ksa_list', 'r', NULL, '5e58e45194a35e9b4ef260c3327625e2'),
('ayman_private', 'after_ksa_list_id_seq', 'S', NULL, 'd5f917ae47f3e6e90490bbc6b14baa0b'),
('ayman_private', 'ai_jobs', 'r', NULL, '20044f1652b7b4e7c14d3594fbd972a7'),
('ayman_private', 'ai_knowledge', 'r', NULL, '183392eb7b33f5b0817061f6b7042be0'),
('ayman_private', 'ai_settings', 'r', NULL, '76c065140086b3d361340418165066b1'),
('ayman_private', 'ai_voice_artifacts', 'r', NULL, 'a96c92469e19a45355faceb188574279'),
('ayman_private', 'ai_voice_settings', 'r', NULL, 'e22b5aa7391e5ac25775081a06ec5480'),
('ayman_private', 'assignment_cursor', 'r', NULL, '788dc3aea17b75ee3824af11d90ab96a'),
('ayman_private', 'channel_accounts', 'r', NULL, 'f1e5f73516b39649d590d90752b96a3e'),
('ayman_private', 'chat_requests', 'r', NULL, '6933c373f389c61f1205c244ac3ad6fd'),
('ayman_private', 'comment_jobs', 'r', NULL, '889eb2a89faa4b49825611655fffd235'),
('ayman_private', 'conversations', 'r', NULL, '1ace1019caf600b4d65d1765587d96fb'),
('ayman_private', 'customer_work', 'r', NULL, '9b8a561097064ea05e930fb035f67810'),
('ayman_private', 'debt_account', 'r', NULL, '01503fc6c68b6ad479e99ba64fbb68d1'),
('ayman_private', 'debt_repayments', 'r', NULL, '4e860baaf6c9e1769503fc4e2dfd0eed'),
('ayman_private', 'delivery_ledger', 'r', NULL, 'aade13f6281d39f0e7ea6e10bae02927'),
('ayman_private', 'deposit_money', 'r', NULL, 'eb26308c09b5a4dfacffc0d08d559250'),
('ayman_private', 'deposit_money_id_seq', 'S', NULL, '5994ab2b4ff0c48053aca94b471e6955'),
('ayman_private', 'due_payment_ledger', 'r', NULL, '8a0b7762f8af1eba19adbc293679ea9f'),
('ayman_private', 'due_payment_ledger_id_seq', 'S', NULL, 'dd2f87e5161ff0e68d5347bd07b3d7cc'),
('ayman_private', 'finance_adjustments', 'r', NULL, '5dd84fba6dfdb35ae3bede3cc0602ec4'),
('ayman_private', 'finance_bookings', 'r', NULL, 'bc576daedc59db630b155609dbc9603b'),
('ayman_private', 'finance_costs', 'r', NULL, 'dfe10f72f9b5b4460bef8dba5115ae57'),
('ayman_private', 'finance_documents', 'r', NULL, '34d00fbf4b56939c8856a20a105c6645'),
('ayman_private', 'finance_events', 'r', NULL, 'a4735cc4f3fc968798e0459d4104d666'),
('ayman_private', 'finance_office_closures', 'r', NULL, '64a4d98b71a271a0f750f7aa1ae8b95f'),
('ayman_private', 'finance_office_costs', 'r', NULL, 'e0bfbb72af170c165721f2122755b7e9'),
('ayman_private', 'finance_office_remittances', 'r', NULL, '44192699ced96ebcdd91b9093f18d791'),
('ayman_private', 'finance_passports', 'r', NULL, '748fa2df05acc8207c7dbc632aad690f'),
('ayman_private', 'finance_payments', 'r', NULL, 'bff9d523dcdc8bad5d0dabadc5f6706f'),
('ayman_private', 'finance_policy_versions', 'r', NULL, '534dc439d528240ccb3c1de361bf5e38'),
('ayman_private', 'finance_requests', 'r', NULL, '649eff5a8ee551d6e825188be3281d8d'),
('ayman_private', 'finance_service_refunds', 'r', NULL, 'f2adbba9620e2cc7e2cc5caeeb591e38'),
('ayman_private', 'finance_services', 'r', NULL, '7262b2627062111d71e8a7aa8c80bf24'),
('ayman_private', 'finance_settings', 'r', NULL, '748db1540f71285ece25be8ed48f2897'),
('ayman_private', 'ksa_assignee_payments', 'r', NULL, '737a54fc2c1e4d016be3ca6565afd9e3'),
('ayman_private', 'ksa_assignee_payments_id_seq', 'S', NULL, 'c6751b5fb49c58a096ef1ae3cd448c84'),
('ayman_private', 'ksa_assignee_rates', 'r', NULL, '958f04bc264c76a73ec63e7d7584bd92'),
('ayman_private', 'ksa_assignee_rates_id_seq', 'S', NULL, 'c8b7e5c5d1c631bed86223a7412c9fc7'),
('ayman_private', 'lead_call_logs', 'r', NULL, '967f06ebadbe1b7053ba27194b76e4d2'),
('ayman_private', 'lead_call_logs_id_seq', 'S', NULL, '9317e1ca2a4821254f3b793485f5a83b'),
('ayman_private', 'lead_details', 'r', NULL, '3a0cd379f3d1835fe48c1b11413433c3'),
('ayman_private', 'master_ai_audit', 'r', NULL, '1529c7aad65e1af4ecf8b03b65899a60'),
('ayman_private', 'media_uploads', 'r', NULL, '16d12e9ff549bbc475950eb3c46d6204'),
('ayman_private', 'memberships', 'r', NULL, 'e269e3d81dc7885d96874c271f74984c'),
('ayman_private', 'message_reactions', 'r', NULL, '69f3987fdb03a0e50cd8ef00dfd2f7f8'),
('ayman_private', 'messages', 'r', NULL, '3ade814f5cbc03b9603a32ba63e9057c'),
('ayman_private', 'notices', 'r', NULL, '0f186d7ea68a38a58b02825ee40d77c3'),
('ayman_private', 'notices_id_seq', 'S', NULL, 'ac3ef9554c523675d5cec5d299128882'),
('ayman_private', 'operation_ledger', 'r', NULL, 'beaff20efd7b0589dec64acd960b880d'),
('ayman_private', 'operations_config', 'r', NULL, '118674d70c218b1a74ff6e0dfc85cd86'),
('ayman_private', 'operations_details', 'r', NULL, '1b6a6b7a3cc7cc07aeb7e976fc8c1872'),
('ayman_private', 'operations_files', 'r', NULL, '50e63fd17aa252d72c316d43d19de8e9'),
('ayman_private', 'operations_log', 'r', NULL, '3dd7a230679835fc3fd23c8b9a1300c9'),
('ayman_private', 'passport_documents', 'r', NULL, '985cc09cd3260d4a20aa65dba0619285'),
('ayman_private', 'passport_documents_id_seq', 'S', NULL, '82fe2403964cf583e4c9e23775f1514a'),
('ayman_private', 'passport_number', 'S', NULL, 'a9a00ccd45875330f2027c09ed0ca27c'),
('ayman_private', 'passport_profile_requests', 'r', NULL, '92c4df2f91eabe6ac80e365f9b42294a'),
('ayman_private', 'passport_return_list', 'r', NULL, 'ac9c85155d6dd76708354bceb2b145ef'),
('ayman_private', 'passport_return_list_id_seq', 'S', NULL, 'f512c92112d013930104a72b751b1609'),
('ayman_private', 'passport_work_details', 'r', NULL, '64df58f44fa39fc2cb14bf01f00ce296'),
('ayman_private', 'processing_offices', 'r', NULL, '353efa548868d7de4b1713d0a6b53720'),
('ayman_private', 'processing_offices_id_seq', 'S', NULL, 'b038ad8c28530a8a9c31c0ec8b267a6f'),
('ayman_private', 'receipt_number', 'S', NULL, 'a9a00ccd45875330f2027c09ed0ca27c'),
('ayman_private', 'staff_group_messages', 'r', NULL, '7a7d1fa743af45ade35b691a87ca442d'),
('ayman_private', 'staff_group_messages_sequence_id_seq', 'S', NULL, 'ac537cabf8fdca4fb8d81a7918a3f11c'),
('ayman_private', 'staff_group_reactions', 'r', NULL, '112287fe88f8271c1170aa143379575b'),
('ayman_private', 'staff_group_reads', 'r', NULL, 'ee64dcc1988adea74d7e84c8dfff2730'),
('ayman_private', 'staff_notifications', 'r', NULL, 'bc03cc7ef9d6a88fa7efbb07a3511497'),
('ayman_private', 'takamol_categories', 'r', NULL, '26538d558cf37676346e1870cdc346a4'),
('ayman_private', 'takamol_categories_id_seq', 'S', NULL, 'd1c804b20d19683e5644650df4d086b0'),
('ayman_private', 'webhook_events', 'r', NULL, '3041129a296ab3c1af4e1fcb209daca4'),
('ayman_private', 'website_intake_requests', 'r', NULL, '6ddcd93a3c208e4d466ba7b07b5c682a'),
('ayman_private', 'whatsapp_call_actions', 'r', NULL, '1632950468d32931d2e5ca9e0c079dac'),
('ayman_private', 'whatsapp_call_config', 'r', NULL, '85ffff41c8b65d9c46cf2c1283a27dbe'),
('ayman_private', 'whatsapp_call_events', 'r', NULL, '827e3deeb8a55742b259859c8753cf1e'),
('ayman_private', 'whatsapp_call_sessions', 'r', NULL, '6c0cfde14ccd214cc41c4bdfd3ad5795'),
('ayman_private', 'work_category_requests', 'r', NULL, '62770bcc053fcd09f2b7dcb5ee770d54');
CREATE TEMP VIEW business_actual AS
WITH catalog AS (
WITH scope AS (
 SELECT c.*, ns.nspname AS schema_name, am.amname AS access_method
 FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
 LEFT JOIN pg_am am ON am.oid=c.relam
 WHERE ns.nspname IN ('ayman', 'ayman_private')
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
  LOCK TABLE "ayman"."activity_logs", "ayman"."daily_settlements", "ayman"."leads", "ayman"."money_receipts", "ayman"."office_expenses", "ayman"."passport_costs", "ayman"."passport_list", "ayman"."rider_tasks", "ayman"."staff_commissions", "ayman"."staff_list", "ayman"."staff_transactions", "ayman"."work_categories", "ayman_private"."access_audit", "ayman_private"."after_ksa_list", "ayman_private"."ai_jobs", "ayman_private"."ai_knowledge", "ayman_private"."ai_settings", "ayman_private"."ai_voice_artifacts", "ayman_private"."ai_voice_settings", "ayman_private"."assignment_cursor", "ayman_private"."channel_accounts", "ayman_private"."chat_requests", "ayman_private"."comment_jobs", "ayman_private"."conversations", "ayman_private"."customer_work", "ayman_private"."debt_account", "ayman_private"."debt_repayments", "ayman_private"."delivery_ledger", "ayman_private"."deposit_money", "ayman_private"."due_payment_ledger", "ayman_private"."finance_adjustments", "ayman_private"."finance_bookings", "ayman_private"."finance_costs", "ayman_private"."finance_documents", "ayman_private"."finance_events", "ayman_private"."finance_office_closures", "ayman_private"."finance_office_costs", "ayman_private"."finance_office_remittances", "ayman_private"."finance_passports", "ayman_private"."finance_payments", "ayman_private"."finance_policy_versions", "ayman_private"."finance_requests", "ayman_private"."finance_service_refunds", "ayman_private"."finance_services", "ayman_private"."finance_settings", "ayman_private"."ksa_assignee_payments", "ayman_private"."ksa_assignee_rates", "ayman_private"."lead_call_logs", "ayman_private"."lead_details", "ayman_private"."master_ai_audit", "ayman_private"."media_uploads", "ayman_private"."memberships", "ayman_private"."message_reactions", "ayman_private"."messages", "ayman_private"."notices", "ayman_private"."operation_ledger", "ayman_private"."operations_config", "ayman_private"."operations_details", "ayman_private"."operations_files", "ayman_private"."operations_log", "ayman_private"."passport_documents", "ayman_private"."passport_profile_requests", "ayman_private"."passport_return_list", "ayman_private"."passport_work_details", "ayman_private"."processing_offices", "ayman_private"."staff_group_messages", "ayman_private"."staff_group_reactions", "ayman_private"."staff_group_reads", "ayman_private"."staff_notifications", "ayman_private"."takamol_categories", "ayman_private"."webhook_events", "ayman_private"."website_intake_requests", "ayman_private"."whatsapp_call_actions", "ayman_private"."whatsapp_call_config", "ayman_private"."whatsapp_call_events", "ayman_private"."whatsapp_call_sessions", "ayman_private"."work_category_requests" IN ACCESS EXCLUSIVE MODE NOWAIT;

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
  DROP TABLE "ayman"."activity_logs", "ayman"."daily_settlements", "ayman"."leads", "ayman"."money_receipts", "ayman"."office_expenses", "ayman"."passport_costs", "ayman"."passport_list", "ayman"."rider_tasks", "ayman"."staff_commissions", "ayman"."staff_list", "ayman"."staff_transactions", "ayman"."work_categories", "ayman_private"."access_audit", "ayman_private"."after_ksa_list", "ayman_private"."ai_jobs", "ayman_private"."ai_knowledge", "ayman_private"."ai_settings", "ayman_private"."ai_voice_artifacts", "ayman_private"."ai_voice_settings", "ayman_private"."assignment_cursor", "ayman_private"."channel_accounts", "ayman_private"."chat_requests", "ayman_private"."comment_jobs", "ayman_private"."conversations", "ayman_private"."customer_work", "ayman_private"."debt_account", "ayman_private"."debt_repayments", "ayman_private"."delivery_ledger", "ayman_private"."deposit_money", "ayman_private"."due_payment_ledger", "ayman_private"."finance_adjustments", "ayman_private"."finance_bookings", "ayman_private"."finance_costs", "ayman_private"."finance_documents", "ayman_private"."finance_events", "ayman_private"."finance_office_closures", "ayman_private"."finance_office_costs", "ayman_private"."finance_office_remittances", "ayman_private"."finance_passports", "ayman_private"."finance_payments", "ayman_private"."finance_policy_versions", "ayman_private"."finance_requests", "ayman_private"."finance_service_refunds", "ayman_private"."finance_services", "ayman_private"."finance_settings", "ayman_private"."ksa_assignee_payments", "ayman_private"."ksa_assignee_rates", "ayman_private"."lead_call_logs", "ayman_private"."lead_details", "ayman_private"."master_ai_audit", "ayman_private"."media_uploads", "ayman_private"."memberships", "ayman_private"."message_reactions", "ayman_private"."messages", "ayman_private"."notices", "ayman_private"."operation_ledger", "ayman_private"."operations_config", "ayman_private"."operations_details", "ayman_private"."operations_files", "ayman_private"."operations_log", "ayman_private"."passport_documents", "ayman_private"."passport_profile_requests", "ayman_private"."passport_return_list", "ayman_private"."passport_work_details", "ayman_private"."processing_offices", "ayman_private"."staff_group_messages", "ayman_private"."staff_group_reactions", "ayman_private"."staff_group_reads", "ayman_private"."staff_notifications", "ayman_private"."takamol_categories", "ayman_private"."webhook_events", "ayman_private"."website_intake_requests", "ayman_private"."whatsapp_call_actions", "ayman_private"."whatsapp_call_config", "ayman_private"."whatsapp_call_events", "ayman_private"."whatsapp_call_sessions", "ayman_private"."work_category_requests" RESTRICT;
  DROP SEQUENCE "ayman"."work_categories_id_seq", "ayman_private"."passport_number", "ayman_private"."receipt_number" RESTRICT;

  SELECT NOT EXISTS (SELECT FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
    WHERE a.sig IS DISTINCT FROM e.prior OR (a.kind IS NOT NULL AND a.kind<>e.kind)) INTO at_baseline;
  IF NOT at_baseline THEN RAISE EXCEPTION 'Reversal failed structural baseline check'; END IF;
END $reverse$;
DROP VIEW pg_temp.business_actual;
ROLLBACK;

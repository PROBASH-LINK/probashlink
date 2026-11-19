-- PROTECTED REVERSAL REHEARSAL for mahmuda. Ends in ROLLBACK. See TABLE-PROJECTION-RECOVERY.md.
-- Generated from a reviewed, metadata-only paired catalog export by project_tables.py.
-- Browser project mahmuda / pkvklrqjievifymscozs. The transaction aborts on a wrong project or unknown baseline.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '3s';
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM lead_inbox.installation
     WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs')
  THEN RAISE EXCEPTION 'Destination project binding mismatch: mahmuda'; END IF;
END $guard$;
CREATE TEMP TABLE business_expected(ns text,obj text,kind text,prior text,desired text,
   PRIMARY KEY(ns,obj)) ON COMMIT DROP;
INSERT INTO pg_temp.business_expected VALUES
('mahmuda', 'activity_logs', 'r', NULL, '015d267f88b32c1ef2dd0120b03a2bdd'),
('mahmuda', 'activity_logs_id_seq', 'S', NULL, '4f123753ba0331453567570a7ae30339'),
('mahmuda', 'daily_settlements', 'r', NULL, '71bc0f6d1f0562fdbf3909c2f6ebc71c'),
('mahmuda', 'daily_settlements_id_seq', 'S', NULL, '20b10adb802acd8d595805de5164d307'),
('mahmuda', 'leads', 'r', NULL, '7d5abf3d5ec0f5cba345f19ca7936745'),
('mahmuda', 'leads_id_seq', 'S', NULL, '9a9dc42a4232f39fe5ffac5fcfd9ee97'),
('mahmuda', 'money_receipts', 'r', NULL, '9ec48a3d504fde8e1262c408a99da3fd'),
('mahmuda', 'money_receipts_id_seq', 'S', NULL, 'b909c6e7360754ba05569512d4402146'),
('mahmuda', 'office_expenses', 'r', NULL, 'fac2f01299e56684b1266fac61dae033'),
('mahmuda', 'office_expenses_id_seq', 'S', NULL, '35e4fcb948a0669f5910d62201179225'),
('mahmuda', 'passport_costs', 'r', NULL, '62ca1fdca8ff0065ea9c6f40e7715cf6'),
('mahmuda', 'passport_costs_id_seq', 'S', NULL, '05b501dd08f27e03ec075d973e258068'),
('mahmuda', 'passport_list', 'r', NULL, 'ed652b49b850ab16356175a3bd3f55c5'),
('mahmuda', 'passport_list_id_seq', 'S', NULL, '82f74b48d431e7080efb6d9ab82416f8'),
('mahmuda', 'rider_tasks', 'r', NULL, '1078e79ac01ed9ed718390abaa43e4ac'),
('mahmuda', 'rider_tasks_id_seq', 'S', NULL, 'ace4c983d43efee918151d07594b23cf'),
('mahmuda', 'staff_commissions', 'r', NULL, 'eaee2146228e5a04679d4e8366923276'),
('mahmuda', 'staff_commissions_id_seq', 'S', NULL, '9bf163e73b68a341c938e91790b086c0'),
('mahmuda', 'staff_list', 'r', NULL, 'bd052d9aae1e2b4aede5f53021b7ff9b'),
('mahmuda', 'staff_list_id_seq', 'S', NULL, 'e49a2e8b03b39e983720b1a8517869f5'),
('mahmuda', 'staff_transactions', 'r', NULL, 'cf0efc33301b6a88c8c2ac216fa33f70'),
('mahmuda', 'staff_transactions_id_seq', 'S', NULL, 'c92c121cc9e10898b458646084f41f04'),
('mahmuda', 'work_categories', 'r', NULL, 'a94a0d538d2e6332a6db4d0a994d25d1'),
('mahmuda', 'work_categories_id_seq', 'S', NULL, 'a9a00ccd45875330f2027c09ed0ca27c'),
('mahmuda_private', 'access_audit', 'r', NULL, '1f8d56326e3f6d4572baf26bc7527996'),
('mahmuda_private', 'access_audit_id_seq', 'S', NULL, '0aa7265ade5d9f427c6d3eab82277742'),
('mahmuda_private', 'after_ksa_list', 'r', NULL, '54a50a36d13296e7b4af71b3ba2498b4'),
('mahmuda_private', 'after_ksa_list_id_seq', 'S', NULL, '602dc66079d74bf401a0732009d6f543'),
('mahmuda_private', 'ai_jobs', 'r', NULL, '1e3e08f925c67a7a91edd46c400529b4'),
('mahmuda_private', 'ai_knowledge', 'r', NULL, '3725c42826603cd73bccef84b6478f4e'),
('mahmuda_private', 'ai_settings', 'r', NULL, '8a251a049241d0b2b9238e3d533ea0ec'),
('mahmuda_private', 'ai_voice_artifacts', 'r', NULL, 'b334ee6f721e898322a437bedd66d78b'),
('mahmuda_private', 'ai_voice_settings', 'r', NULL, 'c3795b475b7e6f9edb0ad64d03ef3b71'),
('mahmuda_private', 'assignment_cursor', 'r', NULL, 'da43600ecce2f3ddf9c5d703f52db7cc'),
('mahmuda_private', 'channel_accounts', 'r', NULL, '13b9cafaca4e455bf10a1ac2895d2f71'),
('mahmuda_private', 'chat_requests', 'r', NULL, '23cabcced2bf1e4928ab5be3edee52f4'),
('mahmuda_private', 'conversations', 'r', NULL, '364a90b76cb8b50e2c140ee52f58b992'),
('mahmuda_private', 'customer_work', 'r', NULL, 'bb3efb4d20c2e77ec814de365f6a8959'),
('mahmuda_private', 'debt_account', 'r', NULL, '3afd6ee479e258b58aa9f2b33c910bde'),
('mahmuda_private', 'debt_repayments', 'r', NULL, '5a8fd14ee368fb9898e0f78a8746d9be'),
('mahmuda_private', 'delivery_ledger', 'r', NULL, '667392c95b7f3fd85f161711b7fd81e7'),
('mahmuda_private', 'deposit_money', 'r', NULL, '89be80e61dbafe817ef6bb9ebba3200f'),
('mahmuda_private', 'deposit_money_id_seq', 'S', NULL, '2991ef37c0976918527711af7593c9e2'),
('mahmuda_private', 'due_payment_ledger', 'r', NULL, '85fc3d44fb7b5b0ef68da52aaf91f2f8'),
('mahmuda_private', 'due_payment_ledger_id_seq', 'S', NULL, '18f25f4b0cfd600b9d3b1ef745909621'),
('mahmuda_private', 'finance_adjustments', 'r', NULL, '30797ec9da0e331414fea98942c210f6'),
('mahmuda_private', 'finance_bookings', 'r', NULL, '14c3727aedd19ba7ff1fac4e2c2d193a'),
('mahmuda_private', 'finance_costs', 'r', NULL, '0ce093d49d70fea6aac64c07834a3fbf'),
('mahmuda_private', 'finance_documents', 'r', NULL, '31063255cf1a6f3abb2686945316642f'),
('mahmuda_private', 'finance_events', 'r', NULL, '3c6b98f4ae22880152f22cd9fb1f16c1'),
('mahmuda_private', 'finance_office_closures', 'r', NULL, 'b8dde105ac1354878d31b8a675473e78'),
('mahmuda_private', 'finance_office_costs', 'r', NULL, '34c6db4ebf83826d7302ffe3c14b842b'),
('mahmuda_private', 'finance_office_remittances', 'r', NULL, '8bdf53560da6c459c1b82ef955a19f3d'),
('mahmuda_private', 'finance_passports', 'r', NULL, 'b46499fb19573e7ff97c3604952680f2'),
('mahmuda_private', 'finance_payments', 'r', NULL, '6ed3bfa41211132a9cd6e4e4f3425352'),
('mahmuda_private', 'finance_policy_versions', 'r', NULL, '85ae55d85670faaea45e5f64fdf1551c'),
('mahmuda_private', 'finance_requests', 'r', NULL, 'ab7388a68fa2748b0dbec21be3141fe0'),
('mahmuda_private', 'finance_service_refunds', 'r', NULL, 'b078d08a983f6c3df7e501041221fb6f'),
('mahmuda_private', 'finance_services', 'r', NULL, '1ac798b8e485d27dbd0fd3b3ea0a039a'),
('mahmuda_private', 'finance_settings', 'r', NULL, '11c8f1479f8e58af2335aeb54e2be8e8'),
('mahmuda_private', 'ksa_assignee_payments', 'r', NULL, '54449edbfe230a9af70d107bb6ebdcb1'),
('mahmuda_private', 'ksa_assignee_payments_id_seq', 'S', NULL, 'dd1d0c0aa84273b6b967d16c2f5c4e16'),
('mahmuda_private', 'ksa_assignee_rates', 'r', NULL, '5a4b0496549b59260f46e642be3c9dfc'),
('mahmuda_private', 'ksa_assignee_rates_id_seq', 'S', NULL, 'bdd941248e0c233c71dbdefe1dd78f9b'),
('mahmuda_private', 'lead_call_logs', 'r', NULL, '5458c7a24b4c8974c86ff2eb116be4b5'),
('mahmuda_private', 'lead_call_logs_id_seq', 'S', NULL, '9b6b64699a37754946d02fb140f2dea3'),
('mahmuda_private', 'lead_details', 'r', NULL, '0d64adaace98cb9c9b5fb864c0eea6ff'),
('mahmuda_private', 'master_ai_audit', 'r', NULL, '988fcfa1e8024ce7dc6f37f1f2f56a6f'),
('mahmuda_private', 'media_uploads', 'r', NULL, 'aa33baecfe737fed90bf0e6cf8a9e485'),
('mahmuda_private', 'memberships', 'r', NULL, '60f0f5b2089d637ee87bb5802da623f4'),
('mahmuda_private', 'message_reactions', 'r', NULL, '141e6ebe70c604bb6c0de5c780577bff'),
('mahmuda_private', 'messages', 'r', NULL, 'f28bf0ccf8d20968856069b50f62ebbd'),
('mahmuda_private', 'notices', 'r', NULL, '67afcee71c7eadeb73514753524398c1'),
('mahmuda_private', 'notices_id_seq', 'S', NULL, 'dafd944f3fcd073a27480c90b66203b4'),
('mahmuda_private', 'operation_ledger', 'r', NULL, '85f72b21241b86e0c62dd6b1b41104ab'),
('mahmuda_private', 'operations_config', 'r', NULL, 'd77dda6a6c9e66012dce28cc2a48cca9'),
('mahmuda_private', 'operations_details', 'r', NULL, '8193a06430e876b4eaccdc1924e1fbd2'),
('mahmuda_private', 'operations_files', 'r', NULL, '3f65d8d4f1996dc66f0d0e84b3adb431'),
('mahmuda_private', 'operations_log', 'r', NULL, '7a5f6e91743b120177f1ec3cf8ecbeaf'),
('mahmuda_private', 'passport_documents', 'r', NULL, '31ec78b28c918e79eb4b9d961c66955e'),
('mahmuda_private', 'passport_documents_id_seq', 'S', NULL, '1ef16ca619fd49c797b072eb8688b63a'),
('mahmuda_private', 'passport_number', 'S', NULL, 'a9a00ccd45875330f2027c09ed0ca27c'),
('mahmuda_private', 'passport_profile_requests', 'r', NULL, '14a0e5ff9bc63c253e4d4b66faad7c8c'),
('mahmuda_private', 'passport_return_list', 'r', NULL, '283391b95631174292b392a55b00cb5d'),
('mahmuda_private', 'passport_return_list_id_seq', 'S', NULL, '2cb9e2da0c03970483c69cf84dd2ef42'),
('mahmuda_private', 'passport_work_details', 'r', NULL, '846f109f6b27386b5536adea622ff24e'),
('mahmuda_private', 'processing_offices', 'r', NULL, '42470fe0ae283d2d6bfa5f3c43c5bd44'),
('mahmuda_private', 'processing_offices_id_seq', 'S', NULL, '0496aed17eda499b11a66d505cd8c5c4'),
('mahmuda_private', 'receipt_number', 'S', NULL, 'a9a00ccd45875330f2027c09ed0ca27c'),
('mahmuda_private', 'staff_group_messages', 'r', NULL, '0ef9ad058d25d4875c21d9a7726f6f72'),
('mahmuda_private', 'staff_group_messages_sequence_id_seq', 'S', NULL, 'bb4f5ddc295cb9887b0d570e0bc2cee4'),
('mahmuda_private', 'staff_group_reactions', 'r', NULL, 'd3f9ccd27d83cd6e38c479c8c8192b27'),
('mahmuda_private', 'staff_group_reads', 'r', NULL, '546dde0a9b4cc649f81688fd8dd6d353'),
('mahmuda_private', 'staff_notifications', 'r', NULL, '8dfed55b705e1ad5916108b5cf6dc65c'),
('mahmuda_private', 'takamol_categories', 'r', NULL, '23d37aa5f28d4b6119f9df6c5211e448'),
('mahmuda_private', 'takamol_categories_id_seq', 'S', NULL, 'bcd35525a5366068def9a3552b8309df'),
('mahmuda_private', 'webhook_events', 'r', NULL, '72b33d8481f854468c790d958ca7f48c'),
('mahmuda_private', 'website_intake_requests', 'r', NULL, 'ec667aa4eee68699ef875a594be375fa'),
('mahmuda_private', 'whatsapp_call_actions', 'r', NULL, '55042cacf48304bf3c1629f7643b4d55'),
('mahmuda_private', 'whatsapp_call_config', 'r', NULL, '35b535eb22df2a1ecbe6349fa14e39bc'),
('mahmuda_private', 'whatsapp_call_events', 'r', NULL, 'e4ee86d96fd26761b8460543cac4166b'),
('mahmuda_private', 'whatsapp_call_sessions', 'r', NULL, 'affa02e4a83eb8bc2ad387a156fd65fc'),
('mahmuda_private', 'work_category_requests', 'r', NULL, '867efc9f6e08daaf1512747dcc390837');
CREATE TEMP VIEW business_actual AS
WITH catalog AS (
WITH scope AS (
 SELECT c.*, ns.nspname AS schema_name, am.amname AS access_method
 FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
 LEFT JOIN pg_am am ON am.oid=c.relam
 WHERE ns.nspname IN ('mahmuda', 'mahmuda_private')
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
  LOCK TABLE "mahmuda"."activity_logs", "mahmuda"."daily_settlements", "mahmuda"."leads", "mahmuda"."money_receipts", "mahmuda"."office_expenses", "mahmuda"."passport_costs", "mahmuda"."passport_list", "mahmuda"."rider_tasks", "mahmuda"."staff_commissions", "mahmuda"."staff_list", "mahmuda"."staff_transactions", "mahmuda"."work_categories", "mahmuda_private"."access_audit", "mahmuda_private"."after_ksa_list", "mahmuda_private"."ai_jobs", "mahmuda_private"."ai_knowledge", "mahmuda_private"."ai_settings", "mahmuda_private"."ai_voice_artifacts", "mahmuda_private"."ai_voice_settings", "mahmuda_private"."assignment_cursor", "mahmuda_private"."channel_accounts", "mahmuda_private"."chat_requests", "mahmuda_private"."conversations", "mahmuda_private"."customer_work", "mahmuda_private"."debt_account", "mahmuda_private"."debt_repayments", "mahmuda_private"."delivery_ledger", "mahmuda_private"."deposit_money", "mahmuda_private"."due_payment_ledger", "mahmuda_private"."finance_adjustments", "mahmuda_private"."finance_bookings", "mahmuda_private"."finance_costs", "mahmuda_private"."finance_documents", "mahmuda_private"."finance_events", "mahmuda_private"."finance_office_closures", "mahmuda_private"."finance_office_costs", "mahmuda_private"."finance_office_remittances", "mahmuda_private"."finance_passports", "mahmuda_private"."finance_payments", "mahmuda_private"."finance_policy_versions", "mahmuda_private"."finance_requests", "mahmuda_private"."finance_service_refunds", "mahmuda_private"."finance_services", "mahmuda_private"."finance_settings", "mahmuda_private"."ksa_assignee_payments", "mahmuda_private"."ksa_assignee_rates", "mahmuda_private"."lead_call_logs", "mahmuda_private"."lead_details", "mahmuda_private"."master_ai_audit", "mahmuda_private"."media_uploads", "mahmuda_private"."memberships", "mahmuda_private"."message_reactions", "mahmuda_private"."messages", "mahmuda_private"."notices", "mahmuda_private"."operation_ledger", "mahmuda_private"."operations_config", "mahmuda_private"."operations_details", "mahmuda_private"."operations_files", "mahmuda_private"."operations_log", "mahmuda_private"."passport_documents", "mahmuda_private"."passport_profile_requests", "mahmuda_private"."passport_return_list", "mahmuda_private"."passport_work_details", "mahmuda_private"."processing_offices", "mahmuda_private"."staff_group_messages", "mahmuda_private"."staff_group_reactions", "mahmuda_private"."staff_group_reads", "mahmuda_private"."staff_notifications", "mahmuda_private"."takamol_categories", "mahmuda_private"."webhook_events", "mahmuda_private"."website_intake_requests", "mahmuda_private"."whatsapp_call_actions", "mahmuda_private"."whatsapp_call_config", "mahmuda_private"."whatsapp_call_events", "mahmuda_private"."whatsapp_call_sessions", "mahmuda_private"."work_category_requests" IN ACCESS EXCLUSIVE MODE NOWAIT;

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
  DROP TABLE "mahmuda"."activity_logs", "mahmuda"."daily_settlements", "mahmuda"."leads", "mahmuda"."money_receipts", "mahmuda"."office_expenses", "mahmuda"."passport_costs", "mahmuda"."passport_list", "mahmuda"."rider_tasks", "mahmuda"."staff_commissions", "mahmuda"."staff_list", "mahmuda"."staff_transactions", "mahmuda"."work_categories", "mahmuda_private"."access_audit", "mahmuda_private"."after_ksa_list", "mahmuda_private"."ai_jobs", "mahmuda_private"."ai_knowledge", "mahmuda_private"."ai_settings", "mahmuda_private"."ai_voice_artifacts", "mahmuda_private"."ai_voice_settings", "mahmuda_private"."assignment_cursor", "mahmuda_private"."channel_accounts", "mahmuda_private"."chat_requests", "mahmuda_private"."conversations", "mahmuda_private"."customer_work", "mahmuda_private"."debt_account", "mahmuda_private"."debt_repayments", "mahmuda_private"."delivery_ledger", "mahmuda_private"."deposit_money", "mahmuda_private"."due_payment_ledger", "mahmuda_private"."finance_adjustments", "mahmuda_private"."finance_bookings", "mahmuda_private"."finance_costs", "mahmuda_private"."finance_documents", "mahmuda_private"."finance_events", "mahmuda_private"."finance_office_closures", "mahmuda_private"."finance_office_costs", "mahmuda_private"."finance_office_remittances", "mahmuda_private"."finance_passports", "mahmuda_private"."finance_payments", "mahmuda_private"."finance_policy_versions", "mahmuda_private"."finance_requests", "mahmuda_private"."finance_service_refunds", "mahmuda_private"."finance_services", "mahmuda_private"."finance_settings", "mahmuda_private"."ksa_assignee_payments", "mahmuda_private"."ksa_assignee_rates", "mahmuda_private"."lead_call_logs", "mahmuda_private"."lead_details", "mahmuda_private"."master_ai_audit", "mahmuda_private"."media_uploads", "mahmuda_private"."memberships", "mahmuda_private"."message_reactions", "mahmuda_private"."messages", "mahmuda_private"."notices", "mahmuda_private"."operation_ledger", "mahmuda_private"."operations_config", "mahmuda_private"."operations_details", "mahmuda_private"."operations_files", "mahmuda_private"."operations_log", "mahmuda_private"."passport_documents", "mahmuda_private"."passport_profile_requests", "mahmuda_private"."passport_return_list", "mahmuda_private"."passport_work_details", "mahmuda_private"."processing_offices", "mahmuda_private"."staff_group_messages", "mahmuda_private"."staff_group_reactions", "mahmuda_private"."staff_group_reads", "mahmuda_private"."staff_notifications", "mahmuda_private"."takamol_categories", "mahmuda_private"."webhook_events", "mahmuda_private"."website_intake_requests", "mahmuda_private"."whatsapp_call_actions", "mahmuda_private"."whatsapp_call_config", "mahmuda_private"."whatsapp_call_events", "mahmuda_private"."whatsapp_call_sessions", "mahmuda_private"."work_category_requests" RESTRICT;
  DROP SEQUENCE "mahmuda"."work_categories_id_seq", "mahmuda_private"."passport_number", "mahmuda_private"."receipt_number" RESTRICT;

  SELECT NOT EXISTS (SELECT FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
    WHERE a.sig IS DISTINCT FROM e.prior OR (a.kind IS NOT NULL AND a.kind<>e.kind)) INTO at_baseline;
  IF NOT at_baseline THEN RAISE EXCEPTION 'Reversal failed structural baseline check'; END IF;
END $reverse$;
DROP VIEW pg_temp.business_actual;
ROLLBACK;

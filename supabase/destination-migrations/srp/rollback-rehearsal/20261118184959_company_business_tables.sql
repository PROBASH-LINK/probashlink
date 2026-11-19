-- PROTECTED REVERSAL REHEARSAL for srp. Ends in ROLLBACK. See TABLE-PROJECTION-RECOVERY.md.
-- Generated from a reviewed, metadata-only paired catalog export by project_tables.py.
-- Browser project srp / ubeopzisaiymwguqchvm. The transaction aborts on a wrong project or unknown baseline.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '3s';
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM lead_inbox.installation
     WHERE singleton AND agency='srp' AND project_ref='ubeopzisaiymwguqchvm')
  THEN RAISE EXCEPTION 'Destination project binding mismatch: srp'; END IF;
END $guard$;
CREATE TEMP TABLE business_expected(ns text,obj text,kind text,prior text,desired text,
   PRIMARY KEY(ns,obj)) ON COMMIT DROP;
INSERT INTO pg_temp.business_expected VALUES
('srp', 'activity_logs', 'r', 'a68b348cca8afa8675b2b1286c12912c', 'a68b348cca8afa8675b2b1286c12912c'),
('srp', 'activity_logs_id_seq', 'S', 'c70ac6b8cdccd5dfd6f4317d1482f775', 'c70ac6b8cdccd5dfd6f4317d1482f775'),
('srp', 'daily_settlements', 'r', '7658d050b48042e499151b566c2913c8', '7658d050b48042e499151b566c2913c8'),
('srp', 'daily_settlements_id_seq', 'S', '4a99ffe62b20b9e1e989bd8fa7b7222b', '4a99ffe62b20b9e1e989bd8fa7b7222b'),
('srp', 'leads', 'r', 'ba5a20b19d8c7f655aec0b1792c8d9ae', 'ba5a20b19d8c7f655aec0b1792c8d9ae'),
('srp', 'leads_id_seq', 'S', '031ad62e85368db156fa10eab4dacca7', '031ad62e85368db156fa10eab4dacca7'),
('srp', 'money_receipts', 'r', '3c31e741360946556b12348ad6df50ed', '3c31e741360946556b12348ad6df50ed'),
('srp', 'money_receipts_id_seq', 'S', 'f1f099e17380040c0e7f961c65df0c7c', 'f1f099e17380040c0e7f961c65df0c7c'),
('srp', 'office_expenses', 'r', '49d638743c3cb4d91806ead15c6b038c', '49d638743c3cb4d91806ead15c6b038c'),
('srp', 'office_expenses_id_seq', 'S', 'b43d63cbbd4819bc019833c9a15eff4c', 'b43d63cbbd4819bc019833c9a15eff4c'),
('srp', 'passport_costs', 'r', 'b298fc2ba6e77303e212b2544c2288b7', 'b298fc2ba6e77303e212b2544c2288b7'),
('srp', 'passport_costs_id_seq', 'S', '3055e54b69a32d329b4039125bc2b12c', '3055e54b69a32d329b4039125bc2b12c'),
('srp', 'passport_list', 'r', '7fdb2a39bb2c0a651262bc7f9070f3aa', 'cd1194c9220f27f77381ececbf32c8db'),
('srp', 'passport_list_id_seq', 'S', '44bd28596fc8f198297fd91c5b9df4fc', '44bd28596fc8f198297fd91c5b9df4fc'),
('srp', 'rider_tasks', 'r', 'deba6d8009a24870396255d0a4e9b29e', 'deba6d8009a24870396255d0a4e9b29e'),
('srp', 'rider_tasks_id_seq', 'S', '186797e127e1c73d8cf7fb09567040da', '186797e127e1c73d8cf7fb09567040da'),
('srp', 'staff_commissions', 'r', '9507d8115c5653a53710711e7538e16a', '9507d8115c5653a53710711e7538e16a'),
('srp', 'staff_commissions_id_seq', 'S', '1ed483e0310d84942513fc0f521a6cc6', '1ed483e0310d84942513fc0f521a6cc6'),
('srp', 'staff_list', 'r', '50275f5495b36d6672cb604fb5a4e7d2', '50275f5495b36d6672cb604fb5a4e7d2'),
('srp', 'staff_list_id_seq', 'S', 'f784ede0e70c0cd5ac0f0f0d638dfd2b', 'f784ede0e70c0cd5ac0f0f0d638dfd2b'),
('srp', 'staff_transactions', 'r', '393c43a097d97d12c3d2f9becb2ef48f', '393c43a097d97d12c3d2f9becb2ef48f'),
('srp', 'staff_transactions_id_seq', 'S', '51d0285b329ffbc8910a7b3cda5abdd6', '51d0285b329ffbc8910a7b3cda5abdd6'),
('srp', 'work_categories', 'r', '499a30715d012c44e528f78860d86f9f', '499a30715d012c44e528f78860d86f9f'),
('srp', 'work_categories_id_seq', 'S', 'a9a00ccd45875330f2027c09ed0ca27c', 'a9a00ccd45875330f2027c09ed0ca27c'),
('srp_private', 'access_audit', 'r', 'd404332a8b613759e239730970de2563', 'd404332a8b613759e239730970de2563'),
('srp_private', 'access_audit_id_seq', 'S', 'b82b4b20a3f251bdd8556a91d35de8e6', 'b82b4b20a3f251bdd8556a91d35de8e6'),
('srp_private', 'after_ksa_list', 'r', 'b55694528edc3faf0cde53a47ee3512d', 'b55694528edc3faf0cde53a47ee3512d'),
('srp_private', 'after_ksa_list_id_seq', 'S', '6d16ac597499db623418c4cf392f00d7', '6d16ac597499db623418c4cf392f00d7'),
('srp_private', 'ai_jobs', 'r', '9f2188d8183ae3f29887e834d0c57b37', '9f2188d8183ae3f29887e834d0c57b37'),
('srp_private', 'ai_knowledge', 'r', '5898cc44efe3c0d43a6430f508378edc', '5898cc44efe3c0d43a6430f508378edc'),
('srp_private', 'ai_settings', 'r', 'b2dd4b189ac8eaf6327db61710780bab', 'b2dd4b189ac8eaf6327db61710780bab'),
('srp_private', 'ai_voice_artifacts', 'r', '3ffbb5d77bf0115064922e9da49290c9', '3ffbb5d77bf0115064922e9da49290c9'),
('srp_private', 'ai_voice_settings', 'r', '91a396bace1bbc8d38bc6d113f511c2c', '91a396bace1bbc8d38bc6d113f511c2c'),
('srp_private', 'assignment_cursor', 'r', '4e0432e3e90074d15428fac95fe3fbac', '4e0432e3e90074d15428fac95fe3fbac'),
('srp_private', 'channel_accounts', 'r', '1d3b43256bbb6bb89a44a3e8119a746b', '1d3b43256bbb6bb89a44a3e8119a746b'),
('srp_private', 'chat_requests', 'r', 'f9c1b9a771116a5287fc76be8cdc2971', 'f9c1b9a771116a5287fc76be8cdc2971'),
('srp_private', 'conversations', 'r', '06d1305914d96550523f26399680c9e9', '06d1305914d96550523f26399680c9e9'),
('srp_private', 'customer_work', 'r', 'fc9909cf330c62b67dd6bfd3e80d77a0', 'fc9909cf330c62b67dd6bfd3e80d77a0'),
('srp_private', 'debt_account', 'r', '18261793fc8148fca9ced485804b45d5', '18261793fc8148fca9ced485804b45d5'),
('srp_private', 'debt_repayments', 'r', '838da2969721bcc2679684533f0576d8', '838da2969721bcc2679684533f0576d8'),
('srp_private', 'delivery_ledger', 'r', '93776979bbb063ab4d37f4e38ecb3473', '69355d5414f011ed67731d767a3b3739'),
('srp_private', 'deposit_money', 'r', 'c1559551b9e0799cb0bdcd659a2377af', 'c1559551b9e0799cb0bdcd659a2377af'),
('srp_private', 'deposit_money_id_seq', 'S', '5c37dd591ea0ad872893c4c43101c29f', '5c37dd591ea0ad872893c4c43101c29f'),
('srp_private', 'due_payment_ledger', 'r', '8f64041739013dd5ff3e3071ca90cba1', '8f64041739013dd5ff3e3071ca90cba1'),
('srp_private', 'due_payment_ledger_id_seq', 'S', '4f3a63313fc642514b314b4bf5858392', '4f3a63313fc642514b314b4bf5858392'),
('srp_private', 'ksa_assignee_payments', 'r', '1a1f60dd9d212e06e4fdde1bb148ef9e', '1a1f60dd9d212e06e4fdde1bb148ef9e'),
('srp_private', 'ksa_assignee_payments_id_seq', 'S', 'b4980dc91156b3f5830a6bea46a019be', 'b4980dc91156b3f5830a6bea46a019be'),
('srp_private', 'ksa_assignee_rates', 'r', '016c2ec3b78a58f5900d0b7a7d0b19ef', '016c2ec3b78a58f5900d0b7a7d0b19ef'),
('srp_private', 'ksa_assignee_rates_id_seq', 'S', '9da5450344584fbfea08533027ef60fb', '9da5450344584fbfea08533027ef60fb'),
('srp_private', 'lead_call_logs', 'r', '42ef4e100dfb08d8d9a74c2b50bac721', '42ef4e100dfb08d8d9a74c2b50bac721'),
('srp_private', 'lead_call_logs_id_seq', 'S', 'd523039ee0a43f38215850017f35ab38', 'd523039ee0a43f38215850017f35ab38'),
('srp_private', 'lead_details', 'r', 'a648f879394a03c8b15b4edd7abaa154', 'a648f879394a03c8b15b4edd7abaa154'),
('srp_private', 'master_ai_audit', 'r', '14119c8ed57741785eb07d8676c849a2', '14119c8ed57741785eb07d8676c849a2'),
('srp_private', 'media_uploads', 'r', 'bfe3308ca01ba7be7aa635f089a05e62', 'bfe3308ca01ba7be7aa635f089a05e62'),
('srp_private', 'memberships', 'r', '09ce56fcb99317308e3a6f187a915d1c', '09ce56fcb99317308e3a6f187a915d1c'),
('srp_private', 'message_reactions', 'r', '195888212a454ccf9e4eea805b9fbf8b', '195888212a454ccf9e4eea805b9fbf8b'),
('srp_private', 'messages', 'r', '0e75445b7b6eb43ac6db52a7f41c605c', '0e75445b7b6eb43ac6db52a7f41c605c'),
('srp_private', 'notices', 'r', '06c7d4ce9a727331d0ffacdbd6662e7d', '06c7d4ce9a727331d0ffacdbd6662e7d'),
('srp_private', 'notices_id_seq', 'S', '2f8924997d1500a97ea8fd3f50678db8', '2f8924997d1500a97ea8fd3f50678db8'),
('srp_private', 'operation_ledger', 'r', '4ad274613a53c8346195b95bca94431f', '4ad274613a53c8346195b95bca94431f'),
('srp_private', 'operations_config', 'r', '9627c3c420ac070ac6503e5234fb0d6d', '9627c3c420ac070ac6503e5234fb0d6d'),
('srp_private', 'operations_details', 'r', 'c5e278e88798ea2e780c7e3b62b60fd8', 'c5e278e88798ea2e780c7e3b62b60fd8'),
('srp_private', 'operations_files', 'r', 'affa118ca0cfa2cf17fe1d52e89e41d9', 'affa118ca0cfa2cf17fe1d52e89e41d9'),
('srp_private', 'operations_log', 'r', '0f650ff3578546cc8332782efa2bd99c', '0f650ff3578546cc8332782efa2bd99c'),
('srp_private', 'passport_documents', 'r', '3b327998593f1d12995bb85b4c65fe31', '3b327998593f1d12995bb85b4c65fe31'),
('srp_private', 'passport_documents_id_seq', 'S', 'f3240dece69ac0be54b0899ee8c13967', 'f3240dece69ac0be54b0899ee8c13967'),
('srp_private', 'passport_number', 'S', '073f306d8d49cde7c08faeaaf4b7f5c4', '073f306d8d49cde7c08faeaaf4b7f5c4'),
('srp_private', 'passport_return_list', 'r', '23e58c76c6babd7f8b1b4a93b20807f7', '23e58c76c6babd7f8b1b4a93b20807f7'),
('srp_private', 'passport_return_list_id_seq', 'S', '0280c898c2c008f62ec46a97b3bb58d8', '0280c898c2c008f62ec46a97b3bb58d8'),
('srp_private', 'passport_work_details', 'r', 'c22368d6f52773724193155fc804928c', 'c22368d6f52773724193155fc804928c'),
('srp_private', 'processing_offices', 'r', '95cfc5b81968f2052026f5e5552ae49c', '95cfc5b81968f2052026f5e5552ae49c'),
('srp_private', 'processing_offices_id_seq', 'S', '7d9887c1fc1cc5d695e2e1835e90f841', '7d9887c1fc1cc5d695e2e1835e90f841'),
('srp_private', 'receipt_number', 'S', '7b0db0a8e274ee3b38823f657524e97e', '7b0db0a8e274ee3b38823f657524e97e'),
('srp_private', 'staff_group_messages', 'r', '9c88fa9dae0c208bd0c839d77af2a2fc', '9c88fa9dae0c208bd0c839d77af2a2fc'),
('srp_private', 'staff_group_messages_sequence_id_seq', 'S', '8444b92cfdbcd1ec1e4badef3a1b3ef3', '8444b92cfdbcd1ec1e4badef3a1b3ef3'),
('srp_private', 'staff_group_reactions', 'r', '41afdf2cb3563aa5015c51e7bcb0f7e3', '41afdf2cb3563aa5015c51e7bcb0f7e3'),
('srp_private', 'staff_group_reads', 'r', '187db3135f9bb13d9eca24b9c43aeea9', '187db3135f9bb13d9eca24b9c43aeea9'),
('srp_private', 'staff_notifications', 'r', '58e7c9941ddab83db70563e66937b6e6', '58e7c9941ddab83db70563e66937b6e6'),
('srp_private', 'takamol_categories', 'r', '68b258bb46cc4c17cb8f7a305fb65af5', '68b258bb46cc4c17cb8f7a305fb65af5'),
('srp_private', 'takamol_categories_id_seq', 'S', 'c6cc74d6726c9dd94a15d340797b9169', 'c6cc74d6726c9dd94a15d340797b9169'),
('srp_private', 'webhook_events', 'r', 'c1c8e804d33a6b0614f086d76f117d0b', 'c1c8e804d33a6b0614f086d76f117d0b');
CREATE TEMP VIEW business_actual AS
WITH catalog AS (
WITH scope AS (
 SELECT c.*, ns.nspname AS schema_name, am.amname AS access_method
 FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
 LEFT JOIN pg_am am ON am.oid=c.relam
 WHERE ns.nspname IN ('srp', 'srp_private')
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
  LOCK TABLE srp.passport_list, srp_private.delivery_ledger IN ACCESS EXCLUSIVE MODE NOWAIT;

  SELECT string_agg(e.ns||'.'||e.obj, ', ' ORDER BY e.ns,e.obj) INTO mismatched
  FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
  WHERE a.sig IS DISTINCT FROM e.desired OR a.kind IS DISTINCT FROM e.kind;
  IF mismatched IS NOT NULL THEN RAISE EXCEPTION 'Reversal held on catalog drift: %',mismatched; END IF;

  IF EXISTS (SELECT FROM srp.passport_list WHERE "medical_center" IS NOT NULL OR "blood_group" IS NOT NULL OR "height" IS NOT NULL OR "weight" IS NOT NULL OR "bmi" IS NOT NULL OR "marital_status" IS NOT NULL)
  THEN RAISE EXCEPTION 'Reversal held: a new SRP attribute has a saved value'; END IF;
  DROP INDEX srp_private.hourly_delivery_message_idx RESTRICT;
  ALTER TABLE srp.passport_list DROP COLUMN "medical_center" RESTRICT, DROP COLUMN "blood_group" RESTRICT, DROP COLUMN "height" RESTRICT, DROP COLUMN "weight" RESTRICT, DROP COLUMN "bmi" RESTRICT, DROP COLUMN "marital_status" RESTRICT;

  SELECT NOT EXISTS (SELECT FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
    WHERE a.sig IS DISTINCT FROM e.prior OR (a.kind IS NOT NULL AND a.kind<>e.kind)) INTO at_baseline;
  IF NOT at_baseline THEN RAISE EXCEPTION 'Reversal failed structural baseline check'; END IF;
END $reverse$;
DROP VIEW pg_temp.business_actual;
ROLLBACK;

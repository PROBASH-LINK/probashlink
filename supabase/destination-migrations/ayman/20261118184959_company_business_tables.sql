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
DO $projection$
DECLARE before_matches boolean; after_matches boolean; mismatched text; grant_row record;
BEGIN
  SELECT bool_and(a.sig IS NOT DISTINCT FROM e.prior AND (a.kind=e.kind OR a.kind IS NULL)),
         bool_and(a.sig IS NOT DISTINCT FROM e.desired AND a.kind=e.kind)
    INTO before_matches,after_matches FROM pg_temp.business_expected e
    LEFT JOIN pg_temp.business_actual a USING(ns,obj);
  IF NOT COALESCE(after_matches,false) THEN
    IF NOT COALESCE(before_matches,false) THEN
      SELECT string_agg(e.ns||'.'||e.obj, ', ' ORDER BY e.ns,e.obj) INTO mismatched
      FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
      WHERE a.sig IS DISTINCT FROM e.prior OR (a.kind IS NOT NULL AND a.kind<>e.kind);
      RAISE EXCEPTION 'Catalog drift; preserved target. Baseline mismatch on %',mismatched;
    END IF;
CREATE SCHEMA IF NOT EXISTS "ayman";
CREATE SCHEMA IF NOT EXISTS "ayman_private";
CREATE SEQUENCE "ayman"."work_categories_id_seq" AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE;
CREATE SEQUENCE "ayman_private"."passport_number" AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE;
CREATE SEQUENCE "ayman_private"."receipt_number" AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE;
CREATE TABLE "ayman"."activity_logs" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "ayman"."activity_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "username" text NOT NULL,
  "role" text,
  "action_type" text NOT NULL,
  "module" text NOT NULL,
  "details" text,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "ayman"."activity_logs" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman"."daily_settlements" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "ayman"."daily_settlements_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "settlement_date" date NOT NULL,
  "admin" text NOT NULL,
  "status" text DEFAULT 'Pending'::text,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "ayman"."daily_settlements" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman"."leads" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "ayman"."leads_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "name" text,
  "mobile" text,
  "city" text,
  "assigned_to" text,
  "status" text DEFAULT 'New'::text,
  "source" text,
  "is_sms_sent" boolean DEFAULT false,
  "sms_count" integer DEFAULT 0,
  "admin" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "trade" text,
  "next_followup_date" text,
  "target_country" text DEFAULT 'Saudi Arabia'::text
);
ALTER TABLE "ayman"."leads" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman"."money_receipts" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "ayman"."money_receipts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "voucher_no" text NOT NULL,
  "date" date NOT NULL,
  "passport_id" bigint,
  "passport_name" text,
  "passport_no" text,
  "method" text,
  "purpose" text,
  "gross_amount" numeric DEFAULT 0,
  "charge_amount" numeric DEFAULT 0,
  "amount" numeric DEFAULT 0,
  "transaction_id" text,
  "note" text,
  "attachment_url" text,
  "admin" text,
  "status" text DEFAULT 'Pending'::text,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "ayman"."money_receipts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman"."office_expenses" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "ayman"."office_expenses_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "expense_date" date NOT NULL,
  "amount" numeric NOT NULL,
  "note" text,
  "admin" text NOT NULL,
  "added_by" text,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "ayman"."office_expenses" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman"."passport_costs" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "ayman"."passport_costs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "passport_id" bigint,
  "work_visa_cost" numeric DEFAULT 0,
  "visa_processing_cost" numeric DEFAULT 0,
  "ticket_cost" numeric DEFAULT 0,
  "staff_commission" numeric DEFAULT 0,
  "job_arrangement_cost" numeric DEFAULT 0,
  "kafeel_refund" numeric DEFAULT 0,
  "total_cost" numeric DEFAULT 0,
  "gross_profit" numeric DEFAULT 0,
  "admin" text,
  "updated_by" text,
  "is_locked" boolean DEFAULT false,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "ayman"."passport_costs" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman"."passport_list" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "ayman"."passport_list_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "name" text NOT NULL,
  "passport_no" text NOT NULL,
  "staff" text,
  "amount" numeric DEFAULT 0,
  "paid" numeric DEFAULT 0,
  "due" numeric DEFAULT 0,
  "status" text DEFAULT 'Pending'::text,
  "admin" text,
  "is_pp_received" boolean DEFAULT false,
  "is_in_visa_excel" boolean DEFAULT false,
  "visa_issued_date" timestamp with time zone,
  "medical_status" text,
  "medical_date" timestamp with time zone,
  "takamol_ticket_status" text,
  "takamol_status" text,
  "police_status" text,
  "visa_status" text,
  "bmet_training_status" text,
  "bmet_status" text,
  "ticket_status" text,
  "tasheer_status" text,
  "fit_card_status" text,
  "mofa_status" text,
  "flight_date" timestamp with time zone,
  "mobile" text,
  "ksa_status_note" text,
  "ksa_status" text DEFAULT 'In Room'::text,
  "in_room_date" timestamp with time zone,
  "in_work_date" timestamp with time zone,
  "iqama_no" text,
  "is_delivered" boolean DEFAULT false,
  "is_important" boolean DEFAULT false,
  "processing_office" text DEFAULT 'AYMAN TOURS & TRAVELS'::text,
  "category" text,
  "referred_by" bigint,
  "referral_discount_applied" boolean DEFAULT false,
  "is_free_medical" boolean DEFAULT false,
  "passport_scan" text,
  "person_photo" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "date" text DEFAULT CURRENT_DATE,
  "whatsapp_no" text,
  "medical_fee" text DEFAULT '0'::text,
  "unique_id" text,
  "wallet_balance" numeric DEFAULT 0,
  "age" integer,
  "target_country" text DEFAULT 'Saudi Arabia'::text,
  "medical_center" text,
  "blood_group" text,
  "height" text,
  "weight" text,
  "bmi" text,
  "marital_status" text
);
ALTER TABLE "ayman"."passport_list" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman"."rider_tasks" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "ayman"."rider_tasks_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "staff_name" text NOT NULL,
  "task_type" text NOT NULL,
  "description" text NOT NULL,
  "amount" numeric DEFAULT 500,
  "status" text DEFAULT 'Pending'::text,
  "payment_method" text,
  "admin" text,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "ayman"."rider_tasks" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman"."staff_commissions" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "ayman"."staff_commissions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "staff_name" text NOT NULL,
  "passport_id" bigint,
  "amount" numeric DEFAULT 0,
  "status" text DEFAULT 'LOCKED'::text,
  "is_paid_to_staff" boolean DEFAULT false,
  "admin" text,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "ayman"."staff_commissions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman"."staff_list" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "ayman"."staff_list_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "name" text NOT NULL,
  "username" text NOT NULL,
  "phone" text,
  "role" text DEFAULT 'Staff'::text,
  "created_at" timestamp with time zone DEFAULT now(),
  "password" text,
  "admin" text DEFAULT 'ALL'::text,
  "department" text,
  "on_ad" boolean DEFAULT true,
  "last_active_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "ayman"."staff_list" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman"."staff_transactions" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "ayman"."staff_transactions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "staff_name" text NOT NULL,
  "type" text NOT NULL,
  "amount" numeric DEFAULT 0,
  "note" text,
  "admin" text,
  "date" timestamp with time zone DEFAULT now(),
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "ayman"."staff_transactions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman"."work_categories" (
  "id" bigint DEFAULT nextval('ayman.work_categories_id_seq'::regclass) NOT NULL,
  "admin" text DEFAULT 'AYMAN TOURS & TRAVELS'::text NOT NULL,
  "trade" text NOT NULL,
  "rate" text NOT NULL,
  "type" text DEFAULT 'Normal'::text,
  "created_at" timestamp with time zone DEFAULT now(),
  "destination" text DEFAULT 'Saudi Arabia'::text
);
ALTER TABLE "ayman"."work_categories" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."access_audit" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."access_audit_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "actor_id" uuid NOT NULL,
  "subject_id" uuid NOT NULL,
  "action" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."access_audit" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."after_ksa_list" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."after_ksa_list_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "passport_id" bigint,
  "name" text,
  "passport_no" text,
  "staff_name" text,
  "visa_id" text,
  "sponsor_no" text,
  "border_no" text,
  "iqama_no" text,
  "work_update" text,
  "work_by" text,
  "money_back" text,
  "doc_url" text,
  "issue_by" text,
  "money_back_by" text,
  "country" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."after_ksa_list" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."ai_jobs" (
  "id" uuid DEFAULT extensions.gen_random_uuid() NOT NULL,
  "message_id" uuid NOT NULL,
  "conversation_id" uuid NOT NULL,
  "state" text DEFAULT 'queued'::text NOT NULL,
  "available_at" timestamp with time zone DEFAULT now() NOT NULL,
  "claimed_at" timestamp with time zone,
  "claim_token" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL
);
ALTER TABLE "ayman_private"."ai_jobs" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."ai_knowledge" (
  "id" uuid DEFAULT extensions.gen_random_uuid() NOT NULL,
  "kind" text NOT NULL,
  "title" text NOT NULL,
  "content" jsonb NOT NULL,
  "audience" text DEFAULT 'internal'::text NOT NULL,
  "approval_status" text DEFAULT 'draft'::text NOT NULL,
  "approved_by" uuid,
  "approved_at" timestamp with time zone,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."ai_knowledge" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."ai_settings" (
  "key" text NOT NULL,
  "value" jsonb NOT NULL,
  "updated_by" uuid,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."ai_settings" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."ai_voice_artifacts" (
  "job_id" uuid NOT NULL,
  "incoming_id" uuid NOT NULL,
  "stage" text DEFAULT 'input'::text NOT NULL,
  "transcript" text,
  "reply" text,
  "storage_path" text,
  "provider_media_id" text,
  "outgoing_id" uuid,
  "audio_sha256" text,
  "audio_bytes" integer,
  "duration_seconds" numeric,
  "error_code" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."ai_voice_artifacts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."ai_voice_settings" (
  "singleton" boolean DEFAULT true NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "activated_at" timestamp with time zone
);
ALTER TABLE "ayman_private"."ai_voice_settings" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."assignment_cursor" (
  "singleton" boolean DEFAULT true NOT NULL,
  "last_staff_id" bigint
);
ALTER TABLE "ayman_private"."assignment_cursor" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."channel_accounts" (
  "channel" text NOT NULL,
  "account_id" text,
  "display_number" text,
  "enabled" boolean DEFAULT false NOT NULL,
  "verified_at" timestamp with time zone
);
ALTER TABLE "ayman_private"."channel_accounts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."chat_requests" (
  "request_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "action" text NOT NULL,
  "input" jsonb NOT NULL,
  "result" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."chat_requests" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."comment_jobs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "account_id" text NOT NULL,
  "comment_id" text NOT NULL,
  "post_id" text NOT NULL,
  "peer" text NOT NULL,
  "content" text NOT NULL,
  "event_time" timestamp with time zone NOT NULL,
  "state" text DEFAULT 'queued'::text NOT NULL,
  "lease" uuid,
  "locked_until" timestamp with time zone,
  "reply" text,
  "provider_id" text,
  "error_code" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."comment_jobs" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."conversations" (
  "id" uuid DEFAULT extensions.gen_random_uuid() NOT NULL,
  "channel" text NOT NULL,
  "account_id" text NOT NULL,
  "phone_number" text NOT NULL,
  "contact_name" text,
  "contact_type" text,
  "is_ai_active" boolean DEFAULT false NOT NULL,
  "last_message" text,
  "last_message_at" timestamp with time zone,
  "unread_count" integer DEFAULT 0 NOT NULL,
  "assigned_staff" text,
  "assigned_at" timestamp with time zone,
  "assignment_source" text,
  "assignment_issue" text,
  "lead_id" bigint,
  "last_customer_message_at" timestamp with time zone,
  "last_customer_account_id" text,
  "qualification_started_at" timestamp with time zone,
  "prospect_archived_at" timestamp with time zone,
  "staff_reply_pause_until" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "read_through" timestamp with time zone
);
ALTER TABLE "ayman_private"."conversations" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."customer_work" (
  "conversation_id" uuid NOT NULL,
  "stage" text DEFAULT 'New'::text NOT NULL,
  "followup_at" timestamp with time zone,
  "tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "version" integer DEFAULT 0 NOT NULL
);
ALTER TABLE "ayman_private"."customer_work" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."debt_account" (
  "id" boolean DEFAULT true NOT NULL,
  "opening" numeric NOT NULL,
  "opened_on" date NOT NULL,
  "verified_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."debt_account" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."debt_repayments" (
  "id" uuid NOT NULL,
  "amount" numeric NOT NULL,
  "paid_on" date NOT NULL,
  "source" text NOT NULL,
  "note" text DEFAULT ''::text NOT NULL,
  "actor_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."debt_repayments" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."delivery_ledger" (
  "request_id" uuid NOT NULL,
  "actor_id" uuid,
  "conversation_id" uuid NOT NULL,
  "message_id" uuid,
  "operation" text NOT NULL,
  "payload_hash" text NOT NULL,
  "state" text DEFAULT 'pending'::text NOT NULL,
  "provider_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."delivery_ledger" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."deposit_money" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."deposit_money_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "passport_id" bigint,
  "name" text,
  "passport_no" text,
  "staff" text,
  "processing_office" text,
  "amount" numeric,
  "account_no" text,
  "bank_name" text,
  "country" text,
  "date" date,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."deposit_money" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."due_payment_ledger" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."due_payment_ledger_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "date" date,
  "subject" text,
  "send_by" text,
  "received_by" text,
  "amount" numeric,
  "note" text,
  "party" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."due_payment_ledger" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_adjustments" (
  "id" uuid NOT NULL,
  "target_type" text NOT NULL,
  "target_id" text NOT NULL,
  "passport_id" bigint,
  "service_id" uuid,
  "prior_amount" numeric(14,2) NOT NULL,
  "corrected_amount" numeric(14,2) NOT NULL,
  "delta" numeric(14,2) NOT NULL,
  "reason" text NOT NULL,
  "proof" text NOT NULL,
  "actor" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."finance_adjustments" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_bookings" (
  "id" uuid NOT NULL,
  "service_id" uuid NOT NULL,
  "slot" integer NOT NULL,
  "proof" text NOT NULL,
  "booked_at" timestamp with time zone NOT NULL,
  "actor" uuid
);
ALTER TABLE "ayman_private"."finance_bookings" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_costs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_key" text NOT NULL,
  "passport_id" bigint,
  "service_id" uuid,
  "expense_date" date DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Dhaka'::text))::date NOT NULL,
  "campaign" text,
  "amount" numeric(14,2) NOT NULL,
  "category" text NOT NULL,
  "note" text NOT NULL,
  "proof" text NOT NULL,
  "covered_elsewhere" boolean DEFAULT false NOT NULL,
  "actor" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."finance_costs" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_documents" (
  "id" uuid NOT NULL,
  "service_id" uuid NOT NULL,
  "actor" uuid NOT NULL,
  "kind" text DEFAULT 'payment_slip'::text NOT NULL,
  "path" text NOT NULL,
  "mime" text NOT NULL,
  "size" bigint NOT NULL,
  "sha256" text NOT NULL,
  "ready" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."finance_documents" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_events" (
  "event_key" text NOT NULL,
  "passport_id" bigint NOT NULL,
  "service_id" uuid,
  "kind" text NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "milestone" text,
  "amount" numeric(14,2) NOT NULL,
  "actor" uuid,
  "proof" text,
  "due_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."finance_events" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_office_closures" (
  "id" uuid NOT NULL,
  "passport_id" bigint NOT NULL,
  "cost_revision" bigint NOT NULL,
  "proof" text NOT NULL,
  "actor" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."finance_office_closures" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_office_costs" (
  "id" uuid NOT NULL,
  "passport_id" bigint,
  "amount" numeric(14,2) NOT NULL,
  "category" text NOT NULL,
  "note" text NOT NULL,
  "proof" text NOT NULL,
  "expense_date" date NOT NULL,
  "actor" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."finance_office_costs" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_office_remittances" (
  "id" uuid NOT NULL,
  "passport_id" bigint NOT NULL,
  "milestone" text NOT NULL,
  "amount" numeric(14,2) NOT NULL,
  "proof" text NOT NULL,
  "paid_at" timestamp with time zone NOT NULL,
  "state" text DEFAULT 'submitted'::text NOT NULL,
  "submitted_by" uuid NOT NULL,
  "submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "reviewed_by" uuid,
  "confirmed_at" timestamp with time zone,
  "review_proof" text
);
ALTER TABLE "ayman_private"."finance_office_remittances" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_passports" (
  "passport_id" bigint NOT NULL,
  "policy_version" text NOT NULL,
  "staff_id" bigint NOT NULL,
  "staff_label" text NOT NULL,
  "entered_by" uuid NOT NULL,
  "revision" bigint DEFAULT 1 NOT NULL,
  "base_amount" numeric(14,2) DEFAULT 350000 NOT NULL,
  "opening_base_paid" numeric(14,2) DEFAULT 0 NOT NULL,
  "adopted" boolean DEFAULT false NOT NULL,
  "adoption_proof" text,
  "medical_booked_at" timestamp with time zone,
  "stamped_at" timestamp with time zone,
  "delivered_at" timestamp with time zone,
  "cancelled_at" timestamp with time zone,
  "cancellation_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "policy_id" uuid DEFAULT '20261022-0000-4000-8000-000000000001'::uuid NOT NULL,
  "terms" jsonb DEFAULT '{"baseAmount": 350000, "medicalFee": 20000, "manpowerFee": 7373, "medicalCost": 9000, "takamulCost": 11475, "trainingFee": 25000, "officeBudget": 30000, "trainingCost": 15000, "baseThreshold": 99000, "commissionDays": 15, "baseStaffAmount": 2500, "officeAllowance": 2000, "commissionAmount": 20000, "takamulNormalFee": 13000, "takamulPremiumFee": 25000, "medicalStaffAmount": 3000, "deliveryStaffAmount": 2500}'::jsonb NOT NULL,
  "office_cost_revision" bigint DEFAULT 0 NOT NULL
);
ALTER TABLE "ayman_private"."finance_passports" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_payments" (
  "service_id" uuid NOT NULL,
  "invoice_id" text NOT NULL,
  "transaction_id" text NOT NULL,
  "payment_method" text NOT NULL,
  "amount" numeric(14,2) NOT NULL,
  "fee_minor" bigint NOT NULL,
  "charged_minor" bigint NOT NULL,
  "verified_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."finance_payments" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_policy_versions" (
  "id" uuid NOT NULL,
  "version" text NOT NULL,
  "terms" jsonb NOT NULL,
  "effective_at" timestamp with time zone NOT NULL,
  "reason" text NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."finance_policy_versions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_requests" (
  "request_id" uuid NOT NULL,
  "actor" uuid NOT NULL,
  "action" text NOT NULL,
  "payload" jsonb NOT NULL,
  "result" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."finance_requests" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_service_refunds" (
  "id" uuid NOT NULL,
  "passport_id" bigint NOT NULL,
  "service_id" uuid NOT NULL,
  "amount" numeric(14,2) NOT NULL,
  "state" text DEFAULT 'approved'::text NOT NULL,
  "reason" text NOT NULL,
  "approved_by" uuid NOT NULL,
  "approved_at" timestamp with time zone DEFAULT now() NOT NULL,
  "confirmed_by" uuid,
  "confirmed_at" timestamp with time zone,
  "proof" text,
  "paid_at" timestamp with time zone,
  "recipient" text,
  "purpose" text,
  "review_reason" text
);
ALTER TABLE "ayman_private"."finance_service_refunds" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_services" (
  "id" uuid NOT NULL,
  "passport_id" bigint NOT NULL,
  "service" text NOT NULL,
  "cycle" integer NOT NULL,
  "amount" numeric(14,2) NOT NULL,
  "job" text,
  "created_by" uuid NOT NULL,
  "revision" bigint DEFAULT 1 NOT NULL,
  "payment_state" text DEFAULT 'awaiting_payment'::text NOT NULL,
  "work_state" text DEFAULT 'waiting'::text NOT NULL,
  "bookings_used" integer DEFAULT 0 NOT NULL,
  "max_bookings" integer NOT NULL,
  "manual_reference" text,
  "manual_document" text,
  "manual_actor" uuid,
  "manual_review_proof" text,
  "checkout_nonce" uuid,
  "checkout_request_id" uuid,
  "payment_url" text,
  "invoice_id" text,
  "paid_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "policy_id" uuid NOT NULL
);
ALTER TABLE "ayman_private"."finance_services" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."finance_settings" (
  "singleton" boolean DEFAULT true NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "policy_version" text DEFAULT '2026-10-21-v1'::text NOT NULL,
  "activated_at" timestamp with time zone
);
ALTER TABLE "ayman_private"."finance_settings" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."ksa_assignee_payments" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."ksa_assignee_payments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "assignee_name" text,
  "amount" numeric,
  "payment_method" text,
  "date" date,
  "note" text,
  "country" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."ksa_assignee_payments" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."ksa_assignee_rates" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."ksa_assignee_rates_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "assignee_name" text,
  "work_amount" numeric,
  "kafala_amount" numeric,
  "country" text,
  "updated_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."ksa_assignee_rates" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."lead_call_logs" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."lead_call_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "lead_id" bigint NOT NULL,
  "staff_username" text NOT NULL,
  "actor_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "duration_seconds" integer DEFAULT 0 NOT NULL,
  "call_status" text NOT NULL,
  "note" text,
  "next_followup_date" date,
  "country" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "visit_date" date
);
ALTER TABLE "ayman_private"."lead_call_logs" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."lead_details" (
  "lead_id" bigint NOT NULL,
  "visit_date" date,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."lead_details" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."master_ai_audit" (
  "request_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "operation" text NOT NULL,
  "input" jsonb NOT NULL,
  "result" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."master_ai_audit" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."media_uploads" (
  "media_id" text NOT NULL,
  "actor_id" uuid NOT NULL,
  "conversation_id" uuid NOT NULL,
  "mime_type" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "storage_path" text
);
ALTER TABLE "ayman_private"."media_uploads" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."memberships" (
  "auth_user_id" uuid NOT NULL,
  "staff_id" bigint,
  "access_role" text NOT NULL,
  "active" boolean DEFAULT false NOT NULL,
  "verified_at" timestamp with time zone,
  "verified_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."memberships" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."message_reactions" (
  "message_id" uuid NOT NULL,
  "actor_key" text NOT NULL,
  "emoji" text NOT NULL,
  "visibility" text NOT NULL,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."message_reactions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."messages" (
  "id" uuid DEFAULT extensions.gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL,
  "sender_type" text NOT NULL,
  "sender_name" text,
  "message_type" text DEFAULT 'text'::text NOT NULL,
  "content" text,
  "media_url" text,
  "media" jsonb,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "meta_message_id" text,
  "delivery_error_code" text,
  "provider_status_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."messages" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."notices" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."notices_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "title" text,
  "message" text,
  "created_by" text,
  "is_active" boolean,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."notices" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."operation_ledger" (
  "actor_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "operation" text NOT NULL,
  "target_id" bigint NOT NULL,
  "request_data" jsonb NOT NULL,
  "result" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."operation_ledger" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."operations_config" (
  "key" text NOT NULL,
  "value" jsonb NOT NULL
);
ALTER TABLE "ayman_private"."operations_config" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."operations_details" (
  "passport_id" bigint NOT NULL,
  "value" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "version" bigint DEFAULT 0 NOT NULL
);
ALTER TABLE "ayman_private"."operations_details" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."operations_files" (
  "id" uuid NOT NULL,
  "actor" uuid NOT NULL,
  "passport_id" bigint,
  "purpose" text NOT NULL,
  "path" text NOT NULL,
  "mime" text NOT NULL,
  "size" bigint NOT NULL,
  "ready" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."operations_files" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."operations_log" (
  "actor" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "action" text NOT NULL,
  "input" jsonb NOT NULL,
  "result" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."operations_log" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."passport_documents" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."passport_documents_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "passport_id" bigint NOT NULL,
  "document_type" text NOT NULL,
  "storage_path" text NOT NULL,
  "uploaded_by" uuid NOT NULL,
  "content_type" text,
  "size_bytes" bigint,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."passport_documents" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."passport_profile_requests" (
  "request_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "passport_id" bigint NOT NULL,
  "input" jsonb NOT NULL,
  "before_value" jsonb NOT NULL,
  "result" jsonb,
  "state" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."passport_profile_requests" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."passport_return_list" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."passport_return_list_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "passport_id" bigint,
  "name" text,
  "passport_no" text,
  "staff_name" text,
  "mofa_status" text,
  "mofa_fee" text,
  "return_by" text,
  "return_person_name" text,
  "return_person_phone" text,
  "return_person_relation" text,
  "remarks" text,
  "return_date" text,
  "status" text,
  "country" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."passport_return_list" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."passport_work_details" (
  "passport_id" bigint NOT NULL,
  "medical_progress" text,
  "takamol_progress" text,
  "bmet_progress" text,
  "takamol_fee" numeric,
  "takamol_type" text,
  "manpower_fee" numeric,
  "manpower_type" text,
  "is_hidden_medical" boolean DEFAULT false NOT NULL,
  "is_hidden_takamol" boolean DEFAULT false NOT NULL,
  "is_hidden_bmet" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."passport_work_details" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."processing_offices" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."processing_offices_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "serial_no" integer,
  "name" text,
  "license_no" text,
  "contact_person" text,
  "contact_phone" text,
  "processing_fee" numeric,
  "embassy_day" text,
  "country" text,
  "status" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."processing_offices" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."staff_group_messages" (
  "id" uuid DEFAULT extensions.gen_random_uuid() NOT NULL,
  "sequence_id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."staff_group_messages_sequence_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "sender_user_id" uuid NOT NULL,
  "sender_name" text NOT NULL,
  "body" text NOT NULL,
  "request_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."staff_group_messages" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."staff_group_reactions" (
  "message_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "emoji" text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."staff_group_reactions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."staff_group_reads" (
  "user_id" uuid NOT NULL,
  "last_sequence_id" bigint DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."staff_group_reads" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."staff_notifications" (
  "id" uuid DEFAULT extensions.gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "conversation_id" uuid NOT NULL,
  "kind" text NOT NULL,
  "read_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."staff_notifications" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."takamol_categories" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ayman_private"."takamol_categories_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "name" text,
  "normal_cost" numeric,
  "contact_cost" numeric,
  "status" text,
  "is_non_takamol" boolean,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."takamol_categories" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."webhook_events" (
  "channel" text NOT NULL,
  "account_id" text NOT NULL,
  "event_key" text NOT NULL,
  "received_at" timestamp with time zone DEFAULT now() NOT NULL,
  "processed_at" timestamp with time zone
);
ALTER TABLE "ayman_private"."webhook_events" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."website_intake_requests" (
  "request_id" uuid NOT NULL,
  "payload_hash" text NOT NULL,
  "conversation_id" uuid NOT NULL,
  "message_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."website_intake_requests" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."whatsapp_call_actions" (
  "request_id" uuid NOT NULL,
  "call_id" uuid,
  "conversation_id" uuid,
  "actor_user" uuid NOT NULL,
  "actor_session" uuid NOT NULL,
  "device" uuid NOT NULL,
  "action" text NOT NULL,
  "fingerprint" text NOT NULL,
  "state" text DEFAULT 'pending'::text NOT NULL,
  "result" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."whatsapp_call_actions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."whatsapp_call_config" (
  "phone_id" text NOT NULL,
  "waba_id" text NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "routing_mode" text DEFAULT 'ai'::text NOT NULL
);
ALTER TABLE "ayman_private"."whatsapp_call_config" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."whatsapp_call_events" (
  "event_key" text NOT NULL,
  "call_id" uuid,
  "event_kind" text NOT NULL,
  "pending_payload" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."whatsapp_call_events" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."whatsapp_call_sessions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "phone_id" text NOT NULL,
  "provider_id" text,
  "conversation_id" uuid,
  "peer" text NOT NULL,
  "direction" text NOT NULL,
  "state" text NOT NULL,
  "claim_user" uuid,
  "claim_session" uuid,
  "claim_device" uuid,
  "remote_sdp" text,
  "local_sdp_hash" text,
  "error_code" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "provider_time" timestamp with time zone,
  "started_at" timestamp with time zone,
  "ended_at" timestamp with time zone,
  "duration" integer,
  "ai_bridge_lease" uuid,
  "ai_bridge_until" timestamp with time zone
);
ALTER TABLE "ayman_private"."whatsapp_call_sessions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ayman_private"."work_category_requests" (
  "request_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "action" text NOT NULL,
  "input" jsonb NOT NULL,
  "before_value" jsonb,
  "result" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ayman_private"."work_category_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ayman"."activity_logs" ADD CONSTRAINT "activity_logs_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman"."daily_settlements" ADD CONSTRAINT "daily_settlements_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman"."leads" ADD CONSTRAINT "leads_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman"."money_receipts" ADD CONSTRAINT "money_receipts_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman"."money_receipts" ADD CONSTRAINT "money_receipts_voucher_no_key" UNIQUE (voucher_no);
ALTER TABLE "ayman"."office_expenses" ADD CONSTRAINT "office_expenses_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman"."passport_costs" ADD CONSTRAINT "passport_costs_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman"."passport_list" ADD CONSTRAINT "passport_list_passport_no_key" UNIQUE (passport_no);
ALTER TABLE "ayman"."passport_list" ADD CONSTRAINT "passport_list_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman"."rider_tasks" ADD CONSTRAINT "rider_tasks_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman"."staff_commissions" ADD CONSTRAINT "staff_commissions_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman"."staff_list" ADD CONSTRAINT "staff_list_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman"."staff_list" ADD CONSTRAINT "staff_list_username_key" UNIQUE (username);
ALTER TABLE "ayman"."staff_transactions" ADD CONSTRAINT "staff_transactions_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman"."work_categories" ADD CONSTRAINT "work_categories_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."access_audit" ADD CONSTRAINT "access_audit_action_check" CHECK ((action = ANY (ARRAY['invite'::text, 'activate'::text, 'deactivate'::text, 'role_change'::text])));
ALTER TABLE "ayman_private"."access_audit" ADD CONSTRAINT "access_audit_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."after_ksa_list" ADD CONSTRAINT "after_ksa_list_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."ai_jobs" ADD CONSTRAINT "ai_jobs_message_id_key" UNIQUE (message_id);
ALTER TABLE "ayman_private"."ai_jobs" ADD CONSTRAINT "ai_jobs_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."ai_jobs" ADD CONSTRAINT "ai_jobs_state_check" CHECK ((state = ANY (ARRAY['queued'::text, 'claimed'::text, 'completed'::text, 'cancelled'::text, 'failed'::text])));
ALTER TABLE "ayman_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_approval_status_check" CHECK ((approval_status = ANY (ARRAY['draft'::text, 'approved'::text, 'retired'::text])));
ALTER TABLE "ayman_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_audience_check" CHECK ((audience = ANY (ARRAY['internal'::text, 'customer'::text])));
ALTER TABLE "ayman_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_check" CHECK (((approval_status <> 'approved'::text) OR ((approved_by IS NOT NULL) AND (approved_at IS NOT NULL))));
ALTER TABLE "ayman_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_kind_check" CHECK ((kind = ANY (ARRAY['company'::text, 'faq'::text, 'job'::text, 'instruction'::text, 'document'::text])));
ALTER TABLE "ayman_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_version_check" CHECK ((version > 0));
ALTER TABLE "ayman_private"."ai_settings" ADD CONSTRAINT "ai_settings_pkey" PRIMARY KEY (key);
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_audio_bytes_check" CHECK (((audio_bytes >= 60) AND (audio_bytes <= 4194304)));
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_audio_sha256_check" CHECK ((audio_sha256 ~ '^[0-9a-f]{64}$'::text));
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_duration_seconds_check" CHECK (((duration_seconds > (0)::numeric) AND (duration_seconds <= (60)::numeric)));
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_error_code_check" CHECK ((error_code ~ '^VOICE_[A-Z_]+$'::text));
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_incoming_id_key" UNIQUE (incoming_id);
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_outgoing_id_key" UNIQUE (outgoing_id);
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_pkey" PRIMARY KEY (job_id);
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_reply_check" CHECK (((char_length(reply) >= 1) AND (char_length(reply) <= 1200)));
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_stage_check" CHECK ((stage = ANY (ARRAY['input'::text, 'transcribing'::text, 'transcribed'::text, 'rendering'::text, 'generated'::text, 'uploading'::text, 'ready'::text, 'prepared'::text, 'review'::text])));
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_transcript_check" CHECK (((char_length(transcript) >= 1) AND (char_length(transcript) <= 6000)));
ALTER TABLE "ayman_private"."ai_voice_settings" ADD CONSTRAINT "ai_voice_settings_pkey" PRIMARY KEY (singleton);
ALTER TABLE "ayman_private"."ai_voice_settings" ADD CONSTRAINT "ai_voice_settings_singleton_check" CHECK (singleton);
ALTER TABLE "ayman_private"."assignment_cursor" ADD CONSTRAINT "assignment_cursor_pkey" PRIMARY KEY (singleton);
ALTER TABLE "ayman_private"."assignment_cursor" ADD CONSTRAINT "assignment_cursor_singleton_check" CHECK (singleton);
ALTER TABLE "ayman_private"."channel_accounts" ADD CONSTRAINT "channel_accounts_channel_check" CHECK ((channel = ANY (ARRAY['whatsapp'::text, 'messenger'::text, 'instagram'::text])));
ALTER TABLE "ayman_private"."channel_accounts" ADD CONSTRAINT "channel_accounts_check" CHECK (((NOT enabled) OR ((account_id IS NOT NULL) AND (verified_at IS NOT NULL))));
ALTER TABLE "ayman_private"."channel_accounts" ADD CONSTRAINT "channel_accounts_pkey" PRIMARY KEY (channel);
ALTER TABLE "ayman_private"."chat_requests" ADD CONSTRAINT "chat_requests_pkey" PRIMARY KEY (request_id);
ALTER TABLE "ayman_private"."comment_jobs" ADD CONSTRAINT "comment_jobs_account_id_comment_id_key" UNIQUE (account_id, comment_id);
ALTER TABLE "ayman_private"."comment_jobs" ADD CONSTRAINT "comment_jobs_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."comment_jobs" ADD CONSTRAINT "comment_jobs_state_check" CHECK ((state = ANY (ARRAY['queued'::text, 'processing'::text, 'sending'::text, 'sent'::text, 'review'::text, 'paused'::text])));
ALTER TABLE "ayman_private"."conversations" ADD CONSTRAINT "conversations_channel_account_id_phone_number_key" UNIQUE (channel, account_id, phone_number);
ALTER TABLE "ayman_private"."conversations" ADD CONSTRAINT "conversations_channel_check" CHECK ((channel = ANY (ARRAY['whatsapp'::text, 'messenger'::text, 'instagram'::text, 'website'::text])));
ALTER TABLE "ayman_private"."conversations" ADD CONSTRAINT "conversations_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."conversations" ADD CONSTRAINT "conversations_unread_count_check" CHECK ((unread_count >= 0));
ALTER TABLE "ayman_private"."customer_work" ADD CONSTRAINT "customer_work_pkey" PRIMARY KEY (conversation_id);
ALTER TABLE "ayman_private"."customer_work" ADD CONSTRAINT "customer_work_stage_check" CHECK ((stage = ANY (ARRAY['New'::text, 'Active'::text, 'Waiting'::text, 'Follow-up'::text, 'Closed'::text])));
ALTER TABLE "ayman_private"."debt_account" ADD CONSTRAINT "debt_account_id_check" CHECK (id);
ALTER TABLE "ayman_private"."debt_account" ADD CONSTRAINT "debt_account_opening_check" CHECK ((opening >= (0)::numeric));
ALTER TABLE "ayman_private"."debt_account" ADD CONSTRAINT "debt_account_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."debt_repayments" ADD CONSTRAINT "debt_repayments_amount_check" CHECK ((amount > (0)::numeric));
ALTER TABLE "ayman_private"."debt_repayments" ADD CONSTRAINT "debt_repayments_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."debt_repayments" ADD CONSTRAINT "debt_repayments_source_check" CHECK ((source = ANY (ARRAY['savings'::text, 'other'::text])));
ALTER TABLE "ayman_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_operation_check" CHECK ((operation = ANY (ARRAY['text'::text, 'media'::text, 'location'::text, 'reaction'::text])));
ALTER TABLE "ayman_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_pkey" PRIMARY KEY (request_id);
ALTER TABLE "ayman_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_state_check" CHECK ((state = ANY (ARRAY['pending'::text, 'sending'::text, 'accepted'::text, 'delivered'::text, 'failed'::text, 'uncertain'::text])));
ALTER TABLE "ayman_private"."deposit_money" ADD CONSTRAINT "deposit_money_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."due_payment_ledger" ADD CONSTRAINT "due_payment_ledger_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."finance_adjustments" ADD CONSTRAINT "finance_adjustments_check" CHECK ((delta = (corrected_amount - prior_amount)));
ALTER TABLE "ayman_private"."finance_adjustments" ADD CONSTRAINT "finance_adjustments_corrected_amount_check" CHECK ((corrected_amount >= (0)::numeric));
ALTER TABLE "ayman_private"."finance_adjustments" ADD CONSTRAINT "finance_adjustments_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."finance_adjustments" ADD CONSTRAINT "finance_adjustments_prior_amount_check" CHECK ((prior_amount >= (0)::numeric));
ALTER TABLE "ayman_private"."finance_adjustments" ADD CONSTRAINT "finance_adjustments_target_type_check" CHECK ((target_type = ANY (ARRAY['cost'::text, 'ledger'::text, 'office_cost'::text])));
ALTER TABLE "ayman_private"."finance_bookings" ADD CONSTRAINT "finance_bookings_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."finance_bookings" ADD CONSTRAINT "finance_bookings_service_id_slot_key" UNIQUE (service_id, slot);
ALTER TABLE "ayman_private"."finance_bookings" ADD CONSTRAINT "finance_bookings_slot_check" CHECK (((slot >= 1) AND (slot <= 3)));
ALTER TABLE "ayman_private"."finance_costs" ADD CONSTRAINT "finance_costs_amount_check" CHECK ((amount >= (0)::numeric));
ALTER TABLE "ayman_private"."finance_costs" ADD CONSTRAINT "finance_costs_check" CHECK (((NOT covered_elsewhere) OR (amount = (0)::numeric)));
ALTER TABLE "ayman_private"."finance_costs" ADD CONSTRAINT "finance_costs_event_key_key" UNIQUE (event_key);
ALTER TABLE "ayman_private"."finance_costs" ADD CONSTRAINT "finance_costs_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."finance_documents" ADD CONSTRAINT "finance_documents_kind_check" CHECK ((kind = 'payment_slip'::text));
ALTER TABLE "ayman_private"."finance_documents" ADD CONSTRAINT "finance_documents_path_key" UNIQUE (path);
ALTER TABLE "ayman_private"."finance_documents" ADD CONSTRAINT "finance_documents_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."finance_documents" ADD CONSTRAINT "finance_documents_size_check" CHECK (((size >= 1) AND (size <= 5242880)));
ALTER TABLE "ayman_private"."finance_events" ADD CONSTRAINT "finance_events_amount_check" CHECK ((amount > (0)::numeric));
ALTER TABLE "ayman_private"."finance_events" ADD CONSTRAINT "finance_events_kind_check" CHECK ((kind = ANY (ARRAY['staff_due'::text, 'staff_paid'::text, 'office_due'::text, 'office_paid'::text, 'service_revenue'::text, 'base_refund'::text, 'customer_collection'::text])));
ALTER TABLE "ayman_private"."finance_events" ADD CONSTRAINT "finance_events_pkey" PRIMARY KEY (event_key);
ALTER TABLE "ayman_private"."finance_office_closures" ADD CONSTRAINT "finance_office_closures_passport_id_cost_revision_key" UNIQUE (passport_id, cost_revision);
ALTER TABLE "ayman_private"."finance_office_closures" ADD CONSTRAINT "finance_office_closures_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."finance_office_costs" ADD CONSTRAINT "finance_office_costs_amount_check" CHECK ((amount > (0)::numeric));
ALTER TABLE "ayman_private"."finance_office_costs" ADD CONSTRAINT "finance_office_costs_category_check" CHECK ((category = ANY (ARRAY['rent'::text, 'food'::text, 'accommodation'::text, 'visa'::text, 'ticket'::text, 'job'::text, 'other'::text])));
ALTER TABLE "ayman_private"."finance_office_costs" ADD CONSTRAINT "finance_office_costs_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."finance_office_remittances" ADD CONSTRAINT "finance_office_remittances_amount_check" CHECK ((amount > (0)::numeric));
ALTER TABLE "ayman_private"."finance_office_remittances" ADD CONSTRAINT "finance_office_remittances_check" CHECK (((state = 'confirmed'::text) = (confirmed_at IS NOT NULL)));
ALTER TABLE "ayman_private"."finance_office_remittances" ADD CONSTRAINT "finance_office_remittances_milestone_check" CHECK ((milestone = ANY (ARRAY['commission'::text, 'reimbursement'::text])));
ALTER TABLE "ayman_private"."finance_office_remittances" ADD CONSTRAINT "finance_office_remittances_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."finance_office_remittances" ADD CONSTRAINT "finance_office_remittances_state_check" CHECK ((state = ANY (ARRAY['submitted'::text, 'confirmed'::text, 'rejected'::text])));
ALTER TABLE "ayman_private"."finance_passports" ADD CONSTRAINT "finance_base_positive" CHECK ((base_amount > (0)::numeric));
ALTER TABLE "ayman_private"."finance_passports" ADD CONSTRAINT "finance_passports_opening_base_paid_check" CHECK ((opening_base_paid >= (0)::numeric));
ALTER TABLE "ayman_private"."finance_passports" ADD CONSTRAINT "finance_passports_pkey" PRIMARY KEY (passport_id);
ALTER TABLE "ayman_private"."finance_passports" ADD CONSTRAINT "finance_snapshot_terms_valid" CHECK ((ayman_private.finance_validate_terms(terms) AND (base_amount = ((terms ->> 'baseAmount'::text))::numeric)));
ALTER TABLE "ayman_private"."finance_payments" ADD CONSTRAINT "finance_payments_check" CHECK (((charged_minor)::numeric >= ((amount * (100)::numeric) + (fee_minor)::numeric)));
ALTER TABLE "ayman_private"."finance_payments" ADD CONSTRAINT "finance_payments_fee_minor_check" CHECK ((fee_minor >= 0));
ALTER TABLE "ayman_private"."finance_payments" ADD CONSTRAINT "finance_payments_invoice_id_key" UNIQUE (invoice_id);
ALTER TABLE "ayman_private"."finance_payments" ADD CONSTRAINT "finance_payments_payment_method_transaction_id_key" UNIQUE (payment_method, transaction_id);
ALTER TABLE "ayman_private"."finance_payments" ADD CONSTRAINT "finance_payments_pkey" PRIMARY KEY (service_id);
ALTER TABLE "ayman_private"."finance_policy_versions" ADD CONSTRAINT "finance_policy_terms_valid" CHECK (ayman_private.finance_validate_terms(terms));
ALTER TABLE "ayman_private"."finance_policy_versions" ADD CONSTRAINT "finance_policy_versions_effective_at_key" UNIQUE (effective_at);
ALTER TABLE "ayman_private"."finance_policy_versions" ADD CONSTRAINT "finance_policy_versions_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."finance_policy_versions" ADD CONSTRAINT "finance_policy_versions_version_check" CHECK ((version ~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$'::text));
ALTER TABLE "ayman_private"."finance_policy_versions" ADD CONSTRAINT "finance_policy_versions_version_key" UNIQUE (version);
ALTER TABLE "ayman_private"."finance_requests" ADD CONSTRAINT "finance_requests_pkey" PRIMARY KEY (request_id);
ALTER TABLE "ayman_private"."finance_service_refunds" ADD CONSTRAINT "finance_service_refunds_amount_check" CHECK ((amount > (0)::numeric));
ALTER TABLE "ayman_private"."finance_service_refunds" ADD CONSTRAINT "finance_service_refunds_check" CHECK (((state = 'confirmed'::text) = (confirmed_at IS NOT NULL)));
ALTER TABLE "ayman_private"."finance_service_refunds" ADD CONSTRAINT "finance_service_refunds_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."finance_service_refunds" ADD CONSTRAINT "finance_service_refunds_state_check" CHECK ((state = ANY (ARRAY['approved'::text, 'confirmed'::text, 'cancelled'::text])));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_mofa_fixed_fee" CHECK (((service <> 'mofa_finger'::text) OR (amount = (5000)::numeric)));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_amount_check" CHECK ((amount > (0)::numeric));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_bookings_used_check" CHECK (((bookings_used >= 0) AND (bookings_used <= 3)));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_check" CHECK (((service = 'training'::text) = (job IS NOT NULL)));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_check1" CHECK ((bookings_used <= max_bookings));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_check2" CHECK (((payment_state = 'paid'::text) = (paid_at IS NOT NULL)));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_cycle_check" CHECK ((cycle > 0));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_job_check" CHECK ((job = ANY (ARRAY['coffee_shop'::text, 'restaurant'::text, 'barista'::text])));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_max_bookings_check" CHECK (((max_bookings >= 0) AND (max_bookings <= 3)));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_passport_id_service_cycle_key" UNIQUE (passport_id, service, cycle);
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_payment_state_check" CHECK ((payment_state = ANY (ARRAY['awaiting_payment'::text, 'manual_submitted'::text, 'manual_rejected'::text, 'checkout_creating'::text, 'checkout_ready'::text, 'payment_pending'::text, 'paid'::text])));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_service_check" CHECK ((service = ANY (ARRAY['medical'::text, 'takamul_normal'::text, 'takamul_premium'::text, 'training'::text, 'manpower'::text, 'mofa_finger'::text])));
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_work_state_check" CHECK ((work_state = ANY (ARRAY['waiting'::text, 'booked'::text, 'completed'::text])));
ALTER TABLE "ayman_private"."finance_settings" ADD CONSTRAINT "finance_settings_pkey" PRIMARY KEY (singleton);
ALTER TABLE "ayman_private"."finance_settings" ADD CONSTRAINT "finance_settings_singleton_check" CHECK (singleton);
ALTER TABLE "ayman_private"."ksa_assignee_payments" ADD CONSTRAINT "ksa_assignee_payments_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."ksa_assignee_rates" ADD CONSTRAINT "ksa_assignee_rates_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_actor_id_request_id_key" UNIQUE (actor_id, request_id);
ALTER TABLE "ayman_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_call_status_check" CHECK ((call_status = ANY (ARRAY['Connected'::text, 'Talked Successfully'::text, 'No Answer'::text, 'Busy'::text, 'Switched Off'::text, 'Wrong Number'::text, 'Interested'::text, 'Will Visit Office'::text, 'Call Later'::text, 'Not Interested'::text])));
ALTER TABLE "ayman_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_duration_seconds_check" CHECK ((duration_seconds >= 0));
ALTER TABLE "ayman_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."lead_details" ADD CONSTRAINT "lead_details_pkey" PRIMARY KEY (lead_id);
ALTER TABLE "ayman_private"."master_ai_audit" ADD CONSTRAINT "master_ai_audit_pkey" PRIMARY KEY (request_id);
ALTER TABLE "ayman_private"."media_uploads" ADD CONSTRAINT "media_uploads_pkey" PRIMARY KEY (media_id);
ALTER TABLE "ayman_private"."memberships" ADD CONSTRAINT "memberships_access_role_check" CHECK ((access_role = ANY (ARRAY['owner'::text, 'admin'::text, 'hr'::text, 'operations'::text, 'staff'::text])));
ALTER TABLE "ayman_private"."memberships" ADD CONSTRAINT "memberships_check" CHECK (((access_role = 'owner'::text) OR (staff_id IS NOT NULL)));
ALTER TABLE "ayman_private"."memberships" ADD CONSTRAINT "memberships_check1" CHECK (((NOT active) OR ((verified_at IS NOT NULL) AND (verified_by IS NOT NULL))));
ALTER TABLE "ayman_private"."memberships" ADD CONSTRAINT "memberships_pkey" PRIMARY KEY (auth_user_id);
ALTER TABLE "ayman_private"."memberships" ADD CONSTRAINT "memberships_staff_id_key" UNIQUE (staff_id);
ALTER TABLE "ayman_private"."message_reactions" ADD CONSTRAINT "message_reactions_emoji_check" CHECK ((char_length(emoji) <= 32));
ALTER TABLE "ayman_private"."message_reactions" ADD CONSTRAINT "message_reactions_pkey" PRIMARY KEY (message_id, actor_key, visibility);
ALTER TABLE "ayman_private"."message_reactions" ADD CONSTRAINT "message_reactions_visibility_check" CHECK ((visibility = ANY (ARRAY['internal'::text, 'external'::text])));
ALTER TABLE "ayman_private"."messages" ADD CONSTRAINT "messages_conversation_id_meta_message_id_key" UNIQUE (conversation_id, meta_message_id);
ALTER TABLE "ayman_private"."messages" ADD CONSTRAINT "messages_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."messages" ADD CONSTRAINT "messages_sender_type_check" CHECK ((sender_type = ANY (ARRAY['customer'::text, 'staff'::text, 'ai'::text, 'system'::text])));
ALTER TABLE "ayman_private"."notices" ADD CONSTRAINT "notices_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."operation_ledger" ADD CONSTRAINT "operation_ledger_operation_check" CHECK ((operation = ANY (ARRAY['lead.update'::text, 'workflow.update'::text])));
ALTER TABLE "ayman_private"."operation_ledger" ADD CONSTRAINT "operation_ledger_pkey" PRIMARY KEY (actor_id, request_id);
ALTER TABLE "ayman_private"."operations_config" ADD CONSTRAINT "operations_config_pkey" PRIMARY KEY (key);
ALTER TABLE "ayman_private"."operations_details" ADD CONSTRAINT "operations_details_pkey" PRIMARY KEY (passport_id);
ALTER TABLE "ayman_private"."operations_files" ADD CONSTRAINT "operations_files_path_key" UNIQUE (path);
ALTER TABLE "ayman_private"."operations_files" ADD CONSTRAINT "operations_files_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."operations_files" ADD CONSTRAINT "operations_files_size_check" CHECK (((size >= 1) AND (size <= 5242880)));
ALTER TABLE "ayman_private"."operations_log" ADD CONSTRAINT "operations_log_pkey" PRIMARY KEY (actor, request_id);
ALTER TABLE "ayman_private"."passport_documents" ADD CONSTRAINT "passport_documents_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."passport_documents" ADD CONSTRAINT "passport_documents_size_bytes_check" CHECK ((size_bytes >= 0));
ALTER TABLE "ayman_private"."passport_profile_requests" ADD CONSTRAINT "passport_profile_requests_check" CHECK (((state = 'saved'::text) = (result IS NOT NULL)));
ALTER TABLE "ayman_private"."passport_profile_requests" ADD CONSTRAINT "passport_profile_requests_pkey" PRIMARY KEY (request_id);
ALTER TABLE "ayman_private"."passport_profile_requests" ADD CONSTRAINT "passport_profile_requests_state_check" CHECK ((state = ANY (ARRAY['applying'::text, 'saved'::text])));
ALTER TABLE "ayman_private"."passport_return_list" ADD CONSTRAINT "passport_return_list_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."passport_work_details" ADD CONSTRAINT "passport_work_details_manpower_fee_check" CHECK ((manpower_fee >= (0)::numeric));
ALTER TABLE "ayman_private"."passport_work_details" ADD CONSTRAINT "passport_work_details_pkey" PRIMARY KEY (passport_id);
ALTER TABLE "ayman_private"."passport_work_details" ADD CONSTRAINT "passport_work_details_takamol_fee_check" CHECK ((takamol_fee >= (0)::numeric));
ALTER TABLE "ayman_private"."processing_offices" ADD CONSTRAINT "processing_offices_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."staff_group_messages" ADD CONSTRAINT "staff_group_messages_body_check" CHECK (((char_length(body) >= 1) AND (char_length(body) <= 8000)));
ALTER TABLE "ayman_private"."staff_group_messages" ADD CONSTRAINT "staff_group_messages_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."staff_group_messages" ADD CONSTRAINT "staff_group_messages_sender_user_id_request_id_key" UNIQUE (sender_user_id, request_id);
ALTER TABLE "ayman_private"."staff_group_messages" ADD CONSTRAINT "staff_group_messages_sequence_id_key" UNIQUE (sequence_id);
ALTER TABLE "ayman_private"."staff_group_reactions" ADD CONSTRAINT "staff_group_reactions_emoji_check" CHECK ((char_length(emoji) <= 32));
ALTER TABLE "ayman_private"."staff_group_reactions" ADD CONSTRAINT "staff_group_reactions_pkey" PRIMARY KEY (message_id, user_id);
ALTER TABLE "ayman_private"."staff_group_reads" ADD CONSTRAINT "staff_group_reads_last_sequence_id_check" CHECK ((last_sequence_id >= 0));
ALTER TABLE "ayman_private"."staff_group_reads" ADD CONSTRAINT "staff_group_reads_pkey" PRIMARY KEY (user_id);
ALTER TABLE "ayman_private"."staff_notifications" ADD CONSTRAINT "staff_notifications_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."staff_notifications" ADD CONSTRAINT "staff_notifications_user_id_conversation_id_kind_key" UNIQUE (user_id, conversation_id, kind);
ALTER TABLE "ayman_private"."takamol_categories" ADD CONSTRAINT "takamol_categories_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."webhook_events" ADD CONSTRAINT "webhook_events_pkey" PRIMARY KEY (channel, account_id, event_key);
ALTER TABLE "ayman_private"."website_intake_requests" ADD CONSTRAINT "website_intake_requests_pkey" PRIMARY KEY (request_id);
ALTER TABLE "ayman_private"."whatsapp_call_actions" ADD CONSTRAINT "whatsapp_call_actions_pkey" PRIMARY KEY (request_id);
ALTER TABLE "ayman_private"."whatsapp_call_actions" ADD CONSTRAINT "whatsapp_call_actions_state_check" CHECK ((state = ANY (ARRAY['pending'::text, 'accepted'::text, 'failed'::text, 'review'::text])));
ALTER TABLE "ayman_private"."whatsapp_call_config" ADD CONSTRAINT "whatsapp_call_config_phone_id_check" CHECK ((phone_id = '1361930717012245'::text));
ALTER TABLE "ayman_private"."whatsapp_call_config" ADD CONSTRAINT "whatsapp_call_config_pkey" PRIMARY KEY (phone_id);
ALTER TABLE "ayman_private"."whatsapp_call_config" ADD CONSTRAINT "whatsapp_call_config_routing_mode_check" CHECK ((routing_mode = 'staff'::text));
ALTER TABLE "ayman_private"."whatsapp_call_config" ADD CONSTRAINT "whatsapp_call_config_waba_id_check" CHECK ((waba_id = '4626203430926993'::text));
ALTER TABLE "ayman_private"."whatsapp_call_events" ADD CONSTRAINT "whatsapp_call_events_pkey" PRIMARY KEY (event_key);
ALTER TABLE "ayman_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_direction_check" CHECK ((direction = ANY (ARRAY['USER_INITIATED'::text, 'BUSINESS_INITIATED'::text])));
ALTER TABLE "ayman_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_peer_check" CHECK ((length(peer) <= 100));
ALTER TABLE "ayman_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_phone_id_check" CHECK ((phone_id = '1361930717012245'::text));
ALTER TABLE "ayman_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_pkey" PRIMARY KEY (id);
ALTER TABLE "ayman_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_provider_id_key" UNIQUE (provider_id);
ALTER TABLE "ayman_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_remote_sdp_check" CHECK (((remote_sdp IS NULL) OR (length(remote_sdp) <= 65536)));
ALTER TABLE "ayman_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_state_check" CHECK ((state = ANY (ARRAY['preparing'::text, 'ringing'::text, 'negotiating'::text, 'connecting'::text, 'accepted'::text, 'ended'::text, 'rejected'::text, 'failed'::text, 'review'::text])));
ALTER TABLE "ayman_private"."work_category_requests" ADD CONSTRAINT "work_category_requests_action_check" CHECK ((action = ANY (ARRAY['create'::text, 'update'::text])));
ALTER TABLE "ayman_private"."work_category_requests" ADD CONSTRAINT "work_category_requests_pkey" PRIMARY KEY (request_id);
ALTER TABLE "ayman"."money_receipts" ADD CONSTRAINT "money_receipts_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id) ON DELETE CASCADE;
ALTER TABLE "ayman"."passport_costs" ADD CONSTRAINT "passport_costs_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id) ON DELETE CASCADE;
ALTER TABLE "ayman"."staff_commissions" ADD CONSTRAINT "staff_commissions_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id) ON DELETE CASCADE;
ALTER TABLE "ayman_private"."after_ksa_list" ADD CONSTRAINT "after_ksa_list_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."ai_jobs" ADD CONSTRAINT "ai_jobs_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES ayman_private.conversations(id);
ALTER TABLE "ayman_private"."ai_jobs" ADD CONSTRAINT "ai_jobs_message_id_fkey" FOREIGN KEY (message_id) REFERENCES ayman_private.messages(id);
ALTER TABLE "ayman_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES ayman_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."ai_settings" ADD CONSTRAINT "ai_settings_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES ayman_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_incoming_id_fkey" FOREIGN KEY (incoming_id) REFERENCES ayman_private.messages(id) ON DELETE CASCADE;
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_job_id_fkey" FOREIGN KEY (job_id) REFERENCES ayman_private.ai_jobs(id) ON DELETE CASCADE;
ALTER TABLE "ayman_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_outgoing_id_fkey" FOREIGN KEY (outgoing_id) REFERENCES ayman_private.messages(id) ON DELETE SET NULL;
ALTER TABLE "ayman_private"."conversations" ADD CONSTRAINT "conversations_lead_id_fkey" FOREIGN KEY (lead_id) REFERENCES ayman.leads(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."customer_work" ADD CONSTRAINT "customer_work_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES ayman_private.conversations(id);
ALTER TABLE "ayman_private"."debt_account" ADD CONSTRAINT "debt_account_verified_by_fkey" FOREIGN KEY (verified_by) REFERENCES ayman_private.memberships(auth_user_id);
ALTER TABLE "ayman_private"."debt_repayments" ADD CONSTRAINT "debt_repayments_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES ayman_private.memberships(auth_user_id);
ALTER TABLE "ayman_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES ayman_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES ayman_private.conversations(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_message_id_fkey" FOREIGN KEY (message_id) REFERENCES ayman_private.messages(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."deposit_money" ADD CONSTRAINT "deposit_money_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."finance_adjustments" ADD CONSTRAINT "finance_adjustments_actor_fkey" FOREIGN KEY (actor) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_adjustments" ADD CONSTRAINT "finance_adjustments_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman_private.finance_passports(passport_id);
ALTER TABLE "ayman_private"."finance_adjustments" ADD CONSTRAINT "finance_adjustments_service_id_fkey" FOREIGN KEY (service_id) REFERENCES ayman_private.finance_services(id);
ALTER TABLE "ayman_private"."finance_bookings" ADD CONSTRAINT "finance_bookings_actor_fkey" FOREIGN KEY (actor) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_bookings" ADD CONSTRAINT "finance_bookings_service_id_fkey" FOREIGN KEY (service_id) REFERENCES ayman_private.finance_services(id);
ALTER TABLE "ayman_private"."finance_costs" ADD CONSTRAINT "finance_costs_actor_fkey" FOREIGN KEY (actor) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_costs" ADD CONSTRAINT "finance_costs_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman_private.finance_passports(passport_id);
ALTER TABLE "ayman_private"."finance_costs" ADD CONSTRAINT "finance_costs_service_id_fkey" FOREIGN KEY (service_id) REFERENCES ayman_private.finance_services(id);
ALTER TABLE "ayman_private"."finance_documents" ADD CONSTRAINT "finance_documents_actor_fkey" FOREIGN KEY (actor) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_documents" ADD CONSTRAINT "finance_documents_service_id_fkey" FOREIGN KEY (service_id) REFERENCES ayman_private.finance_services(id);
ALTER TABLE "ayman_private"."finance_events" ADD CONSTRAINT "finance_events_actor_fkey" FOREIGN KEY (actor) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_events" ADD CONSTRAINT "finance_events_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman_private.finance_passports(passport_id);
ALTER TABLE "ayman_private"."finance_events" ADD CONSTRAINT "finance_events_service_id_fkey" FOREIGN KEY (service_id) REFERENCES ayman_private.finance_services(id);
ALTER TABLE "ayman_private"."finance_office_closures" ADD CONSTRAINT "finance_office_closures_actor_fkey" FOREIGN KEY (actor) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_office_closures" ADD CONSTRAINT "finance_office_closures_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman_private.finance_passports(passport_id);
ALTER TABLE "ayman_private"."finance_office_costs" ADD CONSTRAINT "finance_office_costs_actor_fkey" FOREIGN KEY (actor) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_office_costs" ADD CONSTRAINT "finance_office_costs_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman_private.finance_passports(passport_id);
ALTER TABLE "ayman_private"."finance_office_remittances" ADD CONSTRAINT "finance_office_remittances_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman_private.finance_passports(passport_id);
ALTER TABLE "ayman_private"."finance_office_remittances" ADD CONSTRAINT "finance_office_remittances_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_office_remittances" ADD CONSTRAINT "finance_office_remittances_submitted_by_fkey" FOREIGN KEY (submitted_by) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_passports" ADD CONSTRAINT "finance_passports_entered_by_fkey" FOREIGN KEY (entered_by) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_passports" ADD CONSTRAINT "finance_passports_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
ALTER TABLE "ayman_private"."finance_passports" ADD CONSTRAINT "finance_passports_policy_id_fkey" FOREIGN KEY (policy_id) REFERENCES ayman_private.finance_policy_versions(id);
ALTER TABLE "ayman_private"."finance_passports" ADD CONSTRAINT "finance_passports_staff_id_fkey" FOREIGN KEY (staff_id) REFERENCES ayman.staff_list(id);
ALTER TABLE "ayman_private"."finance_payments" ADD CONSTRAINT "finance_payments_service_id_fkey" FOREIGN KEY (service_id) REFERENCES ayman_private.finance_services(id);
ALTER TABLE "ayman_private"."finance_payments" ADD CONSTRAINT "finance_payments_verified_by_fkey" FOREIGN KEY (verified_by) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_policy_versions" ADD CONSTRAINT "finance_policy_versions_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_requests" ADD CONSTRAINT "finance_requests_actor_fkey" FOREIGN KEY (actor) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_service_refunds" ADD CONSTRAINT "finance_service_refunds_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_service_refunds" ADD CONSTRAINT "finance_service_refunds_confirmed_by_fkey" FOREIGN KEY (confirmed_by) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_service_refunds" ADD CONSTRAINT "finance_service_refunds_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman_private.finance_passports(passport_id);
ALTER TABLE "ayman_private"."finance_service_refunds" ADD CONSTRAINT "finance_service_refunds_service_id_fkey" FOREIGN KEY (service_id) REFERENCES ayman_private.finance_services(id);
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman_private.finance_passports(passport_id);
ALTER TABLE "ayman_private"."finance_services" ADD CONSTRAINT "finance_services_policy_id_fkey" FOREIGN KEY (policy_id) REFERENCES ayman_private.finance_policy_versions(id);
ALTER TABLE "ayman_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES ayman_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_lead_id_fkey" FOREIGN KEY (lead_id) REFERENCES ayman.leads(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."lead_details" ADD CONSTRAINT "lead_details_lead_id_fkey" FOREIGN KEY (lead_id) REFERENCES ayman.leads(id);
ALTER TABLE "ayman_private"."media_uploads" ADD CONSTRAINT "media_uploads_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES ayman_private.memberships(auth_user_id);
ALTER TABLE "ayman_private"."media_uploads" ADD CONSTRAINT "media_uploads_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES ayman_private.conversations(id);
ALTER TABLE "ayman_private"."memberships" ADD CONSTRAINT "memberships_staff_id_fkey" FOREIGN KEY (staff_id) REFERENCES ayman.staff_list(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."message_reactions" ADD CONSTRAINT "message_reactions_message_id_fkey" FOREIGN KEY (message_id) REFERENCES ayman_private.messages(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES ayman_private.conversations(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."operations_details" ADD CONSTRAINT "operations_details_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
ALTER TABLE "ayman_private"."operations_files" ADD CONSTRAINT "operations_files_actor_fkey" FOREIGN KEY (actor) REFERENCES ayman_private.memberships(auth_user_id);
ALTER TABLE "ayman_private"."operations_files" ADD CONSTRAINT "operations_files_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
ALTER TABLE "ayman_private"."passport_documents" ADD CONSTRAINT "passport_documents_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."passport_documents" ADD CONSTRAINT "passport_documents_uploaded_by_fkey" FOREIGN KEY (uploaded_by) REFERENCES ayman_private.memberships(auth_user_id);
ALTER TABLE "ayman_private"."passport_profile_requests" ADD CONSTRAINT "passport_profile_requests_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id);
ALTER TABLE "ayman_private"."passport_return_list" ADD CONSTRAINT "passport_return_list_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."passport_work_details" ADD CONSTRAINT "passport_work_details_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES ayman.passport_list(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."staff_group_messages" ADD CONSTRAINT "staff_group_messages_sender_user_id_fkey" FOREIGN KEY (sender_user_id) REFERENCES ayman_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."staff_group_reactions" ADD CONSTRAINT "staff_group_reactions_message_id_fkey" FOREIGN KEY (message_id) REFERENCES ayman_private.staff_group_messages(id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."staff_group_reactions" ADD CONSTRAINT "staff_group_reactions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES ayman_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."staff_group_reads" ADD CONSTRAINT "staff_group_reads_user_id_fkey" FOREIGN KEY (user_id) REFERENCES ayman_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "ayman_private"."staff_notifications" ADD CONSTRAINT "staff_notifications_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES ayman_private.conversations(id);
ALTER TABLE "ayman_private"."staff_notifications" ADD CONSTRAINT "staff_notifications_user_id_fkey" FOREIGN KEY (user_id) REFERENCES ayman_private.memberships(auth_user_id);
ALTER TABLE "ayman_private"."website_intake_requests" ADD CONSTRAINT "website_intake_requests_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES ayman_private.conversations(id);
ALTER TABLE "ayman_private"."website_intake_requests" ADD CONSTRAINT "website_intake_requests_message_id_fkey" FOREIGN KEY (message_id) REFERENCES ayman_private.messages(id);
ALTER TABLE "ayman_private"."whatsapp_call_actions" ADD CONSTRAINT "ayman_call_action_session_fk" FOREIGN KEY (call_id) REFERENCES ayman_private.whatsapp_call_sessions(id);
ALTER TABLE "ayman_private"."whatsapp_call_sessions" ADD CONSTRAINT "ayman_call_conversation_fk" FOREIGN KEY (conversation_id) REFERENCES ayman_private.conversations(id);
CREATE INDEX customer_chat_lead_mobile ON ayman.leads USING btree (ai_private.customer_chat_phone(mobile));
CREATE UNIQUE INDEX ayman_receipt_transaction_unique ON ayman.money_receipts USING btree (lower(btrim(transaction_id))) WHERE ((NULLIF(btrim(transaction_id), ''::text) IS NOT NULL) AND (status IS DISTINCT FROM 'Rejected'::text));
CREATE UNIQUE INDEX ayman_receipt_voucher_unique ON ayman.money_receipts USING btree (voucher_no);
CREATE UNIQUE INDEX ayman_passport_number_unique ON ayman.passport_list USING btree (upper(btrim(passport_no)), target_country);
CREATE INDEX after_ksa_list_passport_id_idx ON ayman_private.after_ksa_list USING btree (passport_id);
CREATE INDEX ai_jobs_available_at_created_at_idx ON ayman_private.ai_jobs USING btree (available_at, created_at) WHERE (state = 'queued'::text);
CREATE INDEX ayman_comment_pending_idx ON ayman_private.comment_jobs USING btree (state, created_at);
CREATE INDEX conversations_assigned_staff_last_message_at_idx ON ayman_private.conversations USING btree (assigned_staff, last_message_at DESC);
CREATE INDEX conversations_last_message_at_id_idx ON ayman_private.conversations USING btree (last_message_at DESC NULLS LAST, id);
CREATE INDEX conversations_lead_id_idx ON ayman_private.conversations USING btree (lead_id);
CREATE INDEX hourly_delivery_message_idx ON ayman_private.delivery_ledger USING btree (message_id) INCLUDE (actor_id);
CREATE INDEX deposit_money_passport_id_idx ON ayman_private.deposit_money USING btree (passport_id);
CREATE INDEX finance_adjustment_target ON ayman_private.finance_adjustments USING btree (target_type, target_id);
CREATE UNIQUE INDEX finance_booking_evidence_unique ON ayman_private.finance_bookings USING btree (service_id, lower(btrim(proof)));
CREATE INDEX finance_events_passport ON ayman_private.finance_events USING btree (passport_id, kind);
CREATE INDEX lead_call_logs_lead_id_created_at_idx ON ayman_private.lead_call_logs USING btree (lead_id, created_at DESC);
CREATE UNIQUE INDEX memberships_access_role_idx ON ayman_private.memberships USING btree (access_role) WHERE (access_role = 'owner'::text);
CREATE INDEX messages_conversation_id_created_at_id_idx ON ayman_private.messages USING btree (conversation_id, created_at DESC, id);
CREATE INDEX passport_documents_passport_id_idx ON ayman_private.passport_documents USING btree (passport_id);
CREATE INDEX passport_return_list_passport_id_idx ON ayman_private.passport_return_list USING btree (passport_id);
CREATE UNIQUE INDEX whatsapp_call_sessions_claim_user_idx ON ayman_private.whatsapp_call_sessions USING btree (claim_user) WHERE ((claim_user IS NOT NULL) AND (state <> ALL (ARRAY['ended'::text, 'rejected'::text, 'failed'::text])));
CREATE INDEX whatsapp_call_sessions_conversation_id_created_at_idx ON ayman_private.whatsapp_call_sessions USING btree (conversation_id, created_at DESC);
CREATE UNIQUE INDEX whatsapp_call_sessions_phone_id_peer_idx ON ayman_private.whatsapp_call_sessions USING btree (phone_id, peer) WHERE (state <> ALL (ARRAY['ended'::text, 'rejected'::text, 'failed'::text]));

-- Revoke default ACLs only on the newly created relations. Keep owners and namespace ACLs.
FOR grant_row IN
   SELECT c.oid::regclass AS target, c.relkind, a.grantee
   FROM pg_temp.business_expected e JOIN pg_namespace n ON n.nspname=e.ns
   JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.obj
   CROSS JOIN LATERAL aclexplode(c.relacl) a
   WHERE a.grantee <> c.relowner GROUP BY c.oid,c.relkind,a.grantee
LOOP
   EXECUTE format('REVOKE ALL ON %s %s FROM %s',
     CASE WHEN grant_row.relkind='S' THEN 'SEQUENCE' ELSE 'TABLE' END,
     grant_row.target, CASE WHEN grant_row.grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(grant_row.grantee)) END);
END LOOP;
  END IF;
  SELECT string_agg(e.ns||'.'||e.obj, ', ' ORDER BY e.ns,e.obj) INTO mismatched
  FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
  WHERE a.sig IS DISTINCT FROM e.desired OR a.kind IS DISTINCT FROM e.kind;
  IF mismatched IS NOT NULL THEN RAISE EXCEPTION 'Projection postcondition failed on %',mismatched; END IF;

IF EXISTS (
   SELECT FROM pg_temp.business_expected e JOIN pg_namespace n ON n.nspname=e.ns
   JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.obj
   CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE a.grantee<>c.relowner
) THEN RAISE EXCEPTION 'Unexpected non-owner relation grant'; END IF;
END $projection$;
DROP VIEW pg_temp.business_actual;
COMMIT;

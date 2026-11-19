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
CREATE SCHEMA IF NOT EXISTS "thawabet";
CREATE SCHEMA IF NOT EXISTS "thawabet_private";
CREATE SEQUENCE "thawabet"."work_categories_id_seq" AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE;
CREATE SEQUENCE "thawabet_private"."receipt_number" AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE;
CREATE TABLE "thawabet"."activity_logs" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "thawabet"."activity_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "username" text NOT NULL,
  "role" text,
  "action_type" text NOT NULL,
  "module" text NOT NULL,
  "details" text,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "thawabet"."activity_logs" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet"."daily_settlements" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "thawabet"."daily_settlements_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "settlement_date" date NOT NULL,
  "admin" text NOT NULL,
  "status" text DEFAULT 'Pending'::text,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "thawabet"."daily_settlements" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet"."leads" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "thawabet"."leads_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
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
ALTER TABLE "thawabet"."leads" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet"."money_receipts" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "thawabet"."money_receipts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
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
ALTER TABLE "thawabet"."money_receipts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet"."office_expenses" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "thawabet"."office_expenses_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "expense_date" date NOT NULL,
  "amount" numeric NOT NULL,
  "note" text,
  "admin" text NOT NULL,
  "added_by" text,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "thawabet"."office_expenses" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet"."passport_costs" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "thawabet"."passport_costs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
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
ALTER TABLE "thawabet"."passport_costs" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet"."passport_list" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "thawabet"."passport_list_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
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
  "processing_office" text DEFAULT 'THAWABET'::text,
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
ALTER TABLE "thawabet"."passport_list" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet"."rider_tasks" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "thawabet"."rider_tasks_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "staff_name" text NOT NULL,
  "task_type" text NOT NULL,
  "description" text NOT NULL,
  "amount" numeric DEFAULT 500,
  "status" text DEFAULT 'Pending'::text,
  "payment_method" text,
  "admin" text,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "thawabet"."rider_tasks" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet"."staff_commissions" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "thawabet"."staff_commissions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "staff_name" text NOT NULL,
  "passport_id" bigint,
  "amount" numeric DEFAULT 0,
  "status" text DEFAULT 'LOCKED'::text,
  "is_paid_to_staff" boolean DEFAULT false,
  "admin" text,
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "thawabet"."staff_commissions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet"."staff_list" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "thawabet"."staff_list_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "name" text NOT NULL,
  "username" text NOT NULL,
  "phone" text,
  "role" text DEFAULT 'Staff'::text,
  "created_at" timestamp with time zone DEFAULT now(),
  "password" text DEFAULT '123456'::text,
  "admin" text DEFAULT 'ALL'::text,
  "department" text,
  "on_ad" boolean DEFAULT true,
  "last_active_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "thawabet"."staff_list" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet"."staff_transactions" (
  "id" bigint GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME "thawabet"."staff_transactions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "staff_name" text NOT NULL,
  "type" text NOT NULL,
  "amount" numeric DEFAULT 0,
  "note" text,
  "admin" text,
  "date" timestamp with time zone DEFAULT now(),
  "created_at" timestamp with time zone DEFAULT now()
);
ALTER TABLE "thawabet"."staff_transactions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet"."work_categories" (
  "id" bigint DEFAULT nextval('thawabet.work_categories_id_seq'::regclass) NOT NULL,
  "admin" text DEFAULT 'THAWABET'::text NOT NULL,
  "trade" text NOT NULL,
  "rate" text NOT NULL,
  "type" text DEFAULT 'Normal'::text,
  "created_at" timestamp with time zone DEFAULT now(),
  "destination" text DEFAULT 'Saudi Arabia'::text
);
ALTER TABLE "thawabet"."work_categories" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."access_audit" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."access_audit_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "actor_id" uuid NOT NULL,
  "subject_id" uuid NOT NULL,
  "action" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."access_audit" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."after_ksa_list" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."after_ksa_list_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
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
ALTER TABLE "thawabet_private"."after_ksa_list" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."ai_jobs" (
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
ALTER TABLE "thawabet_private"."ai_jobs" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."ai_knowledge" (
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
ALTER TABLE "thawabet_private"."ai_knowledge" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."ai_settings" (
  "key" text NOT NULL,
  "value" jsonb NOT NULL,
  "updated_by" uuid,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."ai_settings" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."ai_voice_artifacts" (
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
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."ai_voice_settings" (
  "singleton" boolean DEFAULT true NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "activated_at" timestamp with time zone
);
ALTER TABLE "thawabet_private"."ai_voice_settings" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."assignment_cursor" (
  "singleton" boolean DEFAULT true NOT NULL,
  "last_staff_id" bigint
);
ALTER TABLE "thawabet_private"."assignment_cursor" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."channel_accounts" (
  "channel" text NOT NULL,
  "account_id" text,
  "display_number" text,
  "enabled" boolean DEFAULT false NOT NULL,
  "verified_at" timestamp with time zone
);
ALTER TABLE "thawabet_private"."channel_accounts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."chat_requests" (
  "request_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "action" text NOT NULL,
  "input" jsonb NOT NULL,
  "result" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."chat_requests" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."conversations" (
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
ALTER TABLE "thawabet_private"."conversations" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."customer_work" (
  "conversation_id" uuid NOT NULL,
  "stage" text DEFAULT 'New'::text NOT NULL,
  "followup_at" timestamp with time zone,
  "tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "version" integer DEFAULT 0 NOT NULL
);
ALTER TABLE "thawabet_private"."customer_work" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."debt_account" (
  "id" boolean DEFAULT true NOT NULL,
  "opening" numeric NOT NULL,
  "opened_on" date NOT NULL,
  "verified_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."debt_account" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."debt_repayments" (
  "id" uuid NOT NULL,
  "amount" numeric NOT NULL,
  "paid_on" date NOT NULL,
  "source" text NOT NULL,
  "note" text DEFAULT ''::text NOT NULL,
  "actor_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."debt_repayments" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."delivery_ledger" (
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
ALTER TABLE "thawabet_private"."delivery_ledger" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."deposit_money" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."deposit_money_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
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
ALTER TABLE "thawabet_private"."deposit_money" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."due_payment_ledger" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."due_payment_ledger_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "date" date,
  "subject" text,
  "send_by" text,
  "received_by" text,
  "amount" numeric,
  "note" text,
  "party" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."due_payment_ledger" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."ksa_assignee_payments" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."ksa_assignee_payments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "assignee_name" text,
  "amount" numeric,
  "payment_method" text,
  "date" date,
  "note" text,
  "country" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."ksa_assignee_payments" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."ksa_assignee_rates" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."ksa_assignee_rates_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "assignee_name" text,
  "work_amount" numeric,
  "kafala_amount" numeric,
  "country" text,
  "updated_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."ksa_assignee_rates" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."lead_call_logs" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."lead_call_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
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
ALTER TABLE "thawabet_private"."lead_call_logs" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."lead_details" (
  "lead_id" bigint NOT NULL,
  "visit_date" date,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."lead_details" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."master_ai_audit" (
  "request_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "operation" text NOT NULL,
  "input" jsonb NOT NULL,
  "result" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."master_ai_audit" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."media_uploads" (
  "media_id" text NOT NULL,
  "actor_id" uuid NOT NULL,
  "conversation_id" uuid NOT NULL,
  "mime_type" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "storage_path" text
);
ALTER TABLE "thawabet_private"."media_uploads" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."memberships" (
  "auth_user_id" uuid NOT NULL,
  "staff_id" bigint,
  "access_role" text NOT NULL,
  "active" boolean DEFAULT false NOT NULL,
  "verified_at" timestamp with time zone,
  "verified_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."memberships" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."message_reactions" (
  "message_id" uuid NOT NULL,
  "actor_key" text NOT NULL,
  "emoji" text NOT NULL,
  "visibility" text NOT NULL,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."message_reactions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."messages" (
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
ALTER TABLE "thawabet_private"."messages" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."notices" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."notices_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "title" text,
  "message" text,
  "created_by" text,
  "is_active" boolean,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."notices" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."operation_ledger" (
  "actor_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "operation" text NOT NULL,
  "target_id" bigint NOT NULL,
  "request_data" jsonb NOT NULL,
  "result" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."operation_ledger" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."passport_documents" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."passport_documents_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "passport_id" bigint NOT NULL,
  "document_type" text NOT NULL,
  "storage_path" text NOT NULL,
  "uploaded_by" uuid NOT NULL,
  "content_type" text,
  "size_bytes" bigint,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."passport_documents" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."passport_return_list" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."passport_return_list_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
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
ALTER TABLE "thawabet_private"."passport_return_list" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."passport_work_details" (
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
ALTER TABLE "thawabet_private"."passport_work_details" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."processing_offices" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."processing_offices_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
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
ALTER TABLE "thawabet_private"."processing_offices" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."receipt_documents" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "actor" uuid NOT NULL,
  "passport_id" bigint NOT NULL,
  "path" text NOT NULL,
  "mime" text NOT NULL,
  "size" bigint NOT NULL,
  "ready" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."receipt_documents" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."receipt_requests" (
  "actor" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "action" text NOT NULL,
  "input" jsonb NOT NULL,
  "result" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."receipt_requests" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."staff_group_messages" (
  "id" uuid DEFAULT extensions.gen_random_uuid() NOT NULL,
  "sequence_id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."staff_group_messages_sequence_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "sender_user_id" uuid NOT NULL,
  "sender_name" text NOT NULL,
  "body" text NOT NULL,
  "request_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."staff_group_messages" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."staff_group_reactions" (
  "message_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "emoji" text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."staff_group_reactions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."staff_group_reads" (
  "user_id" uuid NOT NULL,
  "last_sequence_id" bigint DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."staff_group_reads" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."staff_notifications" (
  "id" uuid DEFAULT extensions.gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "conversation_id" uuid NOT NULL,
  "kind" text NOT NULL,
  "read_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."staff_notifications" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."takamol_categories" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "thawabet_private"."takamol_categories_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "name" text,
  "normal_cost" numeric,
  "contact_cost" numeric,
  "status" text,
  "is_non_takamol" boolean,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."takamol_categories" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."webhook_events" (
  "channel" text NOT NULL,
  "account_id" text NOT NULL,
  "event_key" text NOT NULL,
  "received_at" timestamp with time zone DEFAULT now() NOT NULL,
  "processed_at" timestamp with time zone
);
ALTER TABLE "thawabet_private"."webhook_events" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."whatsapp_call_actions" (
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
ALTER TABLE "thawabet_private"."whatsapp_call_actions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."whatsapp_call_config" (
  "phone_id" text NOT NULL,
  "waba_id" text NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "routing_mode" text DEFAULT 'ai'::text NOT NULL
);
ALTER TABLE "thawabet_private"."whatsapp_call_config" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."whatsapp_call_events" (
  "event_key" text NOT NULL,
  "call_id" uuid,
  "event_kind" text NOT NULL,
  "pending_payload" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "thawabet_private"."whatsapp_call_events" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "thawabet_private"."whatsapp_call_sessions" (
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
ALTER TABLE "thawabet_private"."whatsapp_call_sessions" ENABLE ROW LEVEL SECURITY;
ALTER SEQUENCE "thawabet"."work_categories_id_seq" OWNED BY "thawabet"."work_categories"."id";
ALTER TABLE "thawabet"."activity_logs" ADD CONSTRAINT "activity_logs_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet"."daily_settlements" ADD CONSTRAINT "daily_settlements_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet"."leads" ADD CONSTRAINT "leads_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet"."money_receipts" ADD CONSTRAINT "money_receipts_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet"."money_receipts" ADD CONSTRAINT "money_receipts_voucher_no_key" UNIQUE (voucher_no);
ALTER TABLE "thawabet"."office_expenses" ADD CONSTRAINT "office_expenses_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet"."passport_costs" ADD CONSTRAINT "passport_costs_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet"."passport_list" ADD CONSTRAINT "passport_list_passport_no_key" UNIQUE (passport_no);
ALTER TABLE "thawabet"."passport_list" ADD CONSTRAINT "passport_list_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet"."rider_tasks" ADD CONSTRAINT "rider_tasks_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet"."staff_commissions" ADD CONSTRAINT "staff_commissions_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet"."staff_list" ADD CONSTRAINT "staff_list_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet"."staff_list" ADD CONSTRAINT "staff_list_username_key" UNIQUE (username);
ALTER TABLE "thawabet"."staff_transactions" ADD CONSTRAINT "staff_transactions_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet"."work_categories" ADD CONSTRAINT "work_categories_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."access_audit" ADD CONSTRAINT "access_audit_action_check" CHECK ((action = ANY (ARRAY['invite'::text, 'activate'::text, 'deactivate'::text, 'role_change'::text])));
ALTER TABLE "thawabet_private"."access_audit" ADD CONSTRAINT "access_audit_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."after_ksa_list" ADD CONSTRAINT "after_ksa_list_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."ai_jobs" ADD CONSTRAINT "ai_jobs_message_id_key" UNIQUE (message_id);
ALTER TABLE "thawabet_private"."ai_jobs" ADD CONSTRAINT "ai_jobs_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."ai_jobs" ADD CONSTRAINT "ai_jobs_state_check" CHECK ((state = ANY (ARRAY['queued'::text, 'claimed'::text, 'completed'::text, 'cancelled'::text, 'failed'::text])));
ALTER TABLE "thawabet_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_approval_status_check" CHECK ((approval_status = ANY (ARRAY['draft'::text, 'approved'::text, 'retired'::text])));
ALTER TABLE "thawabet_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_audience_check" CHECK ((audience = ANY (ARRAY['internal'::text, 'customer'::text])));
ALTER TABLE "thawabet_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_check" CHECK (((approval_status <> 'approved'::text) OR ((approved_by IS NOT NULL) AND (approved_at IS NOT NULL))));
ALTER TABLE "thawabet_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_kind_check" CHECK ((kind = ANY (ARRAY['company'::text, 'faq'::text, 'job'::text, 'instruction'::text, 'document'::text])));
ALTER TABLE "thawabet_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_version_check" CHECK ((version > 0));
ALTER TABLE "thawabet_private"."ai_settings" ADD CONSTRAINT "ai_settings_pkey" PRIMARY KEY (key);
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_audio_bytes_check" CHECK (((audio_bytes >= 60) AND (audio_bytes <= 4194304)));
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_audio_sha256_check" CHECK ((audio_sha256 ~ '^[0-9a-f]{64}$'::text));
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_duration_seconds_check" CHECK (((duration_seconds > (0)::numeric) AND (duration_seconds <= (60)::numeric)));
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_error_code_check" CHECK ((error_code ~ '^VOICE_[A-Z_]+$'::text));
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_incoming_id_key" UNIQUE (incoming_id);
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_outgoing_id_key" UNIQUE (outgoing_id);
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_pkey" PRIMARY KEY (job_id);
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_reply_check" CHECK (((char_length(reply) >= 1) AND (char_length(reply) <= 1200)));
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_stage_check" CHECK ((stage = ANY (ARRAY['input'::text, 'transcribing'::text, 'transcribed'::text, 'rendering'::text, 'generated'::text, 'uploading'::text, 'ready'::text, 'prepared'::text, 'review'::text])));
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_transcript_check" CHECK (((char_length(transcript) >= 1) AND (char_length(transcript) <= 6000)));
ALTER TABLE "thawabet_private"."ai_voice_settings" ADD CONSTRAINT "ai_voice_settings_pkey" PRIMARY KEY (singleton);
ALTER TABLE "thawabet_private"."ai_voice_settings" ADD CONSTRAINT "ai_voice_settings_singleton_check" CHECK (singleton);
ALTER TABLE "thawabet_private"."assignment_cursor" ADD CONSTRAINT "assignment_cursor_pkey" PRIMARY KEY (singleton);
ALTER TABLE "thawabet_private"."assignment_cursor" ADD CONSTRAINT "assignment_cursor_singleton_check" CHECK (singleton);
ALTER TABLE "thawabet_private"."channel_accounts" ADD CONSTRAINT "channel_accounts_channel_check" CHECK ((channel = ANY (ARRAY['whatsapp'::text, 'messenger'::text, 'instagram'::text])));
ALTER TABLE "thawabet_private"."channel_accounts" ADD CONSTRAINT "channel_accounts_check" CHECK (((NOT enabled) OR ((account_id IS NOT NULL) AND (verified_at IS NOT NULL))));
ALTER TABLE "thawabet_private"."channel_accounts" ADD CONSTRAINT "channel_accounts_pkey" PRIMARY KEY (channel);
ALTER TABLE "thawabet_private"."chat_requests" ADD CONSTRAINT "chat_requests_pkey" PRIMARY KEY (request_id);
ALTER TABLE "thawabet_private"."conversations" ADD CONSTRAINT "conversations_channel_account_id_phone_number_key" UNIQUE (channel, account_id, phone_number);
ALTER TABLE "thawabet_private"."conversations" ADD CONSTRAINT "conversations_channel_check" CHECK ((channel = ANY (ARRAY['whatsapp'::text, 'messenger'::text, 'instagram'::text, 'website'::text])));
ALTER TABLE "thawabet_private"."conversations" ADD CONSTRAINT "conversations_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."conversations" ADD CONSTRAINT "conversations_unread_count_check" CHECK ((unread_count >= 0));
ALTER TABLE "thawabet_private"."customer_work" ADD CONSTRAINT "customer_work_pkey" PRIMARY KEY (conversation_id);
ALTER TABLE "thawabet_private"."customer_work" ADD CONSTRAINT "customer_work_stage_check" CHECK ((stage = ANY (ARRAY['New'::text, 'Active'::text, 'Waiting'::text, 'Follow-up'::text, 'Closed'::text])));
ALTER TABLE "thawabet_private"."debt_account" ADD CONSTRAINT "debt_account_id_check" CHECK (id);
ALTER TABLE "thawabet_private"."debt_account" ADD CONSTRAINT "debt_account_opening_check" CHECK ((opening >= (0)::numeric));
ALTER TABLE "thawabet_private"."debt_account" ADD CONSTRAINT "debt_account_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."debt_repayments" ADD CONSTRAINT "debt_repayments_amount_check" CHECK ((amount > (0)::numeric));
ALTER TABLE "thawabet_private"."debt_repayments" ADD CONSTRAINT "debt_repayments_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."debt_repayments" ADD CONSTRAINT "debt_repayments_source_check" CHECK ((source = ANY (ARRAY['savings'::text, 'other'::text])));
ALTER TABLE "thawabet_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_operation_check" CHECK ((operation = ANY (ARRAY['text'::text, 'media'::text, 'location'::text, 'reaction'::text])));
ALTER TABLE "thawabet_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_pkey" PRIMARY KEY (request_id);
ALTER TABLE "thawabet_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_state_check" CHECK ((state = ANY (ARRAY['pending'::text, 'sending'::text, 'accepted'::text, 'delivered'::text, 'failed'::text, 'uncertain'::text])));
ALTER TABLE "thawabet_private"."deposit_money" ADD CONSTRAINT "deposit_money_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."due_payment_ledger" ADD CONSTRAINT "due_payment_ledger_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."ksa_assignee_payments" ADD CONSTRAINT "ksa_assignee_payments_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."ksa_assignee_rates" ADD CONSTRAINT "ksa_assignee_rates_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_actor_id_request_id_key" UNIQUE (actor_id, request_id);
ALTER TABLE "thawabet_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_call_status_check" CHECK ((call_status = ANY (ARRAY['Connected'::text, 'Talked Successfully'::text, 'No Answer'::text, 'Busy'::text, 'Switched Off'::text, 'Wrong Number'::text, 'Interested'::text, 'Will Visit Office'::text, 'Call Later'::text, 'Not Interested'::text])));
ALTER TABLE "thawabet_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_duration_seconds_check" CHECK ((duration_seconds >= 0));
ALTER TABLE "thawabet_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."lead_details" ADD CONSTRAINT "lead_details_pkey" PRIMARY KEY (lead_id);
ALTER TABLE "thawabet_private"."master_ai_audit" ADD CONSTRAINT "master_ai_audit_pkey" PRIMARY KEY (request_id);
ALTER TABLE "thawabet_private"."media_uploads" ADD CONSTRAINT "media_uploads_pkey" PRIMARY KEY (media_id);
ALTER TABLE "thawabet_private"."memberships" ADD CONSTRAINT "memberships_access_role_check" CHECK ((access_role = ANY (ARRAY['owner'::text, 'admin'::text, 'hr'::text, 'operations'::text, 'staff'::text])));
ALTER TABLE "thawabet_private"."memberships" ADD CONSTRAINT "memberships_check" CHECK (((access_role = 'owner'::text) OR (staff_id IS NOT NULL)));
ALTER TABLE "thawabet_private"."memberships" ADD CONSTRAINT "memberships_check1" CHECK (((NOT active) OR ((verified_at IS NOT NULL) AND (verified_by IS NOT NULL))));
ALTER TABLE "thawabet_private"."memberships" ADD CONSTRAINT "memberships_pkey" PRIMARY KEY (auth_user_id);
ALTER TABLE "thawabet_private"."memberships" ADD CONSTRAINT "memberships_staff_id_key" UNIQUE (staff_id);
ALTER TABLE "thawabet_private"."message_reactions" ADD CONSTRAINT "message_reactions_emoji_check" CHECK ((char_length(emoji) <= 32));
ALTER TABLE "thawabet_private"."message_reactions" ADD CONSTRAINT "message_reactions_pkey" PRIMARY KEY (message_id, actor_key, visibility);
ALTER TABLE "thawabet_private"."message_reactions" ADD CONSTRAINT "message_reactions_visibility_check" CHECK ((visibility = ANY (ARRAY['internal'::text, 'external'::text])));
ALTER TABLE "thawabet_private"."messages" ADD CONSTRAINT "messages_conversation_id_meta_message_id_key" UNIQUE (conversation_id, meta_message_id);
ALTER TABLE "thawabet_private"."messages" ADD CONSTRAINT "messages_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."messages" ADD CONSTRAINT "messages_sender_type_check" CHECK ((sender_type = ANY (ARRAY['customer'::text, 'staff'::text, 'ai'::text, 'system'::text])));
ALTER TABLE "thawabet_private"."notices" ADD CONSTRAINT "notices_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."operation_ledger" ADD CONSTRAINT "operation_ledger_operation_check" CHECK ((operation = ANY (ARRAY['lead.update'::text, 'workflow.update'::text])));
ALTER TABLE "thawabet_private"."operation_ledger" ADD CONSTRAINT "operation_ledger_pkey" PRIMARY KEY (actor_id, request_id);
ALTER TABLE "thawabet_private"."passport_documents" ADD CONSTRAINT "passport_documents_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."passport_documents" ADD CONSTRAINT "passport_documents_size_bytes_check" CHECK ((size_bytes >= 0));
ALTER TABLE "thawabet_private"."passport_return_list" ADD CONSTRAINT "passport_return_list_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."passport_work_details" ADD CONSTRAINT "passport_work_details_manpower_fee_check" CHECK ((manpower_fee >= (0)::numeric));
ALTER TABLE "thawabet_private"."passport_work_details" ADD CONSTRAINT "passport_work_details_pkey" PRIMARY KEY (passport_id);
ALTER TABLE "thawabet_private"."passport_work_details" ADD CONSTRAINT "passport_work_details_takamol_fee_check" CHECK ((takamol_fee >= (0)::numeric));
ALTER TABLE "thawabet_private"."processing_offices" ADD CONSTRAINT "processing_offices_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."receipt_documents" ADD CONSTRAINT "receipt_documents_path_key" UNIQUE (path);
ALTER TABLE "thawabet_private"."receipt_documents" ADD CONSTRAINT "receipt_documents_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."receipt_documents" ADD CONSTRAINT "receipt_documents_size_check" CHECK (((size >= 1) AND (size <= 5242880)));
ALTER TABLE "thawabet_private"."receipt_requests" ADD CONSTRAINT "receipt_requests_pkey" PRIMARY KEY (actor, request_id);
ALTER TABLE "thawabet_private"."staff_group_messages" ADD CONSTRAINT "staff_group_messages_body_check" CHECK (((char_length(body) >= 1) AND (char_length(body) <= 8000)));
ALTER TABLE "thawabet_private"."staff_group_messages" ADD CONSTRAINT "staff_group_messages_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."staff_group_messages" ADD CONSTRAINT "staff_group_messages_sender_user_id_request_id_key" UNIQUE (sender_user_id, request_id);
ALTER TABLE "thawabet_private"."staff_group_messages" ADD CONSTRAINT "staff_group_messages_sequence_id_key" UNIQUE (sequence_id);
ALTER TABLE "thawabet_private"."staff_group_reactions" ADD CONSTRAINT "staff_group_reactions_emoji_check" CHECK ((char_length(emoji) <= 32));
ALTER TABLE "thawabet_private"."staff_group_reactions" ADD CONSTRAINT "staff_group_reactions_pkey" PRIMARY KEY (message_id, user_id);
ALTER TABLE "thawabet_private"."staff_group_reads" ADD CONSTRAINT "staff_group_reads_last_sequence_id_check" CHECK ((last_sequence_id >= 0));
ALTER TABLE "thawabet_private"."staff_group_reads" ADD CONSTRAINT "staff_group_reads_pkey" PRIMARY KEY (user_id);
ALTER TABLE "thawabet_private"."staff_notifications" ADD CONSTRAINT "staff_notifications_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."staff_notifications" ADD CONSTRAINT "staff_notifications_user_id_conversation_id_kind_key" UNIQUE (user_id, conversation_id, kind);
ALTER TABLE "thawabet_private"."takamol_categories" ADD CONSTRAINT "takamol_categories_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."webhook_events" ADD CONSTRAINT "webhook_events_pkey" PRIMARY KEY (channel, account_id, event_key);
ALTER TABLE "thawabet_private"."whatsapp_call_actions" ADD CONSTRAINT "whatsapp_call_actions_pkey" PRIMARY KEY (request_id);
ALTER TABLE "thawabet_private"."whatsapp_call_actions" ADD CONSTRAINT "whatsapp_call_actions_state_check" CHECK ((state = ANY (ARRAY['pending'::text, 'accepted'::text, 'failed'::text, 'review'::text])));
ALTER TABLE "thawabet_private"."whatsapp_call_config" ADD CONSTRAINT "whatsapp_call_config_phone_id_check" CHECK ((phone_id = '1312386295300804'::text));
ALTER TABLE "thawabet_private"."whatsapp_call_config" ADD CONSTRAINT "whatsapp_call_config_pkey" PRIMARY KEY (phone_id);
ALTER TABLE "thawabet_private"."whatsapp_call_config" ADD CONSTRAINT "whatsapp_call_config_routing_mode_check" CHECK ((routing_mode = 'staff'::text));
ALTER TABLE "thawabet_private"."whatsapp_call_config" ADD CONSTRAINT "whatsapp_call_config_waba_id_check" CHECK ((waba_id = '1661821438631595'::text));
ALTER TABLE "thawabet_private"."whatsapp_call_events" ADD CONSTRAINT "whatsapp_call_events_pkey" PRIMARY KEY (event_key);
ALTER TABLE "thawabet_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_direction_check" CHECK ((direction = ANY (ARRAY['USER_INITIATED'::text, 'BUSINESS_INITIATED'::text])));
ALTER TABLE "thawabet_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_peer_check" CHECK ((length(peer) <= 100));
ALTER TABLE "thawabet_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_phone_id_check" CHECK ((phone_id = '1312386295300804'::text));
ALTER TABLE "thawabet_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_pkey" PRIMARY KEY (id);
ALTER TABLE "thawabet_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_provider_id_key" UNIQUE (provider_id);
ALTER TABLE "thawabet_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_remote_sdp_check" CHECK (((remote_sdp IS NULL) OR (length(remote_sdp) <= 65536)));
ALTER TABLE "thawabet_private"."whatsapp_call_sessions" ADD CONSTRAINT "whatsapp_call_sessions_state_check" CHECK ((state = ANY (ARRAY['preparing'::text, 'ringing'::text, 'negotiating'::text, 'connecting'::text, 'accepted'::text, 'ended'::text, 'rejected'::text, 'failed'::text, 'review'::text])));
ALTER TABLE "thawabet"."money_receipts" ADD CONSTRAINT "money_receipts_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES thawabet.passport_list(id) ON DELETE CASCADE;
ALTER TABLE "thawabet"."passport_costs" ADD CONSTRAINT "passport_costs_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES thawabet.passport_list(id) ON DELETE CASCADE;
ALTER TABLE "thawabet"."staff_commissions" ADD CONSTRAINT "staff_commissions_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES thawabet.passport_list(id) ON DELETE CASCADE;
ALTER TABLE "thawabet_private"."after_ksa_list" ADD CONSTRAINT "after_ksa_list_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES thawabet.passport_list(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."ai_jobs" ADD CONSTRAINT "ai_jobs_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES thawabet_private.conversations(id);
ALTER TABLE "thawabet_private"."ai_jobs" ADD CONSTRAINT "ai_jobs_message_id_fkey" FOREIGN KEY (message_id) REFERENCES thawabet_private.messages(id);
ALTER TABLE "thawabet_private"."ai_knowledge" ADD CONSTRAINT "ai_knowledge_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES thawabet_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."ai_settings" ADD CONSTRAINT "ai_settings_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES thawabet_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_incoming_id_fkey" FOREIGN KEY (incoming_id) REFERENCES thawabet_private.messages(id) ON DELETE CASCADE;
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_job_id_fkey" FOREIGN KEY (job_id) REFERENCES thawabet_private.ai_jobs(id) ON DELETE CASCADE;
ALTER TABLE "thawabet_private"."ai_voice_artifacts" ADD CONSTRAINT "ai_voice_artifacts_outgoing_id_fkey" FOREIGN KEY (outgoing_id) REFERENCES thawabet_private.messages(id) ON DELETE SET NULL;
ALTER TABLE "thawabet_private"."conversations" ADD CONSTRAINT "conversations_lead_id_fkey" FOREIGN KEY (lead_id) REFERENCES thawabet.leads(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."customer_work" ADD CONSTRAINT "customer_work_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES thawabet_private.conversations(id);
ALTER TABLE "thawabet_private"."debt_account" ADD CONSTRAINT "debt_account_verified_by_fkey" FOREIGN KEY (verified_by) REFERENCES thawabet_private.memberships(auth_user_id);
ALTER TABLE "thawabet_private"."debt_repayments" ADD CONSTRAINT "debt_repayments_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES thawabet_private.memberships(auth_user_id);
ALTER TABLE "thawabet_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES thawabet_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES thawabet_private.conversations(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."delivery_ledger" ADD CONSTRAINT "delivery_ledger_message_id_fkey" FOREIGN KEY (message_id) REFERENCES thawabet_private.messages(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."deposit_money" ADD CONSTRAINT "deposit_money_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES thawabet.passport_list(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES thawabet_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."lead_call_logs" ADD CONSTRAINT "lead_call_logs_lead_id_fkey" FOREIGN KEY (lead_id) REFERENCES thawabet.leads(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."lead_details" ADD CONSTRAINT "lead_details_lead_id_fkey" FOREIGN KEY (lead_id) REFERENCES thawabet.leads(id);
ALTER TABLE "thawabet_private"."media_uploads" ADD CONSTRAINT "media_uploads_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES thawabet_private.memberships(auth_user_id);
ALTER TABLE "thawabet_private"."media_uploads" ADD CONSTRAINT "media_uploads_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES thawabet_private.conversations(id);
ALTER TABLE "thawabet_private"."memberships" ADD CONSTRAINT "memberships_staff_id_fkey" FOREIGN KEY (staff_id) REFERENCES thawabet.staff_list(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."message_reactions" ADD CONSTRAINT "message_reactions_message_id_fkey" FOREIGN KEY (message_id) REFERENCES thawabet_private.messages(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES thawabet_private.conversations(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."passport_documents" ADD CONSTRAINT "passport_documents_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES thawabet.passport_list(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."passport_documents" ADD CONSTRAINT "passport_documents_uploaded_by_fkey" FOREIGN KEY (uploaded_by) REFERENCES thawabet_private.memberships(auth_user_id);
ALTER TABLE "thawabet_private"."passport_return_list" ADD CONSTRAINT "passport_return_list_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES thawabet.passport_list(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."passport_work_details" ADD CONSTRAINT "passport_work_details_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES thawabet.passport_list(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."receipt_documents" ADD CONSTRAINT "receipt_documents_passport_id_fkey" FOREIGN KEY (passport_id) REFERENCES thawabet.passport_list(id);
ALTER TABLE "thawabet_private"."staff_group_messages" ADD CONSTRAINT "staff_group_messages_sender_user_id_fkey" FOREIGN KEY (sender_user_id) REFERENCES thawabet_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."staff_group_reactions" ADD CONSTRAINT "staff_group_reactions_message_id_fkey" FOREIGN KEY (message_id) REFERENCES thawabet_private.staff_group_messages(id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."staff_group_reactions" ADD CONSTRAINT "staff_group_reactions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES thawabet_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."staff_group_reads" ADD CONSTRAINT "staff_group_reads_user_id_fkey" FOREIGN KEY (user_id) REFERENCES thawabet_private.memberships(auth_user_id) ON DELETE RESTRICT;
ALTER TABLE "thawabet_private"."staff_notifications" ADD CONSTRAINT "staff_notifications_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES thawabet_private.conversations(id);
ALTER TABLE "thawabet_private"."staff_notifications" ADD CONSTRAINT "staff_notifications_user_id_fkey" FOREIGN KEY (user_id) REFERENCES thawabet_private.memberships(auth_user_id);
ALTER TABLE "thawabet_private"."whatsapp_call_actions" ADD CONSTRAINT "thawabet_call_action_session_fk" FOREIGN KEY (call_id) REFERENCES thawabet_private.whatsapp_call_sessions(id);
ALTER TABLE "thawabet_private"."whatsapp_call_sessions" ADD CONSTRAINT "thawabet_call_conversation_fk" FOREIGN KEY (conversation_id) REFERENCES thawabet_private.conversations(id);
CREATE INDEX customer_chat_lead_mobile ON thawabet.leads USING btree (ai_private.customer_chat_phone(mobile));
CREATE INDEX after_ksa_list_passport ON thawabet_private.after_ksa_list USING btree (passport_id);
CREATE INDEX company_ai_jobs_due_idx ON thawabet_private.ai_jobs USING btree (available_at, created_at) WHERE (state = 'queued'::text);
CREATE INDEX company_conversation_inbox ON thawabet_private.conversations USING btree (last_message_at DESC NULLS LAST, id);
CREATE INDEX company_conversation_lead ON thawabet_private.conversations USING btree (lead_id);
CREATE INDEX company_conversation_owner ON thawabet_private.conversations USING btree (assigned_staff, last_message_at DESC);
CREATE INDEX hourly_delivery_message_idx ON thawabet_private.delivery_ledger USING btree (message_id) INCLUDE (actor_id);
CREATE INDEX deposit_money_passport ON thawabet_private.deposit_money USING btree (passport_id);
CREATE INDEX company_call_history ON thawabet_private.lead_call_logs USING btree (lead_id, created_at DESC);
CREATE UNIQUE INDEX company_single_owner ON thawabet_private.memberships USING btree (access_role) WHERE (access_role = 'owner'::text);
CREATE INDEX company_message_history ON thawabet_private.messages USING btree (conversation_id, created_at DESC, id);
CREATE INDEX passport_documents_passport ON thawabet_private.passport_documents USING btree (passport_id);
CREATE INDEX passport_return_list_passport ON thawabet_private.passport_return_list USING btree (passport_id);
CREATE UNIQUE INDEX whatsapp_call_sessions_claim_user_idx ON thawabet_private.whatsapp_call_sessions USING btree (claim_user) WHERE ((claim_user IS NOT NULL) AND (state <> ALL (ARRAY['ended'::text, 'rejected'::text, 'failed'::text])));
CREATE INDEX whatsapp_call_sessions_conversation_id_created_at_idx ON thawabet_private.whatsapp_call_sessions USING btree (conversation_id, created_at DESC);
CREATE UNIQUE INDEX whatsapp_call_sessions_phone_id_peer_idx ON thawabet_private.whatsapp_call_sessions USING btree (phone_id, peer) WHERE (state <> ALL (ARRAY['ended'::text, 'rejected'::text, 'failed'::text]));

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

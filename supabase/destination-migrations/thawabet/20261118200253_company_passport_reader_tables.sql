-- Passport Reader structures only. Company guard and settings default false. No settings, files, users or grants are seeded.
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
('public', 'passport_reader_attempts', 'r', NULL, 'a7f061a4c645367d24847948c251d778'),
('public', 'passport_reader_details', 'r', NULL, '488dcc1ae50a13ada7b6b59711b37bc4'),
('public', 'passport_reader_settings', 'r', NULL, '4cb015338963b6261fae1fa682bee431');
CREATE TEMP VIEW business_actual AS
WITH catalog AS (
WITH scope AS (
 SELECT c.*, ns.nspname AS schema_name, am.amname AS access_method
 FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
 LEFT JOIN pg_am am ON am.oid=c.relam
 WHERE ns.nspname='public' AND c.relname IN ('passport_reader_attempts', 'passport_reader_details', 'passport_reader_files', 'passport_reader_settings')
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
SELECT schema_name AS ns, object_name AS obj,kind,md5((jsonb_set(definition,'{schema_types}','null'::jsonb) - 'user_triggers' - 'policies')::text) AS sig FROM catalog;
DO $projection$
DECLARE before_matches boolean; after_matches boolean; mismatched text; grant_row record;
BEGIN

 IF NOT EXISTS(SELECT FROM pg_temp.business_actual WHERE ns='public' AND obj='passport_reader_files' AND kind='r' AND sig='0474b79abc79cf28d306560bb44dbdb7')
 OR EXISTS(SELECT FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE c.oid=to_regclass('public.passport_reader_files') AND a.grantee<>c.relowner)
 THEN RAISE EXCEPTION 'Existing destination Reader file registry changed'; END IF;
 IF EXISTS(SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'
   AND c.relname IN ('passport_reader_attempts', 'passport_reader_details', 'passport_reader_files', 'passport_reader_settings')
   AND (EXISTS(SELECT FROM pg_policy p WHERE p.polrelid=c.oid) OR EXISTS(SELECT FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal)
     OR EXISTS(SELECT FROM pg_rewrite w WHERE w.ev_class=c.oid)
     OR EXISTS(SELECT FROM pg_attribute a CROSS JOIN LATERAL aclexplode(a.attacl) g WHERE a.attrelid=c.oid AND g.grantee<>c.relowner)))
 THEN RAISE EXCEPTION 'Unexpected Reader trigger, policy, rule or column access'; END IF;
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
CREATE TABLE "public"."passport_reader_attempts" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "company" text NOT NULL,
  "actor_id" uuid NOT NULL,
  "file_id" uuid NOT NULL,
  "status" text DEFAULT 'running'::text NOT NULL,
  "provider" text,
  "model" text,
  "review_count" integer,
  "error_code" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "completed_at" timestamp with time zone
);
ALTER TABLE "public"."passport_reader_attempts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "public"."passport_reader_details" (
  "company" text NOT NULL,
  "passport_id" bigint NOT NULL,
  "passport_no" text NOT NULL,
  "first_name" text NOT NULL,
  "last_name" text NOT NULL,
  "dob" date NOT NULL,
  "pob" text NOT NULL,
  "sex" text NOT NULL,
  "nationality" text NOT NULL,
  "doi" date NOT NULL,
  "doe" date NOT NULL,
  "personal_no" text NOT NULL,
  "passport_type" text NOT NULL,
  "issuing_country" text NOT NULL,
  "father_name" text NOT NULL,
  "emergency_phone" text NOT NULL,
  "passport_file" uuid NOT NULL,
  "photo_file" uuid NOT NULL,
  "created_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "public"."passport_reader_details" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "public"."passport_reader_settings" (
  "company" text NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid
);
ALTER TABLE "public"."passport_reader_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."passport_reader_attempts" ADD CONSTRAINT "passport_reader_attempts_error_code_check" CHECK ((error_code ~ '^[A-Z_]{3,80}$'::text));
ALTER TABLE "public"."passport_reader_attempts" ADD CONSTRAINT "passport_reader_attempts_model_check" CHECK ((length(model) <= 120));
ALTER TABLE "public"."passport_reader_attempts" ADD CONSTRAINT "passport_reader_attempts_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."passport_reader_attempts" ADD CONSTRAINT "passport_reader_attempts_provider_check" CHECK ((provider = ANY (ARRAY['openai'::text, 'gemini'::text])));
ALTER TABLE "public"."passport_reader_attempts" ADD CONSTRAINT "passport_reader_attempts_review_count_check" CHECK (((review_count >= 0) AND (review_count <= 14)));
ALTER TABLE "public"."passport_reader_attempts" ADD CONSTRAINT "passport_reader_attempts_status_check" CHECK ((status = ANY (ARRAY['running'::text, 'ready'::text, 'needs_review'::text, 'unreadable'::text, 'failed'::text])));
ALTER TABLE "public"."passport_reader_attempts" ADD CONSTRAINT "probashlink_destination_company" CHECK (((company IS NOT NULL) AND (company = 'thawabet'::text)));
ALTER TABLE "public"."passport_reader_details" ADD CONSTRAINT "passport_reader_details_check" CHECK (((dob < doi) AND (doi < doe)));
ALTER TABLE "public"."passport_reader_details" ADD CONSTRAINT "passport_reader_details_company_check" CHECK ((company = ANY (ARRAY['alislah'::text, 'thawabet'::text, 'srp'::text, 'mahmuda'::text, 'ayman'::text])));
ALTER TABLE "public"."passport_reader_details" ADD CONSTRAINT "passport_reader_details_pkey" PRIMARY KEY (company, passport_id);
ALTER TABLE "public"."passport_reader_details" ADD CONSTRAINT "probashlink_destination_company" CHECK (((company IS NOT NULL) AND (company = 'thawabet'::text)));
ALTER TABLE "public"."passport_reader_settings" ADD CONSTRAINT "passport_reader_settings_company_check" CHECK ((company = ANY (ARRAY['alislah'::text, 'thawabet'::text, 'srp'::text, 'mahmuda'::text, 'ayman'::text])));
ALTER TABLE "public"."passport_reader_settings" ADD CONSTRAINT "passport_reader_settings_pkey" PRIMARY KEY (company);
ALTER TABLE "public"."passport_reader_settings" ADD CONSTRAINT "probashlink_destination_company" CHECK (((company IS NOT NULL) AND (company = 'thawabet'::text)));
ALTER TABLE "public"."passport_reader_attempts" ADD CONSTRAINT "passport_reader_attempts_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
ALTER TABLE "public"."passport_reader_attempts" ADD CONSTRAINT "passport_reader_attempts_company_fkey" FOREIGN KEY (company) REFERENCES public.passport_reader_settings(company);
ALTER TABLE "public"."passport_reader_attempts" ADD CONSTRAINT "passport_reader_attempts_file_id_fkey" FOREIGN KEY (file_id) REFERENCES public.passport_reader_files(id);
ALTER TABLE "public"."passport_reader_details" ADD CONSTRAINT "passport_reader_details_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE "public"."passport_reader_details" ADD CONSTRAINT "passport_reader_details_passport_file_fkey" FOREIGN KEY (passport_file) REFERENCES public.passport_reader_files(id);
ALTER TABLE "public"."passport_reader_details" ADD CONSTRAINT "passport_reader_details_photo_file_fkey" FOREIGN KEY (photo_file) REFERENCES public.passport_reader_files(id);
ALTER TABLE "public"."passport_reader_settings" ADD CONSTRAINT "passport_reader_settings_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id);
CREATE INDEX passport_reader_attempts_actor_time ON public.passport_reader_attempts USING btree (actor_id, created_at DESC);
CREATE INDEX passport_reader_attempts_company_time ON public.passport_reader_attempts USING btree (company, created_at DESC);
CREATE INDEX passport_reader_attempts_file ON public.passport_reader_attempts USING btree (file_id);
CREATE INDEX passport_reader_details_actor ON public.passport_reader_details USING btree (created_by);
CREATE INDEX passport_reader_details_passport_file ON public.passport_reader_details USING btree (passport_file);
CREATE INDEX passport_reader_details_photo_file ON public.passport_reader_details USING btree (photo_file);
CREATE INDEX passport_reader_settings_updated_by ON public.passport_reader_settings USING btree (updated_by);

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

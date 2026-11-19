-- PROTECTED REVERSAL REHEARSAL for passport reader thawabet. Ends in ROLLBACK. See TABLE-PROJECTION-RECOVERY.md.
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
  LOCK TABLE "public"."passport_reader_attempts", "public"."passport_reader_details", "public"."passport_reader_settings" IN ACCESS EXCLUSIVE MODE NOWAIT;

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
  DROP TABLE "public"."passport_reader_attempts", "public"."passport_reader_details", "public"."passport_reader_settings" RESTRICT;

  SELECT NOT EXISTS (SELECT FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
    WHERE a.sig IS DISTINCT FROM e.prior OR (a.kind IS NOT NULL AND a.kind<>e.kind)) INTO at_baseline;
  IF NOT at_baseline THEN RAISE EXCEPTION 'Reversal failed structural baseline check'; END IF;
END $reverse$;
DROP VIEW pg_temp.business_actual;
ROLLBACK;

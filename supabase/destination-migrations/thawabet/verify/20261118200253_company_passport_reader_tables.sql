BEGIN READ ONLY;
SET LOCAL search_path=pg_catalog;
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
), expected(name,sig) AS (VALUES ('passport_reader_attempts', 'a7f061a4c645367d24847948c251d778'),
('passport_reader_details', '488dcc1ae50a13ada7b6b59711b37bc4'),
('passport_reader_files', '0474b79abc79cf28d306560bb44dbdb7'),
('passport_reader_settings', '4cb015338963b6261fae1fa682bee431'))
SELECT e.name AS relation,
 EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz') AS correct_project,
 COALESCE(c.kind='r' AND md5((jsonb_set(c.definition,'{schema_types}','null'::jsonb)-'user_triggers'-'policies')::text)=e.sig,false) AS exact_structure,
 COALESCE((c.definition->>'rls')::boolean,false) AS rls,
 COALESCE(c.definition->'policies'='null'::jsonb AND c.definition->'user_triggers'='null'::jsonb,false) AS no_policies_or_user_triggers,
 NOT EXISTS(SELECT FROM pg_catalog.pg_class cl CROSS JOIN LATERAL aclexplode(cl.relacl) g WHERE cl.oid=to_regclass('public.'||e.name) AND g.grantee<>cl.relowner)
 AND NOT EXISTS(SELECT FROM pg_attribute a JOIN pg_class cl ON cl.oid=a.attrelid CROSS JOIN LATERAL aclexplode(a.attacl) g WHERE cl.oid=to_regclass('public.'||e.name) AND g.grantee<>cl.relowner) AS owner_grants_only
FROM expected e LEFT JOIN catalog c ON c.schema_name='public' AND c.object_name=e.name ORDER BY e.name;
COMMIT;

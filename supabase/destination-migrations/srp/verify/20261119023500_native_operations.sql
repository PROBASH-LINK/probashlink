-- Read-only catalog verification.
SELECT * FROM (
SELECT 'app_private.operations_passport_requests' AS object_name, (EXISTS (SELECT FROM pg_class WHERE oid='app_private.operations_passport_requests'::regclass AND relkind='r' AND relrowsecurity AND relowner='postgres'::regrole)
   AND (SELECT array_agg(attname||':'||format_type(atttypid,atttypmod)||':'||attnotnull::text||':'||attidentity::text||':'||coalesce(pg_get_expr(d.adbin,d.adrelid),'') ORDER BY attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid='app_private.operations_passport_requests'::regclass AND a.attnum>0 AND NOT a.attisdropped) = ARRAY['actor:uuid:true::','request_id:uuid:true::','company:text:true::','input:jsonb:true::','result:jsonb:true::','created_at:timestamp with time zone:true::now()']
   AND (SELECT count(*)=3 AND bool_and(convalidated AND ((conname='operations_passport_requests_actor_fkey' AND pg_get_constraintdef(oid)='FOREIGN KEY (actor) REFERENCES auth.users(id)') OR (conname='operations_passport_requests_pkey' AND pg_get_constraintdef(oid)='PRIMARY KEY (actor, request_id)') OR (conname='operations_passport_requests_company_check' AND pg_get_constraintdef(oid)='CHECK ((company = ''srp''::text))'))) FROM pg_constraint WHERE conrelid='app_private.operations_passport_requests'::regclass AND contype IN ('p','c','f','u','x'))
   AND NOT EXISTS (SELECT FROM pg_policy WHERE polrelid='app_private.operations_passport_requests'::regclass)
   AND NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='app_private.operations_passport_requests'::regclass AND NOT tgisinternal)
   AND NOT EXISTS (SELECT FROM pg_class t CROSS JOIN LATERAL aclexplode(coalesce(t.relacl,acldefault('r',t.relowner))) e WHERE t.oid='app_private.operations_passport_requests'::regclass AND e.grantee<>t.relowner)) AS verified
UNION ALL
SELECT 'app_private.operations_work_audit' AS object_name, (EXISTS (SELECT FROM pg_class WHERE oid='app_private.operations_work_audit'::regclass AND relkind='r' AND relrowsecurity AND relowner='postgres'::regrole)
   AND (SELECT array_agg(attname||':'||format_type(atttypid,atttypmod)||':'||attnotnull::text||':'||attidentity::text||':'||coalesce(pg_get_expr(d.adbin,d.adrelid),'') ORDER BY attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid='app_private.operations_work_audit'::regclass AND a.attnum>0 AND NOT a.attisdropped) = ARRAY['id:bigint:true:a:','company:text:true::','actor_id:uuid:true::','passport_id:bigint:true::','field:text:true::','previous_value:text:false::','new_value:text:true::','created_at:timestamp with time zone:true::now()']
   AND (SELECT count(*)=2 AND bool_and(convalidated AND ((conname='operations_work_audit_pkey' AND pg_get_constraintdef(oid)='PRIMARY KEY (id)') OR (conname='operations_work_audit_company_check' AND pg_get_constraintdef(oid)='CHECK ((company = ''srp''::text))'))) FROM pg_constraint WHERE conrelid='app_private.operations_work_audit'::regclass AND contype IN ('p','c','f','u','x'))
   AND NOT EXISTS (SELECT FROM pg_policy WHERE polrelid='app_private.operations_work_audit'::regclass)
   AND NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='app_private.operations_work_audit'::regclass AND NOT tgisinternal)
   AND NOT EXISTS (SELECT FROM pg_class t CROSS JOIN LATERAL aclexplode(coalesce(t.relacl,acldefault('r',t.relowner))) e WHERE t.oid='app_private.operations_work_audit'::regclass AND e.grantee<>t.relowner)
   AND EXISTS (SELECT FROM pg_class seq WHERE seq.oid=to_regclass(pg_get_serial_sequence('app_private.operations_work_audit','id')) AND seq.relowner='postgres'::regrole AND NOT EXISTS (SELECT FROM aclexplode(coalesce(seq.relacl,acldefault('s',seq.relowner))) e WHERE e.grantee<>seq.relowner))) AS verified
UNION ALL
SELECT 'app_private.operations_local_staff_aliases(text,bigint)' AS object_name, EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('app_private.operations_local_staff_aliases(text,bigint)') AND md5(pg_get_functiondef(p.oid))='52cc087f0a0f337e07e7694aaf6e33c5' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}') AS verified
UNION ALL
SELECT 'app_private.operations_staff_aliases(text,bigint)' AS object_name, EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('app_private.operations_staff_aliases(text,bigint)') AND md5(pg_get_functiondef(p.oid))='c51dbc712ec79f5ca36dac5c3e8ac2a8' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}') AS verified
UNION ALL
SELECT 'app_private.operations_actor(text)' AS object_name, EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('app_private.operations_actor(text)') AND md5(pg_get_functiondef(p.oid))='338534684b04dfb78de02cbb59ccdb97' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}') AS verified
UNION ALL
SELECT 'app_private.operations_entry_staffs(text)' AS object_name, EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('app_private.operations_entry_staffs(text)') AND md5(pg_get_functiondef(p.oid))='93b2fabb3e505b54cdabfea9415c6680' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}') AS verified
UNION ALL
SELECT 'app_private.operations_work_record(jsonb)' AS object_name, EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('app_private.operations_work_record(jsonb)') AND md5(pg_get_functiondef(p.oid))='14d8cc47a7fd810154b0ac60ffb3fd07' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}') AS verified
UNION ALL
SELECT 'app_private.operations_require_write_contracts()' AS object_name, EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('app_private.operations_require_write_contracts()') AND md5(pg_get_functiondef(p.oid))='995dff2d014dadccec3d4c631ffc87e4' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}') AS verified
UNION ALL
SELECT 'public.app_operations_registration_options(text)' AS object_name, EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.app_operations_registration_options(text)') AND md5(pg_get_functiondef(p.oid))='7978c9522b09ea9fa9f3c28cfa116324' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}') AS verified
UNION ALL
SELECT 'public.app_operations_passport_page(text,text,integer,text,text,text,bigint)' AS object_name, EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.app_operations_passport_page(text,text,integer,text,text,text,bigint)') AND md5(pg_get_functiondef(p.oid))='01e7d51ae971994fbb02dd960dfd13ed' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}') AS verified
UNION ALL
SELECT 'public.app_operations_work(text,bigint,integer)' AS object_name, EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.app_operations_work(text,bigint,integer)') AND md5(pg_get_functiondef(p.oid))='e89932a236cbaf407c8e853be0099066' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}') AS verified
UNION ALL
SELECT 'public.app_operations_work_update(text,bigint,text,text,text)' AS object_name, EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.app_operations_work_update(text,bigint,text,text,text)') AND md5(pg_get_functiondef(p.oid))='a33cf2bcab66740b2515cd25b657eccd' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}') AS verified
UNION ALL
SELECT 'public.app_operations_register_passport(text,uuid,jsonb)' AS object_name, EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.app_operations_register_passport(text,uuid,jsonb)') AND md5(pg_get_functiondef(p.oid))='8edad62559eacceb0b77c94f62f78b58' AND p.proowner='postgres'::regrole AND p.proacl::text='{postgres=X/postgres}') AS verified
) AS checks ORDER BY object_name;

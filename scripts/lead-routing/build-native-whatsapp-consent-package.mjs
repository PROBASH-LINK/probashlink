// Generate a Central-only human reply release. SQL files are operational artifacts; no network or database I/O.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const names=['20261120230230_native_whatsapp_reply_scope','20261121020300_native_whatsapp_consent_dispatch'];
const sql=(dir,name)=>readFileSync(new URL('../../supabase/'+dir+'/'+name+'.sql',import.meta.url),'utf8');
const body=s=>s.slice(s.indexOf('BEGIN;')+6,s.lastIndexOf('COMMIT;')).trim();
const base=body(sql('migrations',names[0])),consent=body(sql('migrations',names[1]));
const stages=base+'\n'+consent;
const undo=[...names].reverse().map(n=>body(sql('rollbacks',n))).join('\n');
const receipt='app_private.native_whatsapp_staff_release_20261121';
const roles=['anon','authenticated','service_role'];
const sigs=[
 'app_private.native_whatsapp_reply_allowed(text,uuid,uuid,boolean)','app_private.guard_native_whatsapp_text_claim()',
 'public.app_my_native_whatsapp_reply(text,uuid)','app_private.native_whatsapp_stop_command(text)',
 'app_private.native_whatsapp_contact_allowed(text,uuid)','app_private.guard_native_whatsapp_staff_consent()',
 'public.app_my_native_whatsapp_reply_v2(text,uuid)','public.app_my_native_whatsapp_dispatch(text,uuid,uuid,text,text,text)',
];
const groups=['ayman','mahmuda','srp','thawabet'];
const triggers=['guard_native_whatsapp_text_claim','guard_native_whatsapp_staff_consent'];
const objectList=[
 ...sigs.map(sig=>`('${sig}',to_regprocedure('${sig}')::oid,'routine')`),
 ...groups.flatMap(g=>triggers.map(t=>`('${g}_private.delivery_ledger.${t}',(select oid from pg_trigger
   where tgrelid=to_regclass('${g}_private.delivery_ledger') and tgname='${t}'),'trigger')`)),
].join(',\n');
const inventory=`select jsonb_object_agg(n,case when o is null then 'null'::jsonb
  else jsonb_build_object('oid',o::text,'definition',case when k='routine' then
  (select md5(pg_get_functiondef(o)||':'||p.proowner::text||':'||coalesce(p.proacl::text,'default')) from pg_proc p where p.oid=o)
  else (select md5(pg_get_triggerdef(o)||':'||t.tgenabled::text||':'||t.tgfoid::text) from pg_trigger t where t.oid=o) end) end)
  from (values ${objectList}) objects(n,o,k)`;
const rawPre=base.match(/DO \$preflight\$[\s\S]*?END \$preflight\$;/)[0];
// The original v2 stage checks installed v1; the combined preflight instead checks its canonical source dependencies.
const pins=consent.match(/DO \$check\$[\s\S]*?END \$check\$;/)[0].replace(/  IF to_regprocedure\('public\.app_my_native_whatsapp_reply\(text,uuid\)'\) IS NULL THEN[\s\S]*?  END IF;\n/,'');
const dependencies=`DO $cols$
DECLARE g text; spec record;
BEGIN
 FOREACH g IN ARRAY ARRAY['ayman','mahmuda','srp','thawabet'] LOOP
  FOR spec IN SELECT * FROM (VALUES
   ('messages','content','text'),('messages','meta_message_id','text'),('messages','status','text'),('messages','created_at','timestamptz'),
   ('conversations','phone_number','text'),('delivery_ledger','created_at','timestamptz'),('delivery_ledger','request_id','uuid'),
   ('delivery_ledger','payload_hash','text'),('delivery_ledger','state','text'),('delivery_ledger','provider_id','text'),
   ('webhook_events','channel','text'),('webhook_events','account_id','text'),('webhook_events','event_key','text'),('webhook_events','processed_at','timestamptz')
  ) cols(rel,col,typ) LOOP
   IF NOT EXISTS (SELECT FROM pg_attribute WHERE attrelid=to_regclass(format('%I.%I',g||'_private',spec.rel))
     AND attname=spec.col AND atttypid=to_regtype(spec.typ) AND NOT attisdropped) THEN
      RAISE EXCEPTION 'Review native authority column %.%.%',g,spec.rel,spec.col; END IF;
  END LOOP;
 END LOOP;
END $cols$;`;
const prerequisites=rawPre+'\n'+pins+'\n'+dependencies;
const before=`snap:=(${inventory});
 IF to_regclass('${receipt}') IS NOT NULL OR EXISTS (SELECT FROM jsonb_each(snap) x WHERE value<>'null'::jsonb)
 THEN RAISE EXCEPTION 'Pre-existing native release object. Review its provenance before installation'; END IF;`;
const exact=`snap:=(${inventory});
 IF NOT EXISTS(SELECT FROM pg_class r WHERE r.oid=to_regclass('${receipt}') AND r.relkind='r'
   AND r.relrowsecurity AND r.relowner=current_user::regrole AND NOT EXISTS(SELECT FROM aclexplode(r.relacl) a
   WHERE a.grantee<>r.relowner)) THEN RAISE EXCEPTION 'Review private release receipt and permissions'; END IF;
 SELECT original,installed INTO STRICT initial,applied FROM ${receipt} WHERE version=1;
 IF (select count(*) from jsonb_each(initial))<>16 OR (select count(*) from jsonb_each(snap))<>16 OR EXISTS(SELECT FROM jsonb_each(initial) x WHERE value<>'null'::jsonb)
  OR snap IS DISTINCT FROM applied OR EXISTS (SELECT FROM jsonb_each(snap) x WHERE value='null'::jsonb)
 THEN RAISE EXCEPTION 'Native release object, ACL, trigger or ownership drift'; END IF;`;
const access=`DO $access$
DECLARE f text; r text; g text; t text; expected boolean;
BEGIN
 FOREACH f IN ARRAY ARRAY[${sigs.map(x=>"'"+x+"'").join(',')}] LOOP
  FOREACH r IN ARRAY ARRAY[${roles.map(x=>"'"+x+"'").join(',')}] LOOP
   expected:=f LIKE 'public.app_my_%' AND r='authenticated';
   IF has_function_privilege(r,to_regprocedure(f),'execute') IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Review installed execution privileges: % %',f,r; END IF;
  END LOOP;
 END LOOP;
 FOREACH g IN ARRAY ARRAY['ayman','mahmuda','srp','thawabet'] LOOP
  FOREACH t IN ARRAY ARRAY['guard_native_whatsapp_text_claim','guard_native_whatsapp_staff_consent'] LOOP
   IF NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid=to_regclass(g||'_private.delivery_ledger')
      AND tgname=t AND tgfoid=to_regprocedure('app_private.'||t||'()') AND tgenabled IN ('O','A') AND NOT tgisinternal)
    THEN RAISE EXCEPTION 'Missing native guard %.%',g,t; END IF;
  END LOOP;
 END LOOP;
END $access$;`;
const vars='DECLARE snap jsonb; initial jsonb; applied jsonb;';
const checkReceipt=`DO $verify$ ${vars} BEGIN ${exact} END $verify$;`;
const family={
 preflight:`${prerequisites}\nDO $baseline$ ${vars} BEGIN ${before} END $baseline$; SELECT 'READY_FOR_NATIVE_INSTALL' AS state;`,
 install:`SELECT pg_advisory_xact_lock(hashtextextended('${receipt}',0));\n${prerequisites}
DO $native_release_install$ ${vars} BEGIN
 IF to_regclass('${receipt}') IS NOT NULL THEN ${exact} RETURN; END IF;
 ${before}
 CREATE TABLE ${receipt}(version integer PRIMARY KEY CHECK(version=1), original jsonb NOT NULL, installed jsonb NOT NULL);
 ALTER TABLE ${receipt} ENABLE ROW LEVEL SECURITY; REVOKE ALL ON ${receipt} FROM PUBLIC,anon,authenticated,service_role;
 EXECUTE $native$\n${stages}\n$native$;
 INSERT INTO ${receipt} VALUES(1,snap,(${inventory}));
END $native_release_install$;
${access}\n${checkReceipt}\nNOTIFY pgrst,'reload schema'; SELECT 'NATIVE_INSTALLED' AS state;`,
 postcheck:`${prerequisites}\n${checkReceipt}\n${access}\nSELECT 'NATIVE_VERIFIED' AS state, 4 AS agencies,8 AS native_triggers,12 AS original_writers;`,
 rollback:`SELECT pg_advisory_xact_lock(hashtextextended('${receipt}',0));\n${checkReceipt}\n${undo}
DO $restore$ ${vars} BEGIN SELECT original INTO STRICT initial FROM ${receipt} WHERE version=1;
 IF initial IS DISTINCT FROM (${inventory}) THEN RAISE EXCEPTION 'Rollback did not reproduce original owned-object inventory'; END IF;
END $restore$;
DROP TABLE ${receipt}; NOTIFY pgrst,'reload schema'; SELECT 'NATIVE_BASELINE_RESTORED' AS state;`,
};
export function nativeConsentPackage(mode){
 if(!Object.hasOwn(family,mode))throw Error('Choose preflight, install, postcheck or rollback.');
 const readOnly=['preflight','postcheck'].includes(mode);
 return `BEGIN${readOnly?' READ ONLY':''};\nSET LOCAL search_path=pg_catalog;\nSET LOCAL lock_timeout='5s';\n${family[mode]}\nCOMMIT;\n`;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) process.stdout.write(nativeConsentPackage(process.argv[2]));

// Offline generator. Outputs one reviewed SQL transaction; no database connection.
import {checkedReadObject} from './checked-read-object.mjs';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const migrations=new URL('../../supabase/migrations/',import.meta.url);
const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
const read=file=>readFile(new URL(file,migrations),'utf8');
const md5=s=>createHash('md5').update(s).digest('hex');
const reportSig='uuid,date,date,time without time zone,time without time zone,text,text,text,text,text,bigint,timestamp with time zone,text';
function definition(source,name,kind){
  const start=source.indexOf('create '+kind+' '+name+(kind==='function'?'(':' '));
  const marker=kind==='function'?'end $$;':'\n\n';
  if(start<0)throw Error('Missing '+name);
  const stop=source.indexOf(marker,start);
  if(stop<0)throw Error('Unterminated '+name);
  const raw=source.slice(start,stop+(kind==='function'?marker.length:0));
  if(!raw.endsWith(';'))throw Error('Review definition '+name);
  return raw;
}
function change(source,from,to){
  if(source.split(from).length!==2)throw Error('Review original report expression '+from.slice(0,100));
  return source.replace(from,to);
}

async function sources(){
  const phase4=await read('20261121006000_phase4_inquiry_facts.sql');
  const monitor=await read('20261121006100_phase4_master_monitor.sql');
  const work=await read('20261121005000_phase3_assigned_inquiry_work.sql');
  const flagStart=work.indexOf('create function lead_routing.marketplace_followup_flags('),flagEnd=work.indexOf('$$;',flagStart);
  if(flagStart<0||flagEnd<0)throw Error('Missing follow-up flags');
  const flag=change(change(work.slice(flagStart,flagEnd+3),'lead_routing.marketplace_followup_flags','lead_routing.recorded_report_followup_flags'),
    "p_status<>'completed'","p_status is distinct from 'completed'");
  const prefix='lead_routing.';
  const names=['human_replies','staff_roster'];
  const views=names.map(n=>({name:prefix+'recorded_report_'+n,kind:'view',ddl:change(definition(phase4,prefix+'phase4_'+n,'view'),prefix+'phase4_'+n,prefix+'recorded_report_'+n)}));
  const fact=await readFile(new URL('recorded-report-inputs.sql',import.meta.url),'utf8');
  const facts=fact.slice(fact.indexOf('create view')).trim();
  let rpc=definition(monitor,'public.app_master_inquiry_report','function');
  for(const [from,to] of [
    ['public.app_master_inquiry_report','public.app_master_recorded_inquiry_report'],
    ['lead_routing.phase4_inquiry_facts','lead_routing.recorded_report_facts'],
    ['lead_routing.phase4_staff_roster','lead_routing.recorded_report_staff_roster'],
    ['lead_routing.marketplace_followup_flags','lead_routing.recorded_report_followup_flags'],
    ["'workStatus',work_status,'chatOpen',is_open,", "'workStatus',work_status,'chatOpen',is_open,\n      'customerRequestedAt',customer_requested_at,'priorTakenAt',prior_taken_at,'fallbackConsent',fallback_consent,'fallbackConsentAt',fallback_consent_at,'transfer',transfer_evidence,\n      'contactPreference',contact_preference,'contactPreferenceAt',contact_preference_at,'resolvedAt',resolved_at,'ingressRetry',ingress_retry,"],
    ["case when is_pending then lead_routing.phase4_pending_routing(id)\n        else jsonb_build_object('routingOptions','[]'::jsonb,'routingBlocker',null,'lastWaitReason',null) end",
      "jsonb_build_object('routingOptions','[]'::jsonb,'routingBlocker',case when is_pending then wait_reason end,'lastWaitReason',case when is_pending then wait_reason end,'retryState','unknown','retryAt',null)"],
    ['jsonb_build_array(p_org,p_from,p_to,p_start_time,p_end_time,', "jsonb_build_array('recorded-v1',p_org,p_from,p_to,p_start_time,p_end_time,"],
    ["return result || jsonb_build_object('revision',signature);","return result || jsonb_build_object('revision',signature,'coverage','recorded');"],
  ])rpc=change(rpc,from,to);
  return [...views,{name:prefix+'recorded_report_followup_flags',sig:'boolean,text,timestamptz,timestamptz',kind:'function',ddl:flag},
    {name:prefix+'recorded_report_facts',kind:'view',ddl:facts},
    {name:'public.app_master_recorded_inquiry_report',sig:reportSig,kind:'function',ddl:rpc,exposed:true}];
}

export async function recordedReportSql(mode){
  if(!['repair','rollback','check'].includes(mode))throw Error('Expected check, repair or rollback');
  const objs=await sources();
  const handoverSource=await read('20261120113451_marketplace_resolution_reply_revision.sql');
  const handoverBody=handoverSource.match(/create or replace function lead_routing\.marketplace_communication_facts\(p_id bigint\)[\s\S]*? as \$\$([\s\S]*?)\$\$;/i)?.[1];
  if(!handoverBody)throw Error('Missing confirmed current handover authority source');
  const deps=[
    ["public.app_master_routing_overview(uuid,text,text,bigint)",'2cccdd0d809070eb61bbdcef8866725e',true,false,true,false],
    ["lead_routing.require_marketplace_master(uuid)",'17b645f3a6a8aea670249d9237bae584',false,false,false,false],
    ["lead_routing.marketplace_directory_staff()",'6152b755ae5aa707e163de74b357f0cc',false,false,false,false],
    ["app_private.master_identity(uuid,uuid)",'a923de98fe127357c1133319844bc85a',true,false,false,false],
    ["app_private.session_is_active()",'573189a81cfbb1e6047ad6a29076efb0',true,false,true,false],
    ["auth.uid()",'ea3b41bf29e2ad573067939329aa088e',false,true,true,true],
    ["auth.jwt()",'20054548ba2003f61a6bcb472175700b',false,true,true,true],
  ];
  const preflight=deps.map(([sig,hash,definer,anon,authenticated,service])=>`if not exists(select from pg_proc p where p.oid=to_regprocedure(${quote(sig)})
    and md5(pg_get_functiondef(p.oid))=${quote(hash)} and pg_get_userbyid(p.proowner)=${quote(sig.startsWith('auth.')?'supabase_auth_admin':'postgres')}
    and prosecdef=${definer} and array[has_function_privilege('anon',p.oid,'EXECUTE'),has_function_privilege('authenticated',p.oid,'EXECUTE'),
      has_function_privilege('service_role',p.oid,'EXECUTE')]=array[${anon},${authenticated},${service}]) then raise exception 'Recorded report authority prerequisite: ${sig}' using errcode='55000'; end if;`).join('\n');
  const tables=['conversation','marketplace_inquiry','marketplace_inquiry_work','marketplace_followup','staff','agency','marketplace_profile','audit',
    'marketplace_triage','event','message','marketplace_transfer','marketplace_web_event','official_whatsapp_takeover','official_whatsapp_preference_event','marketplace_consent',
    'marketplace_customer_identity','marketplace_signed_event','marketplace_staff_reply','send_attempt','marketplace_transport_attempt','marketplace_page_send','marketplace_contact_staff_reply'];
  const inputChecks=`if not exists(select from pg_proc p where p.oid=to_regprocedure('lead_routing.marketplace_communication_facts(bigint)')
    and md5(prosrc)=${quote(md5(handoverBody))} and p.proowner='postgres'::regrole and not p.prosecdef and p.provolatile='s'
    and p.proconfig=array['search_path=pg_catalog, lead_routing'] and not has_function_privilege('anon',p.oid,'EXECUTE')
    and not has_function_privilege('authenticated',p.oid,'EXECUTE') and not has_function_privilege('service_role',p.oid,'EXECUTE'))
    then raise exception 'Recorded report handover authority differs' using errcode='55000'; end if;
  foreach relation in array array[${tables.map(quote).join(',')}] loop
    if not exists(select from pg_class c where c.oid=to_regclass('lead_routing.'||relation) and c.relkind='r' and c.relrowsecurity
      and c.relowner='postgres'::regrole and not exists(select from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee<>c.relowner))
    then raise exception 'Recorded report private relation prerequisite: %',relation using errcode='55000';end if;
  end loop;
  foreach relation in array array['marketplace_assignment_details','staff_identity_duty_setup'] loop
    if not exists(select from pg_class c where c.oid=to_regclass('lead_routing.'||relation) and c.relkind='v' and c.reloptions=array['security_invoker=true']
      and md5(pg_get_viewdef(c.oid))=case relation when 'marketplace_assignment_details' then 'e3a3c20b42840349228efcd189b953e6' else 'ce0f0b085744e69e4ddcc213b8a8849b' end
      and c.relowner='postgres'::regrole and not exists(select from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee<>c.relowner))
    then raise exception 'Recorded report view prerequisite: %',relation using errcode='55000';end if;
  end loop;`;
  const security=`if not exists(select from pg_namespace n where n.nspname='lead_routing' and n.nspowner='postgres'::regrole
    and not has_schema_privilege('anon',n.oid,'CREATE') and not has_schema_privilege('authenticated',n.oid,'CREATE'))
    then raise exception 'Recorded report private schema differs' using errcode='55000'; end if;`;
  const declarations='declare relation text;target oid;shadow oid;ns name;was_missing boolean;';
  if(mode==='check'){
    const presence=objs.map(o=>`raise notice 'Recorded report object % present: %',${quote(o.name)},${o.kind==='function'?'to_regprocedure':'to_regclass'}(${quote(o.name+(o.sig?'('+o.sig+')':''))}) is not null;`).join('\n');
    return `begin read only;set local search_path=pg_catalog;do $report$ ${declarations} begin\n${security}\n${preflight}\n${inputChecks}\n${presence}\nend $report$;commit;\n`;
  }
  const sequence=mode==='rollback'?objs.toReversed():objs;
  const marker='probashlink:recorded-inquiry-report:v1';
  function stageObject(o){
    const fn=o.kind==='function',id=o.name+(fn?'('+o.sig+')':''),ref=(fn?'to_regprocedure':'to_regclass')+'('+quote(id)+')';
    const block=checkedReadObject(o,mode);
    if(mode==='rollback')return `if obj_description(${ref},${quote(fn?'pg_proc':'pg_class')})=${quote(marker)} then ${block} end if;`;
    return `was_missing:=${ref} is null;
      ${block}
      if was_missing then comment on ${o.kind} ${id} is ${quote(marker)};end if;`;
  }
  return `-- ${mode}: recorded Master inquiry report only. No message, queue or historical data mutation.
begin;
set local search_path=pg_catalog;
set local lock_timeout='3s';
do $report$ ${declarations} begin
  if current_user<>'postgres' then raise exception 'Trusted report installer required' using errcode='42501'; end if;
  ${security}
  ${mode==='repair'?preflight+'\n'+inputChecks:''}
  ${sequence.map(stageObject).join('\n')}
end $report$;
commit;\n`;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)process.stdout.write(await recordedReportSql(process.argv[2]));

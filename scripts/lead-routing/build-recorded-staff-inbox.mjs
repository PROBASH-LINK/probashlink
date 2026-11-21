// Emit a reviewable transaction. This generator never opens a database connection.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {hostedAuthorityCondition} from './build-database-readiness.mjs';
import {checkedReadObject} from './checked-read-object.mjs';

const migrations=new URL('../../supabase/migrations/',import.meta.url);
const source=name=>readFile(new URL(name,migrations),'utf8');
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const checksum=s=>createHash('md5').update(s).digest('hex');
const marker='probashlink:recorded-staff-inbox:v1';
export function routine(sql,name){
  const start=sql.search(new RegExp('^create (?:or replace )?function '+name.replaceAll('.','\\.')+'\\(','mi'));
  if(start<0)throw Error('Missing '+name);
  const text=sql.slice(start);
  const open=/\bas\s+(\$[\w]*\$)/i.exec(text);
  if(!open)throw Error('Missing routine body for '+name);
  const end=text.indexOf(open[1]+';',open.index+open[0].length);
  if(end<0)throw Error('Unterminated '+name);
  return {ddl:text.slice(0,end+open[1].length+1).replace(/^create or replace function/i,'create function'),
    body:text.slice(open.index+open[0].length,end)};
}
const signature=o=>o.name+'('+o.sig+')';
function checked(o,mode,marker){
  const id=signature(o);
  const block=checkedReadObject(o,mode);
  if(mode==='rollback')return `if obj_description(to_regprocedure(${quote(id)}),'pg_proc')=${quote(marker)} then ${block} end if;`;
  return `was_missing:=to_regprocedure(${quote(id)}) is null;
  ${block}
  if was_missing then comment on function ${id} is ${quote(marker)};end if;`;
}
function trigger(table,name,fn,events,mode,marker){
  const id='lead_routing.'+table, q=x=>quote(x);
  return `select oid into target from pg_trigger where tgrelid=to_regclass(${q(id)}) and tgname=${q(name)};
    if target is null then ${mode==='repair'?`create trigger ${name} before ${events===7?'insert':'insert or update'} on ${id}
      for each row execute function lead_routing.${fn}();
      comment on trigger ${name} on ${id} is ${q(marker)};`:'null;'}
    else
      if not exists(select from pg_trigger t where t.oid=target and t.tgtype=${events} and t.tgenabled='O'
        and not t.tgisinternal and t.tgqual is null and t.tgnargs=0 and t.tgattr=''::int2vector
        and t.tgfoid=to_regprocedure('lead_routing.${fn}()')) then
        raise exception 'Staff inbox trigger differs: ${id}.${name}' using errcode='55000';end if;
      ${mode==='rollback'?`if obj_description(target,'pg_trigger')=${q(marker)} then drop trigger ${name} on ${id};end if;`:''}
    end if;`;
}
export async function recordedStaffInboxSql(mode,extension){
  if(!['repair','rollback','check',...(extension?['postcheck']:[])].includes(mode))throw Error('Unexpected Staff inbox package action');
  const packageMarker=extension?.marker??marker;
  const own=await readFile(new URL('recorded-staff-inbox.sql',import.meta.url),'utf8');
  const dispatcher=await source('20261121005100_phase3_staff_dispatch.sql');
  const finish=await source('20261121006000_phase4_inquiry_facts.sql');
  const objects=[
    [own,'public.app_marketplace_recorded_inbox','text,text,bigint,bigint,timestamptz,text','authenticated'],
    [own,'lead_routing.recorded_consent_write_lock','',''],
    [own,'lead_routing.recorded_staff_reply_stop','',''],
    [dispatcher,'public.app_marketplace_staff_can_dispatch','bigint,uuid,text,text','authenticated'],
    [finish,'public.app_phase4_finish_staff_reply','text,uuid,text,timestamptz','service_role'],
  ].filter(([,name])=>!extension?.omit?.includes(name)).map(([sql,name,sig,role])=>({name,sig,role:role||undefined,kind:'function',ddl:routine(sql,name).ddl}));
  objects.push(...(extension?.objects??[]));
  const earlier=[
    ['20261119233000_central_marketplace_inquiry_intake.sql','public.app_marketplace_staff_scope','text,bigint,bigint'],
    ['202611180008_staff_lead_scope.sql','public.routing_my_scope','text,bigint,bigint'],
    ['20261119232000_central_marketplace_catalog.sql','public.app_marketplace_my_agencies',''],
    ['20261120235900_marketplace_communication_monitoring.sql','lead_routing.agency_inbox_supervisor','text','lead_routing.registered_agency_inbox_supervisor'],
    ['20261121000000_marketplace_agency_admin_access.sql','lead_routing.agency_inbox_supervisor','text'],
    ['20261121000200_marketplace_information_routing.sql','lead_routing.marketplace_directory_staff',''],
    ['20261120010000_marketplace_communication.sql','lead_routing.marketplace_transport_target','bigint'],
    ['20261120032000_marketplace_contact_consent.sql','lead_routing.marketplace_verified_contact','bigint'],
    ['20261120023835_official_whatsapp_takeover_and_preferences.sql','lead_routing.official_whatsapp_preference',''],
  ];
  const deps=await Promise.all(earlier.map(async([file,name,sig,installedName=name])=>{
    const r=routine(await source(file),name),id=installedName+'('+sig+')';
    const sec=/security definer/i.test(r.ddl);
    const setting=/set search_path\s*=\s*([^\n]*?)\s+as\s+\$/i.exec(r.ddl)?.[1];
    if(!setting)throw Error('Unexpected search path: '+name);
    const config=setting==="''"?'search_path=""':'search_path='+setting.split(',').map(x=>x.trim()).join(', ');
    return `if not exists(select from pg_proc p where p.oid=to_regprocedure(${quote(id)}) and p.proowner='postgres'::regrole
      and p.prosecdef=${sec} and p.proconfig=array[${quote(config)}] and md5(p.prosrc)=${quote(checksum(r.body))})
      then raise exception 'Staff inbox prerequisite differs: ${id}' using errcode='55000';end if;`;
  }));
  const hosted=['auth.uid()','auth.jwt()','app_private.session_is_active()',
    ...['thawabet','ayman','srp','mahmuda'].map(a=>'public.app_my_'+a+'_access()')];
  const hostedChecks=hosted.map(sig=>`if not (${hostedAuthorityCondition(sig)}) then raise exception 'Staff inbox hosted authority differs: ${sig}' using errcode='55000';end if;`);
  const sources=[...hostedChecks,...deps].join('\n')+`
    if not exists(select from pg_trigger t where t.tgrelid='lead_routing.message'::regclass and t.tgname='official_whatsapp_preference'
      and t.tgfoid='lead_routing.official_whatsapp_preference()'::regprocedure and t.tgenabled='O' and t.tgtype=7 and md5(pg_get_triggerdef(t.oid))='132204dc48291757e8ea3a0db916a315')
      then raise exception 'Active official WhatsApp preference producer required' using errcode='55000';end if;
    -- PG17 catalog fingerprints of the canonical earlier monitoring migration, including each outbound agency tag.
    if (select count(*) from pg_class c join (values
        ('lead_routing.communication_history','82bdf1991a8ba9ee23e5c9856e2c68d3'),
        ('lead_routing.communication_replies','e1751d24d30cc16baf0d3aa3b99c223a')) v(name,digest)
      on c.oid=to_regclass(v.name) where c.relkind='v' and c.relowner='postgres'::regrole and c.reloptions=array['security_invoker=true']
        and md5(pg_get_viewdef(c.oid))=v.digest and not exists(select from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee<>c.relowner))<>2
      then raise exception 'Scoped earlier communication history differs' using errcode='55000';end if;
    if not exists(select from pg_namespace n where n.nspname='lead_routing' and n.nspowner='postgres'::regrole
       and not has_schema_privilege('anon',n.oid,'create') and not has_schema_privilege('authenticated',n.oid,'create'))
      then raise exception 'Untrusted routing namespace' using errcode='55000';end if;
    perform graph_accepted_at,had_positive_send from lead_routing.marketplace_transport_attempt limit 0;
    perform graph_accepted_at,had_positive_send from lead_routing.send_attempt limit 0;`;
  const triggers=[
    ['marketplace_consent','recorded_consent_write_lock','recorded_consent_write_lock',23],
    ['marketplace_staff_reply','recorded_staff_reply_stop','recorded_staff_reply_stop',7],
    ['marketplace_contact_staff_reply','recorded_staff_reply_stop','recorded_staff_reply_stop',7],
    ...(extension?.triggers??[]),
  ];
  const inventory=objects.map(o=>`raise notice 'Staff inbox object % installed: %',${quote(signature(o))},to_regprocedure(${quote(signature(o))}) is not null;`).join('\n');
  const preflight=extension?sources+'\n'+extension.checks:sources;
  const steps=mode==='check'?preflight+'\n'+inventory:mode==='repair'?[preflight,...objects.map(o=>checked(o,mode,packageMarker)),...triggers.map(t=>trigger(...t,mode,packageMarker))].join('\n'):
    mode==='postcheck'?[preflight,...objects.map(o=>`if to_regprocedure(${quote(signature(o))}) is null then raise exception 'Missing %',${quote(o.name)};end if;`),
      ...triggers.map(t=>`if not exists(select from pg_trigger where tgrelid=to_regclass('lead_routing.${t[0]}') and tgname='${t[1]}') then raise exception 'Missing trigger: ${t[1]}';end if;`+trigger(...t,'check',packageMarker))].join('\n'):
    [...triggers.toReversed().map(t=>trigger(...t,mode,packageMarker)),...objects.toReversed().map(o=>checked(o,mode,packageMarker))].join('\n');
  return `begin${mode==='check'||mode==='postcheck'?' read only':''};set local search_path=pg_catalog;set local lock_timeout='3s';
${extension&&['repair','rollback'].includes(mode)?"select pg_advisory_xact_lock(hashtextextended("+quote(packageMarker)+",0));\n":''}do $staff$ declare target oid;shadow oid;ns name;was_missing boolean;begin
  if current_user<>'postgres' then raise exception 'Trusted installer required' using errcode='42501';end if;
  ${steps}
end $staff$;${mode==='postcheck'?'rollback':'commit'};\n`;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)process.stdout.write(await recordedStaffInboxSql(process.argv[2]));

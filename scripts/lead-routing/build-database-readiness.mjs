// Generate operator-reviewable SQL from checked-in migrations in a disposable database.
// This command has no target connection, reads no credentials, and executes no remote SQL.
// Usage: node scripts/lead-routing/build-database-readiness.mjs ledger check
//        node scripts/lead-routing/build-database-readiness.mjs ledger repair
// Both print standalone SQL. An operator can inspect it and run the check in
// Central Studio. Each repair has its own atomic, separately approved transaction.
// On the measured older schema prepare routing-storage before ledger, and
// failure-fields before failures. Optional report-fields/work-storage only create
// storage. A missing backed handover/consent authority stops report or inbox.
// Repair never replays events, changes cron, or replaces an unrecognized writer.
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {setup} from '../../tests/lead-routing/central-marketplace-fixture.mjs';
import {setupInformationDirectory} from '../../tests/lead-routing/information-routing-fixture.mjs';

const migrations=new URL('../../supabase/migrations/',import.meta.url);
const baseline=['20261120010000','20261120031000','20261120032000','20261120040000','20261120235900',
  '20261121000000','20261121000100','20261121000200','20261121000300','20261121002000','20261121002100'];
export async function referenceDatabase({observedBase=false,db=new PGlite()}={}){
  try{
    const members=await setup(db),subjects=await setupInformationDirectory(db);
    // Only dependencies of the historical migrations are simulated. No fixture-only
    // procedure, table definition or row is ever emitted by the generator.
    await db.exec(`alter table public.staff_list add column name text,add column username text;
      create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
      create table ai_private.delivery_jobs(account_id text,channel text,peer text,conversation_id uuid,incoming_id uuid,event_id text);
      create table public.ai_settings(key text,value text);
      create table public.whatsapp_conversations(id uuid primary key,phone_number text,last_customer_account_id text,assigned_staff text);
      create table public.whatsapp_messages(id uuid primary key,conversation_id uuid,sender_type text,meta_message_id text);
      update lead_routing.master_read_control set organization_id=(select id from public.app_organizations limit 1);`);
    for(const company of ['srp','thawabet','mahmuda','ayman'])await db.exec(`alter table ${company}.staff_list add column name text`);
    const files=(await readdir(migrations)).sort().filter(n=>baseline.includes(n.split('_')[0]) ||
      (!observedBase&&n>='20261121002200'&&n<'20261121007600'&&n.endsWith('.sql')));
    for(const file of files)await db.exec(await readFile(new URL(file,migrations),'utf8'));
    if(observedBase){
      // The earlier upstream WA-only hold/recovery migration is a separate
      // proven producer for this same signed-event table. Preserve its rows/API.
      const retry=await readFile(new URL('20261120105117_marketplace_wa_processing_recovery.sql',migrations),'utf8');
      await db.exec(retry.slice(0,retry.indexOf('-- Operator-only requeue.'))+'commit;');
      const upstream=await readFile(new URL('20261120110500_marketplace_wa_ingress_recovery.sql',migrations),'utf8');
      const marker=upstream.indexOf('-- Preserve the native function OID');
      if(marker<0)throw Error('Review upstream recovery fixture');
      await db.exec(upstream.slice(0,marker)+'commit;');
    }
    await db.exec('set search_path=pg_catalog');
    return {db,members,subjects};
  }catch(e){await db.close();throw e;}
}

const routing=['staff_identity_duty_setup','marketplace_staff_routing_status','marketplace_routing_handover_status','marketplace_routing_offers',
  'marketplace_topic_staff_status','marketplace_agency_staff_gap','marketplace_covered_agencies','marketplace_allocation_gap','marketplace_wait_detail','marketplace_assignment_details'];
const work=['phase5_history_body','phase5_recorded_messages','marketplace_message_rows','marketplace_work_items','marketplace_followup_flags'];
const agencyProfiles=['marketplace_handover_summary','marketplace_work_visible','phase5_inquiry_identity','public.app_marketplace_work_profile'];
const explicit={
  ledger:[...routing,'public.app_master_marketplace_routing_results'],
  failures:['marketplace_channel_failures','public.app_master_marketplace_channel_failures'],
  report:[...routing,...work,'marketplace_contact_command','phase4_human_replies','phase4_staff_roster','phase4_inquiry_facts','phase4_pending_routing','public.app_master_inquiry_report'],
  'inbox-read':[...routing,...work,...agencyProfiles,'public.app_marketplace_work_detail','phase3_work_inbox',
    'public.app_marketplace_agency_messages_v2','public.app_marketplace_staff_messages_v2',
    'public.app_marketplace_work_inbox','public.app_marketplace_inbox_detail','public.app_marketplace_search_inbox'],
  'inbox-reply':['public.app_marketplace_prepare_inbox_reply','public.app_marketplace_staff_can_dispatch'],
};
export const features=['routing-storage','work-storage','failure-fields','report-fields',...Object.keys(explicit)];
const nm=n=>n.includes('.')?n:'lead_routing.'+n;
const fileSql=name=>readFile(new URL(name,migrations),'utf8');
const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
const knownSchemas=['lead_routing','public','app_private','ai_private','auth','thawabet','mahmuda','srp','ayman',
  'thawabet_private','mahmuda_private','srp_private','ayman_private'];
const producerGuards={
  'inbox-reply':['phase5_check_reply_owner','phase5_guard_website_reply','phase5_lock_consent_write','phase5_message_contact_preference','phase5_channel_stopped'],
};
const external={
  ledger:['public.app_master_routing_overview'],
  failures:['require_marketplace_master'],
  report:['require_marketplace_master'],
  'inbox-read':['public.app_marketplace_staff_scope','agency_inbox_supervisor','communication_history'],
  'inbox-reply':['public.app_marketplace_work_inbox','public.app_marketplace_inbox_detail','public.app_marketplace_staff_scope','public.app_marketplace_staff_reply',
    'public.app_marketplace_contact_reply','marketplace_verified_contact','marketplace_transport_target','public.app_marketplace_channel_settings',
    'phase5_guard_website_reply','phase5_check_reply_owner','phase5_message_contact_preference','public.app_marketplace_web_preference'],
};

// Central Studio, read-only 2026-11-21. Definition hashes were taken with
// search_path=pg_catalog. Never replace, re-own or grant these authorities.
const hosted={
  'auth.uid()':['ea3b41bf29e2ad573067939329aa088e','supabase_auth_admin',false,true,true,true],
  'auth.jwt()':['20054548ba2003f61a6bcb472175700b','supabase_auth_admin',false,true,true,true],
  'app_private.session_is_active()':['573189a81cfbb1e6047ad6a29076efb0','postgres',true,false,true,false],
  'app_private.master_identity(uuid,uuid)':['a923de98fe127357c1133319844bc85a','postgres',true,false,false,false],
  'ai_private.customer_chat_eligible(text)':['a0764e9d42afddcb65127aafcced93f9','postgres',true,false,false,false],
  'public.app_my_srp_access()':['c74b5551f8b8a0a5373fa7f70afdbc95','postgres',true,false,true,false],
  'public.app_my_thawabet_access()':['10e67e816c75206898175940a783c7c5','postgres',true,false,true,true],
  'public.app_my_mahmuda_access()':['aaecfe7991f939c79817629d133a33d0','postgres',true,false,true,false],
  'public.app_my_ayman_access()':['1a41603bf7ef0325ccb3f14d7778efa9','postgres',true,false,true,false],
};
const hostedProbe=key=>`(select jsonb_build_array(md5(pg_get_functiondef(p.oid)),pg_get_userbyid(p.proowner),p.prosecdef,
  has_function_privilege('anon',p.oid,'EXECUTE'),has_function_privilege('authenticated',p.oid,'EXECUTE'),
  has_function_privilege('service_role',p.oid,'EXECUTE')) from pg_proc p where p.oid=to_regprocedure(${quote(key)}))`;
export function hostedAuthorityCondition(key){
  if(!Object.hasOwn(hosted,key))throw Error('Unpinned hosted authority: '+key);
  return hostedProbe(key)+' is not distinct from '+quote(JSON.stringify(hosted[key]))+'::jsonb';
}
const oldLedger={key:'public.app_master_marketplace_routing_results(uuid,text,text,bigint)',definition:'4028a6b592ac201fce97afd4341d8eaf',body:'3083177eb5ef952ed35d9a33fe37ec0d'};
const acl = (column,owner,kind) => `(select coalesce(jsonb_agg(jsonb_build_array(case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
  a.privilege_type,a.is_grantable) order by a.grantee=0,pg_get_userbyid(a.grantee)::text collate "C",a.privilege_type collate "C"),'[]') from
  aclexplode(coalesce(${column},acldefault('${kind}',${owner}))) a where a.grantee<>${owner})`;
const policy = oid => `(select coalesce(jsonb_agg(jsonb_build_array(polname,polcmd,polpermissive,
  (select jsonb_agg(case when role=0 then 'PUBLIC' else pg_get_userbyid(role) end order by role) from unnest(polroles) role),
  pg_get_expr(polqual,polrelid),pg_get_expr(polwithcheck,polrelid)) order by polname),'[]') from pg_policy where polrelid=${oid})`;
const fnQuery=`select p.oid::int oid,p.oid::regprocedure::text key,n.nspname||'.'||p.proname name,'function' kind,p.prosrc body,
  pg_get_functiondef(p.oid) ddl,md5(pg_get_functiondef(p.oid)) fingerprint,${acl('p.proacl','p.proowner','f')} acl
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname=any($1) and p.prokind='f'`;
const relQuery=`select c.oid::int oid,n.nspname||'.'||c.relname key,n.nspname||'.'||c.relname name,
  case c.relkind when 'v' then 'view' else 'table' end kind,case when c.relkind='v' then pg_get_viewdef(c.oid) else '' end body,
  case when c.relkind='v' then md5(pg_get_viewdef(c.oid)) end fingerprint,${acl('c.relacl','c.relowner','r')} acl,
  coalesce(c.reloptions,'{}') options,c.relrowsecurity rls,c.relforcerowsecurity force,${policy('c.oid')} policies,
  (select jsonb_object_agg(a.attname,format_type(a.atttypid,a.atttypmod)) from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped) cols
  from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname=any($1) and c.relkind in ('r','p','v')`;

function grants(o){
  const kind=o.kind==='function'?'function':'table';
  if(o.acl.some(([r,p,withGrant])=>r!=='authenticated'||p!=='EXECUTE'||withGrant))throw Error('Unexpected source ACL '+o.key);
  return 'revoke all on '+kind+' '+o.key+' from public,anon,authenticated,service_role;'+
    (o.acl.length?' grant execute on function '+o.key+' to authenticated;':'');
}
function functionMatches(o){
  return `exists(select from pg_proc p where p.oid=to_regprocedure(${quote(o.key)}) and md5(pg_get_functiondef(p.oid))=${quote(o.fingerprint)}
    and ${acl('p.proacl','p.proowner','f')}=${quote(JSON.stringify(o.acl))}::jsonb)`;
}
function relationMatches(o){
  return `exists(select from pg_class c where c.oid=to_regclass(${quote(o.key)}) and c.relkind='v' and md5(pg_get_viewdef(c.oid))=${quote(o.fingerprint)}
    and coalesce(c.reloptions,'{}')=${quote('{'+o.options.join(',')+'}')}::text[] and ${acl('c.relacl','c.relowner','r')}=${quote(JSON.stringify(o.acl))}::jsonb)`;
}
const word=s=>new RegExp('\\b'+s+'\\b','i');
const triggerSql=`select t.tgname,t.tgrelid::regclass::text rel,t.tgfoid::regprocedure::text fn,md5(pg_get_triggerdef(t.oid)) fingerprint
  from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='lead_routing' and not t.tgisinternal`;
const emitCheck=(test,label)=>`if (${test}) is not true then problems:=array_append(problems,${quote(label)}); end if;`;
const accessManaged=o=>o.name.startsWith('lead_routing.')||(o.name.startsWith('public.app_')&&!o.name.startsWith('public.app_my_')||o.name.startsWith('public.routing_'));

// Only the exact private storage additions needed by these reads are prepared.
// Neither the Phase 2 allocator nor any worker, historical DML or send trigger is installed.
async function storage(db,feature,repair){
  const routing=feature==='routing-storage',table='lead_routing.'+(routing?'marketplace_staff_topic':'marketplace_inquiry_work');
  const source=await fileSql(routing?'20261121004000_phase2_waiting_lead_allocation.sql':'20261121005000_phase3_assigned_inquiry_work.sql');
  const start=source.indexOf('create table '+table),end=source.indexOf(');',start);
  if(start<0||end<start)throw Error('Review source for '+table);
  const create=source.slice(start,end+2);
  const attr=(r)=>`(select jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,
    pg_get_expr(d.adbin,d.adrelid)) order by a.attnum) from pg_attribute a left join pg_attrdef d on (d.adrelid,d.adnum)=(a.attrelid,a.attnum)
    where a.attrelid=${r} and a.attnum>0 and not a.attisdropped)`;
  // PG18 also records NOT NULL in pg_constraint. PG17 and PG18 both expose
  // the enforced column flag through pg_attribute.attnotnull, checked above.
  const keys=(r)=>`(select jsonb_agg(jsonb_build_array(pg_get_constraintdef(oid),convalidated) order by pg_get_constraintdef(oid) collate "C")
    from pg_constraint where conrelid=${r} and contype<>'n')`;
  const reg='to_regclass('+quote(table)+')';
  const reference=(await db.query(`select ${attr(reg)} cols,${keys(reg)} keys`)).rows[0];
  const owner="(select proowner from pg_proc where oid=to_regprocedure('public.app_master_routing_overview(uuid,text,text,bigint)') and pg_get_userbyid(proowner)='postgres')";
  const complete=`exists(select from pg_class c where c.oid=${reg} and c.relkind='r' and c.relowner=${owner}
    and c.relrowsecurity and not c.relforcerowsecurity and ${acl('c.relacl','c.relowner','r')}='[]'::jsonb and ${policy('c.oid')}='[]'::jsonb)
    and ${attr(reg)}=${quote(JSON.stringify(reference.cols))}::jsonb and ${keys(reg)}=${quote(JSON.stringify(reference.keys))}::jsonb`;
  const privileges=`alter table ${table} enable row level security; revoke all on ${table} from public,anon,authenticated,service_role;`;
  const checks=[emitCheck(owner+' is not null','existing trusted Master owner'),emitCheck(reg+' is null or ('+complete+')','existing storage differs: '+table)];
  const mutations=[`if ${reg} is null then execute ${quote(create)}; execute ${quote(privileges)}; end if;`];
  const absent=[`if ${reg} is null then raise notice 'absent addable table: %',${quote(table)}; end if;`];
  const post=[emitCheck(complete,'storage postcondition '+table)];
  for(const name of (routing?['staff','conversation','marketplace_service']:['staff','conversation'])){
    checks.push(emitCheck(`exists(select from pg_class c where c.oid=to_regclass('lead_routing.${name}') and c.relkind='r'
      and c.relowner=${owner} and c.relrowsecurity and ${acl('c.relacl','c.relowner','r')}='[]'::jsonb)`,'base owner/RLS/ACL '+name));
  }
  if(repair)checks.push(emitCheck('current_user::regrole::oid='+owner,'installer must be the existing trusted RPC owner'));
  if(routing){
    for(const [rel,col] of [['conversation','marketplace_wait_reason'],['staff','topic_mode']]){
      const r=quote('lead_routing.'+rel),c=quote(col);
      const shape=`select format_type(a.atttypid,a.atttypmod) typ,a.attnotnull nn,pg_get_expr(d.adbin,d.adrelid) def
        from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attrelid=to_regclass(${r}) and a.attname=${c} and not a.attisdropped`;
      const expected=(await db.query(shape)).rows[0];
      const equal=`exists(select from (${shape}) f where to_jsonb(f)=${quote(JSON.stringify(expected))}::jsonb)`;
      const exists=`exists(${shape})`;
      checks.push(emitCheck('not ('+exists+') or '+equal,'existing column differs '+rel+'.'+col));
      absent.push(`if not ${exists} then raise notice 'absent addable column: %',${quote(rel+'.'+col)}; end if;`);
      const add=col==='topic_mode'?"topic_mode text not null default 'all' check(topic_mode in ('all','selected'))":"marketplace_wait_reason text";
      mutations.push(`if not ${exists} then alter table lead_routing.${rel} add column ${add}; end if;`);
      post.push(emitCheck(equal,'column postcondition '+col));
      if(col==='topic_mode'){
        const src=(await db.query("select pg_get_constraintdef(oid) val from pg_constraint where conrelid='lead_routing.staff'::regclass and conname='staff_topic_mode_check'")).rows[0].val;
        const valid=`exists(select from pg_constraint where conrelid=to_regclass('lead_routing.staff') and contype='c' and convalidated and pg_get_constraintdef(oid)=${quote(src)})`;
        checks.push(emitCheck('not ('+exists+') or '+valid,'topic mode check'));post.push(emitCheck(valid,'topic mode check'));
      }
    }
  }
  const gate="if cardinality(problems)>0 then raise exception using errcode='55000',message='Storage prerequisites differ',detail=array_to_string(problems,E'\\n'); end if;";
  return '-- '+feature+' / '+(repair?'additive storage repair':'read-only storage preflight')+'\n'+
    'begin'+(repair?'':' read only')+";\nset local search_path=pg_catalog;\nset local lock_timeout='3s';\ndo $storage$ declare problems text[]:=array[]::text[];begin\n"+
    [...checks,...(repair?[]:absent),gate,...(repair?[...mutations,...post,gate]:[])].join('\n')+'\nend $storage$;\ncommit;\n';
}

async function evidenceFields(db,feature,repair){
  const clocks=feature==='report-fields';
  const fieldMap=clocks?{send_attempt:['graph_accepted_at','meta_sent_at','had_positive_send'],
    marketplace_transport_attempt:['graph_accepted_at','meta_sent_at','had_positive_send','known_by']}:{marketplace_page_send:['review_at'],marketplace_contact_staff_reply:['review_at'],
    marketplace_transport_attempt:['provider_error_code','dispatch_problem'],
    send_attempt:['review_at','provider_error_code','dispatch_problem']};
  const checks=[],mutations=[],post=[],absent=[];
  const anchor="(select proowner from pg_proc where oid=to_regprocedure('public.app_master_routing_overview(uuid,text,text,bigint)') and pg_get_userbyid(proowner)='postgres')";
  if(repair)checks.push(emitCheck('current_user::regrole::oid='+anchor,'trusted installer'));
  for(const [rel,fields] of Object.entries(fieldMap)){
    const target='lead_routing.'+rel,reg='to_regclass('+quote(target)+')';
    checks.push(emitCheck(`exists(select from pg_class c where c.oid=${reg} and c.relkind='r' and c.relowner=${anchor}
      and c.relrowsecurity and ${acl('c.relacl','c.relowner','r')}='[]'::jsonb)`,'existing private ledger '+target));
    for(const field of fields){
      const flag=field==='had_positive_send',t=flag?'boolean':field==='review_at'||clocks?'timestamp with time zone':'text';
      const q=`select format_type(atttypid,atttypmod) typ,a.attnotnull nn,pg_get_expr(d.adbin,d.adrelid) def,a.attgenerated gen from pg_attribute a
        left join pg_attrdef d on (d.adrelid,d.adnum)=(a.attrelid,a.attnum)
        where attrelid=${reg} and attname=${quote(field)} and attnum>0 and not attisdropped`;
      const expected=`typ=${quote(t)} and nn=${flag} and def is not distinct from ${flag?"'false'":"null"} and gen=''`;
      if(!(await db.query(`select from (${q}) x where ${expected}`)).rows.length)throw Error('Review evidence field '+target+'.'+field);
      const exists='exists('+q+')',equal=`exists(select from (${q}) x where ${expected})`;
      checks.push(emitCheck('not ('+exists+') or '+equal,'existing evidence column '+target+'.'+field));
      absent.push(`if not ${exists} then raise notice 'absent addable evidence field: %',${quote(target+'.'+field)}; end if;`);
      mutations.push(`if not ${exists} then alter table ${target} add column ${field} ${t}${flag?' not null default false':''}; end if;`);
      post.push(emitCheck(equal,'failure column postcondition '+target+'.'+field));
    }
  }
  const gate="if cardinality(problems)>0 then raise exception using errcode='55000',message='Failure field prerequisites differ',detail=array_to_string(problems,E'\\n'); end if;";
  return (clocks?'-- Observed-clock storage from 02200 / 06000. An absent timestamp stays NULL.':'-- Nullable evidence fields from 07200 / 07300. Preserve absent historical diagnostics as NULL.')+'\n'+
    'begin'+(repair?'':' read only')+";\nset local search_path=pg_catalog;\nset local lock_timeout='3s';\ndo $fields$ declare problems text[]:=array[]::text[];begin\n"+
    [...checks,...(repair?[]:absent),gate,...(repair?[...mutations,...post,gate]:[])].join('\n')+'\nend $fields$;\ncommit;\n';
}
const viewSources={
  staff_identity_duty_setup:['20261121000300_marketplace_setup_editor.sql','staff_duty_setup'],
  marketplace_assignment_details:['20261121004200_phase2_routing_dashboard.sql'],
  phase5_recorded_messages:['20261121007000_phase5_inquiry_identity_consent.sql','marketplace_message_rows'],
  marketplace_message_rows:['20261121007500_phase5_master_inquiry_history.sql'],
  marketplace_work_items:['20261121005000_phase3_assigned_inquiry_work.sql'],
  phase4_human_replies:['20261121006000_phase4_inquiry_facts.sql'],
  phase4_staff_roster:['20261121006000_phase4_inquiry_facts.sql'],
  phase4_inquiry_facts:['20261121006000_phase4_inquiry_facts.sql'],
  phase5_inquiry_identity:['20261121007000_phase5_inquiry_identity_consent.sql'],
  marketplace_channel_failures:['20261121007300_phase5_channel_failure_review.sql'],
};
async function sourceView(o){
  const target=o.name.split('.')[1],[file,original=target]=viewSources[target]||[];
  if(!file)throw Error('No reviewed canonical view '+o.name);
  const source=await fileSql(file);
  const header=new RegExp('^create (?:or replace )?view lead_routing\\.'+original+'\\b','im');
  const match=header.exec(source);
  if(!match)throw Error('Missing view in '+file);
  const end=source.indexOf(';\n',match.index);
  if(end===-1)throw Error('Unterminated view '+o.name);
  return source.slice(match.index,end+1).replace(header,'create view '+o.name);
}

export async function generate(db,feature,{repair=false}={}){
  if(!features.includes(feature))throw Error('Unknown feature '+feature);
  if(feature==='routing-storage'||feature==='work-storage')return storage(db,feature,repair);
  if(feature==='failure-fields'||feature==='report-fields')return evidenceFields(db,feature,repair);
  const funcs=(await db.query(fnQuery,[knownSchemas])).rows, relations=(await db.query(relQuery,[knownSchemas])).rows;
  const objects=[...funcs,...relations],byName=new Map();
  for(const o of objects){const list=byName.get(o.name)||[];list.push(o);byName.set(o.name,list);}
  const fetchName=n=>{const found=byName.get(nm(n));if(!found)throw Error('Unknown reference object '+n);return found;};
  const install=new Set(explicit[feature].flatMap(fetchName)),needed=new Set(),visits=new Set(),sorted=[],columns=new Map();
  const triggers=(await db.query(triggerSql)).rows.filter(t=>(producerGuards[feature]||[]).includes(t.tgname));
  if((producerGuards[feature]||[]).some(n=>!triggers.some(t=>t.tgname===n)))throw Error('Missing source guard');
  const directView=(await db.query(`select r.ev_class::int src,d.refclassid::regclass::text cls,d.refobjid::int dest,a.attname col
    from pg_rewrite r join pg_depend d on d.classid='pg_rewrite'::regclass and d.objid=r.oid and r.ev_class<>d.refobjid
    left join pg_attribute a on d.refclassid='pg_class'::regclass and a.attrelid=d.refobjid and a.attnum=d.refobjsubid
    where d.refclassid in ('pg_class'::regclass,'pg_proc'::regclass)`)).rows;
  const addCols=(obj,cols)=>{const saved=columns.get(obj)||new Set();for(const c of cols)saved.add(c);columns.set(obj,saved);};
  function visit(o){
    if(visits.has(o))return;visits.add(o);needed.add(o);
    if(o.kind==='table')return;
    // Platform/Auth functions and simulated external CRM definitions are never
    // exported or pinned to fixture implementations.
    if(!accessManaged(o))return;
    if(o.kind==='view'){
      for(const d of directView.filter(d=>d.src===o.oid)){
        const dep=(d.cls==='pg_proc'?funcs:relations).find(p=>p.oid===d.dest);
        if(dep){if(d.col)addCols(dep,[d.col]);visit(dep);}
      }
    }else{
      // Resolve schema-qualified calls and table references plus the search_path
      // convention of these reviewed routines. Unknown dynamic foundational CRM
      // authority is separately attested by the operator, never recreated.
      const body=o.body.replace(/--[^\n]*/g,'').replace(/\/\*[\s\S]*?\*\//g,'');
      for(const match of body.matchAll(/\b(?:([a-z_][\w]*)\.)?([a-z_][\w]*)\s*\(/gi)){
        const key=match[2].toLowerCase(),schema=match[1]?.toLowerCase();
        const targets=schema?byName.get(schema+'.'+key):byName.get('lead_routing.'+key);
        for(const dep of targets||[])if(dep.kind==='function')visit(dep);
      }
      const refs=new Set();
      for(const match of body.matchAll(/\b(?:from|join|update|into|using)\s+(?:only\s+)?(?:([a-z_][\w]*)\.)?([a-z_][\w]*)\b/gi))
        refs.add((match[1]||'lead_routing')+'.'+match[2]);
      for(const match of body.matchAll(/\b(\w+)\.(\w+)\s*%rowtype/gi))refs.add(match[1]+'.'+match[2]);
      // The source function returns NULL when this explicitly optional feature is absent.
      if(o.name==='lead_routing.marketplace_routing_handover_status')refs.delete('lead_routing.marketplace_handover');
      for(const key of refs)for(const dep of byName.get(key)||[])if(dep.kind!=='function'){
        addCols(dep,Object.keys(dep.cols||{}).filter(c=>word(c).test(body)));visit(dep);
      }
    }
    if(install.has(o))sorted.push(o);
  }
  for(const o of install)visit(o);
  if(feature.startsWith('inbox-'))for(const agency of ['ayman','mahmuda','srp','thawabet']){
    for(const o of fetchName('public.app_my_'+agency+'_access'))visit(o);
  }
  for(const n of external[feature]||[])for(const o of fetchName(n))visit(o);
  for(const tr of triggers){const fn=funcs.find(o=>o.key===tr.fn);if(!fn)throw Error(tr.fn);visit(fn);}
  const anchor="(select proowner from pg_proc where oid=to_regprocedure('public.app_master_routing_overview(uuid,text,text,bigint)') and pg_get_userbyid(proowner)='postgres')";
  const checks=[emitCheck(anchor+' is not null','existing Master authorization owner anchor')],creates=[],verified=[];
  checks.push(emitCheck(`exists(select from pg_namespace n where n.nspname='lead_routing' and n.nspowner=${anchor}
    and not has_schema_privilege('anon',n.oid,'CREATE') and not has_schema_privilege('authenticated',n.oid,'CREATE'))`,'protected private routing schema'));
  if(repair) checks.push(emitCheck("current_user::regrole::oid="+anchor,'installer must be the existing trusted RPC owner'));
  for(const o of needed){
    if(!accessManaged(o)&&o.kind==='function'){
      const expected=hosted[o.key];if(!expected)throw Error('Unattested external authority '+o.key);
      checks.push(emitCheck(hostedProbe(o.key)+' is not distinct from '+quote(JSON.stringify(expected))+'::jsonb','hosted authority '+o.key));continue;
    }
    if(o.kind==='table'){
      const requirePrivacy=o.name.startsWith('lead_routing.');
      const required=[...columns.get(o)||[]].sort();
      let cond=`exists(select from pg_class c where c.oid=to_regclass(${quote(o.key)}) and c.relkind in ('r','p')`;
      if(requirePrivacy)cond+=` and c.relowner=${anchor} and c.relrowsecurity=${o.rls} and c.relforcerowsecurity=${o.force}
        and ${acl('c.relacl','c.relowner','r')}=${quote(JSON.stringify(o.acl))}::jsonb and ${policy('c.oid')}=${quote(JSON.stringify(o.policies))}::jsonb`;
      cond+=')';
      checks.push(emitCheck(cond,'base relation or security '+o.key));
      if(required.length)checks.push(emitCheck(`not exists(select from jsonb_each_text(${quote(JSON.stringify(Object.fromEntries(required.map(c=>[c,o.cols[c]]))))}::jsonb) d
        where not exists(select from pg_attribute a where a.attrelid=to_regclass(${quote(o.key)}) and not a.attisdropped and a.attname=d.key and format_type(a.atttypid,a.atttypmod)=d.value))`,'base column signatures '+o.key+' ('+required.join(', ')+')'));
      continue;
    }
    const exists=(o.kind==='function'?'to_regprocedure':'to_regclass')+'('+quote(o.key)+') is not null';
    const equal=o.kind==='function'?functionMatches(o):relationMatches(o);
    if(!install.has(o)){
      const src=o.kind==='function'?'pg_proc':'pg_class',own=o.kind==='function'?'proowner':'relowner';
      checks.push(emitCheck(equal+' and (select '+own+' from '+src+' where oid='+(o.kind==='function'?'to_regprocedure':'to_regclass')+'('+quote(o.key)+'))='+anchor,'prerequisite definition / ACL / owner '+o.key));continue;
    }
    const owner=o.kind==='function'?('select proowner from pg_proc where oid=to_regprocedure('+quote(o.key)+')'):
      ('select relowner from pg_class where oid=to_regclass('+quote(o.key)+')');
    const prior=o.key===oldLedger.key?' or ('+functionMatches({...o,fingerprint:oldLedger.definition})+
      ' and (select md5(prosrc) from pg_proc where oid=to_regprocedure('+quote(o.key)+'))='+quote(oldLedger.body)+')':'';
    checks.push(emitCheck('not ('+exists+') or (('+equal+prior+') and ('+owner+')='+anchor+')','existing definition / ACL / owner '+o.key));
    if(o.kind==='function'){
      const allowed=(byName.get(o.name)||[]).filter(x=>x.kind==='function').map(x=>quote(x.key));
      checks.push(emitCheck(`not exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname||'.'||p.proname=${quote(o.name)} and p.oid::regprocedure::text not in (${allowed.join(',')}))`,'unreviewed overload '+o.name));
    }
    verified.push(emitCheck(equal+' and ('+owner+')='+anchor,'postcondition '+o.key));
  }
  for(const t of triggers){
    checks.push(emitCheck(`exists(select from pg_trigger where tgrelid=to_regclass(${quote(t.rel)}) and tgname=${quote(t.tgname)}
      and tgenabled in ('O','A') and md5(pg_get_triggerdef(oid))=${quote(t.fingerprint)})`,'required active producer/consent/owner trigger '+t.rel+'.'+t.tgname));
  }
  for(const o of sorted){
    const ddl=o.kind==='function'?o.ddl.replace(/^CREATE OR REPLACE FUNCTION /,'CREATE FUNCTION '):
      await sourceView(o);
    if(o.kind==='view'&&!o.options.includes('security_invoker=true'))throw Error('Unsafe source view '+o.key);
    const lookup=o.kind==='function'?'to_regprocedure':'to_regclass';
    const scope=o.kind==='view'?"set local search_path=pg_catalog,lead_routing; ":"";
    const reset=o.kind==='view'?" set local search_path=pg_catalog;":"";
    const forward=o.key===oldLedger.key?` elsif ${functionMatches({...o,fingerprint:oldLedger.definition})}
      and (select md5(prosrc) from pg_proc where oid=to_regprocedure(${quote(o.key)}))=${quote(oldLedger.body)}
      then execute ${quote(o.ddl)};`:'';
    creates.push(`if ${lookup}(${quote(o.key)}) is null then ${scope}execute ${quote(ddl)};${reset} execute ${quote(grants(o))};${forward} end if;`);
  }
  const head='-- '+feature+' / '+(repair?'additive repair':'read-only prerequisite inventory')+'\n'+
    '-- Generated only from the reviewed repository. No queue replay, mutating RPC call or data backfill.\n'+
    '-- Re-run the inventory in a fresh target session immediately before separately approved installation.\n';
  const problemCount=`if cardinality(problems)>0 then raise exception using errcode='55000',message='Database readiness prerequisites differ',detail=array_to_string(problems,E'\\n'); end if;`;
  const start=`begin${repair?'':' read only'};\nset local search_path=pg_catalog;\nset local lock_timeout='3s';\n`;
  const absent=sorted.map(o=>`if ${o.kind==='function'?'to_regprocedure':'to_regclass'}(${quote(o.key)}) is null then raise notice 'absent addable object: %',${quote(o.key)}; end if;`);
  const parts=[...checks,...(repair?[problemCount,...creates,...verified,problemCount]:[...absent,problemCount])];
  return head+start+'do $repair$\ndeclare problems text[]:=array[]::text[];\nbegin\n'+parts.join('\n')+'\nend $repair$;\ncommit;\n';
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [feature,mode]=process.argv.slice(2);
  if(!features.includes(feature)||!['check','repair'].includes(mode))throw Error('Usage: node scripts/lead-routing/build-database-readiness.mjs <'+features.join('|')+'> <check|repair>');
  const {db}=await referenceDatabase();
  try{process.stdout.write(await generate(db,feature,{repair:mode==='repair'}));}finally{await db.close();}
}

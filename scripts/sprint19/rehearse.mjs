import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdtemp,mkdir,rm,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {sourceNames,withholdSources} from './hosted-shape.fixture.mjs';
import {renderStageRecovery} from './render-stage-recovery.mjs';
import {seedSprint18,signInWorkflow,leaderId,firstMemberId,masterId,auditCentralId,agencyAdminId,marketingId,opsId} from '../../tests/fixtures/sprint18-workflows.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const sqlPath=(sub,file)=>join(root,'supabase',sub,file);
const digest=value=>createHash('sha256').update(value).digest('hex');
const catalogSql=await readFile(new URL('catalog.sql',import.meta.url),'utf8');
const stageSql=await readFile(new URL('stage-check.sql',import.meta.url),'utf8');
const names=(await readdir(sqlPath('migrations',''))).filter(name=>/^\d{14}_sprint1[1-8]_.*\.sql$/.test(name)).sort();
assert.equal(names.length,15);
const contents=new Map(await Promise.all(names.map(async f=>[f,await readFile(sqlPath('migrations',f),'utf8')])));
const sourcesBySha=new Map([...contents].map(([name,sql])=>[digest(sql),name]));
const exec=promisify(execFile);
const quote=value=>"'"+value.replaceAll("'","''")+"'";
const roles=['anon','authenticated','service_role','public_execute'];
const shaPattern=/^[a-f0-9]{64}$/;

export function makeAccessSQL(catalog,restore) {
  assert.equal(catalog.length,39);
  const sequence=catalog.toSorted((a,b)=>a.name.localeCompare(b.name));if(!restore)sequence.reverse();
  const entries=sequence.map(r=>{
    assert.match(r.name,/^s1[1-8]_[a-z_]+$/);assert.match(r.identity,/^public\.s1[1-8]_[a-z_]+\([a-z0-9, \[\]]*\)$/);
    assert.match(r.definition_sha256,shaPattern);
    return '('+quote(r.identity)+','+quote(r.definition_sha256)+')';
  });
  // Lock and verify the entire reviewed list in one change window; grant/REVOKE alone is not session cancellation.
  return [
    '-- Central qxuxaymcsrjpzjserwzd. Exact completed 39-contract release only. Requires change-window approval.',
    '-- Stop API traffic to these RPCs and drain in-flight requests before executing this transaction.',
    'begin;', "set local lock_timeout='5s';","set local statement_timeout='30s';","set local search_path=pg_catalog;",
    'do $guard$ declare item record; fn oid; begin',
    ' for item in select * from (values '+entries.join(',\n')+') as v(identity, expected) loop',
    '   fn:=to_regprocedure(item.identity);',
    "   if fn is null or (select encode(sha256(convert_to(replace(pg_get_functiondef(fn),chr(13)||chr(10),chr(10)),'UTF8')),'hex'))<>item.expected",
    "    or has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('service_role',fn,'EXECUTE')",
    "    or exists(select from pg_proc p, lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid=fn and a.grantee=0 and a.privilege_type='EXECUTE')",
    "    or has_function_privilege('authenticated',fn,'EXECUTE') is distinct from "+String(!restore),
    "   then raise exception 'Unexpected definition or grants on %',item.identity; end if;",
    "   execute format('"+(restore?"GRANT EXECUTE ON FUNCTION %s TO authenticated":"REVOKE EXECUTE ON FUNCTION %s FROM authenticated")+"',fn::regprocedure);",
    "   if has_function_privilege('authenticated',fn,'EXECUTE') is distinct from "+String(restore)+" then raise exception 'Inherited grant or unsuccessful change on %',item.identity; end if;",
    ' end loop; end $guard$;', "notify pgrst,'reload schema';",'commit;','',
  ].join('\n');
}

const fingerprintTables=['app_private.s11_audit','app_private.s11_agency_grants','app_private.s12_agency_history','app_private.s14_invitations',
  'app_private.s15_posted_requests','app_private.s16_marketing_events','app_private.s18_tasks','app_private.s18_history','app_private.s18_receipt_terms',
  'public.money_receipts','public.passport_list','public.app_record_ownership','auth.users'];
async function snapshots(client) {
 const result={};
 for(const table of fingerprintTables) {
   const {rows:[x]}=await client.query("select count(*)::int n, encode(sha256(convert_to(coalesce(string_agg(to_jsonb(r)::text,chr(10) order by to_jsonb(r)::text),''),'UTF8')),'hex') digest from "+table+" r");
   result[table]=x;
 }
 return result;
}

async function objectMetadata(client) {
 const {rows}=await client.query(`select n.nspname ns,p.proname name,p.prosrc body,
  p.oid::regprocedure::text identity,oidvectortypes(p.proargtypes) types
  from pg_proc p join pg_namespace n on p.pronamespace=n.oid where n.nspname in ('public','app_private','lead_routing','receipt_accounts_private','auth')`);
 const functions=new Map(rows.map(x=>[x.ns+'.'+x.name,x]));
 const relations=(await client.query(`select n.nspname||'.'||c.relname name from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname in ('public','app_private','lead_routing','receipt_accounts_private','auth','storage') and c.relkind in ('r','p','v','m')`)).rows;
 const tables=new Set(relations.map(x=>x.name));
 function trace(name) {
   const visited=new Set(), dependencies=new Set(), unresolved=new Set();
   function visit(q) {
    if(visited.has(q))return;visited.add(q);
    const f=functions.get(q);if(!f)return;
    for(const match of f.body.matchAll(/\b(public|app_private|lead_routing|receipt_accounts_private|auth|storage)\.([a-z][\da-z_]*)\b/gi)){
      const target=match[0].toLowerCase();
      if(tables.has(target))dependencies.add(target);
      else if(functions.has(target))visit(target);
      else unresolved.add(target);
    }
   }
   visit(name);visited.delete(name);
   return {functions:[...visited].sort(),relations:[...dependencies].sort(),additionalQualifiedNames:[...unresolved].sort()};
 }
 return {functions,trace};
}

export async function rehearse({pgBin=process.env.PROBASH_TEST_PG_BIN,pgDriver=process.env.PROBASH_TEST_PG_CLIENT,output,providerDefaults=false,missingNative=false}={}) {
 assert.ok(pgBin&&pgDriver,'Provide paths to the approved local PostgreSQL binaries and pg client module');
 const {default:{Client}}=await import(pathToFileURL(resolve(pgDriver)));
 const home=await mkdtemp('/tmp/pl19-'),data=join(home,'pg'),socket=join(home,'s'),pw=join(home,'pw');
 const password=randomBytes(24).toString('hex'),steps=[],structural=[],stages=[];
 const binary=(file,args)=>exec(join(pgBin,file),args,{env:{PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'},timeout:60000});
 let started=false,client;
 try{
  await mkdir(socket,{mode:0o700});await writeFile(pw,password,{mode:0o600});
  await binary('initdb',['-D',data,'-U','postgres','--no-locale','--encoding=UTF8','--auth-host=reject','--auth-local=scram-sha-256','--pwfile='+pw]);await rm(pw);
  await writeFile(join(data,'postgresql.auto.conf'),"listen_addresses=''\nunix_socket_directories='"+socket+"'\nunix_socket_permissions=0700\nport=34569\nstatement_timeout='30s'\n");
  await binary('pg_ctl',['-D',data,'-l',join(home,'postgres.log'),'-w','start']);started=true;
  client=new Client({host:socket,port:34569,database:'postgres',user:'postgres',password});await client.connect();
  const ops=names.find(x=>x.includes('sprint15_operations'));
  async function stage(name){
   let observed;
   await client.query('begin');
   try{
    await client.query('set local search_path=pg_catalog');
    const expected=(await client.query(stageSql)).rows;
    const publicRows=(await client.query(catalogSql)).rows;
    for(const r of publicRows){
     assert.deepEqual(roles.map(k=>r[k]),[false,true,false,false],name+' '+r.name);
     const f=await client.query("select p.oid::regprocedure::text as signature from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=$1",[r.name]);
     assert.equal(f.rows.length,1);
     await client.query('revoke execute on function '+f.rows[0].signature+' from authenticated');
    }
    observed={name,expected,closed:(await client.query(stageSql)).rows,rpcCount:publicRows.length};
   }finally{await client.query('rollback');}
   await client.query(renderStageRecovery(observed,false));
   await client.query(renderStageRecovery(observed,true));
   stages.push(observed);steps.push(name);
  }
  const compiled=[];
  async function applyFile(name){
    const restore=missingNative?await withholdSources(client):null;
    try{
      await client.query(contents.get(name));compiled.push({name,compiled:true});
    }catch(error){
      await client.query('rollback');if(!missingNative)throw error;
      compiled.push({name,compiled:false,code:error.code,message:error.message});
    }finally{if(restore)await restore();}
    if(!compiled.at(-1).compiled)await client.query(contents.get(name)); // only supplies downstream fixture context for subsequent independent probes
    await stage(name);
  }
  const fixture={query:(...args)=>client.query(...args),exec:async sql=>{
    const matched=sourcesBySha.get(digest(sql));
    if(providerDefaults&&matched===names[0])await client.query(await readFile(new URL('provider-defaults.fixture.sql',import.meta.url),'utf8'));
    if(matched){
     await applyFile(matched);
     if(matched.includes('sprint15_staff'))await applyFile(ops);
    }else await client.query(sql);
  }};
  await seedSprint18(fixture);
  assert.deepEqual(steps,names,'All immutable forward files in the approved order');
  if(missingNative){
   await signInWorkflow(client,opsId);
   const tasks=(await client.query("select public.s15_staff_workspace('operations_staff','alislah','tasks','','',0,20) v")).rows[0].v;
   const task=tasks.rows.find(t=>t.revision&&t.version&&t.status!=='completed');assert.ok(task);
   const save="select public.s15_staff_task_status('operations_staff','alislah',$1,'completed',$2,$3,true) v";
   const args=[task.id,task.revision,task.version];
   await client.query('begin');
   const positive=(await client.query(save,args)).rows[0].v;assert.equal(positive.ok,true);
   await client.query('rollback');await client.query('reset role');
   const restore=await withholdSources(client),runtime=[];
   const probe=async(id,label,sql)=>{
    await signInWorkflow(client,id);
    try{
      const {rows:[{v}]}=await client.query(sql);
      runtime.push({label,state:v?.state??null,available:v?.available??null,topLevelFields:Object.keys(v??{}).sort(),listCount:Array.isArray(v?.rows)?v.rows.length:null});
    }catch(error){runtime.push({label,sqlstate:error.code,reason:error.message});}
    await client.query('reset role');
   };
   await probe(masterId,'platform directory',"select public.s12_master_overview() v");
   await probe(auditCentralId,'central tasks',"select public.s13_central_section('alislah','tasks','','',0,20) v");
   await probe(agencyAdminId,'agency tasks',"select public.s14_agency_workspace('alislah','tasks','','',0,20) v");
   await probe(opsId,'operations tasks',"select public.s15_staff_workspace('operations_staff','alislah','tasks','','',0,20) v");
   await probe(marketingId,'marketing inquiries',"select public.s16_marketing_workspace('alislah','inquiries','','',0,20) v");
   await probe(marketingId,'marketing leads',"select public.s16_marketing_workspace('alislah','leads','','',0,20) v");
   await probe(agencyAdminId,'workflow inquiry picker',"select public.s18_workflow_read('agency_admin','alislah','sources',null,'inquiry',0,20,null) v");
   await signInWorkflow(client,opsId);await client.query('begin');
   let errorCode;
   try{await client.query(save,args);}catch(error){errorCode=error.code;}
   await client.query('rollback');await client.query('reset role');
   assert.ok(errorCode,'Missing native work must refuse the same legitimate action');
   runtime.push({label:'operations task update',positiveControl:positive.ok,blockedSqlstate:errorCode});
   await restore();
   const result={withheld:sourceNames,compiled,runtime};
   if(output)await writeFile(join(output,'missing-native-sources.json'),JSON.stringify(result,null,2)+'\n');
   return result;
  }
  await signInWorkflow(client,leaderId);await client.query("select public.s18_workflow_action('team_leader','alislah',$1)",[
    JSON.stringify({action:'create',requestId:randomUUID(),confirmed:true,module:'internal',assigneeRole:'operations_staff',assigneeId:firstMemberId,priority:'normal'})]);
  await client.query('reset role');await client.query("set search_path=pg_catalog");
  const {functions,trace}=await objectMetadata(client);
  const catalogRows=(await client.query(catalogSql)).rows;
  const catalog=catalogRows.map(r=>{
    const f=functions.get('public.'+r.name);
    return {...r,identity:'public.'+r.name+'('+f.types+')',dependencies:trace('public.'+r.name)};
  });
  if(output&&providerDefaults)await writeFile(join(output,'provider-stages.json'),JSON.stringify({stages,catalog:catalogRows},null,2)+'\n');
  assert.equal(catalog.length,39);
  for(const c of catalog){
   assert.equal(c.search_path,'search_path=""',c.name);
   assert.deepEqual(roles.map(k=>c[k]),[false,true,false,false],c.name);
  }
  const baseline=await snapshots(client);
  assert.ok(baseline['app_private.s18_history'].n&&baseline['app_private.s11_audit'].n&&baseline['app_private.s15_posted_requests'].n);
  const down=makeAccessSQL(catalog,false),up=makeAccessSQL(catalog,true);
  await client.query(down);
  assert.equal((await client.query(catalogSql)).rows.filter(x=>x.authenticated).length,0);
  assert.deepEqual(await snapshots(client),baseline);
  await client.query(up);
  assert.deepEqual((await client.query(catalogSql)).rows,catalogRows);
  assert.deepEqual(await snapshots(client),baseline);
  const version=(await client.query('show server_version')).rows[0].server_version;
  if(output){
   await mkdir(output,{recursive:true});
   await writeFile(join(output,'stage-fingerprints.json'),JSON.stringify(stages,null,2)+'\n');
   await writeFile(join(output,'expected-rpcs.json'),JSON.stringify(catalog,null,2)+'\n');
   await writeFile(join(output,'disable-reviewed-api.sql'),down);
   await writeFile(join(output,'restore-reviewed-api.sql'),up);
  }
  // Separately probe the historical author's physical rollback against populated fixtures.
  // Refusals protect real role assignments. Do not weaken the guard to make a rollback pass.
  for(const f of names.toReversed()){
   if(f.includes('sprint11'))break;
   try{
    await client.query(await readFile(sqlPath('rollbacks',f),'utf8'));
    structural.push({name:f,status:'applied'});
   }catch(error){
    await client.query('rollback');
    structural.push({name:f,status:'refused',sqlstate:error.code,reason:error.message});break;
   }
  }
  const rolled=structural.filter(x=>x.status==='applied').toReversed();
  for(const {name} of rolled)await client.query(contents.get(name));
  assert.deepEqual((await client.query(catalogSql)).rows,catalogRows);
  assert.deepEqual(await snapshots(client),baseline);
  // A second isolated database illustrates the supplied structural rollbacks after a
  // fixture Master explicitly withdraws the fixture-only grants. Never make this a live prerequisite.
  const localClient=async database=>{
    const c=new Client({host:socket,port:34569,database,user:'postgres',password});await c.connect();return c;
  };
  await client.end();client=await localClient('template1');
  await client.query('create database structural_fixture template postgres');
  await client.end();client=await localClient('structural_fixture');
  const legacy=[];
  await signInWorkflow(client,masterId);
  await client.query('reset role');
  const fixtureGrants=(await client.query("select user_id,role::text role,agency_id,state::text,permissions from app_private.s11_agency_grants where state='active'")).rows;
  await signInWorkflow(client,masterId);
  for(const g of fixtureGrants){
    const keys=g.permissions.filter(k=>!['workflow.approve','audit.team.view','audit.export','marketing.dashboard.view','inquiry.edit','campaign.report.view','messenger.view',
      'facebook.comment.view','finance.view','finance.receipt.edit','finance.payment.view','finance.payment.verify','finance.export','staff.access.assign','staff.access.revoke'].includes(k));
    if(keys.length!==g.permissions.length){
      const {rows:[{result}]}=await client.query("select public.s11_set_agency_grant($1,$2,$3,'active',$4,null,true) result",
        [g.user_id,g.role,g.agency_id,keys]);
      assert.equal(result.ok,true);
    }
  }
  await client.query('reset role');
  const preDeep=await snapshots(client);
  for(const f of names.toReversed()) {
    const downSQL=f.includes('sprint11_')?
      await readFile(new URL('deactivate-sprint11.sql',import.meta.url),'utf8'):
      await readFile(sqlPath('rollbacks',f),'utf8');
    try {await client.query(downSQL);legacy.push({name:f,status:'applied'});}
    catch(error){await client.query('rollback');legacy.push({name:f,status:'refused',sqlstate:error.code,reason:error.message});break;}
  }
  const retained=async(table)=>{
    let candidates=[table];
    if(table.includes('s15_posted_requests'))candidates.push('sprint15_downgrade_archive.s15_posted_requests');
    if(table.includes('s16_marketing_events'))candidates.push('sprint16_downgrade_archive.s16_marketing_events');
    if(table.includes('s14_invitations'))candidates.push('sprint14_downgrade_archive.s14_invitations');
    for(const name of candidates){
      if(!(await client.query('select to_regclass($1) as relation',[name])).rows[0].relation)continue;
      const {rows:[r]}=await client.query("select count(*)::int n,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(r)::text,chr(10) order by to_jsonb(r)::text),''),'UTF8')),'hex') digest from "+name+" r");return r;
    }
    return {n:0,digest:digest('')};
  };
  for(const [name,snapshot] of Object.entries(preDeep)){
    // Sprint 14 explicitly drops its delegated_staff_id column after all grants are withdrawn.
    if(name==='app_private.s11_agency_grants'){
      assert.equal((await retained(name)).n,snapshot.n);
    }else assert.deepEqual(await retained(name),snapshot,name);
  }
  assert.equal(legacy.filter(x=>x.status==='applied').length,15);
  assert.equal((await client.query(catalogSql)).rows.filter(r=>r.authenticated).length,0);
  // Baseline and rows are retained by the design; a blind historical replay must not proceed.
  let naiveReplay;
  try{await client.query(contents.get(names[0]));}catch(error){await client.query('rollback');naiveReplay={sqlstate:error.code,reason:error.message};}
  assert.ok(naiveReplay,'The structural downgrade retained the Sprint 11 foundation');
  const result={version,forward:steps,stages,contracts:catalog.length,quiesced:39,restored:39,protectedTables:Object.keys(baseline).length,
   protectedRows:Object.fromEntries(Object.entries(baseline).map(([name,v])=>[name,v.n])),structural,structuralClone:legacy,naiveReplay,reapplied:rolled.map(x=>x.name)};
  if(output)await writeFile(join(output,'rehearsal.json'),JSON.stringify(result,null,2)+'\n');
  return result;
 }finally{
  if(client)await client.end();
  try{if(started)await binary('pg_ctl',['-D',data,'-m','fast','-w','stop']);}
  finally{await rm(home,{recursive:true,force:true});}
 }
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const result=await rehearse({output:process.argv[2],providerDefaults:process.argv.includes('--provider-defaults'),missingNative:process.argv.includes('--missing-native')});console.log(JSON.stringify(result));
}

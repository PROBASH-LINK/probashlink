import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const base = new URL('../../', import.meta.url);
const read = path => readFile(new URL(path, base), 'utf8');
const sha256 = text => createHash('sha256').update(text).digest('hex');
const quote = value => "'" + value.replaceAll("'", "''") + "'";
const manifest = JSON.parse(await read('scripts/phase01-migration/manifest.json'));

async function pinned(ref) {
  assert.ok(ref && /^(handoff|scripts|supabase)\/[a-zA-Z0-9_./-]+$/.test(ref.path) && !ref.path.includes('..'));
  const text = await read(ref.path);
  assert.ok([ref.sha256,ref.publicSha256].includes(sha256(text)), 'Checksum mismatch: ' + ref.path);
  return text;
}

const [sprints, native, contracts] = await Promise.all(['sprint', 'native', 'rpc'].map(async key =>
  JSON.parse(await pinned(manifest.sourceManifests[key]))));
const [stageSQL, rpcSQL, authoritySQL, financeSQL, leadSQL, indexesSQL] = await Promise.all([manifest.catalog, manifest.rpcCatalog, manifest.authorityCatalog, manifest.financeCatalog, manifest.leadTrigger, manifest.nativeIndexes].map(async ref =>
  (await pinned(ref)).trim().replace(/;$/, '')));
await pinned(manifest.recoveryRenderer);
const {renderStageRecovery} = await import('../sprint19/render-stage-recovery.mjs');
const approvedOutput=JSON.parse(await pinned(manifest.renderedDigests));
const stages = sprints.orderedSprint11To18;
const batch = sprints.separatelyReviewedBatch01Packages;
const stageState = stage => ({rpcCount:stage.publicRpcCount, expected:stage.postMigrationCatalog, closed:stage.quiescedCatalog});
const records = [...manifest.sequence, ...manifest.independent].map(entry => {
  if (entry.kind === 'sprint') {
    const s = stages[entry.order - 1];
    return {...entry, forward:{path:s.path, sha256:s.sha256}, historicalDown:s.rollback,
      required:s.runtimePrerequisites, affected:s.ddlTargets, expected:s.postMigrationCatalog, rpcCount:s.publicRpcCount};
  }
  if (entry.kind === 'native') {
    const n = native.packages.find(n => n.name === entry.id);
    return {...entry, forward:n.forward, rollback:n.rollback, required:n.order};
  }
  if (entry.kind === 'standalone') return {...entry, forward:batch[2], rollback:batch[3]};
  return {...entry, forward:batch[entry.id === 'legacy-remote' ? 0 : 1]};
});
assert.equal(records.length,21);
assert.equal(new Set(records.map(r=>r.id)).size,21);
assert.equal(contracts.perRpc.length,39);

export async function inventory() {
  for (const e of records) {
    for (const ref of [e.forward, e.rollback, e.historicalDown].filter(Boolean)) await pinned(ref);
  }
  return {target:manifest.target, sequence:records.map(e=>({...e,renderedSha256:approvedOutput[e.id]??{}})), rpcInventory:manifest.sourceManifests.rpc};
}

const summary = "coalesce((select jsonb_agg(to_jsonb(s) order by kind collate \"C\") from (" + stageSQL + ") s),'[]'::jsonb)";
const stageMatch = rows => summary+' = '+quote(JSON.stringify(rows))+'::jsonb';
const viewOk = (name, expected) => `exists(select from pg_class c where c.oid=to_regclass('${name}')
  and c.relkind='v' and c.relowner='postgres'::regrole and c.reloptions=array['security_invoker=true']
  and md5(pg_get_viewdef(c.oid))='${expected}' and not exists(select from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee<>c.relowner)
  and not exists(select from pg_attribute att cross join lateral aclexplode(att.attacl) a where att.attrelid=c.oid and a.grantee<>c.relowner))`;
const workWriter='public.app_marketplace_save_work(text,bigint,text,timestamptz,text,text,bigint)';
const fnOk = (name,expected) => `exists(select from pg_proc p where p.oid=to_regprocedure('${name}') and p.proowner='postgres'::regrole
  and md5(pg_get_functiondef(p.oid))='${expected}' and not exists(select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee<>p.proowner))`;
const work = viewOk('lead_routing.marketplace_work_items','3eb744bb4dd70ac35941508c674a1934')+' and '+fnOk(workWriter,'fbe34f0a4923ae41b147268fbaf12a60');
const roster = viewOk('lead_routing.phase4_staff_roster','5751fb20cf53eb833d8d8b223f9045a6');
const metric = revised => fnOk('app_private.s16_summary(text,jsonb,boolean)', revised?'e9739a08235d855c6c675c218d03c170':'3464f271e31448f88ae38e9053c56d57');
const finance = revised => `(select count(*)=3 and bool_and(f.state=case when f.name='reader' then '${revised?'matches_reviewed_result':'matches_baseline'}' else 'matches_baseline' end) from (${financeSQL}) f)
  and (select proacl::text from pg_proc where oid=to_regprocedure('finance_workspace_private.actor(text)'))='{postgres=X/postgres}'
  and (select proacl::text from pg_proc where oid=to_regprocedure('public.company_master_workspace_caller(text)'))='{postgres=X/postgres,authenticated=X/postgres}'`;
const statePins=manifest.sequence.filter(e=>e.kind==='sprint');
const phaseAuthority=(index,closed=false)=>`(select sha256 from (${authoritySQL}) a)=${quote(index<0?sha256('[]'):statePins[index][closed?'authorityClosed':'authorityOpen'])}`;
const ledgerClear=index=>{
  const ids=stages.slice(index).map(s=>s.path.split('/').pop().replace(/\.sql$/,''));
  const versions=ids.map(name=>quote(name.slice(0,14)));
  const names=ids.map(name=>quote(name.slice(15)));
  return `not exists(select from supabase_migrations.schema_migrations where version in (${versions.join(',')}) or name in (${names.join(',')}))`;
};
const rpcFields = ['schema_name','name','arguments','result','security_definer','volatility','search_path','definition_sha256','body_sha256','anon','authenticated','service_role','public_execute'];
const expectedRPCs=contracts.perRpc.map(r=>Object.fromEntries(rpcFields.map(key=>[key,r[key]])));
const rpcMatch = `(select jsonb_agg(to_jsonb(r) order by name collate "C",arguments collate "C") from (${rpcSQL}) r)
 = (select jsonb_agg(e order by (e->>'name') collate "C",(e->>'arguments') collate "C") from jsonb_array_elements(${quote(JSON.stringify(expectedRPCs))}::jsonb) e)`;
const foundation=`not exists(select from unnest(array['auth.uid()','auth.jwt()','app_private.session_is_active()',
    'app_private.master_identity(uuid,uuid)','app_private.employee_account_ready(uuid)','public.app_employee_onboarding_status()']) f where to_regprocedure(f) is null)
  and not exists(select from unnest(array['auth.users','auth.sessions','public.app_memberships','lead_routing.master_read_control','lead_routing.agency']) t where to_regclass(t) is null)
  and (select count(distinct id) from lead_routing.agency where id in ('alislah','thawabet','srp','mahmuda','ayman'))=5`;
const noArchive="to_regclass('sprint16_downgrade_archive.s16_marketing_events') is null";
const external=(sql,installed)=>'(select ready and '+(installed?'installed':'absent')+' from ('+sql+') e)';
const activeExternal=order=>[...(order>=7?[external(leadSQL,true)]:[]),...(order>=10?[external(indexesSQL,true)]:[])];
const nativeStages = {'assigned-work':2,'staff-roster':2,'marketing-response':15};
function state(entry, after) {
  if (entry.kind==='sprint') {
    const ix=entry.order-(after?1:2);
    const clauses=[foundation,stageMatch(stages[ix]?.postMigrationCatalog??[]),phaseAuthority(ix)];
    if(!after) clauses.push(ledgerClear(entry.order-1));
    clauses.push(...activeExternal(ix+1));
    if(!after&&entry.order===7) clauses.push(external(leadSQL,false));
    if(!after&&entry.order===10) clauses.push(external(indexesSQL,false));
    if (entry.order>=3) clauses.push(work,roster);
    if(entry.order===7 && !after) clauses.push(noArchive);
    if(ix===14) clauses.push(rpcMatch);
    return clauses.join('\n and ');
  }
  if (entry.kind==='standalone') return finance(after);
  if (entry.id==='marketing-response') return after ? [...activeExternal(15),stageMatch(entry.postCatalog),phaseAuthority(14),work,roster,metric(true),rpcMatch].join(' and ') : [...activeExternal(15),stageMatch(stages[14].postMigrationCatalog),phaseAuthority(14),work,roster,metric(false),rpcMatch].join(' and ');
  const pre=foundation+' and '+stageMatch(stages[nativeStages[entry.id]-1].postMigrationCatalog);
  const adapter=entry.id==='assigned-work'?work:roster;
  const absent=entry.id==='assigned-work'?"to_regclass('lead_routing.marketplace_work_items') is null and to_regprocedure("+quote(workWriter)+') is null':"to_regclass('lead_routing.phase4_staff_roster') is null";
  return pre+' and '+phaseAuthority(1)+' and '+(entry.id==='staff-roster'?work+' and ':'')+(after?adapter:absent);
}

function check(condition,message) {
  return `do $phase_gate$ declare prior_path text := pg_catalog.current_setting('search_path'); begin
  perform pg_catalog.set_config('search_path','pg_catalog',true);
  if (${condition}) is distinct from true then raise exception using errcode='55000',message=${quote(message)}; end if;
  perform pg_catalog.set_config('search_path',prior_path,true);
end $phase_gate$;`;
}

function transaction(source, before, after, id, extra='') {
  // Only the outer transaction is instrumented. Every byte of the reviewed body, including its settings, is retained.
  const lines=source.trimEnd().split('\n');
  const first=lines.findIndex(l=>/^begin;\s*$/i.test(l));
  assert.ok(first>=0&&/^commit;\s*$/i.test(lines.at(-1)),id+' must have an outer SQL transaction');
  assert.ok(lines.slice(0,first).every(l=>!l.trim()||l.trim().startsWith('--')));
  return [...lines.slice(0,first+1), "set local lock_timeout='5s';","set local statement_timeout='60s';",
    check("current_user='postgres' and current_setting('server_version_num')::int / 10000=17 and pg_try_advisory_xact_lock(810201,1)",id+' requires PG17 postgres and a free change window'),
    ...(before?[check(before,id+' precondition mismatch')]:[]),...lines.slice(first+1,-1),
    ...(extra?[extra]:[]),...(after?[check(after,id+' postcondition mismatch')]:[]),lines.at(-1),''].join('\n');
}

async function renderSelected(operation,id) {
  const entry=records.find(r=>r.id===id);
  if (!entry) throw Error('Unknown operation ID');
  if (entry.kind==='deferred') throw Error(id+' is held. '+entry.impact);
  if(operation==='verify'||operation==='preflight') {
    const condition=state(entry,operation==='verify');
    return "begin read only;\nset local search_path=pg_catalog;\nselect ("+condition+") is true as matches_expected;\ncommit;\n";
  }
  if(operation==='forward') return transaction(await pinned(entry.forward),state(entry,false),state(entry,true),id);
  if(operation==='close'||operation==='reopen') {
    if(entry.kind!=='sprint') throw Error('close/reopen requires an installed Sprint prefix');
    const s=stageState(stages[entry.order-1]);
    const gateway = 's16_marketing_gateway.prepare(text,text,bigint,text,text,text,boolean)';
    const gate=entry.order<7?'':operation==='reopen'
      ? 'grant execute on function '+gateway+' to authenticated;'
      : 'revoke execute on function '+gateway+' from authenticated;';
    const surface=activeExternal(entry.order);
    return transaction(renderStageRecovery(s,operation==='reopen'),[phaseAuthority(entry.order-1,operation==='reopen'),...surface].join(' and '),
      [phaseAuthority(entry.order-1,operation==='close'),...surface].join(' and '),id+' '+operation,gate);
  }
  if(operation==='rollback'&&entry.rollback) return transaction(await pinned(entry.rollback),state(entry,true),state(entry,false),id+' reverse');
  throw Error('Use forward/preflight/verify, native or Finance rollback, or Sprint prefix close/reopen');
}

export async function render(operation,id) {
  const sql=await renderSelected(operation,id);
  assert.equal(sha256(sql),approvedOutput[id]?.[operation],'Rendered SQL changed: '+id+' '+operation);
  return sql;
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const [command,id,...rest]=process.argv.slice(2);
  if(rest.length) throw Error('Unexpected arguments');
  const plan=await inventory();
  if(command==='list'&&!id) process.stdout.write(JSON.stringify(plan,null,2)+'\n');
  else process.stdout.write(await render(command,id));
}

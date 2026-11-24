import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const projection=(await readFile(new URL('stage-check.sql',import.meta.url),'utf8')).trim().replace(/;$/,'');
const quote=value=>"'"+value.replaceAll("'","''")+"'";
const guard=(rows,reason)=>{
  assert.equal(rows.length,3);
  for(const row of rows){assert.ok(Number.isInteger(row.objects)&&row.objects>0);assert.match(row.sha256,/^[a-f0-9]{64}$/);}
  return "if (select jsonb_agg(to_jsonb(m) order by kind collate \"C\") from ("+projection+") m) is distinct from "+
    quote(JSON.stringify(rows))+"::jsonb then raise exception '"+reason+"'; end if;";
};
export function renderStageRecovery(stage,restore){
  assert.ok(Number.isInteger(stage.rpcCount)&&stage.rpcCount>0&&stage.rpcCount<=39);
  const before=restore?stage.closed:stage.expected,after=restore?stage.expected:stage.closed;
  return [
    '-- Central qxuxaymcsrjpzjserwzd. Change window, approved identity and recovery checkpoint required.',
    '-- Drain Sprint API traffic and hold the migration lock externally. This is an availability change.',
    'begin;', "set local search_path=pg_catalog;","set local lock_timeout='5s';","set local statement_timeout='30s';",
    'do $stage$ declare pl19_target record; n integer:=0; begin',guard(before,'Unrecognized Sprint schema or permission state'),
    "for pl19_target in select p.oid,p.oid::regprocedure signature from pg_proc p join pg_namespace s on s.oid=p.pronamespace",
    "where s.nspname='public' and p.prokind='f' and p.proname~'^s1[1-8]_' order by p.proname loop",
    " if has_function_privilege('anon',pl19_target.oid,'EXECUTE') or has_function_privilege('service_role',pl19_target.oid,'EXECUTE')",
    " or has_function_privilege('authenticated',pl19_target.oid,'EXECUTE') is distinct from "+String(!restore),
    " then raise exception 'Unexpected public function ACL'; end if;",
    " execute format('"+(restore?'GRANT EXECUTE ON FUNCTION %s TO authenticated':'REVOKE EXECUTE ON FUNCTION %s FROM authenticated')+"',pl19_target.signature); n:=n+1;",
    'end loop;', "if n<>"+stage.rpcCount+" then raise exception 'Unexpected public function count'; end if;",
    guard(after,'Failed to reach expected Sprint schema or permission state'), 'end $stage$;', "notify pgrst,'reload schema';",'commit;','',
  ].join('\n');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [number,mode]=process.argv.slice(2);
  if(!/^(?:[1-9]|1[0-5])$/.test(number)||!['close','reopen'].includes(mode))throw Error('Use a step from 1 to 15 followed by close or reopen');
  const manifest=JSON.parse(await readFile(new URL('../../handoff/batch-02-sprint-19/manifest-forward.json',import.meta.url),'utf8'));
  const item=manifest.orderedSprint11To18.find(r=>r.order===Number(number));
  const stage={expected:item.postMigrationCatalog,closed:item.quiescedCatalog,rpcCount:item.publicRpcCount};
  process.stdout.write(renderStageRecovery(stage,mode==='reopen'));
}

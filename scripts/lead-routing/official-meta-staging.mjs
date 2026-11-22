import {readFile} from 'node:fs/promises';
import {fixtureBaseline} from '../../tests/lead-routing/central-marketplace-fixture.mjs';

const source=(file)=>readFile(new URL('../../supabase/'+file,import.meta.url),'utf8');
const steps=['20261121204909_official_meta_inbox.sql','20261121205756_official_meta_triage.sql','20261121214348_official_meta_comments_calls.sql'];

export async function stagingSql(operation,staff=[]){
  if(operation==='seed'){
    const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
    if(staff.length!==2||staff[0].toLowerCase()===staff[1].toLowerCase()||!staff.every(id=>uuid.test(id)))
      throw Error('Provide two different isolated Supabase Auth user UUIDs');
    const seed=await source('reviewed-auth/official-meta-inbox/staging/seed.sql');
    return ['begin;',seed.replace('__STAFF_A__',staff[0]).replace('__STAFF_B__',staff[1]),'commit;'].join('\n');
  }
  if(operation==='baseline'){
    const [bootstrap,...migrations]=await fixtureBaseline();
    const sessionCheck=await source("reviewed-auth/official-meta-inbox/staging/session-fixture.sql");
    const schema=bootstrap
      .replace(/^[\s\S]*?(?=create schema app_private)/,'')
      .replace(/create table auth\.users[\s\S]*?(?=create function app_private\.master_identity)/,
        () => sessionCheck);
    if(schema.includes('create function auth.uid')||!schema.includes('auth.sessions'))
      throw Error('Synthetic bootstrap transformation failed');
    return [await source('reviewed-auth/official-meta-inbox/staging/baseline-guard.sql'),schema,...migrations].join('\n\n');
  }
  const applying=operation==='apply'||operation==='apply-receive';
  if(!applying&&operation!=='pause'&&operation!=='pause-receive')
    throw Error('Expected baseline, apply, pause, apply-receive, pause-receive or seed');
  const scope=operation.endsWith('-receive')?steps.slice(0,2):steps;
  const folder=applying?'migrations':'rollbacks';
  const order=applying?scope:[...scope].reverse();
  const contents=await Promise.all(order.map(file=>source(folder+'/'+file)));
  const statements=contents.map(sql=>{
    if(!/^begin;$/im.test(sql)||!/^commit;\s*$/im.test(sql))throw Error('Expected a transactional source file');
    return sql.replace(/^begin;$/im,'').replace(/^commit;\s*$/im,'').trim();
  });
  if(applying)statements.unshift(await source('reviewed-auth/official-meta-inbox/staging/preflight.sql'));
  return ['-- Run only on an independently verified, isolated staging project.',
    'begin;',...statements,'commit;',''].join('\n\n');
}

if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
  process.stdout.write(await stagingSql(process.argv[2],process.argv.slice(3)));
}

// Session helper: installs the package on the isolated hosted copy with its own pin checks removed,
// then records the digests the package must pin, plus reference dumps for review.
import test from 'node:test';
import {mkdir,writeFile} from 'node:fs/promises';
import {centralDefaultDatabase,hostedDefinitions,packageFile} from '../../../tests/lead-routing/central-default-fixture.mjs';

const here=new URL('./',import.meta.url);
const patched={PIN_APP_MARKETPLACE_WHATSAPP:'public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)',
  PIN_ASSIGN_PENDING:'lead_routing.assign_pending(bigint,text)',PIN_OPERATING_THREADS:'lead_routing.marketplace_operating_threads(text,bigint)'};
const definitions=async(db,signatures)=>{
  let out='';
  for(const signature of signatures)out+='-- '+signature+'\n'+(await db.query('select pg_get_functiondef(to_regprocedure($1)) d',[signature])).rows[0].d+'\n\n';
  return out;
};

test('record package pins',async()=>{
  const base=await centralDefaultDatabase(),{db}=base;
  try{
    await mkdir(new URL('review/',here),{recursive:true});
    await writeFile(new URL('review/hosted-functions-before.sql',here),await definitions(db,Object.keys(hostedDefinitions)));
    const columns=(await db.query(`select table_schema||'.'||table_name t,string_agg(column_name||' '||data_type,', ' order by ordinal_position) c
      from information_schema.columns where table_schema in ('lead_routing') group by 1 order by 1`)).rows;
    const constraints=(await db.query(`select conrelid::regclass::text t,conname,pg_get_constraintdef(oid) d from pg_constraint
      where connamespace='lead_routing'::regnamespace order by 1,2`)).rows;
    const triggers=(await db.query(`select tgrelid::regclass::text t,pg_get_triggerdef(oid) d from pg_trigger
      where not tgisinternal and tgrelid::regclass::text like 'lead_routing.%' order by 1,2`)).rows;
    await writeFile(new URL('review/hosted-schema.txt',here),columns.map(r=>r.t+': '+r.c).join('\n')+'\n\n'
      +constraints.map(r=>r.t+' '+r.conname+' '+r.d).join('\n')+'\n\n'+triggers.map(r=>r.t+' '+r.d).join('\n')+'\n');
    const sql=(await packageFile('02-install'))
      .replace(/  if md5\(source\)<>'[^']*' then raise exception 'Unexpected replacement: [^']*'; end if;\n/g,'')
      .replace(/do \$post\$[\s\S]*?end \$post\$;/,'');
    await db.exec(sql);
    const pins={patched:{},src:{}};
    for(const [token,signature] of Object.entries(patched))
      pins.patched[token]=(await db.query('select md5(pg_get_functiondef(to_regprocedure($1))) d',[signature])).rows[0].d;
    for(const row of (await db.query(`select n.nspname||'.'||p.proname||'('||replace(oidvectortypes(p.proargtypes),', ',',')||')' s,md5(p.prosrc) d
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where (n.nspname='lead_routing' and p.proname like 'central\\_default\\_%') or (n.nspname='public' and p.proname like 'app\\_central\\_default\\_%') order by 1`)).rows)
      pins.src[row.s]=row.d;
    await writeFile(new URL('pins.json',here),JSON.stringify(pins,null,1));
    await writeFile(new URL('review/patched-functions-after.sql',here),await definitions(db,Object.values(patched)));
    console.log(Object.keys(pins.src).length,'package functions pinned');
  }finally{await base.close();}
});

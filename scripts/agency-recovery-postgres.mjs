// Rebuild only reviewed tabular images in isolated, network-free PostgreSQL and read back a physical dump.
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const names=['passport_list','money_receipts','staff_commissions'];
const type=/^(?:text|boolean|smallint|integer|bigint|uuid|date|timestamp(?:\([0-6]\))? (?:with|without) time zone|jsonb?|double precision|real|numeric(?:\([1-9][0-9]{0,2},[0-9]{1,2}\))?|character varying(?:\([1-9][0-9]{0,5}\))?)$/;
const requireFact=(ok,code)=>{if(!ok)throw Error(code);};
const quote = value => '"' + value.replaceAll('"','""') + '"';

function loadCatalog(files, pin, project, company) {
  requireFact(typeof pin==='string' && /^[a-f0-9]{64}$/.test(pin),'MISSING_CATALOG_PIN');
  const body=files.get('catalog/'+pin);
  requireFact(body && createHash('sha256').update(body).digest('hex')===pin,'CATALOG_DIGEST_MISMATCH');
  const catalog=JSON.parse(body.toString('utf8'));
  // AL holds public AL records and each of the independently scoped legacy company schemas.
  requireFact(catalog.project===project && catalog.company===company && catalog.schema===(company==='alislah'?'public':company),
    'CATALOG_PROJECT_MISMATCH');
  requireFact(Object.keys(catalog.tables).sort().join('/')===[...names].sort().join('/'),'INCOMPLETE_SCOPE_CATALOG');
  for (const name of names) {
    const columns=catalog.tables[name];
    requireFact(Array.isArray(columns) && new Set(columns.map(c=>c.name)).size===columns.length &&
      columns.every(c=>/^[a-z_][a-z0-9_]*$/.test(c.name) && type.test(c.type) && typeof c.notNull==='boolean') &&
      columns.some(c=>c.name==='id' && /^(bigint|integer)$/.test(c.type) && c.notNull), 'UNSUPPORTED_COLUMN_SHAPE');
    if(name!=='passport_list') requireFact(columns.some(c=>c.name==='passport_id' && /^(bigint|integer)$/.test(c.type)),'PARENT_COLUMN_MISSING');
  }
  return catalog;
}
async function loadRows(db,table,rows,columns) {
  const keys=columns.map(c=>c.name).sort().join('/');
  for (const row of rows) requireFact(Object.keys(row).sort().join('/')===keys,'PARTIAL_OR_EXTRA_ROW_FIELDS');
  await db.query(`INSERT INTO ${table} SELECT * FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)`,[JSON.stringify(rows)]);
}
async function restoreStage(files,name,plan,pin,control) {
  const snapshot=JSON.parse(files.get(name+'.json').toString('utf8'));
  const catalog=loadCatalog(files,pin,snapshot.project,plan.company);
  // This projection deliberately excludes all executable source defaults, providers, triggers, extensions and jobs.
  const table=n=>quote(catalog.schema)+'.'+quote(n);
  const images=Object.fromEntries(names.map(n=>[n,snapshot.records.filter(r=>r.table===n).map(r=>r.values)]));
  const original=new PGlite();
  let archive;
  try{
    await original.exec('CREATE SCHEMA IF NOT EXISTS '+quote(catalog.schema));
    await original.transaction(async tx=>{
      for(const name of names){
        const defs=catalog.tables[name].map(c=>quote(c.name)+' '+c.type+(c.notNull?' NOT NULL':''));
        defs.push('PRIMARY KEY (id)');
        if(name!=='passport_list') defs.push('FOREIGN KEY (passport_id) REFERENCES '+table('passport_list')+'(id)');
        await tx.exec('CREATE TABLE '+table(name)+' ('+defs.join(', ')+'); ALTER TABLE '+table(name)+' ENABLE ROW LEVEL SECURITY');
        await loadRows(tx,table(name),images[name],catalog.tables[name]);
      }
    });
    archive=await original.dumpDataDir('gzip');
  } finally { await original.close(); }
  const independent=new PGlite({loadDataDir:archive});
  try{
    for(const name of names){
      const restored=table(name),expected='pg_temp.'+quote('expected_'+name);
      await independent.exec('CREATE TEMP TABLE '+quote('expected_'+name)+' (LIKE '+restored+' INCLUDING CONSTRAINTS)');
      await loadRows(independent,expected,images[name],catalog.tables[name]);
      const difference=await independent.query('SELECT EXISTS((TABLE '+restored+' EXCEPT ALL TABLE '+expected+') UNION ALL (TABLE '+expected+' EXCEPT ALL TABLE '+restored+')) AS different');
      requireFact(difference.rows[0].different===false,'RESTORED_TYPED_VALUES_DIFFER');
      const statusRows=await independent.query('SELECT status,count(*)::int AS n FROM '+restored+' GROUP BY status');
      for(const [rel,status,,field,count,nonnull,minor] of control.financial.filter(r=>r[0]===name)){
        requireFact(catalog.tables[name].some(c=>c.name===field),'FINANCE_COLUMN_NOT_CAPTURED');
        const q=await independent.query('SELECT count('+quote(field)+')::int AS present, (coalesce(sum('+quote(field)+'),0)*power(10::numeric,$1::int))::numeric AS minor FROM '+restored+' WHERE status IS NOT DISTINCT FROM $2::text',[plan.scale,status]);
        const exact=String(q.rows[0].minor).replace(/\.0+$/,'');
        requireFact(rel===name && statusRows.rows.some(r=>r.status===status && r.n===count) &&
          q.rows[0].present===nonnull && /^-?\d+$/.test(exact) && BigInt(exact)===BigInt(minor),'POSTGRES_FINANCIAL_CONTROL_MISMATCH');
      }
    }
    return {snapshot:name,restoredRelations:names.length,restoredRecords:snapshot.records.length};
  } finally { await independent.close(); }
}
export async function verifyTypedRestores(files,plan,controls) {
  const verified=[];
  for(const name of ['source','cutover','recovered']){
    const pin=name==='cutover'?plan.destinationCatalog:plan.sourceCatalog;
    verified.push(await restoreStage(files,name,plan,pin,controls[name]));
  }
  return verified;
}

export async function verifySourceDatabase(files,plan,control) {
  return [await restoreStage(files,'source',plan,plan.sourceCatalog,control)];
}

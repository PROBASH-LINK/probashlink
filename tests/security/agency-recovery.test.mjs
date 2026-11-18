import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {sealCapture,restoreCapture} from '../../scripts/agency-recovery.mjs';
test('independent database and file restore rejects incomplete, stale and corrupted captures',async()=>{
 const files=new Map([['schema.sql',Buffer.from('CREATE TABLE receipt(id int PRIMARY KEY, amount numeric);')],['data.sql',Buffer.from('INSERT INTO receipt VALUES (1, 12.31),(2,0.11);')],['storage/proof',Buffer.from('synthetic evidence')]]);
 const digest=b=>createHash('sha256').update(b).digest('hex');
 const m={project:'fixture',snapshot:digest('fixture-v1'),entries:[...files].map(([path,b])=>({path,sha256:digest(b)}))};
 const key=randomBytes(32), bundle=sealCapture(m,files,key);
 assert.throws(()=>restoreCapture(bundle,m,randomBytes(32)));
 assert.throws(()=>restoreCapture(bundle,{...m,snapshot:digest('v2')},key));
 assert.throws(()=>restoreCapture(bundle.subarray(0,-1),m,key));
 assert.throws(()=>sealCapture(m,new Map([...files].slice(0,2)),key));
 assert.throws(()=>sealCapture({...m,entries:[...m.entries,m.entries[0]]},files,key));
 const restored=restoreCapture(bundle,m,key);
 assert.deepEqual(restored,files);
 const db=new PGlite();
 try {
  await db.exec(restored.get('schema.sql').toString());
  await assert.rejects(db.transaction(async tx=>{await tx.exec(restored.get('data.sql').toString());throw Error('interrupted');}));
  assert.equal((await db.query('select count(*)::int as n from receipt')).rows[0].n,0);
  await db.exec(restored.get('data.sql').toString());
  assert.equal((await db.query('select sum(amount)::text as balance from receipt')).rows[0].balance,'12.42');
 } finally {await db.close();}
});

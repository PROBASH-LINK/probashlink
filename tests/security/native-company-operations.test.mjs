import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

import {prepare,projects,read,version} from '../fixtures/native-operations-project.mjs';

for (const [c, {projectRef}] of Object.entries(projects)) {
  test(c + ' project-bound Operations contracts preserve actual visibility, ownership, state and closed grants', async () => {
    const db = new PGlite();
    try {
      await prepare(db,c,projectRef);
      const install = read(c+'/'+version);
      const verify = read(c+'/verify/'+version);
      await db.exec(install);
      await db.exec(install);
      const checks = (await db.query(verify)).rows;
      assert.equal(checks.length,13);
      assert.ok(checks.every(r=>r.verified));
      const rpc = async (expression, args) => (await db.query('SELECT '+expression+' AS value',args)).rows[0].value;
      const page = (co, view='list', id=null) => rpc("public.app_operations_passport_page($1,$2,0,'','All','',$3)",[co,view,id]);
      let value = await page(c);
      assert.equal(value.company,c); assert.equal(value.total,2);
      assert.deepEqual(value.rows.map(r=>r.id),[2,1]); assert.deepEqual(value.staff.map(s=>s.id),[8,7]);
      assert.equal(value.categories[0].rate,'22,000');
      value=await page(c,'record',1); assert.match(value.passport.editVersion,/^[a-f0-9]{32}$/);
      assert.equal(Object.hasOwn(value.passport,'passport_scan'),false);
      await assert.rejects(page(c,'record',3),/PASSPORT_ACCESS_DENIED/);
      await assert.rejects(page('alislah'),/OPERATIONS_ACCESS_DENIED/);
      const work=await rpc('public.app_operations_work($1,0,2)',[c]);
      assert.equal(work.nextCursor,'2'); assert.equal(work.rows[0].can_update,true); assert.equal(work.rows[1].can_update,false);
      assert.ok(!JSON.stringify(work).includes('legacy-'));
      const update=(id,value,old)=>rpc("public.app_operations_work_update($1,$2,'police_status',$3,$4)",[c,id,value,old]);
      assert.equal((await update(1,'NO','NO')).record.can_update,true);
      await assert.rejects(update(2,'NO','YES'),/OPERATIONS_RECORD_DENIED/);
      await assert.rejects(update(1,'YES','YES'),/RECORD_CHANGED/);
      await assert.rejects(update(1,'YES','NO'),/OPERATIONS_WRITE_CONTRACTS_UNAVAILABLE/);
      await assert.rejects(rpc('public.app_operations_register_passport($1,gen_random_uuid(),$2)',[c,JSON.stringify({name:'Fixture Name',passport_no:'TEST555',mobile:'0123456789',category:'Welder',rateType:'Normal',staffId:'8',date:'2020-01-01'})]),/OPERATIONS_WRITE_CONTRACTS_UNAVAILABLE/);
      assert.equal((await db.query('SELECT count(*)::int n FROM app_private.operations_work_audit')).rows[0].n,0);
      assert.equal((await db.query('SELECT count(*)::int n FROM app_private.operations_passport_requests')).rows[0].n,0);
      for(const [setting,bad,good] of [['active','false','true'],['ready','false','true'],['role','owner','operations'],['staff','8','7']]){
        await db.query("SELECT set_config('fixture.'||$1,$2,false)",[setting,bad]);
        await assert.rejects(page(c),/OPERATIONS_ACCESS_DENIED/);
        await db.query("SELECT set_config('fixture.'||$1,$2,false)",[setting,good]);
      }
      await db.exec(`UPDATE ${c}_private.memberships SET active=false;`);
      await assert.rejects(page(c),/OPERATIONS_ACCESS_DENIED/);
      for(const role of ['anon','authenticated','service_role']){
        await db.exec('SET ROLE '+role);
        await assert.rejects(page(c),/permission denied/);
        await db.exec('RESET ROLE');
      }
      await db.exec("UPDATE lead_inbox.installation SET project_ref='wrong'");
      await assert.rejects(db.exec(install),/WRONG_DESTINATION_PROJECT/);
      await db.exec('ROLLBACK');
    } finally { await db.close(); }
  });
}

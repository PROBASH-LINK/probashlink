import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const root = new URL('../../supabase/destination-migrations/', import.meta.url);
const read = p => readFileSync(new URL(p, root),'utf8');
const projects = JSON.parse(read('connection-install-manifest.json')).projects;
const name = '20261119022000_company_merchant_origin.sql';
const source = readFileSync(new URL('../fixtures/company-checkout-catalog.sql',import.meta.url),'utf8');
for (const [company, {projectRef}] of Object.entries(projects)) {
  test(company+' checkout policy preserves origin, nonce, owner and original routine permissions', async () => {
    const db=new PGlite();
    try {
      const install=read(company+'/'+name);
      await db.exec(`CREATE SCHEMA lead_inbox; CREATE TABLE lead_inbox.installation(singleton boolean,agency text,project_ref text);
        CREATE SCHEMA company_binding_private;
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        CREATE SCHEMA paid_services_private;
        CREATE TABLE paid_services_private.requests(id uuid PRIMARY KEY, company text, checkout_nonce uuid, payment_state text, payment_url text, updated_at timestamptz);
        CREATE FUNCTION paid_services_private.visible_request(text,uuid) RETURNS boolean LANGUAGE sql AS 'SELECT true';
      `);
      for(const c of ['mahmuda','ayman']){
        await db.exec(`CREATE SCHEMA ${c}_private;
          CREATE TABLE ${c}_private.finance_services(id uuid PRIMARY KEY, checkout_nonce uuid, payment_state text, payment_url text, revision int);
          CREATE FUNCTION ${c}_private.finance_server_service(uuid,uuid) RETURNS ${c}_private.finance_services LANGUAGE sql AS 'SELECT s FROM ${c}_private.finance_services s WHERE id=$2';
        `);
      }
      await assert.rejects(db.exec(install),/WRONG_PAYMENT_PROJECT/);
      await db.exec('ROLLBACK');
      await db.query('INSERT INTO lead_inbox.installation VALUES(true,$1,$2)',[company,projectRef]);
      await db.exec(install);
      await db.exec(install);
      assert.equal((await db.query("SELECT public.company_payment_merchant($1,'finance') AS result",[company])).rows[0].result,null);
      await db.exec(source);
      const sig = 'public.app_paid_service_checkout_ready(text,uuid,uuid,text)';
      await db.exec('REVOKE ALL ON FUNCTION '+sig+' FROM PUBLIC; GRANT EXECUTE ON FUNCTION '+sig+' TO authenticated;');
      for(const c of ['mahmuda','ayman']) {
        const fs='public.app_'+c+'_finance_checkout_ready(uuid,uuid,uuid,text)';
        await db.exec('REVOKE ALL ON FUNCTION '+fs+' FROM PUBLIC; GRANT EXECUTE ON FUNCTION '+fs+' TO service_role;');
      }
      await db.exec(install);
      await db.exec(install);
      const proof=(await db.exec(read(company+'/verify/'+name)))[0].rows[0];
      assert.ok(proof.project_verified&&proof.metadata_exact&&proof.browser_denied&&proof.service_read);
      assert.equal(Number(proof.configured_modules),0);
      const merchantModule=company==='ayman'||company==='mahmuda'?'finance':'paid_services';
      const origin='https://'+company+'.test';
      await db.query('INSERT INTO company_binding_private.payment_merchant VALUES($1,$2)',[merchantModule,origin]);
      const lookup=async c=>(await db.query('SELECT public.company_payment_merchant($1,$2) AS v',[c,merchantModule])).rows[0].v;
      assert.deepEqual(await lookup(company),{company,module:merchantModule,origin});
      assert.equal(await lookup('alislah'),null);
      const id='1d0eafa5-ae2d-4dfb-b980-b226381d6c24', nonce='2d3b66aa-9472-4d44-be9b-32ddc215bcb0';
      const link=origin+'/checkout/'+'a'.repeat(40);
      const call=async (url,n)=>merchantModule==='finance'?
        db.query('SELECT public.app_'+company+'_finance_checkout_ready_bound($1,$1,$2,$3)',[id,n,url]):
        db.query('SELECT public.app_paid_service_checkout_ready_bound($1,$2,$3,$4)',[company,id,n,url]);
      if(merchantModule==='finance')await db.query('INSERT INTO '+company+'_private.finance_services VALUES($1,$2,\'checkout_creating\',NULL,1)',[id,nonce]);
      else await db.query("INSERT INTO paid_services_private.requests VALUES($1,$2,$3,'checkout_creating',NULL,NULL)",[id,company,nonce]);
      await assert.rejects(call('https://different.test/payment/1234567890',nonce),/INVALID_(PAYMENT|CHECKOUT)_URL/);
      await assert.rejects(call(link+'?extra=1',nonce),/INVALID_(PAYMENT|CHECKOUT)_URL/);
      await assert.rejects(call(link,id),/CHECKOUT_CHANGED/);
      await call(link,nonce);
      await db.exec(install);
      assert.deepEqual(await lookup(company),{company,module:merchantModule,origin});
    } finally { await db.close(); }
  });
}

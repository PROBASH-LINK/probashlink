import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {projects,read} from '../fixtures/native-operations-project.mjs';

const actions='20261119041000_native_finance_actions.sql';
const auth='20261119040900_native_finance_authorization.sql';
const dispatch='20261119043200_finance_dispatch.sql';

for (const company of ['mahmuda','ayman']) {
  test(company+' finance authorization binds current company, staff, role, record, and transaction',async()=>{
    const db=new PGlite(), ns=company+'_private';
    const sql=name=>read(company+'/'+name).replaceAll('\r\n','\n');
    const ids=['11','12','13','14'].map(n=>'00000000-0000-4000-8000-0000000000'+n);
    try {
      await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        CREATE SCHEMA lead_inbox; CREATE TABLE lead_inbox.installation(singleton boolean,agency text,project_ref text);
        CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT NULL::uuid$$;
        CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$SELECT '{"role":"service_role"}'::jsonb$$;
        CREATE SCHEMA app_private; CREATE SCHEMA paid_services_private; CREATE SCHEMA company_binding_private;
        CREATE SCHEMA ${company}; CREATE SCHEMA ${ns};`);
      await assert.rejects(db.exec(sql(auth)),/FINANCE_PROJECT_MISMATCH/); await db.exec('ROLLBACK');
      await db.query('INSERT INTO lead_inbox.installation VALUES(true,$1,$2)',[company,projects[company].projectRef??projects[company]]);
      const tables=sql('20261118184959_company_business_tables.sql');
      for(const m of tables.matchAll(/CREATE TABLE "([^"]+)"\."([^"]+)" \([\s\S]*?\n\);/g)){
        if([ns,company].includes(m[1]) && (m[2].startsWith('finance_') || ['operations_details','memberships','money_receipts','passport_list','passport_costs','staff_list'].includes(m[2]))) await db.exec(m[0]+` ALTER TABLE "${m[1]}"."${m[2]}" ENABLE ROW LEVEL SECURITY`);
      }
      for(const m of sql('20261118185000_company_module_structures.sql').matchAll(/CREATE TABLE paid_services_private\.(payments|requests) \([\s\S]*?\n  \);/g)) {
        await db.exec(m[0]+' ALTER TABLE paid_services_private.'+m[1]+' ENABLE ROW LEVEL SECURITY');
      }
      await db.exec(`ALTER TABLE ${company}.staff_list ADD PRIMARY KEY(id); ALTER TABLE ${company}.passport_list ADD PRIMARY KEY(id)`);
      for(const line of tables.split('\n').filter(l=>l.startsWith('ALTER TABLE "'+ns+'"."finance_') && l.includes(' REFERENCES auth.users(id);'))) await db.exec(line);
      for(const m of sql('20261118191145_finance_effective_views.sql').matchAll(/CREATE VIEW [\s\S]*?;/g)) await db.exec(m[0]);
      await db.exec(sql('20261118184958_company_scalar_helpers.sql'));
      await db.exec(sql('20261119034000_native_finance_core.sql'));
      await db.exec(sql('20261119022000_company_merchant_origin.sql'));
      await db.exec(sql(auth)); await db.exec(sql(actions)); await db.exec(sql(dispatch));
      const latest='20261119050000_native_finance_operations_identity.sql';
      await db.exec(sql(latest)); await db.exec(sql(latest));
      const verified=(await db.query(sql('verify/'+latest))).rows;
      assert.equal(verified.length,15);
      assert.ok(verified.every(r=>r.definition_matches && r.owner_matches && r.closed_grants && r.project_matches));
      const fks=await db.query("SELECT count(*)::int AS n FROM pg_constraint WHERE confrelid='company_binding_private.finance_staff'::regclass AND connamespace=$1::regnamespace AND convalidated",[ns]);
      assert.equal(fks.rows[0].n,16);
      await db.exec(`INSERT INTO ${company}.staff_list(id,name,username) VALUES (1,'One','one'),(2,'Two','two'),(3,'Three','three');
        INSERT INTO ${company}.passport_list(id,name,staff,passport_no) VALUES(107,'Test only','one','TEST107'),(108,'Test two','two','TEST108');
        INSERT INTO company_binding_private.finance_staff VALUES
        ('${ids[0]}',21,1,'staff',NULL,'{one}',true),('${ids[1]}',22,2,'hr',NULL,'{two}',true),('${ids[2]}',23,3,'operations',NULL,'{three}',true),
        ('${ids[3]}',7,NULL,'owner','${ids[0]}','{}',true);
        INSERT INTO ${ns}.finance_passports(passport_id,policy_version,staff_id,staff_label,entered_by) VALUES(107,'fixture',1,'one','${ids[0]}');
        ALTER TABLE ${ns}.finance_documents ADD PRIMARY KEY(id);
        ALTER TABLE ${ns}.finance_requests ADD PRIMARY KEY(request_id);
        INSERT INTO ${ns}.finance_settings(singleton,enabled) VALUES(true,true);
        INSERT INTO ${ns}.finance_services(id,passport_id,service,cycle,amount,created_by,max_bookings,policy_id)
         VALUES('${ids[1]}',107,'training',1,200,'${ids[0]}',1,gen_random_uuid());`);
      const authority=(subject,role,central_staff,master_org=null)=>({company,subject,role,central_staff,master_org,issued_at:new Date().toISOString()});
      const staff=()=>authority(ids[0],'staff',21);
      const readCall=(a,op,input)=>db.query('SELECT public.company_finance_dispatch($1,$2,$3) AS result',[a,op,input]);
      await assert.rejects(db.query('SELECT '+ns+'.finance_actor()'),/COMPANY_ACCESS_DENIED/);
      assert.equal((await db.query('SELECT '+ns+'.finance_can_view($1,107) AS ok',[ids[0]])).rows[0].ok,false);
      for(const role of ['anon','authenticated']){
        await db.exec('SET ROLE '+role); await assert.rejects(readCall(staff(),'read',{}),/permission denied/); await db.exec('RESET ROLE');
      }
      await db.exec('SET ROLE service_role');
      const result=(await readCall(staff(),'read',{p_passport_id:107})).rows[0].result;
      assert.equal(result.context.userId,ids[0]); assert.equal(result.context.isMaster,false);
      await assert.rejects(readCall(staff(),'read',{p_passport_id:108}),/PASSPORT_ACCESS_DENIED/);
      const doc={p_service_id:ids[1],p_document_id:ids[2],p_sha256:'ab'.repeat(32)};
      const reserve={p_service_id:ids[1],p_request_id:ids[2],p_sha256:doc.p_sha256,p_size:200,p_mime:'application/pdf'};
      const first=(await readCall(staff(),'document_reserve',reserve)).rows[0].result;
      assert.equal(first.bucket,company+'-finance-documents');
      assert.deepEqual((await readCall(staff(),'document_reserve',reserve)).rows[0].result,first);
      await readCall(staff(),'document_commit',doc);
      const command={p_action:'submit_manual_payment',p_request_id:ids[3],p_expected_revision:1,
        p_payload:{passportId:107,serviceId:ids[1],documentRef:ids[2],reference:'SYNTHETIC-AUTHORITY-01'}};
      await assert.rejects(readCall(staff(),'command',{...command,p_expected_revision:23}),/RECORD_CHANGED/);
      const saved=(await readCall(staff(),'command',command)).rows[0].result;
      assert.equal(saved.service.paymentState,'manual_submitted');
      assert.deepEqual((await readCall(staff(),'command',command)).rows[0].result,saved);
      const refreshed=(await readCall(staff(),'read',{p_passport_id:107})).rows[0].result;
      assert.equal(refreshed.services[0].paymentState,'manual_submitted');
      const master=(await readCall(authority(ids[3],'owner',7,ids[0]),'read',{})).rows[0].result;
      assert.equal(master.context.isMaster,true);
      for(const bad of [{role:'admin'},{central_staff:22},{company:'alislah'},{master_org:ids[2]},{issued_at:'2000-01-01'},{subject:ids[2]}]){
        await assert.rejects(readCall({...staff(),...bad},'read',{}),/COMPANY_ACCESS_DENIED/);
      }
      await assert.rejects(readCall(staff(),'read',{p_actor:ids[3]}),/COMPANY_ACCESS_DENIED/);
      await assert.rejects(readCall(authority(ids[2],'operations',23),'command',{p_action:'publish_policy'}),/OPERATIONS_SERVICE_ONLY/);
      await db.exec('RESET ROLE');
      assert.equal((await db.query('SELECT count(*)::int AS n FROM '+ns+'.finance_requests')).rows[0].n,1);
      await db.exec('BEGIN'); await db.query('INSERT INTO company_binding_private.finance_request VALUES(pg_current_xact_id(),$1)',[ids[1]]);
      assert.equal((await db.query('SELECT '+ns+'.finance_can_operate($1,108) AS ok',[ids[1]])).rows[0].ok,true);
      assert.equal((await db.query('SELECT '+ns+'.finance_can_operate($1,107) AS ok',[ids[1]])).rows[0].ok,false);
      await db.exec('ROLLBACK');
      await db.query('UPDATE company_binding_private.finance_staff SET active=false WHERE subject=$1',[ids[0]]);
      await assert.rejects(readCall(staff(),'read',{}),/COMPANY_ACCESS_DENIED/);
      assert.equal((await db.query('SELECT count(*)::int AS n FROM company_binding_private.finance_request')).rows[0].n,0);
      assert.equal((await db.query('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,0);
    } finally {await db.close();}
  });
}

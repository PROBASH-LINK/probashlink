import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {verifyBoundWorkflowRoutes} from './bound-workspace-route-fixture.mjs';
import {PGlite} from '@electric-sql/pglite';

const owner=randomUUID(),org=randomUUID(),legacy=randomUUID();
const refs={thawabet:'yuiwevtkskpnadgxshoz',srp:'ubeopzisaiymwguqchvm',mahmuda:'pkvklrqjievifymscozs',ayman:'xwrkcgiqbeksczvwqgux'};
for(const [c,ref] of Object.entries(refs))test(c+' master ledger, record edits, legacy debt authors, private lookup and replay',async()=>{
 const db=new PGlite();
 try{
  const digest=createHash('sha256').update([c,owner,org,'7'].join('|')).digest('hex');
  const original=await readFile('supabase/destination-migrations/'+c+'/20261119052501_bound_master_finance.sql','utf8');
  const expected=original.match(/principal_sha256='([0-9a-f]{64})'/)[1];
  // Only the production identity commitment is replaced with the fictional owner.
  const migration=original.replaceAll(expected,digest);
  await db.exec(`
   CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA lead_inbox;
   CREATE SCHEMA company_binding_private; CREATE SCHEMA finance_workspace_private; CREATE SCHEMA ${c}; CREATE SCHEMA ${c}_private;
   CREATE TABLE lead_inbox.installation(singleton boolean,agency text,project_ref text);
   INSERT INTO lead_inbox.installation VALUES(true,'${c}','${ref}');
   CREATE TABLE company_binding_private.primary_master_action(company text, project_ref text,principal_sha256 text);
   INSERT INTO company_binding_private.primary_master_action VALUES('${c}','${ref}','${digest}');
   CREATE TABLE finance_workspace_private.requests(actor uuid,company text,request_id uuid,input jsonb,result jsonb,PRIMARY KEY(actor,request_id));
   CREATE TABLE finance_workspace_private.ksa_parties(company text,party text,advance numeric, PRIMARY KEY(company,party));
   CREATE TABLE ${c}_private.memberships(auth_user_id uuid PRIMARY KEY);
   INSERT INTO ${c}_private.memberships VALUES('${legacy}');
   CREATE TABLE ${c}_private.debt_account(id boolean PRIMARY KEY,opening numeric,opened_on date,verified_by uuid NOT NULL REFERENCES ${c}_private.memberships(auth_user_id));
   CREATE TABLE ${c}_private.debt_repayments(id uuid PRIMARY KEY,amount numeric,paid_on date,source text,note text,created_at timestamptz DEFAULT now(),actor_id uuid NOT NULL REFERENCES ${c}_private.memberships(auth_user_id));
   INSERT INTO ${c}_private.debt_repayments VALUES(gen_random_uuid(),1.1,'2020-01-01','other','fixture',now(),'${legacy}');
   CREATE TABLE ${c}.passport_list(id bigint,name text,passport_no text,staff text,category text,amount numeric,paid numeric,due numeric,status text,target_country text,
     age int, medical_status text,medical_date timestamptz,fit_card_status text,ksa_status text,ksa_status_note text,in_room_date timestamptz,in_work_date timestamptz,flight_date date,iqama_no text,date date,processing_office text,is_pp_received boolean);
   INSERT INTO ${c}.passport_list(id,name,passport_no,staff,amount,paid,due,status,target_country) VALUES(1,'Fixture','TEST001','Synthetic',0.30,0.10,0.20,'Pending','Saudi Arabia');
   CREATE TABLE ${c}.staff_commissions(id bigint,passport_id bigint);CREATE TABLE ${c}.staff_transactions(id bigint);
   CREATE TABLE ${c}_private.ksa_assignee_rates(id bigint,assignee_name text);INSERT INTO ${c}_private.ksa_assignee_rates VALUES(1,'FIXTURE');CREATE TABLE ${c}_private.ksa_assignee_payments(id bigint,amount numeric);
   CREATE TABLE ${c}_private.due_payment_ledger(id bigint,amount numeric,party text);
   CREATE TABLE ${c}_private.deposit_money(id bigint,amount numeric,passport_id bigint,passport_no text);
  `);
  await db.exec(migration);await db.exec(migration);
  await db.exec(`CREATE TABLE ${c}.staff_list(id bigint PRIMARY KEY,name text,username text);
    INSERT INTO ${c}.staff_list VALUES(12,'Synthetic','local-12');
    ALTER TABLE ${c}.passport_list ADD COLUMN unique_id text, ADD COLUMN mobile text, ADD COLUMN referred_by text, ADD COLUMN is_free_medical boolean,
      ADD COLUMN takamol_ticket_status text, ADD COLUMN takamol_status text, ADD COLUMN tasheer_status text, ADD COLUMN police_status text,
      ADD COLUMN visa_status text, ADD COLUMN bmet_training_status text, ADD COLUMN bmet_status text, ADD COLUMN ticket_status text, ADD COLUMN visa_issued_date date;`);
  await db.exec(`ALTER TABLE ${c}.staff_transactions ENABLE ROW LEVEL SECURITY; INSERT INTO ${c}.staff_transactions(id) VALUES(-1)`);
  const staffSql=await readFile('supabase/destination-migrations/'+c+'/20261119054500_staff_transaction_scope.sql','utf8');
  await db.exec(staffSql);await db.exec(staffSql);
  assert.deepEqual((await db.query(`select country,staff_id from ${c}.staff_transactions where id=-1`)).rows,[{country:null,staff_id:null}]);
  await assert.rejects(db.query(`insert into ${c}.staff_transactions(id,country,staff_id) values(8,'Malaysia',99)`),e=>e.code==='23503');
  await db.exec(`update ${c}.staff_transactions set country='Malaysia',staff_id=12 where id=-1`);
  const passportSql=await readFile('supabase/destination-migrations/'+c+'/20261119054000_master_passport_workflow.sql','utf8');
  await db.exec(passportSql);await db.exec(passportSql);
  const guardSql=await readFile('supabase/destination-migrations/'+c+'/20261119054700_protected_stage_commands.sql','utf8');
  await db.exec(guardSql);await db.exec(guardSql);
  const rollback=await readFile('supabase/destination-migrations/'+c+'/rollback-rehearsal/20261119052501_bound_master_finance.sql','utf8');
  await db.exec('BEGIN');await db.exec(rollback.replace('BEGIN;','').replace('COMMIT;',''));
  assert.equal((await db.query("select count(*)::int n from pg_constraint where conrelid=$1::regclass and conname='debt_account_verified_by_fkey'",[c+'_private.debt_account'])).rows[0].n,1);
  await db.exec('ROLLBACK');
  const now=() => ({subject:owner,organization:org,company:c,staff:7,issued_at:new Date().toISOString()});
  const query=(sql,args)=>db.query(sql,args).then(r=>r.rows[0].v);
  const read=(view,grant=now())=>query('select public.company_master_finance_read($1,$2,$3,$4) v',[grant,c,view,'Saudi Arabia']);
  const save=(key,resource,input,id=null,prior=null,action='insert')=>query('select public.company_master_finance_save($1,$2,$3,$4,$5,$6,$7,$8) v',[now(),c,key,resource,action,input,id,prior]);
  await db.exec('set role authenticated');await assert.rejects(read('finance'),e=>e.code==='42501');
  await db.exec('reset role;set role service_role');
  assert.equal((await read('finance')).passports[0].due,.2);
  for(const change of [{subject:legacy},{organization:randomUUID()},{company:'alislah'},{staff:9},{issued_at:'2025-01-01'}])
   await assert.rejects(read('finance',{...now(),...change}),e=>e.code==='42501');
  const page=(view,search,grant=now())=>view==='workflow'
    ?query('select public.company_master_workflow_page($1,$2,0,$3,$4) v',[c,grant,search,'ALL_PASSPORT'])
    :query('select public.company_master_passport_page($1,$2,0,$3,$4,$5) v',[c,grant,search,'All','']);
  const statusKey=randomUUID();
  const statusSave=(key,expected,value,field='police_status')=>query('select public.company_master_passport_status($1,$2,$3,1,$4,$5,$6) v',[c,now(),key,field,expected,value]);
  assert.equal((await page('passports','TEST001')).stats.total,1);
  assert.equal((await page('passports','unknown')).total,0);
  assert.equal((await page('workflow','TEST001')).rows[0].police_status,null);
  await assert.rejects(page('workflow','',{...now(),subject:legacy}),e=>e.code==='42501');
  assert.deepEqual(await statusSave(statusKey,null,'YES'),await statusSave(statusKey,null,'YES'));
  await assert.rejects(statusSave(randomUUID(),null,'NO'),/RECORD_CHANGED/);
  await assert.rejects(statusSave(statusKey,'YES','NO'),/REQUEST_CONFLICT/);
  await assert.rejects(statusSave(randomUUID(),null,'DONE','visa_status'),/CENTRAL_WORKFLOW_COMMAND_REQUIRED/);
  await assert.rejects(statusSave(randomUUID(),null,'UPDATED','fit_card_status'),/CENTRAL_WORKFLOW_COMMAND_REQUIRED/);
  assert.equal((await page('workflow','TEST001')).rows[0].police_status,'YES');
  await verifyBoundWorkflowRoutes(db,c,ref,now);
  await db.exec(`reset role;insert into ${c}.passport_list(id,name,passport_no,status,is_pp_received) values(2,'Fixture','NOCOUNTRY','Pending',true);set role service_role`);
  await assert.rejects(save(randomUUID(),'deposit_money',{amount:'12.34'},2),/PASSPORT_NOT_READY/);
  const lookup=await query('select public.company_master_fit_card($1,$2,$3) v',[now(),c,'TEST001']);
  assert.equal(lookup.project,ref);assert.equal(lookup.rows.length,1);
  const seen=(await read('ksa')).tables.passport_list[0],key=randomUUID();
  await assert.rejects(save(key,'passport_list',{ksa_status:'In Room'},1,seen,'update'),/CENTRAL_WORKFLOW_COMMAND_REQUIRED/);
  const first=await save(key,'passport_list',{ksa_status_note:'FIXTURE'},1,seen,'update');
  assert.deepEqual(first,await save(key,'passport_list',{ksa_status_note:'FIXTURE'},1,seen,'update'));
  await assert.rejects(save(randomUUID(),'passport_list',{ksa_status_note:'FIXTURE'},1,seen,'update'),/RECORD_CHANGED/);
  await save(randomUUID(),'debt_account',{opening:'12.55',opened_on:'2020-01-01'});
  const req=randomUUID(),payment={amount:'2.45',paidOn:'2020-01-01',source:'other'};
  assert.deepEqual(await save(req,'debt_repayments',payment),await save(req,'debt_repayments',payment));
  await assert.rejects(save(req,'debt_repayments',{...payment,amount:3}),/IDEMPOTENCY_CONFLICT/);
  await assert.rejects(save(randomUUID(),'debt_repayments',{...payment,amount:30}),/EXCEEDS_DEBT/);
  const ledger=await read('savings');assert.equal(ledger.summary.remaining,9);assert.equal(ledger.payments.length,2);
  assert.deepEqual(new Set(ledger.payments.map(row=>row.actor_id)),new Set([owner,legacy]));
  await db.exec(`RESET ROLE;INSERT INTO ${c}.staff_transactions VALUES(7);SET ROLE service_role`);
  await assert.rejects(read('finance'),/FINANCE_COUNTRY_UNRESOLVED/);
  await db.exec('reset role');
  await assert.rejects(db.query(`delete from ${c}_private.memberships where auth_user_id=$1`,[legacy]),e=>e.code==='23503');
  assert.equal((await db.query(`select count(*)::int n from ${c}_private.memberships`)).rows[0].n,1);
  await assert.rejects(db.exec(rollback),/RETAIN_POST_CUTOVER_ACTORS_AND_ROLL_FORWARD/);
  await db.exec('ROLLBACK');
  assert.equal((await db.query(`select count(*)::int n from ${c}_private.debt_repayments`)).rows[0].n,2);
 }finally{await db.close();}
});

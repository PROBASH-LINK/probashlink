import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const refs={thawabet:'yuiwevtkskpnadgxshoz',srp:'ubeopzisaiymwguqchvm',mahmuda:'pkvklrqjievifymscozs',ayman:'xwrkcgiqbeksczvwqgux'};
const subject='10000000-0000-4000-8000-000000000008';
for(const [company,ref] of Object.entries(refs))test(company+' fit card checks project, binding, active staff and exact assigned passport',async()=>{
  const db=new PGlite();
  try{
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA lead_inbox; CREATE SCHEMA company_binding_private; CREATE SCHEMA app_private;
      CREATE SCHEMA ${company}; CREATE SCHEMA ${company}_private;
      CREATE TABLE lead_inbox.installation(singleton boolean,agency text,project_ref text);
      INSERT INTO lead_inbox.installation VALUES(true,'${company}','${ref}');
      CREATE TABLE company_binding_private.member(enabled boolean,subject uuid,company text,project_ref text,identity_scope text,company_role text,central_staff text,target_staff text,central_org uuid);
      INSERT INTO company_binding_private.member VALUES(true,'${subject}','${company}','${ref}','company','staff','28','91',NULL);
      CREATE TABLE ${company}_private.memberships(auth_user_id uuid,staff_id bigint,active boolean,verified_at timestamptz,verified_by uuid,access_role text);
      INSERT INTO ${company}_private.memberships VALUES('${subject}',91,true,now(),'${subject}','staff');
      CREATE TABLE ${company}.staff_list(id bigint,name text,username text,role text);
      INSERT INTO ${company}.staff_list VALUES(91,'Synthetic Staff','fixture staff','Staff');
      CREATE TABLE app_private.employee_deletions(company text,staff_id bigint);
      CREATE FUNCTION app_private.operations_staff_aliases(text,bigint) RETURNS text[] LANGUAGE sql AS $$ SELECT CASE WHEN $2=91 THEN ARRAY['fixture staff'] ELSE '{}' END $$;
      CREATE TABLE ${company}.passport_list(id bigint,name text,passport_no text,age int,category text,target_country text,medical_status text,medical_date timestamptz,fit_card_status text,staff text);
      INSERT INTO ${company}.passport_list(id,name,passport_no,staff,medical_date) VALUES
       (1,'Synthetic one','TEST001','Fixture Staff','2026-11-15 20:00+00'),
       (2,'Synthetic two','TEST002','Other Staff',null),
       (3,'Synthetic other inquiry','TEST0013','Fixture Staff',null);
    `);
    const sql=await readFile('supabase/destination-migrations/'+company+'/20261119052000_company_fit_card.sql','utf8');
    await db.exec(sql); await db.exec(sql);
    const visibility=await readFile('supabase/destination-migrations/'+company+'/20261119053800_fit_card_role_visibility.sql','utf8');
    await db.exec(visibility); await db.exec(visibility);
    const invoke=(number='TEST001',scope=company,role='staff')=>db.query(
      'select public.company_fit_card_lookup($1,$2,$3,$4,$5,null,$6) as payload',
      [subject,scope,'company',role,'28',number]);
    await db.exec('SET ROLE authenticated');
    await assert.rejects(invoke(),e=>e.code==='42501');
    await db.exec('RESET ROLE; SET ROLE service_role');
    const result=(await invoke()).rows[0].payload;
    assert.equal(result.project,ref);assert.equal(result.company,company);
    assert.deepEqual(result.rows.map(row=>row.id),[1]);
    assert.equal(result.rows[0].medical_date,'2026-11-16');
    assert.equal((await invoke('TEST002')).rows[0].payload.rows.length,0);
    await assert.rejects(invoke('TEST001',company==='srp'?'thawabet':'srp'),e=>e.code==='42501');
    await db.exec(`RESET ROLE; INSERT INTO ${company}.passport_list(id,name,passport_no,staff) VALUES(4,'Duplicate case','test001','Fixture Staff'); SET ROLE service_role`);
    assert.equal((await invoke()).rows[0].payload.rows.length,2);
    await db.exec(`RESET ROLE; UPDATE ${company}.staff_list SET role='HR'; UPDATE company_binding_private.member SET company_role='hr'; UPDATE ${company}_private.memberships SET access_role='hr'; SET ROLE service_role`);
    assert.equal((await invoke('TEST002',company,'hr')).rows[0].payload.rows.length,['mahmuda','ayman'].includes(company)?1:0);
    assert.equal((await invoke('TEST0013',company,'hr')).rows[0].payload.rows.length,1);
    await db.exec(`RESET ROLE; UPDATE ${company}_private.memberships SET active=false; SET ROLE service_role`);
    await assert.rejects(invoke('TEST001',company,'hr'),e=>e.code==='42501');
    await assert.rejects(invoke(),e=>e.code==='42501');
  }finally{await db.close();}
});
